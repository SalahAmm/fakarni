"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import { getWriteDb } from "@/lib/db/write";
import { customers, events, vouchers } from "@/lib/db/schema";
import { getSettingsRow } from "@/lib/db/queries/public";
import { createCardToken, createReferralCode, createVoucherCode } from "@/lib/domain/codes";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { normalizeClaimName } from "@/lib/domain/customer-name";
import { insertVoucherReminderPlans } from "@/lib/notifications/plans";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { addHours } from "@/lib/domain/time";

export type NewVisitorState = { error?: string };

const schema = z.object({
  locale: z.enum(["ar", "fr"]),
  name: z.string().trim().max(80).optional().default(""),
  phone: z.string().trim().min(6).max(30),
  consent: z.literal(true),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function createPassAction(
  _previousState: NewVisitorState,
  formData: FormData,
): Promise<NewVisitorState> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  await requireAdmin(locale);

  const parsed = schema.safeParse({
    locale,
    name: text(formData, "name"),
    phone: text(formData, "phone"),
    consent: formData.get("consent") === "on",
  });
  if (!parsed.success) return { error: "invalid_claim" };

  const customerName = normalizeClaimName(parsed.data.name);
  const phone = normalizeAlgerianPhone(parsed.data.phone);
  if (!phone) return { error: "invalid_phone" };

  const settings = await getSettingsRow();
  if (!settings) redirect(`/${locale}/setup`);

  const db = getWriteDb();
  let token: string | null = null;

  try {
    token = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select({ id: customers.id, publicToken: customers.publicToken })
        .from(customers)
        .where(eq(customers.phone, phone))
        .limit(1);
      const existing = existingRows[0];
      if (existing) {
        await tx
          .update(customers)
          .set({
            deletedAt: null,
            ...(customerName ? { name: customerName } : {}),
            whatsappOptIn: parsed.data.consent,
            consentAt: parsed.data.consent ? new Date() : null,
            whatsappOptInAt: parsed.data.consent ? new Date() : null,
            whatsappOptOutAt: null,
            updatedAt: new Date(),
          })
          .where(eq(customers.id, existing.id));
        return existing.publicToken;
      }

      const publicToken = createCardToken();
      const now = new Date();
      const insertedRows = await tx
        .insert(customers)
        .values({
          publicToken,
          name: customerName,
          phone,
          locale,
          referralCode: createReferralCode(),
          stage: "visitor",
          whatsappOptIn: parsed.data.consent,
          consentAt: parsed.data.consent ? now : null,
          whatsappOptInAt: parsed.data.consent ? now : null,
        })
        .returning({ id: customers.id, publicToken: customers.publicToken });
      const inserted = insertedRows[0];
      if (!inserted) throw new Error("customer_not_created");

      const staffVoucher = await tx.insert(vouchers).values({
        code: createVoucherCode(),
        customerId: inserted.id,
        kind: "visitor",
        titleAr: settings.offerTitleAr,
        titleFr: settings.offerTitleFr,
        descriptionAr: `${settings.giftNameAr} — ${settings.offerTermsAr}`,
        descriptionFr: `${settings.giftNameFr} — ${settings.offerTermsFr}`,
        issuedAt: now,
        expiresAt: addHours(now, settings.voucherHours),
      }).returning({ id: vouchers.id, expiresAt: vouchers.expiresAt });
      if (!staffVoucher[0]) throw new Error("voucher_not_created");
      await insertVoucherReminderPlans(tx, {
        customerId: inserted.id,
        voucherId: staffVoucher[0].id,
        customerName,
        expiresAt: staffVoucher[0].expiresAt,
        shop: {
          shopNameAr: settings.shopNameAr,
          shopNameFr: settings.shopNameFr,
          giftNameAr: settings.giftNameAr,
          giftNameFr: settings.giftNameFr,
        },
        now,
      });
      await tx.insert(events).values({
        type: "claim",
        customerId: inserted.id,
        meta: { locale, source: "counter" },
      });
      return inserted.publicToken;
    });
  } catch (error) {
    console.error("staff claim failed", error);
    return { error: "claim_failed" };
  }

  if (!token) return { error: "claim_failed" };
  redirect(`/${locale}/admin/scan?token=${token}`);
}

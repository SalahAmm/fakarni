"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { isForbiddenError, requireStaff } from "@/lib/auth/guard";
import { getWriteDb } from "@/lib/db/write";
import { auditLog, customers, events, vouchers } from "@/lib/db/schema";
import { getSettingsRow } from "@/lib/db/queries/public";
import { createCardToken, createReferralCode, createVoucherCode } from "@/lib/domain/codes";
import { nextConsentVersion, whatsappConsentPatch } from "@/lib/domain/consent";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { addHours } from "@/lib/domain/time";
import { insertVoucherReminderPlans } from "@/lib/notifications/plans";

export type NewVisitorState = { error?: string };

const schema = z.object({
  locale: z.enum(["ar", "fr"]),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(6).max(30),
  // Optional (counter form can omit it); omitted never infers consent.
  consent: z.boolean().optional(),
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
  // Counter+ (add visitor via scan): a lower/absent role is a typed 403 refusal,
  // never an unhandled error or a fake "claim_failed".
  let actorStaffId: string;
  try {
    actorStaffId = (await requireStaff("counter")).staff.id;
  } catch (error) {
    if (isForbiddenError(error)) return { error: "forbidden" };
    throw error;
  }

  const parsed = schema.safeParse({
    locale,
    name: text(formData, "name"),
    phone: text(formData, "phone"),
    consent: formData.get("consent") === "on",
  });
  if (!parsed.success) return { error: "invalid_claim" };

  const phone = normalizeAlgerianPhone(parsed.data.phone);
  if (!phone) return { error: "invalid_phone" };

  const settings = await getSettingsRow();
  if (!settings) redirect("/shop/setup");

  const db = getWriteDb();
  let token: string | null = null;

  const shop = {
    shopNameAr: settings.shopNameAr,
    shopNameFr: settings.shopNameFr,
    giftNameAr: settings.giftNameAr,
    giftNameFr: settings.giftNameFr,
  };

  try {
    token = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select({
          id: customers.id,
          publicToken: customers.publicToken,
          consentVersion: customers.consentVersion,
        })
        .from(customers)
        .where(eq(customers.phone, phone))
        .limit(1);
      const existing = existingRows[0];
      const now = new Date();
      const consentPatch = whatsappConsentPatch(parsed.data.consent === true, now, "counter");

      const createVoucher = async (customerId: string) => {
        const insertedVoucher = await tx
          .insert(vouchers)
          .values({
            code: createVoucherCode(),
            customerId,
            kind: "visitor",
            titleAr: settings.offerTitleAr,
            titleFr: settings.offerTitleFr,
            descriptionAr: `${settings.giftNameAr} — ${settings.offerTermsAr}`,
            descriptionFr: `${settings.giftNameFr} — ${settings.offerTermsFr}`,
            issuedAt: now,
            expiresAt: addHours(now, settings.voucherHours),
          })
          .returning({ id: vouchers.id, expiresAt: vouchers.expiresAt });
        const voucher = insertedVoucher[0];
        if (!voucher) throw new Error("voucher_not_created");
        await insertVoucherReminderPlans(tx, {
          customerId,
          voucherId: voucher.id,
          customerName: parsed.data.name,
          expiresAt: voucher.expiresAt,
          shop,
          leadHours: settings.reminderLeadHours,
          finalHours: settings.finalNudgeHours,
          now,
        });
      };

      if (existing) {
        await tx
          .update(customers)
          .set({
            deletedAt: null,
            ...consentPatch,
            consentVersion: nextConsentVersion(existing.consentVersion),
            updatedAt: now,
          })
          .where(eq(customers.id, existing.id));
        await tx.insert(auditLog).values({
          action: "customer.staff_claim",
          entity: "customer",
          entityId: existing.id,
          actorStaffId,
          meta: { locale, source: "counter", existing: true },
        });
        // Same phone, same card: no second gift and no second plan set.
        return existing.publicToken;
      }

      const publicToken = createCardToken();
      const insertedRows = await tx
        .insert(customers)
        .values({
          publicToken,
          name: parsed.data.name,
          phone,
          locale,
          referralCode: createReferralCode(),
          stage: "visitor",
          ...consentPatch,
          consentVersion: parsed.data.consent === true ? 1 : 0,
        })
        .returning({ id: customers.id, publicToken: customers.publicToken });
      const inserted = insertedRows[0];
      if (!inserted) throw new Error("customer_not_created");

      await createVoucher(inserted.id);

      await tx.insert(events).values({
        type: "claim",
        customerId: inserted.id,
        meta: { locale, source: "counter" },
      });
      await tx.insert(auditLog).values({
        action: "customer.staff_claim",
        entity: "customer",
        entityId: inserted.id,
        actorStaffId,
        meta: { locale, source: "counter", existing: false },
      });
      return inserted.publicToken;
    });
  } catch (error) {
    console.error("staff claim failed", error);
    return { error: "claim_failed" };
  }

  if (!token) return { error: "claim_failed" };
  redirect(`/shop/scan?token=${token}`);
}

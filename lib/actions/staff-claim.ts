"use server";

import { redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import { getWriteDb } from "@/lib/db/write";
import { customers, events, vouchers } from "@/lib/db/schema";
import { getSettingsRow } from "@/lib/db/queries/public";
import { createCardToken, createReferralCode, createVoucherCode } from "@/lib/domain/codes";
import { normalizeClaimName } from "@/lib/domain/customer-name";
import { resolveClaimLifecycle } from "@/lib/domain/lifecycle";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { insertVoucherReminderPlans } from "@/lib/notifications/plans";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { addHours } from "@/lib/domain/time";
import { voucherState } from "@/lib/domain/vouchers";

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

/**
 * Staff-assisted claim (counter). Same lifecycle as the public claim:
 * active/used gift opens the same card, expired/archived reissues a fresh
 * voucher + reminder plans, deleted revives with a fresh token.
 */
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
  if (!parsed.success) {
    // Consent is the only literal-true field; keep errors honest.
    const phoneOk = Boolean(normalizeAlgerianPhone(text(formData, "phone")));
    return { error: phoneOk ? "invalid_claim" : "invalid_phone" };
  }

  const customerName = normalizeClaimName(parsed.data.name);
  const phone = normalizeAlgerianPhone(parsed.data.phone);
  if (!phone) return { error: "invalid_phone" };

  const settings = await getSettingsRow();
  if (!settings) redirect(`/${locale}/setup`);

  const shop = {
    shopNameAr: settings.shopNameAr,
    shopNameFr: settings.shopNameFr,
    giftNameAr: settings.giftNameAr,
    giftNameFr: settings.giftNameFr,
  };

  const db = getWriteDb();
  let token: string | null = null;

  try {
    token = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(customers)
        .where(eq(customers.phone, phone))
        .limit(1);
      const existing = existingRows[0];
      const now = new Date();
      const consentFields = {
        whatsappOptIn: true,
        consentAt: now,
        whatsappOptInAt: now,
        whatsappOptOutAt: null,
      };

      const latestVoucherRows = existing
        ? await tx
            .select({
              issuedAt: vouchers.issuedAt,
              expiresAt: vouchers.expiresAt,
              usedAt: vouchers.usedAt,
            })
            .from(vouchers)
            .where(and(eq(vouchers.customerId, existing.id), eq(vouchers.kind, "visitor")))
            .orderBy(desc(vouchers.issuedAt))
            .limit(1)
        : [];
      const latestVoucher = latestVoucherRows[0] ?? null;

      const lifecycle = resolveClaimLifecycle({
        customer: existing
          ? {
              deletedAt: existing.deletedAt,
              archivedAt: existing.archivedAt,
              latestVoucher: latestVoucher
                ? { state: voucherState(latestVoucher), expiresAt: latestVoucher.expiresAt }
                : null,
            }
          : null,
      });

      const createVoucherWithPlans = async (customerId: string, planName: string | null) => {
        const inserted = await tx.insert(vouchers).values({
          code: createVoucherCode(),
          customerId,
          kind: "visitor",
          titleAr: settings.offerTitleAr,
          titleFr: settings.offerTitleFr,
          descriptionAr: `${settings.giftNameAr} — ${settings.offerTermsAr}`,
          descriptionFr: `${settings.giftNameFr} — ${settings.offerTermsFr}`,
          issuedAt: now,
          expiresAt: addHours(now, settings.voucherHours),
        }).returning({ id: vouchers.id, expiresAt: vouchers.expiresAt });
        const voucher = inserted[0];
        if (!voucher) throw new Error("voucher_not_created");
        await insertVoucherReminderPlans(tx, {
          customerId,
          voucherId: voucher.id,
          customerName: planName,
          expiresAt: voucher.expiresAt,
          shop,
          now,
        });
      };

      if (lifecycle === "create") {
        const publicToken = createCardToken();
        const insertedRows = await tx
          .insert(customers)
          .values({
            publicToken,
            name: customerName,
            phone,
            locale,
            referralCode: createReferralCode(),
            stage: "visitor",
            ...consentFields,
          })
          .returning({ id: customers.id, publicToken: customers.publicToken });
        const inserted = insertedRows[0];
        if (!inserted) throw new Error("customer_not_created");
        await createVoucherWithPlans(inserted.id, customerName);
        await tx.insert(events).values({
          type: "claim",
          customerId: inserted.id,
          meta: { locale, source: "counter" },
        });
        return inserted.publicToken;
      }

      if (!existing) throw new Error("customer_missing");

      if (lifecycle === "revive") {
        const publicToken = createCardToken();
        await tx
          .update(customers)
          .set({
            publicToken,
            ...(customerName ? { name: customerName } : {}),
            locale,
            deletedAt: null,
            archivedAt: null,
            ...consentFields,
            updatedAt: now,
          })
          .where(eq(customers.id, existing.id));
        await createVoucherWithPlans(existing.id, customerName ?? existing.name);
        return publicToken;
      }

      if (lifecycle === "open") {
        await tx
          .update(customers)
          .set({ ...consentFields, archivedAt: null, updatedAt: now })
          .where(eq(customers.id, existing.id));
        return existing.publicToken;
      }

      // reissue
      await tx
        .update(customers)
        .set({
          ...(customerName ? { name: customerName } : {}),
          locale,
          archivedAt: null,
          ...consentFields,
          updatedAt: now,
        })
        .where(eq(customers.id, existing.id));
      await createVoucherWithPlans(existing.id, customerName ?? existing.name);
      await tx.insert(events).values({
        type: "claim",
        customerId: existing.id,
        meta: { locale, source: "counter", reissued: true },
      });
      return existing.publicToken;
    });
  } catch (error) {
    console.error("staff claim failed", error);
    return { error: "claim_failed" };
  }

  if (!token) return { error: "claim_failed" };
  redirect(`/${locale}/admin/scan?token=${token}`);
}

"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { getWriteDb } from "@/lib/db/write";
import { getReadDb } from "@/lib/db/read";
import { customers, events, vouchers } from "@/lib/db/schema";
import { getSettingsRow } from "@/lib/db/queries/public";
import {
  clearCustomerSession,
  createCustomerSession,
} from "@/lib/auth/session";
import {
  checkRateLimit,
  clientIpFromHeaders,
} from "@/lib/security/rate-limit";
import {
  createCardToken,
  createReferralCode,
  createVoucherCode,
} from "@/lib/domain/codes";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { normalizeClaimName } from "@/lib/domain/customer-name";
import { insertVoucherReminderPlans } from "@/lib/notifications/plans";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { addHours } from "@/lib/domain/time";

export type ClaimState = {
  error?: string;
  fieldErrors?: Record<string, string>;
};

const claimSchema = z.object({
  locale: z.enum(["ar", "fr"]),
  // v3 phone-first claim: name optional (stored null, rendered «زائر»).
  name: z.string().trim().max(80).optional().default(""),
  phone: z.string().trim().min(6).max(30),
  consent: z.literal(true),
  source: z.string().trim().max(24).optional(),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function claimAction(
  _previousState: ClaimState,
  formData: FormData,
): Promise<ClaimState> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;

  const requestHeaders = await headers();
  const rate = await checkRateLimit({
    action: "claim",
    identity: clientIpFromHeaders(requestHeaders),
    limit: 60,
    windowSeconds: 60 * 60,
    blockSeconds: 15 * 60,
  });
  if (!rate.allowed) return { error: "rate_limited" };

  const parsed = claimSchema.safeParse({
    locale,
    name: text(formData, "name"),
    phone: text(formData, "phone"),
    consent: formData.get("consent") === "on",
    source: text(formData, "source") || "qr",
  });
  if (!parsed.success) {
    return { error: "invalid_claim" };
  }

  const data = parsed.data;
  const customerName = normalizeClaimName(data.name);
  const phone = normalizeAlgerianPhone(data.phone);
  if (!phone) {
    return { error: "invalid_phone", fieldErrors: { phone: "invalid_phone" } };
  }

  const settings = await getSettingsRow();
  if (!settings) redirect(`/${locale}/setup`);

  const db = getWriteDb();
  let card: { id: string; publicToken: string } | null = null;

  try {
    card = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(customers)
        .where(eq(customers.phone, phone))
        .limit(1);
      const existing = existingRows[0];

      if (existing) {
        const now = new Date();
        if (existing.deletedAt) {
          const publicToken = createCardToken();
          await tx
            .update(customers)
            .set({
              publicToken,
              ...(customerName ? { name: customerName } : {}),
              locale,
              deletedAt: null,
              whatsappOptIn: data.consent,
              consentAt: data.consent ? now : null,
              whatsappOptInAt: data.consent ? now : null,
              whatsappOptOutAt: null,
              updatedAt: now,
            })
            .where(eq(customers.id, existing.id));
          const revivedVoucher = await tx.insert(vouchers).values({
            code: createVoucherCode(),
            customerId: existing.id,
            kind: "visitor",
            titleAr: settings.offerTitleAr,
            titleFr: settings.offerTitleFr,
            descriptionAr: `${settings.giftNameAr} — ${settings.offerTermsAr}`,
            descriptionFr: `${settings.giftNameFr} — ${settings.offerTermsFr}`,
            issuedAt: now,
            expiresAt: addHours(now, settings.voucherHours),
          }).returning({ id: vouchers.id, expiresAt: vouchers.expiresAt });
          if (!revivedVoucher[0]) throw new Error("voucher_not_created");
          await insertVoucherReminderPlans(tx, {
            customerId: existing.id,
            voucherId: revivedVoucher[0].id,
            customerName: customerName ?? existing.name,
            expiresAt: revivedVoucher[0].expiresAt,
            shop: {
              shopNameAr: settings.shopNameAr,
              shopNameFr: settings.shopNameFr,
              giftNameAr: settings.giftNameAr,
              giftNameFr: settings.giftNameFr,
            },
            now,
          });
          return { id: existing.id, publicToken };
        }
        await tx
          .update(customers)
          .set({
            whatsappOptIn: data.consent,
            consentAt: data.consent ? now : null,
            whatsappOptInAt: data.consent ? now : null,
            whatsappOptOutAt: null,
            updatedAt: now,
          })
          .where(eq(customers.id, existing.id));
        return { id: existing.id, publicToken: existing.publicToken };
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
          whatsappOptIn: data.consent,
          consentAt: data.consent ? now : null,
          whatsappOptInAt: data.consent ? now : null,
        })
        .returning({ id: customers.id, publicToken: customers.publicToken });
      const inserted = insertedRows[0];
      if (!inserted) throw new Error("customer_not_created");

      const newVoucher = await tx.insert(vouchers).values({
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
      if (!newVoucher[0]) throw new Error("voucher_not_created");
      await insertVoucherReminderPlans(tx, {
        customerId: inserted.id,
        voucherId: newVoucher[0].id,
        customerName,
        expiresAt: newVoucher[0].expiresAt,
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
        meta: { locale, source: data.source ?? "qr" },
      });

      return inserted;
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("duplicate key") || message.includes("unique")) {
      const existing = await getReadDb()
        .select({ id: customers.id, publicToken: customers.publicToken })
        .from(customers)
        .where(eq(customers.phone, phone))
        .limit(1);
      card = existing[0] ?? null;
    } else {
      console.error("claim failed", error);
      return { error: "claim_failed" };
    }
  }

  if (!card) return { error: "claim_failed" };

  await createCustomerSession(card.id, card.publicToken);
  redirect(`/${locale}/card/${card.publicToken}`);
}

export async function claimFormAction(formData: FormData): Promise<void> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const result = await claimAction({}, formData);
  if (result?.error) {
    const params = new URLSearchParams({ error: result.error });
    const source = text(formData, "source");
    if (source) params.set("src", source);
    redirect(`/${locale}/claim?${params.toString()}`);
  }
  redirect(`/${locale}/claim?error=claim_failed`);
}

export type RecoverState = { error?: string; fieldErrors?: Record<string, string> };

export async function recoverAction(
  _previousState: RecoverState,
  formData: FormData,
): Promise<RecoverState> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const requestHeaders = await headers();
  const rate = await checkRateLimit({
    action: "recover",
    identity: clientIpFromHeaders(requestHeaders),
    limit: 30,
    windowSeconds: 60 * 60,
    blockSeconds: 15 * 60,
  });
  if (!rate.allowed) return { error: "rate_limited" };

  const phone = normalizeAlgerianPhone(text(formData, "phone"));
  if (!phone) {
    return { error: "invalid_phone", fieldErrors: { phone: "invalid_phone" } };
  }

  const rows = await getReadDb()
    .select({ publicToken: customers.publicToken, deletedAt: customers.deletedAt })
    .from(customers)
    .where(and(eq(customers.phone, phone), isNull(customers.deletedAt)))
    .limit(1);
  const customer = rows[0];
  if (!customer) return { error: "card_not_found" };

  await createCustomerSession(customer.publicToken, customer.publicToken);
  redirect(`/${locale}/card/${customer.publicToken}`);
}

export async function logoutCustomerAction(formData: FormData): Promise<void> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  await clearCustomerSession();
  redirect(`/${locale}/claim`);
}

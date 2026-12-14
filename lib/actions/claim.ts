"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, desc, eq, isNull } from "drizzle-orm";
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
import { normalizeClaimName } from "@/lib/domain/customer-name";
import { resolveClaimLifecycle } from "@/lib/domain/lifecycle";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { insertVoucherReminderPlans } from "@/lib/notifications/plans";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { addHours } from "@/lib/domain/time";
import { voucherState } from "@/lib/domain/vouchers";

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

  const shop = {
    shopNameAr: settings.shopNameAr,
    shopNameFr: settings.shopNameFr,
    giftNameAr: settings.giftNameAr,
    giftNameFr: settings.giftNameFr,
  };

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

      const now = new Date();
      const consentFields = {
        whatsappOptIn: data.consent,
        consentAt: data.consent ? now : null,
        whatsappOptInAt: data.consent ? now : null,
        whatsappOptOutAt: null,
      };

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
        return voucher;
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
          meta: { locale, source: data.source ?? "qr" },
        });
        return inserted;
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
        return { id: existing.id, publicToken };
      }

      if (lifecycle === "open") {
        // Same card back: active gift keeps ticking, used gift stays used.
        // Never mint a second voucher here.
        await tx
          .update(customers)
          .set({
            ...consentFields,
            archivedAt: null,
            updatedAt: now,
          })
          .where(eq(customers.id, existing.id));
        return { id: existing.id, publicToken: existing.publicToken };
      }

      // reissue: expired, archived, or voucher-less row -> fresh gift+plans.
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
        meta: { locale, source: data.source ?? "qr", reissued: true },
      });
      return { id: existing.id, publicToken: existing.publicToken };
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
    .select({ id: customers.id, publicToken: customers.publicToken, deletedAt: customers.deletedAt })
    .from(customers)
    .where(and(eq(customers.phone, phone), isNull(customers.deletedAt)))
    .limit(1);
  const customer = rows[0];
  if (!customer) return { error: "card_not_found" };

  await createCustomerSession(customer.id, customer.publicToken);
  redirect(`/${locale}/card/${customer.publicToken}`);
}

export async function logoutCustomerAction(formData: FormData): Promise<void> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  await clearCustomerSession();
  redirect(`/${locale}/claim`);
}

"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { getWriteDb } from "@/lib/db/write";
import { getReadDb } from "@/lib/db/read";
import {
  customers,
  events,
  products,
  referrals,
  vouchers,
} from "@/lib/db/schema";
import { getSettingsRow } from "@/lib/db/queries/public";
import {
  createCustomerSession,
  clearCustomerSession,
} from "@/lib/auth/session";
import {
  clientIpFromHeaders,
  checkRateLimit,
} from "@/lib/security/rate-limit";
import {
  createCardToken,
  createReferralCode,
  createVoucherCode,
  normalizeReferralCode,
} from "@/lib/domain/codes";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { addHours } from "@/lib/domain/time";

export type ClaimState = {
  error?: string;
  fieldErrors?: Record<string, string>;
};

const claimSchema = z.object({
  locale: z.enum(["ar", "fr"]),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(6).max(30),
  birthday: z.string().trim().optional().or(z.literal("")),
  referral: z.string().trim().max(20).optional().or(z.literal("")),
  consent: z.boolean(),
  source: z.string().trim().max(20).optional().or(z.literal("")),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function parseBirthday(value: string): { month: number; day: number } | null {
  if (!value) return null;
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const month = Number.parseInt(match[1] ?? "", 10);
  const day = Number.parseInt(match[2] ?? "", 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(2000, month - 1, day));
  if (date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) return null;
  return { month, day };
}

export async function claimAction(
  _previousState: ClaimState,
  formData: FormData,
): Promise<ClaimState> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;

  const requestHeaders = await headers();
  const ip = clientIpFromHeaders(requestHeaders);
  const rate = await checkRateLimit({
    action: "claim",
    identity: ip,
    limit: 60,
    windowSeconds: 60 * 60,
    blockSeconds: 15 * 60,
  });
  if (!rate.allowed) {
    return { error: "rate_limited" };
  }

  const parsed = claimSchema.safeParse({
    locale,
    name: text(formData, "name"),
    phone: text(formData, "phone"),
    birthday: text(formData, "birthday"),
    referral: text(formData, "referral"),
    consent: formData.get("consent") === "on",
    source: text(formData, "source"),
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (typeof key === "string" && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return { error: "invalid_claim", fieldErrors };
  }

  const data = parsed.data;
  const phone = normalizeAlgerianPhone(data.phone);
  if (!phone) {
    return { error: "invalid_phone", fieldErrors: { phone: "invalid_phone" } };
  }

  const birthday = parseBirthday(data.birthday ?? "");
  if (data.birthday && !birthday) {
    return { error: "invalid_birthday", fieldErrors: { birthday: "invalid_birthday" } };
  }

  const settings = await getSettingsRow();
  if (!settings) {
    redirect(`/${locale}/setup`);
  }

  let sourceProductId: string | null = null;
  if (data.source) {
    const rows = await getReadDb()
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.publicId, data.source), isNull(products.archivedAt)))
      .limit(1);
    sourceProductId = rows[0]?.id ?? null;
  }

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
        if (existing.deletedAt) {
          await tx
            .update(customers)
            .set({
              deletedAt: null,
              whatsappOptIn: data.consent ? true : existing.whatsappOptIn,
              consentAt: data.consent ? new Date() : existing.consentAt,
              updatedAt: new Date(),
            })
            .where(eq(customers.id, existing.id));
        } else if (data.consent && !existing.whatsappOptIn) {
          await tx
            .update(customers)
            .set({ whatsappOptIn: true, consentAt: new Date(), updatedAt: new Date() })
            .where(eq(customers.id, existing.id));
        } else {
          await tx
            .update(customers)
            .set({ updatedAt: new Date() })
            .where(eq(customers.id, existing.id));
        }
        return { id: existing.id, publicToken: existing.publicToken };
      }

      const publicToken = createCardToken();
      const referralCode = createReferralCode();
      const now = new Date();

      const insertedRows = await tx
        .insert(customers)
        .values({
          publicToken,
          name: data.name,
          phone,
          locale,
          birthMonth: birthday?.month ?? null,
          birthDay: birthday?.day ?? null,
          referralCode,
          stage: "visitor",
          whatsappOptIn: data.consent,
          consentAt: data.consent ? now : null,
        })
        .returning({ id: customers.id, publicToken: customers.publicToken });
      const inserted = insertedRows[0];
      if (!inserted) throw new Error("customer_not_created");

      const normalizedReferral = normalizeReferralCode(data.referral ?? "");
      if (normalizedReferral) {
        const referrerRows = await tx
          .select({ id: customers.id, phone: customers.phone })
          .from(customers)
          .where(
            and(
              eq(customers.referralCode, normalizedReferral),
              isNull(customers.deletedAt),
            ),
          )
          .limit(1);
        const referrer = referrerRows[0];
        if (referrer && referrer.id !== inserted.id && referrer.phone !== phone) {
          await tx
            .update(customers)
            .set({ referredById: referrer.id })
            .where(eq(customers.id, inserted.id));
          await tx.insert(referrals).values({
            referrerId: referrer.id,
            referredId: inserted.id,
            code: normalizedReferral,
            status: "pending",
            rewardPoints: settings.referralPoints,
          });
        }
      }

      await tx.insert(vouchers).values({
        code: createVoucherCode(),
        customerId: inserted.id,
        kind: "visitor",
        sourceProductId,
        titleAr: settings.offerTitleAr,
        titleFr: settings.offerTitleFr,
        descriptionAr: `${settings.giftNameAr} — ${settings.offerTermsAr}`,
        descriptionFr: `${settings.giftNameFr} — ${settings.offerTermsFr}`,
        issuedAt: now,
        expiresAt: addHours(now, settings.voucherHours),
      });

      await tx.insert(events).values({
        type: "claim",
        productId: sourceProductId,
        customerId: inserted.id,
        meta: { source: data.source || "direct", locale },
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

  if (!card) {
    return { error: "claim_failed" };
  }

  await createCustomerSession(card.id, card.publicToken);
  redirect(`/${locale}/card/${card.publicToken}`);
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
    .where(eq(customers.phone, phone))
    .limit(1);
  const customer = rows[0];
  if (!customer || customer.deletedAt) {
    return { error: "card_not_found" };
  }

  await createCustomerSession(customer.publicToken, customer.publicToken);
  redirect(`/${locale}/card/${customer.publicToken}`);
}

export async function logoutCustomerAction(formData: FormData): Promise<void> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  await clearCustomerSession();
  redirect(`/${locale}/claim`);
}

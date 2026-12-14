"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { createCustomerSession, clearCustomerSession } from "@/lib/auth/session";
import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import { customers, events, vouchers } from "@/lib/db/schema";
import { getSettingsRow } from "@/lib/db/queries/public";
import {
  CLAIM_IP_BLOCK_SECONDS,
  CLAIM_IP_LIMIT,
  CLAIM_IP_WINDOW_SECONDS,
  CLAIM_PHONE_BLOCK_SECONDS,
  CLAIM_PHONE_LIMIT,
  CLAIM_PHONE_WINDOW_SECONDS,
  claimPhoneFieldError,
  normalizeClaimName,
  resolveClaimOutcome,
} from "@/lib/domain/claim";
import { createCardToken, createReferralCode, createVoucherCode } from "@/lib/domain/codes";
import { nextConsentVersion, whatsappConsentPatch } from "@/lib/domain/consent";
import { displayCustomerName } from "@/lib/domain/customer-name";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { addHours } from "@/lib/domain/time";
import { readClaimVariant } from "@/lib/funnel/context";
import { trackFunnel } from "@/lib/funnel/track";
import { insertVoucherReminderPlans } from "@/lib/notifications/plans";
import { checkRateLimit, clientIpFromHeaders } from "@/lib/security/rate-limit";

/**
 * Claim action, v2.1 (D1 §4–§6).
 *
 * `claimAction` returns a serializable result union; it never redirects on
 * failure, so the island keeps the customer's input and can show a field-scoped
 * or banner error. `claimFormAction` is the progressive-enhancement wrapper for
 * the no-JS path and is the only place that redirects on error.
 *
 * The transaction is the whole claim: advisory lock on the phone, the
 * create/open/reissue/used decision from `resolveClaimOutcome`, voucher +
 * T−12/T−6 plans in the same commit, and the consent evidence only when the
 * box was actually ticked (unchecked = absent, never an opt-out).
 */

export type ClaimFailureReason =
  | "invalid_phone"
  | "invalid_claim"
  | "rate_limited"
  | "offline"
  | "claim_failed"
  | "gift_used";

export type ClaimFieldErrors = { phone?: "empty" | "format" };

export type ClaimResult =
  | { ok: true; token: string; reissued: boolean }
  | {
      ok: false;
      reason: ClaimFailureReason;
      fieldErrors?: ClaimFieldErrors;
      retryAfterSeconds?: number;
    };

const claimSchema = z.object({
  phone: z.string().trim().max(40).optional().default(""),
  name: z.string().trim().max(200).optional().default(""),
  consent: z.boolean().optional(),
  source: z.string().trim().max(24).optional(),
});

type ClaimSource = "qr" | "poster" | "counter";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function claimSource(value: string): ClaimSource {
  return value === "poster" || value === "counter" ? value : "qr";
}

function attemptIdOf(formData: FormData): string | undefined {
  const value = text(formData, "attemptId");
  return /^[a-f0-9]{32}$/.test(value) ? value : undefined;
}

function durationMsOf(formData: FormData): number {
  const startedAt = Number(text(formData, "startedAt"));
  if (!Number.isFinite(startedAt) || startedAt <= 0) return 0;
  const elapsed = Date.now() - startedAt;
  return Math.min(Math.max(0, Math.round(elapsed)), 15 * 60 * 1000);
}

type CreatedClaim =
  | {
      kind: "created";
      customerId: string;
      token: string;
      reissued: false;
      voucherId: string;
      isTest: false;
    }
  | {
      kind: "reissued";
      reason: "expired" | "reactivated";
      customerId: string;
      token: string;
      reissued: true;
      voucherId: string;
      isTest: boolean;
    }
  | {
      kind: "opened";
      customerId: string;
      token: string;
      isTest: boolean;
      /** Set when the card exists but is not usable (one-gift window). */
      windowUntil: Date | null;
    }
  | { kind: "gift_used"; customerId: string; isTest: boolean };

export async function claimAction(formData: FormData): Promise<ClaimResult> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const source = claimSource(text(formData, "source"));
  const attemptId = attemptIdOf(formData);
  const variantField = text(formData, "variant");
  const variant =
    variantField === "a"
      ? "a"
      : variantField === "b"
        ? "b"
        : await readClaimVariant();
  const durationMs = durationMsOf(formData);
  const requestHeaders = await headers();

  const fail = (
    reason: ClaimFailureReason,
    extra: { fieldErrors?: ClaimFieldErrors; retryAfterSeconds?: number } = {},
  ): ClaimResult => {
    trackFunnel({ type: "claim_error", props: { attemptId, reason, variant } });
    return { ok: false, reason, ...extra };
  };

  // IP budget first: a soft guard shared by every visitor behind one address.
  const ipRate = await checkRateLimit({
    action: "claim-ip",
    identity: clientIpFromHeaders(requestHeaders),
    limit: CLAIM_IP_LIMIT,
    windowSeconds: CLAIM_IP_WINDOW_SECONDS,
    blockSeconds: CLAIM_IP_BLOCK_SECONDS,
  });
  if (!ipRate.allowed) {
    return fail("rate_limited", { retryAfterSeconds: ipRate.retryAfterSeconds });
  }

  const phoneError = claimPhoneFieldError(text(formData, "phone"));
  if (phoneError) {
    return fail("invalid_phone", { fieldErrors: { phone: phoneError } });
  }
  const phone = normalizeAlgerianPhone(text(formData, "phone"));
  if (!phone) {
    return fail("invalid_phone", { fieldErrors: { phone: "format" } });
  }

  const phoneRate = await checkRateLimit({
    action: "claim-phone",
    identity: phone,
    limit: CLAIM_PHONE_LIMIT,
    windowSeconds: CLAIM_PHONE_WINDOW_SECONDS,
    blockSeconds: CLAIM_PHONE_BLOCK_SECONDS,
  });
  if (!phoneRate.allowed) {
    return fail("rate_limited", { retryAfterSeconds: phoneRate.retryAfterSeconds });
  }

  const parsed = claimSchema.safeParse({
    phone,
    name: text(formData, "name"),
    consent: formData.get("consent") === "on" ? true : undefined,
    source,
  });
  if (!parsed.success) return fail("invalid_claim");

  const name = normalizeClaimName(parsed.data.name);
  const consent = parsed.data.consent === true;
  const settings = await getSettingsRow();
  if (!settings) return fail("claim_failed");

  const shop = {
    shopNameAr: settings.shopNameAr,
    shopNameFr: settings.shopNameFr,
    giftNameAr: settings.giftNameAr,
    giftNameFr: settings.giftNameFr,
  };

  const now = new Date();
  const consentPatch = consent ? whatsappConsentPatch(true, now, "claim") : {};

  const createVoucher = async (
    tx: Parameters<Parameters<ReturnType<typeof getWriteDb>["transaction"]>[0]>[0],
    customerId: string,
    customerName: string,
  ) => {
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
    // Plans are always written in the same transaction: a claimed pass can
    // never exist without its T−12 h / T−6 h plans.
    await insertVoucherReminderPlans(tx, {
      customerId,
      voucherId: voucher.id,
      customerName,
      expiresAt: voucher.expiresAt,
      shop,
      leadHours: settings.reminderLeadHours,
      finalHours: settings.finalNudgeHours,
      now,
    });
    return voucher;
  };

  let result: CreatedClaim;
  try {
    result = await getWriteDb().transaction(async (tx): Promise<CreatedClaim> => {
      // One claim per phone at a time: the lock is what makes a double submit
      // and two devices idempotent (the second one sees the voucher the first
      // committed and opens it instead of minting a second gift).
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${phone}::text))`);

      const existingRows = await tx
        .select()
        .from(customers)
        .where(eq(customers.phone, phone))
        .limit(1);
      const existing = existingRows[0];

      const voucherRows = existing
        ? await tx
            .select({
              issuedAt: vouchers.issuedAt,
              expiresAt: vouchers.expiresAt,
              usedAt: vouchers.usedAt,
            })
            .from(vouchers)
            .where(and(eq(vouchers.customerId, existing.id), eq(vouchers.kind, "visitor")))
            .orderBy(desc(vouchers.issuedAt))
            .limit(6)
        : [];

      const outcome = resolveClaimOutcome({
        now,
        voucherHours: settings.voucherHours,
        customer: existing
          ? { deletedAt: existing.deletedAt, vouchers: voucherRows }
          : null,
      });

      if (outcome.kind === "create") {
        const publicToken = createCardToken();
        const insertedRows = await tx
          .insert(customers)
          .values({
            publicToken,
            name,
            phone,
            locale,
            referralCode: createReferralCode(),
            stage: "visitor",
            ...consentPatch,
            ...(consent ? { consentVersion: 1 } : {}),
          })
          .returning({ id: customers.id, publicToken: customers.publicToken });
        const inserted = insertedRows[0];
        if (!inserted) throw new Error("customer_not_created");
        const voucher = await createVoucher(
          tx,
          inserted.id,
          displayCustomerName(name, locale),
        );
        await tx.insert(events).values({
          type: "claim",
          customerId: inserted.id,
          meta: { v: 1, locale, source, attemptId, variant, reissued: false },
        });
        return {
          kind: "created",
          customerId: inserted.id,
          token: inserted.publicToken,
          reissued: false,
          voucherId: voucher.id,
          isTest: false,
        };
      }

      // Every branch below has an existing customer row.
      if (!existing) throw new Error("customer_missing");
      const resolvedName = name ?? existing.name;
      const consentUpdate = consent
        ? { ...consentPatch, consentVersion: nextConsentVersion(existing.consentVersion) }
        : {};

      if (outcome.kind === "gift_used") {
        // The gift was already redeemed: never a second one. Nothing is
        // written here, not even consent — a blocked claim leaves no trace.
        return {
          kind: "gift_used",
          customerId: existing.id,
          isTest: existing.isTest,
        };
      }

      if (outcome.kind === "open") {
        if (consent) {
          await tx
            .update(customers)
            .set({ ...consentUpdate, updatedAt: now })
            .where(eq(customers.id, existing.id));
        }
        const windowUntil =
          outcome.voucher === "window"
            ? (() => {
                const latest = voucherRows[0];
                if (!latest) return null;
                const issuedMs = new Date(latest.issuedAt).getTime();
                return new Date(issuedMs + settings.voucherHours * 60 * 60 * 1000);
              })()
            : null;
        return {
          kind: "opened",
          customerId: existing.id,
          token: existing.publicToken,
          isTest: existing.isTest,
          windowUntil: windowUntil && windowUntil.getTime() > now.getTime() ? windowUntil : null,
        };
      }

      if (outcome.kind === "reactivate") {
        const publicToken = createCardToken();
        await tx
          .update(customers)
          .set({
            publicToken,
            // The card token is new, the name is only written when the claim
            // supplied one (an anonymous claim never erases the stored name).
            ...(name ? { name } : {}),
            locale,
            deletedAt: null,
            ...consentUpdate,
            updatedAt: now,
          })
          .where(eq(customers.id, existing.id));
        const voucher = await createVoucher(
          tx,
          existing.id,
          displayCustomerName(resolvedName, locale),
        );
        await tx.insert(events).values({
          type: "claim",
          customerId: existing.id,
          meta: { v: 1, locale, source, attemptId, variant, reissued: true, reason: "reactivated" },
        });
        return {
          kind: "reissued",
          reason: "reactivated",
          customerId: existing.id,
          token: publicToken,
          reissued: true,
          voucherId: voucher.id,
          isTest: existing.isTest,
        };
      }

      // outcome.kind === "reissue": expired, unused, outside the one-gift window.
      await tx
        .update(customers)
        .set({
          ...(name ? { name } : {}),
          locale,
          ...consentUpdate,
          updatedAt: now,
        })
        .where(eq(customers.id, existing.id));
      const voucher = await createVoucher(
        tx,
        existing.id,
        displayCustomerName(resolvedName, locale),
      );
      await tx.insert(events).values({
        type: "claim",
        customerId: existing.id,
        meta: { v: 1, locale, source, attemptId, variant, reissued: true, reason: "expired" },
      });
      return {
        kind: "reissued",
        reason: "expired",
        customerId: existing.id,
        token: existing.publicToken,
        reissued: true,
        voucherId: voucher.id,
        isTest: existing.isTest,
      };
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    // Last-resort idempotency for a racing insert that still hits the unique
    // phone index (the advisory lock should prevent it): answer with the card
    // that already exists instead of failing the claim.
    if (message.includes("duplicate key") || message.includes("unique")) {
      const rows = await getReadDb()
        .select({ publicToken: customers.publicToken })
        .from(customers)
        .where(eq(customers.phone, phone))
        .limit(1);
      const existing = rows[0];
      if (existing) {
        await createCustomerSession(existing.publicToken, existing.publicToken);
        trackFunnel({
          type: "claim_success",
          props: {
            attemptId,
            locale,
            source,
            variant,
            reissued: false,
            reason: "duplicate",
            durationMs,
          },
        });
        return { ok: true, token: existing.publicToken, reissued: false };
      }
    }
    console.error("claim failed", error);
    return fail("claim_failed");
  }

  if (result.kind === "gift_used") {
    trackFunnel({
      type: "claim_blocked",
      customerId: result.customerId,
      isTest: result.isTest,
      props: { attemptId, reason: "used", variant },
    });
    return { ok: false, reason: "gift_used" };
  }

  if (result.kind === "opened" && result.windowUntil) {
    // Inside the one-gift window but with no usable card: no new voucher and no
    // /card redirect (that would loop on the expired CTA). Answer with the same
    // retry countdown the rate limiter uses.
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((result.windowUntil.getTime() - now.getTime()) / 1000),
    );
    trackFunnel({
      type: "claim_error",
      customerId: result.customerId,
      isTest: result.isTest,
      props: { attemptId, reason: "window", variant },
    });
    return { ok: false, reason: "rate_limited", retryAfterSeconds };
  }

  await createCustomerSession(result.customerId, result.token);

  if (result.kind === "opened") {
    // An active voucher already exists (second device / double submit): open
    // the same card, never overwrite the stored name or mint a voucher.
    trackFunnel({
      type: "claim_success",
      customerId: result.customerId,
      isTest: result.isTest,
      props: {
        attemptId,
        locale,
        source,
        variant,
        customerId: result.customerId,
        reissued: false,
        reason: "active",
        durationMs,
      },
    });
    return { ok: true, token: result.token, reissued: false };
  }

  trackFunnel({
    type: "claim_success",
    customerId: result.customerId,
    isTest: result.isTest,
    props: {
      attemptId,
      locale,
      source,
      variant,
      customerId: result.customerId,
      voucherId: result.voucherId,
      reissued: result.reissued,
      reason: result.kind === "reissued" ? result.reason : undefined,
      durationMs,
    },
  });

  return { ok: true, token: result.token, reissued: result.reissued };
}

/**
 * No-JS/direct POST fallback. The island calls `claimAction` itself and
 * navigates on success; this wrapper exists only for the plain `<form>` path:
 * it redirects to the pass on success and back to the claim with an error
 * banner otherwise (values are lost there, which D1 §5 documents and accepts).
 */
export async function claimFormAction(formData: FormData): Promise<void> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const result = await claimAction(formData);
  if (result.ok) {
    redirect(`/${locale}/card/${result.token}?welcome=1`);
  }
  const params = new URLSearchParams({ error: result.reason });
  const phoneError = result.fieldErrors?.phone;
  if (phoneError) params.set("phone", phoneError);
  if (result.retryAfterSeconds) params.set("retry", String(result.retryAfterSeconds));
  const source = text(formData, "source");
  if (source) params.set("src", source);
  redirect(`/${locale}/claim?${params.toString()}`);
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
    .select({
      id: customers.id,
      publicToken: customers.publicToken,
      deletedAt: customers.deletedAt,
    })
    .from(customers)
    .where(and(eq(customers.phone, phone), isNull(customers.deletedAt)))
    .limit(1);
  const customer = rows[0];
  if (!customer) return { error: "card_not_found" };

  await createCustomerSession(customer.publicToken, customer.publicToken);
  trackFunnel({
    type: "recover",
    customerId: customer.id,
    props: { locale, found: true },
  });
  redirect(`/${locale}/card/${customer.publicToken}`);
}

export async function logoutCustomerAction(formData: FormData): Promise<void> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  await clearCustomerSession();
  redirect(`/${locale}/claim`);
}

"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { buildWhatsappMessage } from "@/components/owner/messages";
import { auditValues } from "@/lib/auth/audit";
import { requireStaff, type ShopContext } from "@/lib/auth/guard";
import { clearShopSessionCookie } from "@/lib/auth/session";
import { getWriteDb } from "@/lib/db/write";
import { auditLog, customers, events, vouchers } from "@/lib/db/schema";
import { createCardToken, createReferralCode, createVoucherCode } from "@/lib/domain/codes";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { addHours } from "@/lib/domain/time";
import { cardUrl } from "@/lib/domain/urls";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getShopCopy } from "@/lib/i18n/v2";
import { getOnboardingProgress } from "@/lib/onboarding/progress";
import {
  ONBOARDING_AUDIT_ACTIONS,
  ONBOARDING_EVENT,
  type OnboardingStepId,
} from "@/lib/onboarding/state";

/**
 * Owner onboarding Server Actions (D2 §8 / D5 §8).
 *
 * Rules this module owns:
 * - every action re-checks the role server-side (`requireStaff`);
 * - every write carries `audit_log.actor_staff_id`, and the step markers are
 *   written once (no growing history on repeated taps);
 * - the demo pass is one `customers.is_test` row with a voucher and **no
 *   reminder plans**, so it can never enter a live queue, metric or campaign;
 * - cleanup only ever soft-deletes `is_test` rows — a real customer cannot be
 *   reached by this surface even if a crafted request is sent;
 * - step 6 clears the shop cookie exactly like «قفل للعميل» and returns the
 *   owner to the onboarding surface after the PIN unlock; progress only counts
 *   the step when a later login exists.
 *
 * Progress itself is never stored in a counter: `lib/onboarding/progress.ts`
 * derives it from these rows (no schema change, no local-only state).
 */

/** Deterministic reserved phone for the seeded demo pass (never a real client). */
const DEMO_PHONE = "+213600000001";

const demoLocaleSchema = z.object({ locale: z.enum(["ar", "fr"]).optional() }).optional();

function localeFromInput(input: unknown): Locale {
  const parsed = demoLocaleSchema.safeParse(input ?? undefined);
  const value = parsed.success ? parsed.data?.locale : undefined;
  return value !== undefined && isLocale(value) ? value : defaultLocale;
}

function parseLocale(value: string | null): Locale {
  return value !== null && isLocale(value) ? value : defaultLocale;
}

export type DemoPassResult =
  | {
      ok: true;
      customerId: string;
      publicToken: string;
      cardHref: string;
      name: string;
      expiresAt: string | null;
    }
  | {
      ok: false;
      error: "demo_unavailable" | "failed";
    };

type DemoPassRecord = {
  customerId: string;
  publicToken: string;
  name: string;
  expiresAt: Date | null;
};

type EnsureDemoResult =
  { ok: true; demo: DemoPassRecord } | { ok: false; error: "demo_unavailable" | "failed" };

/**
 * Creates (or revives) the single seeded `is_test` demo pass.
 *
 * Idempotent by design: repeated taps reuse the same customer row, so People,
 * export and metrics stay test-free without accumulating demo rows. A fresh
 * voucher is issued only when the current one is used or expired. No reminder
 * plans are inserted — this loop is manually driven by the owner.
 */
async function ensureDemoPass(context: ShopContext, locale: Locale): Promise<EnsureDemoResult> {
  const copy = getShopCopy(locale);
  const settings = context.settings;
  const db = getWriteDb();

  try {
    return await db.transaction(async (tx): Promise<EnsureDemoResult> => {
      const now = new Date();
      const existingRows = await tx
        .select({
          id: customers.id,
          publicToken: customers.publicToken,
          name: customers.name,
          deletedAt: customers.deletedAt,
        })
        .from(customers)
        .where(eq(customers.isTest, true))
        .orderBy(desc(customers.createdAt))
        .limit(1);
      const existing = existingRows[0] ?? null;

      let customer = existing
        ? {
            customerId: existing.id,
            publicToken: existing.publicToken,
            name: existing.name ?? copy.onboarding.testBadge,
          }
        : null;

      if (customer) {
        if (existing?.deletedAt) {
          await tx
            .update(customers)
            .set({ deletedAt: null, updatedAt: now })
            .where(eq(customers.id, customer.customerId));
        }
      } else {
        // The reserved demo phone must never shadow a real client row.
        const phoneOwner = await tx
          .select({ id: customers.id })
          .from(customers)
          .where(eq(customers.phone, DEMO_PHONE))
          .limit(1);
        if (phoneOwner[0]) {
          console.error("onboarding_demo_phone_taken");
          return { ok: false, error: "demo_unavailable" };
        }

        const insertedRows = await tx
          .insert(customers)
          .values({
            publicToken: createCardToken(),
            name: copy.onboarding.testBadge,
            phone: DEMO_PHONE,
            locale,
            referralCode: createReferralCode(),
            stage: "visitor",
            isTest: true,
            // A demo card never claims a consent it does not have.
            whatsappOptIn: false,
            consentVersion: 0,
          })
          .returning({
            id: customers.id,
            publicToken: customers.publicToken,
            name: customers.name,
          });
        const inserted = insertedRows[0];
        if (!inserted) {
          console.error("onboarding_demo_not_created");
          return { ok: false, error: "failed" };
        }
        customer = {
          customerId: inserted.id,
          publicToken: inserted.publicToken,
          name: inserted.name ?? copy.onboarding.testBadge,
        };
      }

      const voucherRows = await tx
        .select({
          expiresAt: vouchers.expiresAt,
          usedAt: vouchers.usedAt,
        })
        .from(vouchers)
        .where(eq(vouchers.customerId, customer.customerId))
        .orderBy(desc(vouchers.issuedAt))
        .limit(1);
      const latestVoucher = voucherRows[0] ?? null;

      let expiresAt = latestVoucher?.expiresAt ?? null;
      if (
        !latestVoucher ||
        latestVoucher.usedAt ||
        !expiresAt ||
        expiresAt.getTime() <= now.getTime()
      ) {
        const insertedVoucher = await tx
          .insert(vouchers)
          .values({
            code: createVoucherCode(),
            customerId: customer.customerId,
            kind: "visitor",
            titleAr: settings.offerTitleAr,
            titleFr: settings.offerTitleFr,
            descriptionAr: `${settings.giftNameAr} — ${settings.offerTermsAr}`,
            descriptionFr: `${settings.giftNameFr} — ${settings.offerTermsFr}`,
            issuedAt: now,
            expiresAt: addHours(now, settings.voucherHours),
          })
          .returning({ expiresAt: vouchers.expiresAt });
        expiresAt = insertedVoucher[0]?.expiresAt ?? null;
      }

      // Keep the step marker single: the audit row is the durable proof, and it
      // survives the later soft-delete of the demo customer.
      const markerRows = await tx
        .select({ id: auditLog.id })
        .from(auditLog)
        .where(eq(auditLog.action, ONBOARDING_AUDIT_ACTIONS.demoCreated))
        .limit(1);
      if (!markerRows[0]) {
        await tx.insert(auditLog).values(
          auditValues({
            action: ONBOARDING_AUDIT_ACTIONS.demoCreated,
            entity: "customer",
            entityId: customer.customerId,
            actorStaffId: context.staff.id,
            meta: { surface: "onboarding", locale, isTest: true },
          }),
        );
        await tx.insert(events).values({
          type: ONBOARDING_EVENT,
          meta: {
            v: 1,
            step: 2 satisfies OnboardingStepId,
            staffId: context.staff.id,
            role: context.staff.role,
          },
        });
      }

      return {
        ok: true,
        demo: {
          customerId: customer.customerId,
          publicToken: customer.publicToken,
          name: customer.name,
          expiresAt,
        },
      };
    });
  } catch (error) {
    console.error("onboarding_demo_failed", error);
    return { ok: false, error: "failed" };
  }
}

/**
 * Step 2 — create the seeded demo pass and hand the customer-app card URL back
 * to the client island, which opens it in a new tab (no cross-app `<Link>`; the
 * URL is emitted server-side by `cardUrl()` per D5 §3).
 */
export async function createDemoPassAction(input: unknown): Promise<DemoPassResult> {
  const locale = localeFromInput(input);
  const context = await requireStaff("owner");

  const result = await ensureDemoPass(context, locale);
  if (!result.ok) return result;

  refresh();
  return {
    ok: true,
    customerId: result.demo.customerId,
    publicToken: result.demo.publicToken,
    cardHref: cardUrl(locale, result.demo.publicToken),
    name: result.demo.name,
    expiresAt: result.demo.expiresAt ? result.demo.expiresAt.toISOString() : null,
  };
}

/**
 * Step 3 — ensure the demo pass exists, then open the scanner on it so the owner
 * records a real outcome. The server action redirects inside `/shop` only.
 */
export async function openDemoScanAction(formData: FormData): Promise<void> {
  const locale = parseLocale(
    typeof formData.get("locale") === "string" ? (formData.get("locale") as string) : null,
  );
  const context = await requireStaff("owner");
  const result = await ensureDemoPass(context, locale);
  if (!result.ok) redirect("/shop/onboarding?error=demo");

  redirect(`/shop/scan?token=${encodeURIComponent(result.demo.publicToken)}`);
}

/**
 * Step 1 — the owner opened the printable poster from onboarding. The poster is
 * a print route, not a form; the marker records the owner reached it once so the
 * checklist advances (the OS print dialog cannot be observed from the web).
 */
export async function printPosterAction(): Promise<void> {
  const context = await requireStaff("owner");
  const db = getWriteDb();

  try {
    await db.transaction(async (tx) => {
      const markerRows = await tx
        .select({ id: auditLog.id })
        .from(auditLog)
        .where(eq(auditLog.action, ONBOARDING_AUDIT_ACTIONS.posterPrinted))
        .limit(1);
      if (markerRows[0]) return;
      await tx.insert(auditLog).values(
        auditValues({
          action: ONBOARDING_AUDIT_ACTIONS.posterPrinted,
          entity: "settings",
          entityId: String(context.settings.id),
          actorStaffId: context.staff.id,
          meta: { surface: "onboarding", format: "a4" },
        }),
      );
      await tx.insert(events).values({
        type: ONBOARDING_EVENT,
        meta: {
          v: 1,
          step: 1 satisfies OnboardingStepId,
          staffId: context.staff.id,
          role: context.staff.role,
        },
      });
    });
  } catch (error) {
    // A failed marker write must not block the print route.
    console.error("onboarding_poster_marker_failed", error);
  }

  redirect("/shop/poster");
}

export type WhatsappTestStart =
  | {
      ok: true;
      href: string;
      customerId: string;
      name: string;
      message: string;
    }
  | { ok: false; error: "demo_unavailable" | "failed" };

/**
 * Step 4a — build the manual WhatsApp handoff for the demo customer and open it
 * against the shop's own number («your own phone», D5 §8). Opening WhatsApp
 * writes nothing; only «إيه» in step 4b records the test.
 */
export async function startWhatsappTestAction(input: unknown): Promise<WhatsappTestStart> {
  const locale = localeFromInput(input);
  const context = await requireStaff("owner");

  const result = await ensureDemoPass(context, locale);
  if (!result.ok) return result;

  const settings = context.settings;
  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;
  const message = buildWhatsappMessage({
    locale,
    variant: "followUp",
    name: result.demo.name,
    shopName,
    expiresAt: result.demo.expiresAt ? result.demo.expiresAt.toISOString() : null,
    now: new Date(),
  });
  const href = whatsappHref(settings.whatsappE164, message);

  refresh();
  return {
    ok: true,
    href,
    customerId: result.demo.customerId,
    name: result.demo.name,
    message,
  };
}

export type WhatsappTestConfirm =
  { ok: true; duplicate: boolean } | { ok: false; error: "demo_unavailable" | "failed" };

/**
 * Step 4b — the owner confirmed the WhatsApp handoff. Writes the step marker
 * once; never claims a provider delivery (manual mode, ADR 0009).
 */
export async function confirmWhatsappTestAction(input: unknown): Promise<WhatsappTestConfirm> {
  const locale = localeFromInput(input);
  const context = await requireStaff("owner");
  const db = getWriteDb();

  try {
    return await db.transaction(async (tx): Promise<WhatsappTestConfirm> => {
      const demoRows = await tx
        .select({ id: customers.id })
        .from(customers)
        .where(and(eq(customers.isTest, true), isNull(customers.deletedAt)))
        .orderBy(desc(customers.createdAt))
        .limit(1);
      const demo = demoRows[0];
      if (!demo) return { ok: false, error: "demo_unavailable" };

      const markerRows = await tx
        .select({ id: auditLog.id })
        .from(auditLog)
        .where(eq(auditLog.action, ONBOARDING_AUDIT_ACTIONS.whatsappTested))
        .limit(1);
      if (markerRows[0]) return { ok: true, duplicate: true };

      await tx.insert(auditLog).values(
        auditValues({
          action: ONBOARDING_AUDIT_ACTIONS.whatsappTested,
          entity: "customer",
          entityId: demo.id,
          actorStaffId: context.staff.id,
          meta: { surface: "onboarding", channel: "whatsapp_manual", locale },
        }),
      );
      await tx.insert(events).values({
        type: ONBOARDING_EVENT,
        meta: {
          v: 1,
          step: 4 satisfies OnboardingStepId,
          staffId: context.staff.id,
          role: context.staff.role,
        },
      });
      return { ok: true, duplicate: false };
    });
  } catch (error) {
    console.error("onboarding_whatsapp_marker_failed", error);
    return { ok: false, error: "failed" };
  }
}

/**
 * Step 6 — «قفل للعميل» from onboarding. Mirrors `lockAdminAction` (same cookie
 * clear, same PIN wall) and asks the login screen to come back here, so the next
 * successful PIN entry is the real unlock proof used by the progress model.
 */
export async function lockForOnboardingAction(): Promise<void> {
  const context = await requireStaff("owner");

  try {
    const db = getWriteDb();
    await db.insert(auditLog).values(
      auditValues({
        action: ONBOARDING_AUDIT_ACTIONS.locked,
        entity: "staff",
        entityId: context.staff.id,
        actorStaffId: context.staff.id,
        meta: { surface: "onboarding", reason: "manual" },
      }),
    );
  } catch (error) {
    // Locking must still work when the audit write fails.
    console.error("onboarding_lock_marker_failed", error);
  }

  await clearShopSessionCookie();
  const next = encodeURIComponent("/shop/onboarding?locked=1");
  redirect(`/shop/login?locked=1&next=${next}`);
}

export type TestCleanupResult = { ok: true; count: number } | { ok: false; error: "failed" };

/**
 * Safe test-row cleanup (D5 §15): soft-deletes the `is_test` customer rows and
 * nothing else. Owner/manager only, audited, and deliberately narrow — a real
 * customer id is never accepted from the client.
 */
export async function cleanupTestRowsAction(): Promise<TestCleanupResult> {
  const context = await requireStaff("manager");
  const db = getWriteDb();
  const now = new Date();

  try {
    const result = await db.transaction(async (tx): Promise<TestCleanupResult> => {
      const cleaned = await tx
        .update(customers)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(eq(customers.isTest, true), isNull(customers.deletedAt)))
        .returning({ id: customers.id });

      if (cleaned.length > 0) {
        await tx.insert(auditLog).values(
          auditValues({
            action: ONBOARDING_AUDIT_ACTIONS.testCleaned,
            entity: "customer",
            entityId: null,
            actorStaffId: context.staff.id,
            meta: { surface: "onboarding", count: cleaned.length, isTest: true },
          }),
        );
      }

      return { ok: true, count: cleaned.length };
    });
    if (result.ok && result.count > 0) refresh();
    return result;
  } catch (error) {
    console.error("onboarding_test_cleanup_failed", error);
    return { ok: false, error: "failed" };
  }
}

export type OnboardingCompleteResult =
  { ok: true; duplicate: boolean } | { ok: false; error: "incomplete" | "failed" };

/**
 * Writes the one completion timestamp once all six steps are proven. The page
 * calls this from a small island after it renders `6/6` (D2 §8: «completion
 * timestamp stored once» without a new column).
 */
export async function markOnboardingCompleteAction(): Promise<OnboardingCompleteResult> {
  const context = await requireStaff("owner");

  try {
    const view = await getOnboardingProgress(context.staff.id);
    if (!view.progress.complete) return { ok: false, error: "incomplete" };

    const db = getWriteDb();
    return await db.transaction(async (tx): Promise<OnboardingCompleteResult> => {
      const markerRows = await tx
        .select({ id: auditLog.id })
        .from(auditLog)
        .where(eq(auditLog.action, ONBOARDING_AUDIT_ACTIONS.completed))
        .limit(1);
      if (markerRows[0]) return { ok: true, duplicate: true };

      await tx.insert(auditLog).values(
        auditValues({
          action: ONBOARDING_AUDIT_ACTIONS.completed,
          entity: "settings",
          entityId: String(context.settings.id),
          actorStaffId: context.staff.id,
          meta: { surface: "onboarding", steps: 6, staffId: context.staff.id },
        }),
      );
      await tx.insert(events).values({
        type: ONBOARDING_EVENT,
        meta: {
          v: 1,
          step: 6 satisfies OnboardingStepId,
          staffId: context.staff.id,
          role: context.staff.role,
          complete: true,
        },
      });
      return { ok: true, duplicate: false };
    });
  } catch (error) {
    console.error("onboarding_complete_marker_failed", error);
    return { ok: false, error: "failed" };
  }
}

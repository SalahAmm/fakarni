"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";

import { isForbiddenError, requireStaff } from "@/lib/auth/guard";
import type { StaffRole } from "@/lib/auth/roles";
import { readAdminSession } from "@/lib/auth/session";
import { getWriteDb } from "@/lib/db/write";
import { auditLog, outcomes, promises } from "@/lib/db/schema";
import { getSettingsRow } from "@/lib/db/queries/public";
import {
  getActivePromiseForVoucher,
  getPromiseContextByToken,
  getPromiseMetrics as readPromiseMetrics,
  getPromisesForDay as readPromisesForDay,
  type PromiseCardState,
  type PromiseDayRow,
  type PromiseMetrics,
} from "@/lib/db/queries/promises";
import { isWellFormedCardToken } from "@/lib/domain/codes";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import {
  canRecordPromiseNoShow,
  computePromiseOptions,
  findPromiseOption,
  isPromiseCancellable,
  isPromiseFeatureEnabled,
  PROMISE_OPTION_KINDS,
  type PromiseStatus,
} from "@/lib/domain/promises";
import { cancelPromiseReminderPlan, insertPromiseReminderPlan } from "@/lib/notifications/plans";
import { checkRateLimit, clientIpFromHeaders } from "@/lib/security/rate-limit";

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const createPromiseSchema = z.object({
  locale: z.enum(["ar", "fr"]),
  token: z.string().regex(/^[A-Z0-9]{16}$/),
  option: z.enum(PROMISE_OPTION_KINDS),
  note: z.string().trim().max(200).optional().default(""),
});

const promiseIdSchema = z.object({
  locale: z.enum(["ar", "fr"]),
  promiseId: z.string().uuid(),
});

const markPromiseOutcomeSchema = promiseIdSchema.extend({
  outcome: z.enum(["arrived", "no_show"]),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function cardRedirect(locale: Locale, token: string, result: string): never {
  redirect(`/${locale}/card/${encodeURIComponent(token)}?promise=${encodeURIComponent(result)}`);
}

type ActionAuth = { ok: true; staffId: string } | { ok: false; error: "forbidden" };

/**
 * Server-Action variant of `requireStaff`: an insufficient role is a typed 403
 * refusal so the promise card stays read-only and the mutation never runs.
 */
async function requireActor(role: StaffRole): Promise<ActionAuth> {
  try {
    const context = await requireStaff(role);
    return { ok: true, staffId: context.staff.id };
  } catch (error) {
    if (isForbiddenError(error)) return { ok: false, error: "forbidden" };
    throw error;
  }
}

/**
 * Server-rendered promise options for one card.
 *
 * Read-only and token-scoped: the same card link that opens the pass may read
 * its options. Every value is computed server-side in Africa/Algiers; the
 * browser never decides a slot.
 */
export async function getPromiseOptions(cardToken: string): Promise<PromiseCardState> {
  const settings = await getSettingsRow();
  const context = isWellFormedCardToken(cardToken)
    ? await getPromiseContextByToken(cardToken)
    : null;
  const now = new Date();

  if (!settings) {
    return {
      enabled: false,
      reason: "unconfigured",
      options: [],
      activePromise: null,
      customer: context?.customer ?? null,
      voucher: context?.voucher ?? null,
    };
  }

  const enabled = isPromiseFeatureEnabled(settings);
  const options =
    enabled && context?.voucher ? computePromiseOptions(context.voucher, settings, now) : [];
  const activePromise = context?.voucher
    ? await getActivePromiseForVoucher(context.voucher.voucherId)
    : null;

  return {
    enabled,
    reason: !enabled
      ? "disabled"
      : !context
        ? "card_not_found"
        : !context.voucher
          ? "no_active_voucher"
          : null,
    options,
    activePromise,
    customer: context?.customer ?? null,
    voucher: context?.voucher ?? null,
  };
}

/**
 * Books the customer's promise from the card form.
 *
 * No customer session is required: the card token (already a capability in the
 * link) identifies the customer. The submitted option is recomputed and matched
 * against the server list, one active promise per voucher is enforced by a
 * partial unique index, and the action always redirects back to the card.
 */
export async function createPromiseAction(formData: FormData): Promise<void> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const settings = await getSettingsRow();
  if (!settings) redirect(`/${locale}/setup`);

  const token = text(formData, "token");
  if (!isWellFormedCardToken(token)) {
    redirect(`/${locale}/claim?error=card_not_found`);
  }

  const requestHeaders = await headers();
  const rate = await checkRateLimit({
    action: "promise-create",
    identity: clientIpFromHeaders(requestHeaders),
    limit: 30,
    windowSeconds: 60 * 60,
    blockSeconds: 15 * 60,
  });
  if (!rate.allowed) cardRedirect(locale, token, "rate_limited");

  const parsed = createPromiseSchema.safeParse({
    locale,
    token,
    option: text(formData, "option"),
    note: text(formData, "note"),
  });
  if (!parsed.success) cardRedirect(locale, token, "invalid");

  const data = parsed.data;
  if (!isPromiseFeatureEnabled(settings)) cardRedirect(locale, token, "disabled");

  const context = await getPromiseContextByToken(data.token);
  if (!context) redirect(`/${locale}/claim?error=card_not_found`);
  if (!context.voucher) cardRedirect(locale, token, "no_voucher");
  const voucher = context.voucher;

  const options = computePromiseOptions(voucher, settings, new Date());
  const option = findPromiseOption(options, data.option);
  if (!option) cardRedirect(locale, token, "invalid");

  const session = await readAdminSession();
  const isStaff =
    Boolean(session) &&
    session?.pinVersion === settings.pinVersion &&
    session?.sessionVersion === settings.sessionVersion;
  const source = isStaff ? "staff" : "card";

  const db = getWriteDb();
  let result: "created" | "exists" | "failed" = "failed";
  try {
    result = await db.transaction(async (tx) => {
      const blocking = await tx
        .select({ id: promises.id })
        .from(promises)
        .where(
          and(
            eq(promises.voucherId, voucher.voucherId),
            inArray(promises.status, ["scheduled", "arrived"]),
          ),
        )
        .limit(1);
      if (blocking[0]) return "exists";

      const inserted = await tx
        .insert(promises)
        .values({
          customerId: context.customer.customerId,
          voucherId: voucher.voucherId,
          slotAt: option.slotAt ? new Date(option.slotAt) : null,
          holdUntil: new Date(option.holdUntil),
          status: "scheduled",
          source,
          note: data.note || null,
        })
        .returning({ id: promises.id });
      const promise = inserted[0];
      if (!promise) throw new Error("promise_not_created");

      // The single promise heads-up plan (push at slot − reminderMinutes) is
      // created in the same transaction, so a booked promise always has its
      // reminder or a documented reason why not (no fixed slot).
      if (option.slotAt) {
        await insertPromiseReminderPlan(tx, {
          customerId: context.customer.customerId,
          promiseId: promise.id,
          voucherId: voucher.voucherId,
          customerName: context.customer.name,
          slotAt: option.slotAt,
          shop: {
            shopNameAr: settings.shopNameAr,
            shopNameFr: settings.shopNameFr,
            giftNameAr: settings.giftNameAr,
            giftNameFr: settings.giftNameFr,
          },
          reminderMinutes: settings.promiseReminderMinutes,
          now: new Date(),
        });
      }

      await tx.insert(auditLog).values({
        action: "promise.created",
        entity: "promise",
        entityId: promise.id,
        meta: {
          customerId: context.customer.customerId,
          voucherId: voucher.voucherId,
          option: option.kind,
          slotAt: option.slotAt,
          holdUntil: option.holdUntil,
          source,
          locale,
        },
      });
      return "created";
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23505") {
      result = "exists";
    } else {
      console.error("promise create failed", error);
      result = "failed";
    }
  }

  refresh();
  cardRedirect(locale, token, result);
}

export type PromiseActionResult = { ok: true } | { ok: false; error: "invalid" | "forbidden" };

/**
 * Records the owner's verdict on a promise (arrived / no-show).
 *
 * Counter+ and idempotent: a promise that is no longer `scheduled` is left
 * untouched, so a double tap cannot write a second `outcomes` row or audit
 * entry. `arrived` also records the `returned` outcome, which is what Today's
 * counters and return rate read.
 */
export async function markPromiseOutcomeAction(formData: FormData): Promise<PromiseActionResult> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const auth = await requireActor("counter");
  if (!auth.ok) return auth;

  const parsed = markPromiseOutcomeSchema.safeParse({
    locale,
    promiseId: text(formData, "promiseId"),
    outcome: text(formData, "outcome"),
  });
  if (!parsed.success) return { ok: false, error: "invalid" };

  const { promiseId, outcome } = parsed.data;
  const db = getWriteDb();

  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(promises)
      .where(eq(promises.id, promiseId))
      .for("update")
      .limit(1);
    const promise = rows[0];
    if (!promise) return;
    if (promise.status !== "scheduled") return;
    const promiseRecord = { ...promise, status: promise.status as PromiseStatus };
    if (outcome === "no_show" && !canRecordPromiseNoShow(promiseRecord, new Date())) return;

    const now = new Date();
    await tx
      .update(promises)
      .set({
        status: outcome === "arrived" ? "arrived" : "no_show",
        outcomeAt: now,
      })
      .where(and(eq(promises.id, promiseId), eq(promises.status, "scheduled")));

    // A closed promise never gets its heads-up; cancelling now also cancels the
    // pending owner WhatsApp task in the same transaction.
    await cancelPromiseReminderPlan(
      tx,
      promiseId,
      outcome === "arrived" ? "promise_arrived" : "promise_no_show",
    );

    if (outcome === "arrived") {
      // The customer came back: one append-only outcome event, same vocabulary
      // as every other owner tap (`returned` closes the follow-up line). Skip it
      // when a terminal outcome already exists so Today's outcome counters stay
      // one-per-customer and the undo history is not duplicated.
      const terminal = await tx
        .select({ id: outcomes.id })
        .from(outcomes)
        .where(
          and(
            eq(outcomes.customerId, promise.customerId),
            inArray(outcomes.kind, ["returned", "bought", "lost"]),
            isNull(outcomes.revertedAt),
          ),
        )
        .limit(1);
      if (!terminal[0]) {
        await tx.insert(outcomes).values({
          customerId: promise.customerId,
          kind: "returned",
          note: "promise",
          voucherId: promise.voucherId,
          attribution: "promise",
          // ADR 0010: the arrived outcome is attributed to the staff member who
          // recorded it, never to an anonymous "owner".
          staffId: auth.staffId,
        });
      }
    }

    await tx.insert(auditLog).values({
      action: outcome === "arrived" ? "promise.arrived" : "promise.no_show",
      entity: "promise",
      entityId: promiseId,
      actorStaffId: auth.staffId,
      meta: {
        customerId: promise.customerId,
        voucherId: promise.voucherId,
        slotAt: promise.slotAt ? promise.slotAt.toISOString() : null,
        reminderSent: Boolean(promise.notifiedAt),
        locale,
      },
    });
  });

  refresh();
  return { ok: true };
}

/**
 * Cancels a still-scheduled promise before its slot.
 *
 * Counter+ (`roles.ts` `promises.write` = counter; D2 §1 lists promise writes
 * under every role, and D5 §9 puts "add visitor/promise" on counter). A promise
 * whose appointment already passed cannot be cancelled (it is a no-show). The
 * refusal is the guard's `ForbiddenError`/redirect, never a silent pass.
 */
export async function cancelPromiseAction(formData: FormData): Promise<void> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const auth = await requireStaff("counter");

  const parsed = promiseIdSchema.safeParse({
    locale,
    promiseId: text(formData, "promiseId"),
  });
  if (!parsed.success) return;

  const db = getWriteDb();
  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(promises)
      .where(eq(promises.id, parsed.data.promiseId))
      .for("update")
      .limit(1);
    const promise = rows[0];
    if (!promise) return;
    if (!isPromiseCancellable({ ...promise, status: promise.status as PromiseStatus }, new Date()))
      return;

    await tx
      .update(promises)
      .set({ status: "cancelled", outcomeAt: new Date() })
      .where(and(eq(promises.id, promise.id), eq(promises.status, "scheduled")));

    await cancelPromiseReminderPlan(tx, promise.id, "promise_cancelled");

    await tx.insert(auditLog).values({
      action: "promise.cancelled",
      entity: "promise",
      entityId: promise.id,
      actorStaffId: auth.staff.id,
      meta: {
        customerId: promise.customerId,
        voucherId: promise.voucherId,
        slotAt: promise.slotAt ? promise.slotAt.toISOString() : null,
        locale,
      },
    });
  });

  refresh();
}

/** Counter+ day list for the owner promise page / Today section. */
export async function getPromisesForDay(dayKey?: string): Promise<PromiseDayRow[]> {
  await requireStaff("counter");
  const safeDayKey =
    typeof dayKey === "string" && DAY_KEY_PATTERN.test(dayKey) ? dayKey : undefined;
  return readPromisesForDay(safeDayKey);
}

/** Counter+ promise counters for Today. */
export async function getPromiseMetrics(): Promise<PromiseMetrics> {
  await requireStaff("counter");
  return readPromiseMetrics();
}

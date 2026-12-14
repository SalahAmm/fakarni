import "server-only";

import { randomUUID } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import { getSettingsRow } from "@/lib/db/queries/public";
import type { Settings } from "@/lib/db/schema";
import { cardUrl } from "@/lib/domain/urls";
import { formatExpiry } from "@/lib/i18n/v2";
import {
  clampPushInstant,
  clampShopHoursInstant,
  decideChannel,
  isPushQuietInstant,
  MAX_TOUCHES_PER_VOUCHER,
  nextLocalDayStart,
  nextRetryAt,
  shouldRetryPlan,
  SENDING_LEASE_MINUTES,
  withinDailyCap,
  withinVoucherTouchCap,
  type QuietHours,
  type ReminderChannelGates,
  type ReminderChannelId,
  type ReminderKind,
} from "@/lib/domain/reminders";
import type { Locale } from "@/lib/domain/locales";
import { asDate } from "@/lib/domain/time";
import { isPromiseFeatureEnabled, PROMISE_EXPIRY_GRACE_MINUTES } from "@/lib/domain/promises";
import { getVapidConfig } from "@/lib/env";
import {
  createReminderCopy,
  formatClockFragment,
  hoursVars,
  type ReminderCopy,
  type ReminderRenderVars,
} from "@/lib/notifications/copy";
import {
  getChannels,
  type ChannelSendResult,
  type ReminderChannelRegistry,
} from "@/lib/notifications/channels";
import { isWhatsAppCloudConfigured } from "@/lib/notifications/channels/whatsapp-cloud";
import {
  insertPromiseReminderPlan,
  insertVoucherReminderPlans,
  type PlanShopContext,
} from "@/lib/notifications/plans";

export type ReminderRunStats = Record<string, number>;

export type ReminderRunResult = {
  ok: boolean;
  /** Another worker holds the lease; the route answers 200, not 500. */
  locked?: boolean;
  stats: ReminderRunStats;
  error?: string;
};

export type ReminderEngineDeps = {
  /** Injectable copy adapter; defaults to `lib/i18n/v2`. */
  copy?: ReminderCopy;
  /** Injectable channel registry; defaults to the settings-gated one. */
  channels?: ReminderChannelRegistry;
  /**
   * Set by `runAutomation`, which already holds the `cron_lock` lease for this
   * tick. The engine then skips its own acquire/release, so exactly one worker
   * holds one lease and a nested run can never self-deadlock.
   */
  lockHeld?: boolean;
};

const LOCK_MINUTES = 4;
const MATERIALIZE_LIMIT = 100;
const DISPATCH_BATCH = 40;
const PLAN_DUE_GRACE_MS = 0;
const MINUTE_MS = 60_000;

// ── Cron lock and run bookkeeping ───────────────────────────────────────────

/**
 * Takes the single-row cron lease, recording the owner UUID.
 *
 * The lease expires by itself after four minutes, so a crashed worker cannot
 * wedge the engine; a live worker releases it only for its own owner UUID.
 */
export async function acquireCronLock(owner: string): Promise<boolean> {
  const result = await getWriteDb().execute(sql`
    INSERT INTO cron_lock (id, owner, locked_until, updated_at)
    VALUES (1, ${owner}::uuid, now() + make_interval(mins => ${LOCK_MINUTES}::int), now())
    ON CONFLICT (id) DO UPDATE
      SET owner = ${owner}::uuid,
          locked_until = now() + make_interval(mins => ${LOCK_MINUTES}::int),
          updated_at = now()
      WHERE cron_lock.locked_until < now()
    RETURNING id
  `);
  return result.rows.length > 0;
}

/** Releases the lease only when this worker still owns it. */
export async function releaseCronLock(owner: string): Promise<void> {
  await getWriteDb().execute(sql`
    UPDATE cron_lock
    SET locked_until = now(), owner = NULL, updated_at = now()
    WHERE id = 1 AND owner = ${owner}::uuid
  `);
}

async function createCronRun(): Promise<string | null> {
  const result = await getWriteDb().execute(sql`
    INSERT INTO cron_runs (status, stats) VALUES ('running', '{}'::jsonb) RETURNING id
  `);
  return (result.rows[0] as { id?: string } | undefined)?.id ?? null;
}

async function finishCronRun(
  id: string | null,
  stats: ReminderRunStats,
  error?: string,
): Promise<void> {
  if (!id) return;
  await getWriteDb().execute(sql`
    UPDATE cron_runs
    SET finished_at = now(),
        status = ${error ? "failed" : "ok"},
        stats = ${JSON.stringify(stats)}::jsonb,
        error = ${error ?? null}
    WHERE id = ${id}::uuid
  `);
}

// ── Claimed-plan context ────────────────────────────────────────────────────

type ClaimedPlan = {
  planId: string;
  customerId: string;
  voucherId: string | null;
  promiseId: string | null;
  kind: ReminderKind;
  subjectKey: string;
  dueAt: Date;
  expiresAt: Date;
  attempts: number;
  vars: Record<string, string> | null;
  name: string;
  phone: string;
  publicToken: string;
  locale: Locale;
  pushOptIn: boolean;
  whatsappOptIn: boolean;
  whatsappOptInAt: Date | null;
  whatsappOptOutAt: Date | null;
  consentAt: Date | null;
  consentVersion: number;
  hasPushSubscription: boolean;
  voucherExpiresAt: Date | null;
  promiseSlotAt: Date | null;
  touchCount: number;
};

function isoOrNull(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  return asDate(value as string);
}

function stringOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

/**
 * Claims due plans atomically and returns their full dispatch context.
 *
 * The inner `SELECT … FOR UPDATE SKIP LOCKED` makes two overlapping cron runs
 * take different rows; the surrounding `UPDATE` moves them to `due` so a crash
 * before dispatch re-claims them on the next tick.
 */
async function claimDuePlans(maxAttempts: number, limit = DISPATCH_BATCH): Promise<ClaimedPlan[]> {
  const db = getWriteDb();
  return db.transaction(async (tx) => {
    const claimed = await tx.execute(sql`
      WITH due AS (
        SELECT id
        FROM reminder_plans
        WHERE status IN ('scheduled', 'due', 'failed')
          AND due_at <= now()
          AND (next_attempt_at IS NULL OR next_attempt_at <= now())
          AND expires_at > now()
          AND (status <> 'failed' OR (next_attempt_at IS NOT NULL AND attempts < ${maxAttempts}::int))
        ORDER BY due_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${limit}::int
      )
      UPDATE reminder_plans p
      SET status = 'due',
          next_attempt_at = now() + make_interval(mins => 5),
          updated_at = now()
      FROM due
      WHERE p.id = due.id
      RETURNING p.id
    `);
    const ids = (claimed.rows as Array<{ id: string }>).map((row) => row.id);
    if (ids.length === 0) return [];
    const placeholders = sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`, `,
    );
    const context = await tx.execute(sql`
      SELECT
        p.id AS plan_id, p.customer_id, p.voucher_id, p.promise_id, p.kind,
        p.subject_key, p.due_at, p.expires_at, p.attempts, p.vars,
        c.name, c.phone, c.public_token, c.locale,
        c.push_opt_in, c.whatsapp_opt_in, c.whatsapp_opt_in_at,
        c.whatsapp_opt_out_at, c.consent_at, c.consent_version,
        EXISTS (
          SELECT 1 FROM push_subscriptions ps WHERE ps.customer_id = c.id
        ) AS has_push_subscription,
        v.expires_at AS voucher_expires_at,
        pr.slot_at AS promise_slot_at,
        (
          SELECT count(*)::int
          FROM reminder_deliveries d
          JOIN reminder_plans dp ON dp.id = d.plan_id
          WHERE dp.voucher_id = p.voucher_id
            AND d.status IN ('sent', 'queued', 'delivered')
        ) AS touch_count
      FROM reminder_plans p
      JOIN customers c ON c.id = p.customer_id
      LEFT JOIN vouchers v ON v.id = p.voucher_id
      LEFT JOIN promises pr ON pr.id = p.promise_id
      WHERE p.id IN (${placeholders})
      ORDER BY p.due_at ASC
    `);
    return (context.rows as Array<Record<string, unknown>>).map((row) => ({
      planId: String(row.plan_id),
      customerId: String(row.customer_id),
      voucherId: stringOrNull(row.voucher_id),
      promiseId: stringOrNull(row.promise_id),
      kind: String(row.kind) as ReminderKind,
      subjectKey: String(row.subject_key),
      dueAt: asDate(row.due_at as string),
      expiresAt: asDate(row.expires_at as string),
      attempts: Number(row.attempts ?? 0),
      vars: (row.vars as Record<string, string> | null) ?? null,
      name: String(row.name),
      phone: String(row.phone),
      publicToken: String(row.public_token),
      locale: row.locale === "fr" ? "fr" : "ar",
      pushOptIn: Boolean(row.push_opt_in),
      whatsappOptIn: Boolean(row.whatsapp_opt_in),
      whatsappOptInAt: isoOrNull(row.whatsapp_opt_in_at),
      whatsappOptOutAt: isoOrNull(row.whatsapp_opt_out_at),
      consentAt: isoOrNull(row.consent_at),
      consentVersion: Number(row.consent_version ?? 0),
      hasPushSubscription: Boolean(row.has_push_subscription),
      voucherExpiresAt: isoOrNull(row.voucher_expires_at),
      promiseSlotAt: isoOrNull(row.promise_slot_at),
      touchCount: Number(row.touch_count ?? 0),
    }));
  });
}

// ── Materialize / cancel sweeps ─────────────────────────────────────────────

function shopContext(settings: Settings): PlanShopContext {
  return {
    shopNameAr: settings.shopNameAr,
    shopNameFr: settings.shopNameFr,
    giftNameAr: settings.giftNameAr,
    giftNameFr: settings.giftNameFr,
  };
}

/**
 * Backfills plans for vouchers created before the engine (or whose claim
 * transaction did not write them). Idempotent by `subject_key`.
 */
async function materializeVoucherPlans(settings: Settings, stats: ReminderRunStats): Promise<void> {
  const rows = await getReadDb().execute(sql`
    SELECT v.id AS voucher_id, v.expires_at,
           c.id AS customer_id, c.name
    FROM vouchers v
    JOIN customers c ON c.id = v.customer_id
    WHERE v.used_at IS NULL
      AND v.expires_at > now() + interval '30 minutes'
      AND c.deleted_at IS NULL
      AND c.is_test = false
      AND NOT EXISTS (SELECT 1 FROM reminder_plans p WHERE p.voucher_id = v.id)
    ORDER BY v.expires_at ASC
    LIMIT ${MATERIALIZE_LIMIT}::int
  `);
  const db = getWriteDb();
  const shop = shopContext(settings);
  for (const row of rows.rows as Array<Record<string, unknown>>) {
    const inserted = await insertVoucherReminderPlans(db, {
      customerId: String(row.customer_id),
      voucherId: String(row.voucher_id),
      customerName: String(row.name),
      expiresAt: asDate(row.expires_at as string),
      shop,
      leadHours: settings.reminderLeadHours,
      finalHours: settings.finalNudgeHours,
    });
    stats.plans_created = (stats.plans_created ?? 0) + inserted;
  }
}

async function materializePromisePlans(settings: Settings, stats: ReminderRunStats): Promise<void> {
  if (!isPromiseFeatureEnabled(settings)) return;
  const rows = await getReadDb().execute(sql`
    SELECT p.id AS promise_id, p.slot_at, p.voucher_id,
           c.id AS customer_id, c.name
    FROM promises p
    JOIN customers c ON c.id = p.customer_id
    WHERE p.status = 'scheduled'
      AND p.slot_at IS NOT NULL
      AND p.slot_at > now()
      AND c.deleted_at IS NULL
      AND c.is_test = false
      AND NOT EXISTS (
        SELECT 1 FROM reminder_plans rp
        WHERE rp.subject_key = 'promise:' || p.id || ':reminder:v1'
      )
    ORDER BY p.slot_at ASC
    LIMIT ${MATERIALIZE_LIMIT}::int
  `);
  const db = getWriteDb();
  const shop = shopContext(settings);
  for (const row of rows.rows as Array<Record<string, unknown>>) {
    const inserted = await insertPromiseReminderPlan(db, {
      customerId: String(row.customer_id),
      promiseId: String(row.promise_id),
      voucherId: stringOrNull(row.voucher_id),
      customerName: String(row.name),
      slotAt: asDate(row.slot_at as string),
      shop,
      reminderMinutes: settings.promiseReminderMinutes,
    });
    if (inserted) stats.promise_plans_created = (stats.promise_plans_created ?? 0) + 1;
  }
}

async function countUpdated(query: SQL): Promise<number> {
  const result = await getWriteDb().execute(query);
  return result.rows.length;
}

async function sweepPlanState(settings: Settings, stats: ReminderRunStats): Promise<void> {
  const db = getWriteDb();

  // Promise housekeeping (kept from v1): a promise whose hold lapsed is
  // expired after the owner's grace window, then its plan is cancelled below.
  const expired = await db.execute(sql`
    UPDATE promises
    SET status = 'expired', outcome_at = coalesce(outcome_at, now())
    WHERE status = 'scheduled'
      AND hold_until <= now() - make_interval(mins => ${PROMISE_EXPIRY_GRACE_MINUTES}::int)
    RETURNING id
  `);
  stats.promises_expired = (stats.promises_expired ?? 0) + expired.rows.length;

  // Closed promises: arrived / no_show / cancelled / expired.
  stats.plans_cancelled_promise =
    (stats.plans_cancelled_promise ?? 0) +
    (await countUpdated(sql`
      UPDATE reminder_plans
      SET status = 'cancelled', cancelled_reason = 'promise_closed', updated_at = now()
      WHERE promise_id IS NOT NULL AND status IN ('scheduled', 'due', 'failed')
        AND EXISTS (
          SELECT 1 FROM promises pr
          WHERE pr.id = reminder_plans.promise_id AND pr.status <> 'scheduled'
        )
      RETURNING id
    `));

  // Used or expired gifts.
  stats.plans_cancelled_voucher =
    (stats.plans_cancelled_voucher ?? 0) +
    (await countUpdated(sql`
      UPDATE reminder_plans p
      SET status = 'cancelled', cancelled_reason = 'voucher_closed', updated_at = now()
      FROM vouchers v
      WHERE p.voucher_id = v.id
        AND p.status IN ('scheduled', 'due', 'failed')
        AND (v.used_at IS NOT NULL OR v.expires_at <= now())
      RETURNING p.id
    `));

  // Deleted or operator-excluded (test) customers never get a message.
  stats.plans_cancelled_customer =
    (stats.plans_cancelled_customer ?? 0) +
    (await countUpdated(sql`
      UPDATE reminder_plans p
      SET status = 'cancelled', cancelled_reason = 'customer_closed', updated_at = now()
      FROM customers c
      WHERE p.customer_id = c.id
        AND p.status IN ('scheduled', 'due', 'failed')
        AND (c.deleted_at IS NOT NULL OR c.is_test = true)
      RETURNING p.id
    `));

  // Disabled reminders: stop the whole queue without touching data.
  if (!settings.reminderEnabled) {
    stats.plans_cancelled_disabled = await countUpdated(sql`
      UPDATE reminder_plans
      SET status = 'cancelled', cancelled_reason = 'reminders_disabled', updated_at = now()
      WHERE status IN ('scheduled', 'due', 'failed')
      RETURNING id
    `);
  }

  // Disabled promises: their reminder plans are moot.
  if (!isPromiseFeatureEnabled(settings)) {
    stats.plans_cancelled_promise_off = await countUpdated(sql`
      UPDATE reminder_plans
      SET status = 'cancelled', cancelled_reason = 'promises_disabled', updated_at = now()
      WHERE promise_id IS NOT NULL AND status IN ('scheduled', 'due', 'failed')
      RETURNING id
    `);
  }

  // Plans past their own expiry are skipped, never sent late.
  stats.plans_expired = await countUpdated(sql`
    UPDATE reminder_plans
    SET status = 'skipped', cancelled_reason = 'plan_expired', updated_at = now()
    WHERE status IN ('scheduled', 'due', 'failed') AND expires_at <= now()
    RETURNING id
  `);

  // Recover plans whose worker died between `sending` and the terminal write.
  stats.plans_recovered = await countUpdated(sql`
    UPDATE reminder_plans
    SET status = 'due', next_attempt_at = NULL, updated_at = now()
    WHERE status = 'sending'
      AND updated_at < now() - make_interval(mins => ${SENDING_LEASE_MINUTES}::int)
      AND expires_at > now()
    RETURNING id
  `);

  // Pending owner tasks whose plan is no longer open are cancelled.
  stats.outbox_cancelled = await countUpdated(sql`
    UPDATE whatsapp_outbox o
    SET status = 'cancelled', updated_at = now()
    FROM reminder_plans p
    WHERE o.plan_id = p.id
      AND o.status IN ('queued', 'claimed')
      AND p.status IN ('cancelled', 'skipped', 'failed')
    RETURNING o.id
  `);
}

// ── Dispatch ────────────────────────────────────────────────────────────────

type DispatchOutcome = "sent" | "queued" | "failed" | "skipped" | "deferred";

type EngineContext = {
  now: Date;
  settings: Settings;
  copy: ReminderCopy;
  channels: ReminderChannelRegistry;
  gatesBase: Omit<
    ReminderChannelGates,
    "pushOptIn" | "hasPushSubscription" | "whatsappOptIn" | "whatsappOptInAt" | "whatsappOptOutAt"
  >;
  quiet: QuietHours;
};

function gateFor(row: ClaimedPlan, ctx: EngineContext): ReminderChannelGates {
  return {
    ...ctx.gatesBase,
    pushOptIn: row.pushOptIn,
    hasPushSubscription: row.hasPushSubscription,
    whatsappOptIn: row.whatsappOptIn,
    whatsappOptInAt: row.whatsappOptInAt,
    whatsappOptOutAt: row.whatsappOptOutAt,
  };
}

/** Push and Cloud never go after voucher expiry − 1 h; promise plans stop at slot. */
function pushDeadline(row: ClaimedPlan): Date {
  return row.voucherId ? new Date(row.expiresAt.getTime() - 30 * MINUTE_MS) : row.expiresAt;
}

function localeVars(row: ClaimedPlan, locale: Locale, ctx: EngineContext): ReminderRenderVars {
  const vars = row.vars ?? {};
  const ar = locale === "ar";
  const moment = row.voucherExpiresAt ?? row.promiseSlotAt ?? row.dueAt;
  const rawHours = ar ? vars.hoursAr : vars.hoursFr;
  const rawHoursCount = ar ? vars.hoursCountAr : vars.hoursCountFr;
  return {
    name: vars.name ?? row.name,
    shop:
      (ar ? vars.shopAr : vars.shopFr) ?? (ar ? ctx.settings.shopNameAr : ctx.settings.shopNameFr),
    time: (ar ? vars.timeAr : vars.timeFr) ?? formatClockFragment(locale, moment),
    expiry: (ar ? vars.expiryAr : vars.expiryFr) ?? formatExpiry(locale, moment, ctx.now),
    hours: rawHours ?? hoursVars(locale, 6).hours,
    hoursCount: rawHoursCount ?? hoursVars(locale, 6).hoursCount,
    minutes: String(ctx.settings.promiseReminderMinutes),
    gift:
      (ar ? vars.giftAr : vars.giftFr) ?? (ar ? ctx.settings.giftNameAr : ctx.settings.giftNameFr),
  };
}

async function updatePlan(
  planId: string,
  status: string,
  options: {
    nextAttemptAt?: Date | null;
    cancelledReason?: string | null;
  } = {},
): Promise<void> {
  await getWriteDb().execute(sql`
    UPDATE reminder_plans
    SET status = ${status},
        next_attempt_at = ${options.nextAttemptAt ? options.nextAttemptAt.toISOString() : null}::timestamptz,
        cancelled_reason = ${options.cancelledReason ?? null},
        updated_at = now()
    WHERE id = ${planId}::uuid
  `);
}

async function markSending(planId: string): Promise<boolean> {
  const result = await getWriteDb().execute(sql`
    UPDATE reminder_plans
    SET status = 'sending', updated_at = now()
    WHERE id = ${planId}::uuid AND status = 'due'
    RETURNING id
  `);
  return result.rows.length > 0;
}

async function deferPlan(row: ClaimedPlan, at: Date): Promise<DispatchOutcome> {
  await updatePlan(row.planId, "due", { nextAttemptAt: at });
  return "deferred";
}

async function skipPlan(row: ClaimedPlan, reason: string): Promise<DispatchOutcome> {
  await getWriteDb().execute(sql`
    UPDATE reminder_deliveries
    SET status = 'skipped', last_error = ${reason}, updated_at = now()
    WHERE plan_id = ${row.planId}::uuid AND status IN ('scheduled', 'queued', 'sending', 'failed')
  `);
  await updatePlan(row.planId, "skipped", { cancelledReason: reason });
  return "skipped";
}

async function ensureDelivery(row: ClaimedPlan, channel: ReminderChannelId): Promise<string> {
  const db = getWriteDb();
  const existing = await db.execute(sql`
    SELECT id FROM reminder_deliveries
    WHERE plan_id = ${row.planId}::uuid AND channel = ${channel}
    LIMIT 1
  `);
  const existingId = (existing.rows[0] as { id?: string } | undefined)?.id;
  if (existingId) {
    await db.execute(sql`
      UPDATE reminder_deliveries
      SET status = 'sending',
          attempts = attempts + 1,
          lease_until = now() + make_interval(mins => ${SENDING_LEASE_MINUTES}::int),
          last_error = NULL,
          updated_at = now()
      WHERE id = ${existingId}::uuid
    `);
    return existingId;
  }
  const inserted = await db.execute(sql`
    INSERT INTO reminder_deliveries (plan_id, channel, status, attempts, lease_until)
    VALUES (
      ${row.planId}::uuid,
      ${channel},
      'sending',
      1,
      now() + make_interval(mins => ${SENDING_LEASE_MINUTES}::int)
    )
    RETURNING id
  `);
  const id = (inserted.rows[0] as { id?: string } | undefined)?.id;
  if (!id) throw new Error("delivery_not_created");
  return id;
}

async function finishDeliverySuccess(
  deliveryId: string,
  row: ClaimedPlan,
  result: ChannelSendResult & { status: "sent" | "queued" },
): Promise<void> {
  const db = getWriteDb();
  await db.execute(sql`
    UPDATE reminder_deliveries
    SET status = ${result.status === "queued" ? "queued" : "sent"},
        notification_id = ${result.notificationId ?? null}::uuid,
        sent_at = ${result.status === "sent" ? new Date().toISOString() : null}::timestamptz,
        provider_message_id = ${result.providerMessageId ?? null},
        provider_status = ${result.providerStatus ?? null},
        provider_status_at = now(),
        lease_until = NULL,
        last_error = NULL,
        meta = ${JSON.stringify({ ...(result.meta ?? {}), outboxId: result.outboxId ?? null })}::jsonb,
        updated_at = now()
    WHERE id = ${deliveryId}::uuid
  `);
  // The plan is dispatched in both cases. `sent` at delivery level remains the
  // honest record: a manual task stays `queued` until the owner confirms.
  await updatePlan(row.planId, "sent");
  if (row.promiseId) {
    await db.execute(sql`
      UPDATE promises
      SET notified_at = coalesce(notified_at, now())
      WHERE id = ${row.promiseId}::uuid
    `);
  }
}

async function finishDeliveryFailure(
  deliveryId: string,
  row: ClaimedPlan,
  ctx: EngineContext,
  input: { retryable: boolean; error: string },
): Promise<DispatchOutcome> {
  const attempts = row.attempts + 1;
  const retryAt = nextRetryAt(ctx.now, attempts, row.expiresAt);
  const retry = shouldRetryPlan({
    attempts,
    maxAttempts: ctx.settings.reminderMaxAttempts,
    retryAt,
    planExpiresAt: row.expiresAt,
    retryable: input.retryable,
  });
  await getWriteDb().execute(sql`
    UPDATE reminder_deliveries
    SET status = 'failed',
        attempts = ${attempts},
        next_attempt_at = ${retry && retryAt ? retryAt.toISOString() : null}::timestamptz,
        lease_until = NULL,
        last_error = ${input.error},
        updated_at = now()
    WHERE id = ${deliveryId}::uuid
  `);
  await updatePlan(row.planId, "failed", {
    nextAttemptAt: retry ? retryAt : null,
    cancelledReason: retry ? null : input.error,
  });
  return "failed";
}

/**
 * Dispatches one claimed plan: gates → quiet/shop clamping → delivery row →
 * channel adapter → honest terminal writes and retries.
 */
async function dispatchPlan(row: ClaimedPlan, ctx: EngineContext): Promise<DispatchOutcome> {
  const gates = gateFor(row, ctx);
  const inPushQuietHours = isPushQuietInstant(ctx.now, ctx.quiet);
  const decision = decideChannel(row.kind, gates, { inPushQuietHours });
  if (!decision.channel) return skipPlan(row, decision.reason);

  if (decision.channel === "push" || decision.channel === "whatsapp_cloud") {
    const clamp = clampPushInstant({
      instant: ctx.now,
      now: ctx.now,
      quiet: ctx.quiet,
      expiryAllowedUntil: pushDeadline(row),
    });
    if (!clamp.allowed) return skipPlan(row, clamp.reason);
    if (clamp.shifted) return deferPlan(row, clamp.at);
  }

  if (decision.channel === "whatsapp_manual") {
    const clamp = clampShopHoursInstant({
      instant: ctx.now,
      now: ctx.now,
      shopHours: { openTime: ctx.settings.openTime, closeTime: ctx.settings.closeTime },
      deadline: row.expiresAt,
    });
    if (!clamp.allowed) return skipPlan(row, clamp.reason);
    if (clamp.shifted) return deferPlan(row, clamp.at);
  }

  const existingDelivery = await getWriteDb().execute(sql`
    SELECT id, status FROM reminder_deliveries
    WHERE plan_id = ${row.planId}::uuid AND channel = ${decision.channel}
    LIMIT 1
  `);
  const existing = existingDelivery.rows[0] as { id: string; status: string } | undefined;
  const alreadyReached =
    existing && (existing.status === "sent" || existing.status === "delivered");
  if (alreadyReached) {
    await updatePlan(row.planId, "sent");
    return "sent";
  }
  if (!existing && row.voucherId && !withinVoucherTouchCap(row.touchCount)) {
    return skipPlan(row, "voucher_touch_cap");
  }

  const deliveryId = await ensureDelivery(row, decision.channel);
  const locale = row.locale;
  const vars = localeVars(row, locale, ctx);
  const arVars = localeVars(row, "ar", ctx);
  const frVars = localeVars(row, "fr", ctx);

  if (decision.channel === "push") {
    const push =
      row.kind === "promise"
        ? {
            ar: ctx.copy.renderPromisePush("ar", arVars),
            fr: ctx.copy.renderPromisePush("fr", frVars),
          }
        : {
            ar: ctx.copy.renderExpiryPush("ar", arVars),
            fr: ctx.copy.renderExpiryPush("fr", frVars),
          };
    const result = await ctx.channels.push.send({
      planId: row.planId,
      planSubjectKey: row.subjectKey,
      kind: row.kind,
      customerId: row.customerId,
      titleAr: push.ar.title,
      titleFr: push.fr.title,
      bodyAr: push.ar.body,
      bodyFr: push.fr.body,
      url: cardUrl(locale, row.publicToken),
    });
    if (result.status === "sent" || result.status === "queued") {
      await finishDeliverySuccess(deliveryId, row, { ...result, status: result.status });
      return result.status;
    }
    if (result.status === "skipped") {
      await getWriteDb().execute(sql`
        UPDATE reminder_deliveries
        SET status = 'skipped', last_error = ${result.reason ?? "push_skipped"}, updated_at = now()
        WHERE id = ${deliveryId}::uuid
      `);
      await updatePlan(row.planId, "skipped", { cancelledReason: result.reason ?? "push_skipped" });
      return "skipped";
    }
    return finishDeliveryFailure(deliveryId, row, ctx, {
      retryable: result.retryable !== false,
      error: result.error ?? "push_failed",
    });
  }

  if (decision.channel === "whatsapp_manual") {
    const bodyText =
      row.kind === "promise"
        ? ctx.copy.renderPromiseWhatsapp(locale, vars)
        : ctx.copy.renderVoucherWhatsapp(
            locale,
            vars,
            row.voucherExpiresAt ?? row.expiresAt,
            ctx.now,
          );
    const result = await ctx.channels.whatsapp_manual.send({
      planId: row.planId,
      planSubjectKey: row.subjectKey,
      kind: row.kind,
      customerId: row.customerId,
      bodyText,
      consentAt: row.whatsappOptInAt ?? row.consentAt ?? ctx.now,
      consentVersion: row.consentVersion,
      templateLang: row.locale,
    });
    if (result.status === "sent" || result.status === "queued") {
      await finishDeliverySuccess(deliveryId, row, { ...result, status: result.status });
      return result.status;
    }
    if (result.status === "skipped") {
      await getWriteDb().execute(sql`
        UPDATE reminder_deliveries
        SET status = 'skipped', last_error = ${result.reason ?? "whatsapp_skipped"}, updated_at = now()
        WHERE id = ${deliveryId}::uuid
      `);
      await updatePlan(row.planId, "skipped", {
        cancelledReason: result.reason ?? "whatsapp_skipped",
      });
      return "skipped";
    }
    return finishDeliveryFailure(deliveryId, row, ctx, {
      retryable: result.retryable !== false,
      error: result.error ?? "whatsapp_failed",
    });
  }

  const templateName = ctx.settings.whatsappTemplateFinalName?.trim();
  if (!templateName) return skipPlan(row, "no_whatsapp_template");
  const cloudBody =
    row.kind === "promise"
      ? ctx.copy.renderPromiseWhatsapp(locale, vars)
      : ctx.copy.renderVoucherWhatsapp(
          locale,
          vars,
          row.voucherExpiresAt ?? row.expiresAt,
          ctx.now,
        );
  const result = await ctx.channels.whatsapp_cloud.send({
    planId: row.planId,
    planSubjectKey: row.subjectKey,
    kind: row.kind,
    customerId: row.customerId,
    phoneE164: row.phone,
    bodyText: cloudBody,
    templateName,
    templateLang: ctx.settings.whatsappTemplateFinalLang === "fr" ? "fr" : "ar",
    templateParams: [vars.name, vars.shop, vars.time, vars.hours],
    consentAt: row.whatsappOptInAt ?? row.consentAt ?? ctx.now,
    consentVersion: row.consentVersion,
  });
  if (result.status === "sent" || result.status === "queued") {
    await finishDeliverySuccess(deliveryId, row, { ...result, status: result.status });
    return result.status;
  }
  if (result.status === "skipped") {
    await getWriteDb().execute(sql`
      UPDATE reminder_deliveries
      SET status = 'skipped', last_error = ${result.reason ?? "cloud_skipped"}, updated_at = now()
      WHERE id = ${deliveryId}::uuid
    `);
    await updatePlan(row.planId, "skipped", { cancelledReason: result.reason ?? "cloud_skipped" });
    return "skipped";
  }
  return finishDeliveryFailure(deliveryId, row, ctx, {
    retryable: result.retryable === true,
    error: result.error ?? "cloud_failed",
  });
}

// ── Entry point ─────────────────────────────────────────────────────────────

async function countTouchesToday(now: Date): Promise<number> {
  const result = await getWriteDb().execute(sql`
    SELECT count(*)::int AS total
    FROM reminder_deliveries
    WHERE created_at >= (date_trunc('day', ${now.toISOString()}::timestamptz AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers')
      AND status IN ('sent', 'queued', 'delivered')
  `);
  return Number((result.rows[0] as { total?: number | string } | undefined)?.total ?? 0);
}

/**
 * The reminder engine.
 *
 * One call = one cron tick: take the lease, materialise missing plans, sweep
 * dead/closed/cancelled work, claim due plans with `FOR UPDATE SKIP LOCKED`,
 * dispatch them with quiet/shop clamping, schedule retries, and log the run in
 * `cron_runs`. Returns `{ locked: true }` when another worker holds the lease.
 */
export async function runReminders(
  now: Date = new Date(),
  deps: ReminderEngineDeps = {},
): Promise<ReminderRunResult> {
  // `runAutomation` already owns the lease; only acquire one when standalone.
  const owner = deps.lockHeld ? null : randomUUID();
  if (owner !== null && !(await acquireCronLock(owner))) {
    return { ok: true, locked: true, stats: {} };
  }

  const runId = await createCronRun();
  const stats: ReminderRunStats = {};
  const copy = deps.copy ?? createReminderCopy();

  try {
    const settings = await getSettingsRow();
    if (!settings) {
      await finishCronRun(runId, stats);
      return { ok: true, stats };
    }

    await sweepPlanState(settings, stats);

    if (settings.reminderEnabled) {
      await materializeVoucherPlans(settings, stats);
      await materializePromisePlans(settings, stats);
    }

    const channels = deps.channels ?? getChannels(settings);
    const gatesBase = {
      reminderEnabled: settings.reminderEnabled,
      pushChannelEnabled: settings.pushChannelEnabled,
      vapidConfigured: Boolean(getVapidConfig()),
      whatsappManualEnabled: settings.whatsappManualEnabled,
      whatsappCloudEnabled: settings.whatsappCloudEnabled,
      whatsappCloudConfigured: isWhatsAppCloudConfigured(),
      whatsappTemplateName: settings.whatsappTemplateFinalName,
    };
    const ctx: EngineContext = {
      now,
      settings,
      copy,
      channels,
      gatesBase,
      quiet: { start: settings.quietStart, end: settings.quietEnd },
    };

    let touchesToday = await countTouchesToday(now);
    const claimed = settings.reminderEnabled
      ? await claimDuePlans(settings.reminderMaxAttempts)
      : [];
    stats.plans_claimed = claimed.length;

    for (const plan of claimed) {
      if (!withinDailyCap(touchesToday, settings.reminderDailyCap)) {
        await deferPlan(plan, nextLocalDayStart(now));
        stats.daily_cap_deferred = (stats.daily_cap_deferred ?? 0) + 1;
        continue;
      }
      if (!(await markSending(plan.planId))) continue;
      const outcome = await dispatchPlan(plan, ctx);
      stats[`dispatch_${outcome}`] = (stats[`dispatch_${outcome}`] ?? 0) + 1;
      if (outcome === "sent" || outcome === "queued") {
        touchesToday += 1;
        const channelKey = `touches_${plan.kind}`;
        stats[channelKey] = (stats[channelKey] ?? 0) + 1;
      }
    }

    // Anything still `due` after this tick (deferred / cap) is picked next tick.
    await finishCronRun(runId, stats);
    return { ok: true, stats };
  } catch (error) {
    const message = error instanceof Error ? error.message : "reminders_failed";
    console.error("reminders failed", error);
    await finishCronRun(runId, stats, message);
    return { ok: false, stats, error: message };
  } finally {
    if (owner !== null) await releaseCronLock(owner);
  }
}

/** Exported for the runbook/tests: the due window the engine claims. */
export const REMINDER_CLAIM_BATCH = DISPATCH_BATCH;
export const REMINDER_MATERIALIZE_LIMIT = MATERIALIZE_LIMIT;
export const REMINDER_MAX_TOUCHES_PER_VOUCHER = MAX_TOUCHES_PER_VOUCHER;
export { PLAN_DUE_GRACE_MS };

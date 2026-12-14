import "server-only";

import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";

import type { getWriteDb } from "@/lib/db/write";
import { getReadDb } from "@/lib/db/read";
import { reminderPlans, vouchers } from "@/lib/db/schema";
import {
  promiseReminderPlanSubjectKey,
  voucherFinalSubjectKey,
  voucherExpirySubjectKey,
  voucherReminderTimes,
  type ReminderChannelId,
} from "@/lib/domain/reminders";
import { buildReminderVars } from "@/lib/notifications/copy";
import { asDate } from "@/lib/domain/time";

type WriteDatabase = ReturnType<typeof getWriteDb>;

/**
 * A writer that can be either the pool-backed database or a transaction.
 * Both expose the same drizzle query surface; this keeps the plan helpers
 * usable inside claim/outcome transactions and from the cron.
 */
export type PlanExecutor = Pick<WriteDatabase, "insert" | "update" | "select" | "execute">;

export type PlanShopContext = {
  shopNameAr: string;
  shopNameFr: string;
  giftNameAr: string;
  giftNameFr: string;
};

export type VoucherPlanInput = {
  customerId: string;
  voucherId: string;
  customerName: string;
  expiresAt: Date | string;
  shop: PlanShopContext;
  leadHours: number;
  finalHours: number;
  now?: Date;
};

export type PromisePlanInput = {
  customerId: string;
  promiseId: string;
  voucherId: string | null;
  customerName: string;
  slotAt: Date | string;
  shop: PlanShopContext;
  reminderMinutes: number;
  now?: Date;
};

const HOUR_MS = 60 * 60 * 1000;

function hoursUntil(target: Date, now: Date): number {
  return Math.max(1, Math.ceil((target.getTime() - now.getTime()) / HOUR_MS));
}

function planVars(input: {
  customerName: string;
  shop: PlanShopContext;
  moment: Date;
  hours: number;
  now: Date;
  extra?: Record<string, string>;
}): Record<string, string> {
  const ar = buildReminderVars({
    locale: "ar",
    name: input.customerName,
    shop: input.shop.shopNameAr,
    time: input.moment,
    expiry: input.moment,
    hours: input.hours,
    gift: input.shop.giftNameAr,
    now: input.now,
  });
  const fr = buildReminderVars({
    locale: "fr",
    name: input.customerName,
    shop: input.shop.shopNameFr,
    time: input.moment,
    expiry: input.moment,
    hours: input.hours,
    gift: input.shop.giftNameFr,
    now: input.now,
  });
  return {
    name: input.customerName,
    shopAr: ar.shop,
    shopFr: fr.shop,
    giftAr: ar.gift,
    giftFr: fr.gift,
    timeAr: ar.time,
    timeFr: fr.time,
    expiryAr: ar.expiry,
    expiryFr: fr.expiry,
    hoursAr: ar.hours,
    hoursFr: fr.hours,
    hoursCountAr: ar.hoursCount,
    hoursCountFr: fr.hoursCount,
    ...input.extra,
  };
}

/**
 * The flat placeholder map stored on a plan.
 *
 * It is a snapshot: the message keeps the moment, shop and gift that were true
 * when the plan was created, so editing Settings between materialise and send
 * cannot silently rewrite an already-scheduled reminder.
 */
export function buildVoucherPlanVars(input: {
  customerName: string;
  shop: PlanShopContext;
  expiresAt: Date;
  dueAt: Date;
  now: Date;
}): Record<string, string> {
  return planVars({
    customerName: input.customerName,
    shop: input.shop,
    moment: input.expiresAt,
    hours: hoursUntil(input.expiresAt, input.dueAt),
    now: input.now,
    extra: { expiresAt: input.expiresAt.toISOString() },
  });
}

function buildPromisePlanVars(input: {
  customerName: string;
  shop: PlanShopContext;
  slotAt: Date;
  now: Date;
}): Record<string, string> {
  return planVars({
    customerName: input.customerName,
    shop: input.shop,
    moment: input.slotAt,
    hours: hoursUntil(input.slotAt, input.now),
    now: input.now,
    extra: { slotAt: input.slotAt.toISOString() },
  });
}

/**
 * Creates the two voucher plans (expiry push and final WhatsApp) idempotently.
 *
 * Safe to call from inside a claim transaction and from the cron backfill: the
 * unique `subject_key` is the fence, so a second call is a no-op. Returns how
 * many rows were actually inserted.
 */
export async function insertVoucherReminderPlans(
  executor: PlanExecutor,
  input: VoucherPlanInput,
): Promise<number> {
  const now = input.now ?? new Date();
  const times = voucherReminderTimes({
    expiresAt: input.expiresAt,
    leadHours: input.leadHours,
    finalHours: input.finalHours,
    now,
  });
  if (!times) return 0;

  const expiryVars = buildVoucherPlanVars({
    customerName: input.customerName,
    shop: input.shop,
    expiresAt: times.expiresAt,
    dueAt: times.expiryDueAt,
    now,
  });
  const finalVars = buildVoucherPlanVars({
    customerName: input.customerName,
    shop: input.shop,
    expiresAt: times.expiresAt,
    dueAt: times.finalDueAt,
    now,
  });

  const inserted = await executor
    .insert(reminderPlans)
    .values([
      {
        customerId: input.customerId,
        voucherId: input.voucherId,
        promiseId: null,
        kind: "voucher_expiry",
        subjectKey: voucherExpirySubjectKey(input.voucherId),
        status: "scheduled",
        dueAt: times.expiryDueAt,
        expiresAt: times.planExpiresAt,
        priority: 100,
        vars: expiryVars,
      },
      {
        customerId: input.customerId,
        voucherId: input.voucherId,
        promiseId: null,
        kind: "voucher_final",
        subjectKey: voucherFinalSubjectKey(input.voucherId),
        status: "scheduled",
        dueAt: times.finalDueAt,
        expiresAt: times.planExpiresAt,
        priority: 90,
        vars: finalVars,
      },
    ])
    .onConflictDoNothing({ target: reminderPlans.subjectKey })
    .returning({ id: reminderPlans.id });

  return inserted.length;
}

/**
 * Creates the single promise reminder plan (slot − reminderMinutes), due
 * immediately when the slot is closer than the reminder window. Returns false
 * when the slot is already in the past (nothing useful to schedule).
 */
export async function insertPromiseReminderPlan(
  executor: PlanExecutor,
  input: PromisePlanInput,
): Promise<boolean> {
  const now = input.now ?? new Date();
  const slotAt = asDate(input.slotAt);
  if (slotAt.getTime() <= now.getTime()) return false;
  const dueAt = new Date(slotAt.getTime() - input.reminderMinutes * 60_000);
  const vars = buildPromisePlanVars({
    customerName: input.customerName,
    shop: input.shop,
    slotAt,
    now,
  });
  const inserted = await executor
    .insert(reminderPlans)
    .values({
      customerId: input.customerId,
      voucherId: input.voucherId,
      promiseId: input.promiseId,
      kind: "promise",
      subjectKey: promiseReminderPlanSubjectKey(input.promiseId),
      status: "scheduled",
      dueAt: dueAt.getTime() > now.getTime() ? dueAt : now,
      expiresAt: slotAt,
      priority: 120,
      vars,
    })
    .onConflictDoNothing({ target: reminderPlans.subjectKey })
    .returning({ id: reminderPlans.id });
  return inserted.length > 0;
}

async function cancelOutboxForPlans(executor: PlanExecutor, planIds: string[]): Promise<void> {
  if (planIds.length === 0) return;
  const placeholders = sql.join(
    planIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  await executor.execute(sql`
    UPDATE whatsapp_outbox
    SET status = 'cancelled', updated_at = now()
    WHERE status IN ('queued', 'claimed') AND plan_id IN (${placeholders})
  `);
}

function uuidList(ids: string[]) {
  return sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
}

/**
 * Cancels every open plan for a voucher and any pending WhatsApp task that
 * belongs to it. Used inside the claim/outcome transactions. `failed` plans are
 * included: a retry ladder must never wake up after the customer already acted.
 */
export async function cancelVoucherReminderPlans(
  executor: PlanExecutor,
  voucherId: string,
  reason: string,
): Promise<number> {
  const open = await executor.execute(sql`
    SELECT id FROM reminder_plans
    WHERE voucher_id = ${voucherId}::uuid AND status IN ('scheduled', 'due', 'failed')
  `);
  const ids = (open.rows as Array<{ id: string }>).map((row) => row.id);
  if (ids.length === 0) return 0;
  await executor.execute(sql`
    UPDATE reminder_plans
    SET status = 'cancelled', cancelled_reason = ${reason}, updated_at = now()
    WHERE id IN (${uuidList(ids)})
  `);
  await cancelOutboxForPlans(executor, ids);
  return ids.length;
}

/** Cancels the promise reminder plan (arrived / no-show / cancelled / expired). */
export async function cancelPromiseReminderPlan(
  executor: PlanExecutor,
  promiseId: string,
  reason: string,
): Promise<number> {
  const open = await executor.execute(sql`
    SELECT id FROM reminder_plans
    WHERE promise_id = ${promiseId}::uuid AND status IN ('scheduled', 'due', 'failed')
  `);
  const ids = (open.rows as Array<{ id: string }>).map((row) => row.id);
  if (ids.length === 0) return 0;
  await executor.execute(sql`
    UPDATE reminder_plans
    SET status = 'cancelled', cancelled_reason = ${reason}, updated_at = now()
    WHERE id IN (${uuidList(ids)})
  `);
  await cancelOutboxForPlans(executor, ids);
  return ids.length;
}

/** Opt-out / deletion: cancels every open plan and pending task for a customer. */
export async function cancelCustomerReminderWork(
  executor: PlanExecutor,
  customerId: string,
  reason: string,
): Promise<number> {
  const open = await executor.execute(sql`
    SELECT id FROM reminder_plans
    WHERE customer_id = ${customerId}::uuid AND status IN ('scheduled', 'due', 'failed')
  `);
  const ids = (open.rows as Array<{ id: string }>).map((row) => row.id);
  if (ids.length > 0) {
    await executor.execute(sql`
      UPDATE reminder_plans
      SET status = 'cancelled', cancelled_reason = ${reason}, updated_at = now()
      WHERE id IN (${uuidList(ids)})
    `);
    await cancelOutboxForPlans(executor, ids);
  }
  await executor.execute(sql`
    UPDATE whatsapp_outbox
    SET status = 'cancelled', updated_at = now()
    WHERE customer_id = ${customerId}::uuid AND status IN ('queued', 'claimed')
  `);
  return ids.length;
}

export type ReminderAttribution = {
  planId: string;
  channel: ReminderChannelId;
  sentAt: Date | null;
};

/**
 * The latest reminder that actually reached (or was confirmed for) the
 * customer, used to attribute an outcome to a reminder moment. A queued manual
 * task is excluded: nothing reached the customer yet.
 */
export async function findAttributionPlan(voucherId: string): Promise<ReminderAttribution | null> {
  const result = await getReadDb().execute(sql`
    SELECT p.id AS plan_id, d.channel AS channel, d.sent_at AS sent_at
    FROM reminder_deliveries d
    JOIN reminder_plans p ON p.id = d.plan_id
    WHERE p.voucher_id = ${voucherId}::uuid
      AND p.status = 'sent'
      AND d.status IN ('sent', 'delivered')
    ORDER BY coalesce(d.confirmed_at, d.sent_at, d.updated_at) DESC
    LIMIT 1
  `);
  const row = result.rows[0] as
    { plan_id: string; channel: string; sent_at: string | Date | null } | undefined;
  if (!row) return null;
  return {
    planId: row.plan_id,
    channel: row.channel as ReminderChannelId,
    sentAt: row.sent_at ? asDate(row.sent_at) : null,
  };
}

/** The active (unused, unexpired) gift for a customer, else the latest one. */
export async function findOutcomeVoucher(
  executor: PlanExecutor,
  customerId: string,
  now: Date = new Date(),
): Promise<{ id: string; usedAt: Date | null; expiresAt: Date } | null> {
  const active = await executor
    .select({ id: vouchers.id, usedAt: vouchers.usedAt, expiresAt: vouchers.expiresAt })
    .from(vouchers)
    .where(
      and(
        eq(vouchers.customerId, customerId),
        isNull(vouchers.usedAt),
        gt(vouchers.expiresAt, now),
      ),
    )
    .orderBy(desc(vouchers.issuedAt))
    .limit(1);
  if (active[0]) return active[0];
  const latest = await executor
    .select({ id: vouchers.id, usedAt: vouchers.usedAt, expiresAt: vouchers.expiresAt })
    .from(vouchers)
    .where(eq(vouchers.customerId, customerId))
    .orderBy(desc(vouchers.issuedAt))
    .limit(1);
  return latest[0] ?? null;
}

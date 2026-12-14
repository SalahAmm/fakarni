import "server-only";

import { sql } from "drizzle-orm";

import type { getWriteDb } from "@/lib/db/write";
import { reminderPlans } from "@/lib/db/schema";
import { displayCustomerName } from "@/lib/domain/customer-name";
import {
  promiseReminderPlanSubjectKey,
  voucherExpirySubjectKey,
  voucherFinalSubjectKey,
  voucherReminderTimes,
} from "@/lib/domain/reminders";
import { formatTime, remainingHoursLabel } from "@/lib/domain/time";
import type { Locale } from "@/lib/domain/locales";

/** Writer surface shared by the pool DB and claim/outcome transactions. */
export type PlanExecutor = Pick<ReturnType<typeof getWriteDb>, "insert" | "update" | "execute" | "select">;

export type PlanShopContext = {
  shopNameAr: string;
  shopNameFr: string;
  giftNameAr: string;
  giftNameFr: string;
};

/**
 * Frozen message snapshot stored on the plan. Later settings edits cannot
 * rewrite an already-scheduled reminder; the engine renders from these vars.
 */
export function buildPlanVars(input: {
  name: string | null;
  shop: PlanShopContext;
  moment: Date;
  now: Date;
  extra?: Record<string, string>;
}): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const locale of ["ar", "fr"] as const satisfies Locale[]) {
    const suffix = locale === "ar" ? "Ar" : "Fr";
    vars[`name${suffix}`] = displayCustomerName(input.name, locale);
    vars[`shop${suffix}`] = locale === "ar" ? input.shop.shopNameAr : input.shop.shopNameFr;
    vars[`gift${suffix}`] = locale === "ar" ? input.shop.giftNameAr : input.shop.giftNameFr;
    vars[`time${suffix}`] = formatTime(input.moment, locale, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    vars[`hours${suffix}`] = remainingHoursLabel(input.moment, locale, input.now);
  }
  vars.name = vars.nameAr ?? "";
  return { ...vars, ...(input.extra ?? {}) };
}

export async function insertVoucherReminderPlans(
  executor: PlanExecutor,
  input: {
    customerId: string;
    voucherId: string;
    customerName: string | null;
    expiresAt: Date | string;
    shop: PlanShopContext;
    leadHours?: number;
    finalHours?: number;
    now?: Date;
  },
): Promise<number> {
  const now = input.now ?? new Date();
  const times = voucherReminderTimes({
    expiresAt: input.expiresAt,
    leadHours: input.leadHours,
    finalHours: input.finalHours,
    now,
  });
  if (!times) return 0;

  const expiryVars = buildPlanVars({
    name: input.customerName,
    shop: input.shop,
    moment: times.expiresAt,
    now,
    extra: { expiresAt: times.expiresAt.toISOString() },
  });
  const finalVars = buildPlanVars({
    name: input.customerName,
    shop: input.shop,
    moment: times.expiresAt,
    now,
    extra: { expiresAt: times.expiresAt.toISOString() },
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

export async function insertPromiseReminderPlan(
  executor: PlanExecutor,
  input: {
    customerId: string;
    promiseId: string;
    voucherId: string | null;
    customerName: string | null;
    slotAt: Date | string;
    shop: PlanShopContext;
    reminderMinutes: number;
    now?: Date;
  },
): Promise<boolean> {
  const now = input.now ?? new Date();
  const slotAt = input.slotAt instanceof Date ? input.slotAt : new Date(input.slotAt);
  if (slotAt.getTime() <= now.getTime()) return false;
  const rawDue = new Date(slotAt.getTime() - input.reminderMinutes * 60_000);
  const vars = buildPlanVars({
    name: input.customerName,
    shop: input.shop,
    moment: slotAt,
    now,
    extra: { slotAt: slotAt.toISOString() },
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
      dueAt: rawDue.getTime() > now.getTime() ? rawDue : now,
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

/** Terminal outcome / deletion: no reminder may fire after the customer acted. */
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

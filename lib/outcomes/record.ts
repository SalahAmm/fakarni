import "server-only";

import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import type { getWriteDb } from "@/lib/db/write";
import {
  auditLog,
  customers,
  outcomes,
  promises,
  vouchers,
} from "@/lib/db/schema";
import { cancelVoucherReminderPlans } from "@/lib/notifications/plans";

export const outcomeSchema = z.object({
  locale: z.enum(["ar", "fr"]),
  customerId: z.string().uuid(),
  kind: z.enum(["contacted", "returned", "bought", "lost", "gift_used"]),
  note: z.string().trim().max(200).optional().default(""),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

export type OutcomeInput = z.infer<typeof outcomeSchema>;

type OutcomeTx = Parameters<Parameters<ReturnType<typeof getWriteDb>["transaction"]>[0]>[0];

/**
 * Shared outcome write used by the Server Action and the offline-sync API
 * route. Runs inside the caller's transaction. An idempotencyKey replay is
 * a no-op so an offline retry can never double-record; terminal outcomes
 * cancel the voucher's reminder plans in the same commit.
 */
export async function recordOutcomeInTx(
  tx: OutcomeTx,
  data: OutcomeInput,
): Promise<string | null> {
  const { customerId, kind, note, locale, idempotencyKey } = data;

  if (idempotencyKey) {
    const dup = await tx
      .select({ id: outcomes.id })
      .from(outcomes)
      .where(eq(outcomes.idempotencyKey, idempotencyKey))
      .limit(1);
    if (dup[0]) return dup[0].id;
  }

  const customerRows = await tx
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.id, customerId), isNull(customers.deletedAt)))
    .limit(1);
  if (!customerRows[0]) throw new Error("customer_not_found");

  const terminalRows = await tx
    .select({ id: outcomes.id })
    .from(outcomes)
    .where(
      and(
        eq(outcomes.customerId, customerId),
        inArray(outcomes.kind, ["returned", "bought", "lost"]),
      ),
    )
    .limit(1);
  if (terminalRows[0] && kind !== "contacted") return null;

  // Cycle identity: latest voucher for this customer.
  const cycleRows = await tx
    .select({ id: vouchers.id })
    .from(vouchers)
    .where(eq(vouchers.customerId, customerId))
    .orderBy(desc(vouchers.issuedAt))
    .limit(1);
  const cycleVoucherId = cycleRows[0]?.id ?? null;

  // Attribution: latest reminder that actually reached the customer,
  // else a promise on this gift, else plain owner outreach.
  let attribution = "none";
  if (cycleVoucherId) {
    const reached = await tx.execute(sql`
      SELECT d.channel FROM reminder_deliveries d
      JOIN reminder_plans p ON p.id = d.plan_id
      WHERE p.voucher_id = ${cycleVoucherId}::uuid AND d.status = 'sent'
      ORDER BY d.sent_at DESC NULLS LAST LIMIT 1
    `);
    const channel = (reached.rows[0] as { channel?: string } | undefined)?.channel;
    if (channel === "push") attribution = "reminder_push";
    else if (channel === "whatsapp_manual") attribution = "whatsapp_manual";
    else {
      const promiseRows = await tx
        .select({ id: promises.id })
        .from(promises)
        .where(and(eq(promises.voucherId, cycleVoucherId), inArray(promises.status, ["scheduled", "arrived"])))
        .limit(1);
      if (promiseRows[0]) attribution = "promise";
    }
  }
  if (attribution === "none" && kind === "contacted") attribution = "owner_outreach";

  if (kind === "gift_used") {
    const activeVoucher = await tx
      .select({ id: vouchers.id })
      .from(vouchers)
      .where(
        and(
          eq(vouchers.customerId, customerId),
          isNull(vouchers.usedAt),
          gt(vouchers.expiresAt, new Date()),
        ),
      )
      .limit(1);
    if (!activeVoucher[0]) return null;
  }

  if (kind === "gift_used" || kind === "bought") {
    const now = new Date();
    const activeVoucher = await tx
      .select({ id: vouchers.id })
      .from(vouchers)
      .where(and(eq(vouchers.customerId, customerId), isNull(vouchers.usedAt)))
      .limit(1);
    if (activeVoucher[0]) {
      await tx
        .update(vouchers)
        .set({ usedAt: now, usedNote: kind })
        .where(eq(vouchers.id, activeVoucher[0].id));
      if (kind === "gift_used") {
        // Physical gift handed over: decrement the shop counter (floor 0).
        await tx.execute(sql`
          UPDATE settings SET gift_stock = GREATEST(gift_stock - 1, 0), updated_at = now() WHERE id = 1
        `);
      }
    }
    if (kind === "bought") {
      await tx
        .update(customers)
        .set({ stage: "buyer", updatedAt: now })
        .where(eq(customers.id, customerId));
    }
  }

  const inserted = await tx.insert(outcomes).values({
    customerId,
    kind,
    note: note || null,
    voucherId: cycleVoucherId,
    attribution,
    idempotencyKey: idempotencyKey ?? null,
  }).returning({ id: outcomes.id });
  const outcomeId = inserted[0]?.id ?? null;

  // Terminal outcomes close the reminder line for this voucher cycle.
  if (cycleVoucherId && (kind === "returned" || kind === "bought" || kind === "lost")) {
    await cancelVoucherReminderPlans(tx, cycleVoucherId, `outcome_${kind}`);
  }

  await tx.insert(auditLog).values({
    action: `outcome.${kind}`,
    entity: "customer",
    entityId: customerId,
    meta: { locale, idempotencyKey: idempotencyKey ?? null },
  });
  return outcomeId;
}

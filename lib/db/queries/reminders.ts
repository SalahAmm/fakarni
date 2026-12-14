import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";

/**
 * Shared reminder reads for owner screens and tests.
 *
 * The owner Queue currently has a local read (`app/[locale]/admin/(protected)/
 * queue/queue-data.ts`); these queries are the shared, tested shape future
 * screens and metrics should use. Everything is read-only and filters deleted
 * customers.
 */

export type ReminderCounts = {
  /** Plans due now and still open, i.e. work the next tick will claim. */
  duePlans: number;
  /** Plans scheduled in the future (not yet due). */
  scheduledPlans: number;
  /** Manual WhatsApp tasks waiting for the owner. */
  queuedOwnerTasks: number;
  /** Manual WhatsApp tasks currently claimed by an owner (lease alive). */
  claimedOwnerTasks: number;
  /** Delivery attempts that ended in `failed` (retryable or terminal). */
  failedDeliveries: number;
  /** Customer touches (push sent / WhatsApp confirmed) since Algiers midnight. */
  reachedToday: number;
};

export async function getReminderCounts(now: Date = new Date()): Promise<ReminderCounts> {
  const result = await getReadDb().execute(sql`
    SELECT
      (
        SELECT count(*)::int FROM reminder_plans
        WHERE status IN ('scheduled', 'due', 'failed')
          AND due_at <= ${now.toISOString()}::timestamptz
          AND expires_at > ${now.toISOString()}::timestamptz
      ) AS due_plans,
      (
        SELECT count(*)::int FROM reminder_plans
        WHERE status = 'scheduled' AND due_at > ${now.toISOString()}::timestamptz
      ) AS scheduled_plans,
      (
        SELECT count(*)::int FROM whatsapp_outbox o
        JOIN customers c ON c.id = o.customer_id
        WHERE o.mode = 'manual' AND o.status = 'queued' AND c.deleted_at IS NULL
      ) AS queued_owner_tasks,
      (
        SELECT count(*)::int FROM whatsapp_outbox o
        JOIN customers c ON c.id = o.customer_id
        WHERE o.mode = 'manual'
          AND o.status = 'claimed'
          AND o.claim_expires_at > ${now.toISOString()}::timestamptz
          AND c.deleted_at IS NULL
      ) AS claimed_owner_tasks,
      (
        SELECT count(*)::int FROM reminder_deliveries d
        WHERE d.status = 'failed'
          AND d.updated_at > ${new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()}::timestamptz
      ) AS failed_deliveries,
      (
        SELECT count(*)::int FROM reminder_deliveries d
        WHERE d.status IN ('sent', 'delivered')
          AND d.sent_at >= (
            date_trunc('day', ${now.toISOString()}::timestamptz AT TIME ZONE 'Africa/Algiers')
            AT TIME ZONE 'Africa/Algiers'
          )
      ) AS reached_today
  `);
  const row = (result.rows[0] ?? {}) as Record<string, number | string>;
  return {
    duePlans: Number(row.due_plans ?? 0),
    scheduledPlans: Number(row.scheduled_plans ?? 0),
    queuedOwnerTasks: Number(row.queued_owner_tasks ?? 0),
    claimedOwnerTasks: Number(row.claimed_owner_tasks ?? 0),
    failedDeliveries: Number(row.failed_deliveries ?? 0),
    reachedToday: Number(row.reached_today ?? 0),
  };
}

export type ReminderDeliveryRow = {
  deliveryId: string;
  planId: string;
  customerId: string;
  customerName: string;
  publicToken: string;
  kind: string;
  channel: "push" | "whatsapp_manual" | "whatsapp_cloud";
  status: string;
  attempts: number;
  sentAt: string | null;
  confirmedAt: string | null;
  providerStatus: string | null;
  lastError: string | null;
  updatedAt: string;
};

/** Newest delivery attempts across both channels, for the owner activity list. */
export async function getRecentReminderDeliveries(limit = 20): Promise<ReminderDeliveryRow[]> {
  const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 100);
  const result = await getReadDb().execute(sql`
    SELECT
      d.id AS delivery_id,
      d.plan_id,
      p.kind,
      d.channel,
      d.status,
      d.attempts,
      d.sent_at,
      d.confirmed_at,
      d.provider_status,
      d.last_error,
      d.updated_at,
      p.customer_id,
      c.name,
      c.public_token
    FROM reminder_deliveries d
    JOIN reminder_plans p ON p.id = d.plan_id
    JOIN customers c ON c.id = p.customer_id
    WHERE c.deleted_at IS NULL
    ORDER BY d.updated_at DESC
    LIMIT ${safeLimit}::int
  `);
  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    deliveryId: String(row.delivery_id),
    planId: String(row.plan_id),
    customerId: String(row.customer_id),
    customerName: String(row.name),
    publicToken: String(row.public_token),
    kind: String(row.kind),
    channel: row.channel as ReminderDeliveryRow["channel"],
    status: String(row.status),
    attempts: Number(row.attempts ?? 0),
    sentAt: row.sent_at ? new Date(row.sent_at as string).toISOString() : null,
    confirmedAt: row.confirmed_at ? new Date(row.confirmed_at as string).toISOString() : null,
    providerStatus: row.provider_status ? String(row.provider_status) : null,
    lastError: row.last_error ? String(row.last_error) : null,
    updatedAt: new Date(row.updated_at as string).toISOString(),
  }));
}

export type ReminderFailureRow = {
  planId: string;
  customerId: string;
  customerName: string;
  publicToken: string;
  kind: string;
  status: string;
  attempts: number;
  dueAt: string;
  expiresAt: string;
  lastError: string | null;
  retryAt: string | null;
};

/** Open plans that failed or were skipped, with the honest machine reason. */
export async function getReminderFailures(limit = 20): Promise<ReminderFailureRow[]> {
  const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 100);
  const result = await getReadDb().execute(sql`
    SELECT
      p.id AS plan_id,
      p.customer_id,
      p.kind,
      p.status,
      p.attempts,
      p.due_at,
      p.expires_at,
      p.next_attempt_at,
      p.cancelled_reason,
      c.name,
      c.public_token,
      (
        SELECT d.last_error FROM reminder_deliveries d
        WHERE d.plan_id = p.id AND d.last_error IS NOT NULL
        ORDER BY d.updated_at DESC LIMIT 1
      ) AS last_error
    FROM reminder_plans p
    JOIN customers c ON c.id = p.customer_id
    WHERE p.status IN ('failed', 'skipped')
      AND c.deleted_at IS NULL
    ORDER BY p.updated_at DESC
    LIMIT ${safeLimit}::int
  `);
  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    planId: String(row.plan_id),
    customerId: String(row.customer_id),
    customerName: String(row.name),
    publicToken: String(row.public_token),
    kind: String(row.kind),
    status: String(row.status),
    attempts: Number(row.attempts ?? 0),
    dueAt: new Date(row.due_at as string).toISOString(),
    expiresAt: new Date(row.expires_at as string).toISOString(),
    lastError:
      (row.last_error ? String(row.last_error) : null) ??
      (row.cancelled_reason ? String(row.cancelled_reason) : null),
    retryAt: row.next_attempt_at ? new Date(row.next_attempt_at as string).toISOString() : null,
  }));
}

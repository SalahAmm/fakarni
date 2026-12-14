import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";

/**
 * Reminder + return metrics for owner screens and tests.
 *
 * The 48-hour return rate is the product's one metric and keeps the definition
 * already used by Today (`lib/db/queries/today.ts`): among the last 30 customers
 * captured at least 48 h ago, a return is any `returned` / `bought` / `gift_used`
 * outcome recorded between one hour and 48 hours after the claim. The only
 * change here is the ADR 0006 rule that reverted outcomes never count.
 */

export type ReturnRateMetrics = {
  completed: number;
  returned: number;
  /** Whole percent, 0 when nothing has completed yet. */
  returnRate: number;
  giftUsed: number;
};

export async function get48hReturnRate(): Promise<ReturnRateMetrics> {
  const result = await getReadDb().execute(sql`
    WITH completed AS (
      SELECT c.id, c.created_at
      FROM customers c
      WHERE c.deleted_at IS NULL
        AND c.created_at <= now() - interval '48 hours'
      ORDER BY c.created_at DESC
      LIMIT 30
    ),
    returned AS (
      SELECT count(DISTINCT c.id)::int AS total
      FROM completed c
      WHERE EXISTS (
        SELECT 1 FROM outcomes o
        WHERE o.customer_id = c.id
          AND o.kind IN ('returned', 'bought', 'gift_used')
          AND o.reverted_at IS NULL
          AND o.created_at >= c.created_at + interval '60 minutes'
          AND o.created_at <= c.created_at + interval '48 hours'
      )
    ),
    gift_used AS (
      SELECT count(DISTINCT c.id)::int AS total
      FROM completed c
      WHERE EXISTS (
        SELECT 1 FROM outcomes o
        WHERE o.customer_id = c.id
          AND o.kind = 'gift_used'
          AND o.reverted_at IS NULL
          AND o.created_at <= c.created_at + interval '48 hours'
      )
    )
    SELECT
      (SELECT count(*)::int FROM completed) AS completed,
      (SELECT total FROM returned) AS returned,
      (SELECT total FROM gift_used) AS gift_used
  `);
  const row = (result.rows[0] ?? {}) as Record<string, number | string>;
  const completed = Number(row.completed ?? 0);
  const returned = Number(row.returned ?? 0);
  return {
    completed,
    returned,
    returnRate: completed > 0 ? Math.round((returned / completed) * 100) : 0,
    giftUsed: Number(row.gift_used ?? 0),
  };
}

export type ReminderReachMetrics = {
  /** Push accepted by the push service (not a display claim). */
  pushAccepted: number;
  /** Manual WhatsApp the owner confirmed sending. */
  whatsappConfirmed: number;
  /** Cloud WhatsApp accepted by the provider (not a delivery claim). */
  whatsappCloudAccepted: number;
  /** Manual tasks still waiting for the owner (never counted as reach). */
  ownerQueued: number;
  /** Reached / (reached + still queued), whole percent. */
  reachRate: number;
  windowDays: number;
};

export async function getReminderReach(windowDays = 7): Promise<ReminderReachMetrics> {
  const days = Math.min(Math.max(1, Math.trunc(windowDays)), 90);
  const result = await getReadDb().execute(sql`
    SELECT
      count(*) FILTER (
        WHERE d.channel = 'push' AND d.status IN ('sent', 'delivered')
      )::int AS push_accepted,
      count(*) FILTER (
        WHERE d.channel = 'whatsapp_manual' AND d.confirmed_at IS NOT NULL
      )::int AS whatsapp_confirmed,
      count(*) FILTER (
        WHERE d.channel = 'whatsapp_cloud' AND d.status IN ('sent', 'delivered')
      )::int AS cloud_accepted,
      (
        SELECT count(*)::int FROM whatsapp_outbox o
        JOIN customers c ON c.id = o.customer_id
        WHERE o.mode = 'manual'
          AND o.status IN ('queued', 'claimed')
          AND o.created_at > now() - make_interval(days => ${days}::int)
          AND c.deleted_at IS NULL
      ) AS owner_queued
    FROM reminder_deliveries d
    WHERE d.created_at > now() - make_interval(days => ${days}::int)
  `);
  const row = (result.rows[0] ?? {}) as Record<string, number | string>;
  const pushAccepted = Number(row.push_accepted ?? 0);
  const whatsappConfirmed = Number(row.whatsapp_confirmed ?? 0);
  const whatsappCloudAccepted = Number(row.cloud_accepted ?? 0);
  const ownerQueued = Number(row.owner_queued ?? 0);
  const reached = pushAccepted + whatsappConfirmed + whatsappCloudAccepted;
  return {
    pushAccepted,
    whatsappConfirmed,
    whatsappCloudAccepted,
    ownerQueued,
    reachRate:
      reached + ownerQueued > 0 ? Math.round((reached / (reached + ownerQueued)) * 100) : 0,
    windowDays: days,
  };
}

export type OwnerResponseMetrics = {
  /** Median minutes from the task being queued to an owner claiming it. */
  medianClaimMinutes: number | null;
  /** Median minutes from the task being queued to the owner confirming sent. */
  medianConfirmMinutes: number | null;
  /** Manual tasks in the window used for the medians. */
  samples: number;
  windowDays: number;
};

function toMinutes(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return null;
  return Math.round((seconds / 60) * 10) / 10;
}

export async function getOwnerMedianResponse(windowDays = 30): Promise<OwnerResponseMetrics> {
  const days = Math.min(Math.max(1, Math.trunc(windowDays)), 180);
  const result = await getReadDb().execute(sql`
    SELECT
      percentile_cont(0.5) WITHIN GROUP (
        ORDER BY (extract(epoch FROM (o.claimed_at - o.created_at)))::double precision
      ) AS median_claim_seconds,
      percentile_cont(0.5) WITHIN GROUP (
        ORDER BY (extract(epoch FROM (d.confirmed_at - o.created_at)))::double precision
      ) AS median_confirm_seconds,
      count(*)::int AS samples
    FROM whatsapp_outbox o
    LEFT JOIN reminder_deliveries d
      ON d.plan_id = o.plan_id AND d.channel = 'whatsapp_manual'
    WHERE o.mode = 'manual'
      AND o.created_at > now() - make_interval(days => ${days}::int)
  `);
  const row = (result.rows[0] ?? {}) as Record<string, unknown>;
  return {
    medianClaimMinutes: toMinutes(row.median_claim_seconds),
    medianConfirmMinutes: toMinutes(row.median_confirm_seconds),
    samples: Number(row.samples ?? 0),
    windowDays: days,
  };
}

export type ReminderMetrics = {
  returnRate: ReturnRateMetrics;
  reach: ReminderReachMetrics;
  ownerResponse: OwnerResponseMetrics;
};

/** One call for the future owner metrics screen. */
export async function getReminderMetrics(): Promise<ReminderMetrics> {
  const [returnRate, reach, ownerResponse] = await Promise.all([
    get48hReturnRate(),
    getReminderReach(),
    getOwnerMedianResponse(),
  ]);
  return { returnRate, reach, ownerResponse };
}

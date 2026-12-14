import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import type { CampaignChannelId } from "@/lib/domain/messaging";

/**
 * Read models for the Messages lane screens (D3 owns the UI).
 *
 * Every number is computed server-side from the same tables the worker uses;
 * nothing here is a cached client counter.
 */

export type MessagingCounts = {
  pendingManual: number;
  scheduledToday: number;
  sending: number;
  scheduled: number;
  paused: number;
  failedDeliveries: number;
  sentToday: number;
};

export async function getMessagingCounts(now: Date = new Date()): Promise<MessagingCounts> {
  const result = await getReadDb().execute(sql`
    SELECT
      (
        SELECT count(*)::int FROM message_deliveries d
        JOIN campaigns c ON c.id = d.campaign_id
        WHERE d.channel = 'whatsapp_manual'
          AND d.status IN ('queued','claimed')
          AND c.status = 'sending'
      ) AS pending_manual,
      (
        SELECT count(*)::int FROM campaigns
        WHERE status = 'scheduled'
          AND scheduled_at >= (
            date_trunc('day', ${now.toISOString()}::timestamptz AT TIME ZONE 'Africa/Algiers')
            AT TIME ZONE 'Africa/Algiers'
          )
          AND scheduled_at < (
            date_trunc('day', ${now.toISOString()}::timestamptz AT TIME ZONE 'Africa/Algiers')
            AT TIME ZONE 'Africa/Algiers'
          ) + interval '1 day'
      ) AS scheduled_today,
      (SELECT count(*)::int FROM campaigns WHERE status = 'sending') AS sending,
      (SELECT count(*)::int FROM campaigns WHERE status = 'scheduled') AS scheduled,
      (SELECT count(*)::int FROM campaigns WHERE status = 'paused') AS paused,
      (
        SELECT count(*)::int FROM message_deliveries
        WHERE status = 'failed' AND updated_at > now() - interval '7 days'
      ) AS failed_deliveries,
      (
        SELECT count(*)::int FROM message_deliveries
        WHERE status IN ('sent','delivered','read')
          AND sent_at >= (
            date_trunc('day', ${now.toISOString()}::timestamptz AT TIME ZONE 'Africa/Algiers')
            AT TIME ZONE 'Africa/Algiers'
          )
      ) AS sent_today
  `);
  const row = (result.rows[0] ?? {}) as Record<string, unknown>;
  const num = (value: unknown) => Number(value ?? 0);
  return {
    pendingManual: num(row.pending_manual),
    scheduledToday: num(row.scheduled_today),
    sending: num(row.sending),
    scheduled: num(row.scheduled),
    paused: num(row.paused),
    failedDeliveries: num(row.failed_deliveries),
    sentToday: num(row.sent_today),
  };
}

export type CampaignSummaryRow = {
  id: string;
  titleAr: string;
  titleFr: string;
  channel: CampaignChannelId;
  type: string;
  status: string;
  total: number;
  sent: number;
  failed: number;
  scheduledAt: string | null;
  createdAt: string;
  finishedAt: string | null;
  spendCap: number | null;
  costEstimate: number;
};

export async function listCampaignSummaries(limit = 50): Promise<CampaignSummaryRow[]> {
  const safe = Math.min(Math.max(1, Math.trunc(limit)), 100);
  const result = await getReadDb().execute(sql`
    SELECT id, title_ar, title_fr, channel, type, status, total, sent, failed,
           scheduled_at, created_at, finished_at, spend_cap, cost_estimate
    FROM campaigns
    ORDER BY created_at DESC
    LIMIT ${safe}::int
  `);
  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    titleAr: String(row.title_ar ?? ""),
    titleFr: String(row.title_fr ?? ""),
    channel: row.channel as CampaignChannelId,
    type: String(row.type ?? "campaign"),
    status: String(row.status ?? "draft"),
    total: Number(row.total ?? 0),
    sent: Number(row.sent ?? 0),
    failed: Number(row.failed ?? 0),
    scheduledAt: row.scheduled_at ? new Date(row.scheduled_at as string).toISOString() : null,
    createdAt: new Date(row.created_at as string).toISOString(),
    finishedAt: row.finished_at ? new Date(row.finished_at as string).toISOString() : null,
    spendCap: row.spend_cap === null || row.spend_cap === undefined ? null : Number(row.spend_cap),
    costEstimate: Number(row.cost_estimate ?? 0),
  }));
}

export type DeliveryBucket = {
  status: string;
  count: number;
};

/** Counters shown on the live/results screen, including the skipped reasons. */
export async function getCampaignDeliveryBuckets(
  campaignId: string,
): Promise<{
  byStatus: DeliveryBucket[];
  skippedByReason: Array<{ reason: string; count: number }>;
}> {
  const [byStatus, reasons] = await Promise.all([
    getReadDb().execute(sql`
      SELECT status, count(*)::int AS count
      FROM message_deliveries
      WHERE campaign_id = ${campaignId}::uuid
      GROUP BY status
      ORDER BY status ASC
    `),
    getReadDb().execute(sql`
      SELECT coalesce(error, 'unknown') AS reason, count(*)::int AS count
      FROM message_deliveries
      WHERE campaign_id = ${campaignId}::uuid AND status = 'skipped'
      GROUP BY coalesce(error, 'unknown')
      ORDER BY count DESC
    `),
  ]);
  return {
    byStatus: (byStatus.rows as Array<Record<string, unknown>>).map((row) => ({
      status: String(row.status),
      count: Number(row.count ?? 0),
    })),
    skippedByReason: (reasons.rows as Array<Record<string, unknown>>).map((row) => ({
      reason: String(row.reason),
      count: Number(row.count ?? 0),
    })),
  };
}

export type CampaignDeliveryRow = {
  deliveryId: string;
  customerId: string;
  customerName: string;
  phoneMasked: string | null;
  locale: "ar" | "fr";
  channel: CampaignChannelId;
  status: string;
  attempts: number;
  providerStatus: string | null;
  providerMessageId: string | null;
  error: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  scheduledAt: string;
};

export async function listCampaignDeliveries(
  campaignId: string,
  options: { limit?: number; status?: string | null } = {},
): Promise<CampaignDeliveryRow[]> {
  const limit = Math.min(Math.max(1, Math.trunc(options.limit ?? 100)), 200);
  const statusFilter = options.status ? sql`AND d.status = ${options.status}` : sql``;
  const result = await getReadDb().execute(sql`
    SELECT d.id, d.customer_id, cu.name, cu.phone, cu.locale, d.channel, d.status,
           d.attempts, d.provider_status, d.provider_message_id, d.error,
           d.sent_at, d.delivered_at, d.read_at, d.scheduled_at
    FROM message_deliveries d
    JOIN customers cu ON cu.id = d.customer_id
    WHERE d.campaign_id = ${campaignId}::uuid ${statusFilter}
    ORDER BY d.created_at ASC
    LIMIT ${limit}::int
  `);
  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    deliveryId: String(row.id),
    customerId: String(row.customer_id),
    customerName: String(row.name ?? ""),
    phoneMasked: row.phone ? maskLast4(String(row.phone)) : null,
    locale: row.locale === "fr" ? "fr" : "ar",
    channel: row.channel as CampaignChannelId,
    status: String(row.status),
    attempts: Number(row.attempts ?? 0),
    providerStatus: row.provider_status ? String(row.provider_status) : null,
    providerMessageId: row.provider_message_id ? String(row.provider_message_id) : null,
    error: row.error ? String(row.error) : null,
    sentAt: row.sent_at ? new Date(row.sent_at as string).toISOString() : null,
    deliveredAt: row.delivered_at ? new Date(row.delivered_at as string).toISOString() : null,
    readAt: row.read_at ? new Date(row.read_at as string).toISOString() : null,
    scheduledAt: new Date(row.scheduled_at as string).toISOString(),
  }));
}

function maskLast4(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return `•••• ${digits.slice(-4)}`;
}

export type ManualQueueRow = {
  deliveryId: string;
  campaignId: string;
  customerId: string;
  customerName: string;
  phone: string;
  status: string;
  claimedAt: string | null;
  position: number;
};

/** The owner runner reads one card at a time from this ordered queue. */
export async function listManualQueue(
  campaignId: string | null = null,
  limit = 50,
): Promise<ManualQueueRow[]> {
  const safe = Math.min(Math.max(1, Math.trunc(limit)), 100);
  const filter = campaignId ? sql`AND d.campaign_id = ${campaignId}::uuid` : sql``;
  const result = await getReadDb().execute(sql`
    SELECT d.id, d.campaign_id, d.customer_id, cu.name, cu.phone, d.status, d.claimed_at,
           row_number() OVER (ORDER BY d.scheduled_at ASC, d.created_at ASC) AS position
    FROM message_deliveries d
    JOIN customers cu ON cu.id = d.customer_id
    JOIN campaigns c ON c.id = d.campaign_id
    WHERE d.channel = 'whatsapp_manual'
      AND d.status IN ('queued','claimed')
      AND c.status = 'sending'
      AND cu.deleted_at IS NULL
      ${filter}
    ORDER BY d.scheduled_at ASC, d.created_at ASC
    LIMIT ${safe}::int
  `);
  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    deliveryId: String(row.id),
    campaignId: String(row.campaign_id),
    customerId: String(row.customer_id),
    customerName: String(row.name ?? ""),
    phone: String(row.phone ?? ""),
    status: String(row.status),
    claimedAt: row.claimed_at ? new Date(row.claimed_at as string).toISOString() : null,
    position: Number(row.position ?? 0),
  }));
}

/** Recent opt-outs attributed to a window, for the results screen guardrail. */
export async function countRecentMarketingOptOuts(sinceDays = 7): Promise<number> {
  const result = await getReadDb().execute(sql`
    SELECT count(*)::int AS total
    FROM customers
    WHERE marketing_consent_source = 'webhook_stop'
      AND marketing_consent_at >= now() - make_interval(days => ${sinceDays}::int)
  `);
  return Number((result.rows[0] as Record<string, unknown> | undefined)?.total ?? 0);
}

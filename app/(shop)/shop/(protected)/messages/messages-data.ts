import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import {
  countRecentMarketingOptOuts,
  getCampaignDeliveryBuckets,
  getMessagingCounts,
  listCampaignDeliveries,
  listCampaignSummaries,
  listManualQueue,
  type CampaignDeliveryRow,
  type CampaignSummaryRow,
  type DeliveryBucket,
  type ManualQueueRow,
  type MessagingCounts,
} from "@/lib/db/queries/messaging";
import type { CampaignRecord } from "@/lib/notifications/messaging/campaigns";
import {
  loadMessagingSettings,
  getCampaignRecord,
  type MessagingSettingsSnapshot,
} from "@/lib/notifications/messaging/campaigns";
import { listTemplates } from "@/lib/notifications/messaging/templates";

/**
 * Read models for the owner Messages lane (D3 `03-messaging.md`).
 *
 * E4 owns `lib/db/queries/messaging.ts` and the engine; this module only adds
 * the few aggregate reads the screens need (playbook readiness, last activity,
 * marketing-consent counts) and keeps all numbers server-computed. Nothing
 * here writes, schedules or sends.
 */

export type ReminderPlaybookState = {
  enabled: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  sent24h: number;
  pendingOutbox: number;
};

export type MarketingConsentCounts = {
  whatsapp: number;
  push: number;
};

export type TemplateSummary = {
  groups: number;
  approved: number;
  pending: number;
  missingPair: number;
};

export type MessagesHomeData = {
  snapshot: MessagingSettingsSnapshot | null;
  counts: MessagingCounts;
  drafts: number;
  latestDraftId: string | null;
  campaigns: CampaignSummaryRow[];
  reminder: ReminderPlaybookState;
  consented: MarketingConsentCounts;
  templates: TemplateSummary;
};

function iso(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value as string);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function toInt(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

/**
 * Reminder playbook readiness. The 48-hour engine stays read-only here: this
 * only reports its flag, its last successful run, the next computed instant and
 * the pending manual outbox rows (never a second implementation of the engine).
 */
export async function getReminderPlaybookState(
  now: Date = new Date(),
): Promise<ReminderPlaybookState> {
  const snapshot = await loadMessagingSettings();
  const leadHours = snapshot?.settings.reminderLeadHours ?? 12;
  const result = await getReadDb().execute(sql`
    SELECT
      (
        SELECT max(sent_at) FROM reminder_deliveries
        WHERE status IN ('sent', 'delivered') AND sent_at IS NOT NULL
      ) AS last_run_at,
      (
        SELECT count(*)::int FROM reminder_deliveries
        WHERE status IN ('sent', 'delivered')
          AND created_at >= ${now.toISOString()}::timestamptz - interval '24 hours'
      ) AS sent_24h,
      (
        SELECT min(v.expires_at - make_interval(hours => ${leadHours}::int))
        FROM vouchers v
        WHERE v.used_at IS NULL
          AND v.expires_at > ${now.toISOString()}::timestamptz
          AND v.expires_at - make_interval(hours => ${leadHours}::int)
            > ${now.toISOString()}::timestamptz
      ) AS next_run_at,
      (
        SELECT count(*)::int FROM whatsapp_outbox
        WHERE mode = 'manual' AND status IN ('queued', 'claimed')
      ) AS pending_outbox
  `);
  const row = (result.rows[0] ?? {}) as Record<string, unknown>;
  return {
    enabled: snapshot ? snapshot.settings.reminderEnabled : false,
    lastRunAt: iso(row.last_run_at),
    nextRunAt: iso(row.next_run_at),
    sent24h: toInt(row.sent_24h),
    pendingOutbox: toInt(row.pending_outbox),
  };
}

/**
 * Live marketing-consent counts (WhatsApp and push are separate consents, and
 * neither is the transactional claim flag). Deleted and test rows are excluded,
 * exactly like the audience classifier.
 */
export async function getMarketingConsentCounts(): Promise<MarketingConsentCounts> {
  const result = await getReadDb().execute(sql`
    SELECT
      count(*) FILTER (WHERE c.marketing_whatsapp_opt_in = true)::int AS whatsapp,
      count(*) FILTER (WHERE c.marketing_push_opt_in = true)::int AS push
    FROM customers c
    WHERE c.deleted_at IS NULL AND c.is_test = false
  `);
  const row = (result.rows[0] ?? {}) as Record<string, unknown>;
  return { whatsapp: toInt(row.whatsapp), push: toInt(row.push) };
}

/** Template library status, grouped by the AR/FR pair the library shows. */
export async function getTemplateSummary(): Promise<TemplateSummary> {
  const groups = await listTemplates();
  let approved = 0;
  let pending = 0;
  let missingPair = 0;
  for (const group of groups) {
    const rows = Object.values(group.rows).filter(Boolean);
    if (!group.rows.ar || !group.rows.fr) missingPair += 1;
    if (rows.some((row) => row?.providerStatus === "approved")) approved += 1;
    if (rows.some((row) => row?.providerStatus === "pending")) pending += 1;
  }
  return { groups: groups.length, approved, pending, missingPair };
}

export async function getMessagesHomeData(now: Date = new Date()): Promise<MessagesHomeData> {
  const [snapshot, counts, campaigns, reminder, consented, templates] = await Promise.all([
    loadMessagingSettings(),
    getMessagingCounts(now),
    listCampaignSummaries(20),
    getReminderPlaybookState(now),
    getMarketingConsentCounts(),
    getTemplateSummary(),
  ]);

  const draftRows = await getReadDb().execute(sql`
    SELECT count(*)::int AS drafts,
           (
             SELECT id FROM campaigns
             WHERE status = 'draft'
             ORDER BY created_at DESC
             LIMIT 1
           ) AS latest_draft_id
    FROM campaigns
    WHERE status = 'draft'
  `);
  const draftRow = (draftRows.rows[0] ?? {}) as Record<string, unknown>;

  return {
    snapshot,
    counts,
    drafts: toInt(draftRow.drafts),
    latestDraftId: draftRow.latest_draft_id ? String(draftRow.latest_draft_id) : null,
    campaigns,
    reminder,
    consented,
    templates,
  };
}

export type SerializedCampaign = Omit<
  CampaignRecord,
  "createdAt" | "startedAt" | "finishedAt" | "scheduledAt" | "approvedAt"
> & {
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  scheduledAt: string | null;
  approvedAt: string | null;
};

export function serializeCampaign(record: CampaignRecord): SerializedCampaign {
  return {
    ...record,
    createdAt: record.createdAt.toISOString(),
    startedAt: record.startedAt ? record.startedAt.toISOString() : null,
    finishedAt: record.finishedAt ? record.finishedAt.toISOString() : null,
    scheduledAt: record.scheduledAt ? record.scheduledAt.toISOString() : null,
    approvedAt: record.approvedAt ? record.approvedAt.toISOString() : null,
  };
}

export type CampaignDetailData = {
  campaign: SerializedCampaign;
  byStatus: DeliveryBucket[];
  skippedByReason: Array<{ reason: string; count: number }>;
  deliveries: CampaignDeliveryRow[];
  manualQueue: ManualQueueRow[];
  lastActivityAt: string | null;
  optOuts7d: number;
};

/**
 * One campaign: exact delivery buckets, the first recipient rows, the manual
 * queue position and the last worker touch (for the honest stalled state).
 */
export async function getCampaignDetail(
  campaignId: string,
  now: Date = new Date(),
): Promise<CampaignDetailData | null> {
  const record = await getCampaignRecord(campaignId);
  if (!record) return null;

  const [buckets, deliveries, manualQueue, lastActivity, optOuts7d] = await Promise.all([
    getCampaignDeliveryBuckets(campaignId),
    listCampaignDeliveries(campaignId, { limit: 100 }),
    record.channel === "whatsapp_manual" ? listManualQueue(campaignId, 20) : Promise.resolve([]),
    getReadDb().execute(sql`
      SELECT max(updated_at) AS last_activity_at
      FROM message_deliveries
      WHERE campaign_id = ${campaignId}::uuid
    `),
    countRecentMarketingOptOuts(7),
  ]);
  const activityRow = (lastActivity.rows[0] ?? {}) as Record<string, unknown>;

  return {
    campaign: serializeCampaign(record),
    byStatus: buckets.byStatus,
    skippedByReason: buckets.skippedByReason,
    deliveries,
    manualQueue,
    lastActivityAt: iso(activityRow.last_activity_at),
    optOuts7d: optOuts7d,
  };
}

export type ManualLaneData = {
  pending: number;
  campaigns: Array<{ campaignId: string; titleAr: string; titleFr: string; pending: number }>;
};

/** Cross-campaign manual queue (the owner runner shows it one card at a time). */
export async function getManualLaneData(): Promise<ManualLaneData> {
  const result = await getReadDb().execute(sql`
    SELECT d.campaign_id, c.title_ar, c.title_fr, count(*)::int AS pending
    FROM message_deliveries d
    JOIN campaigns c ON c.id = d.campaign_id
    JOIN customers cu ON cu.id = d.customer_id
    WHERE d.channel = 'whatsapp_manual'
      AND d.status IN ('queued', 'claimed')
      AND c.status = 'sending'
      AND cu.deleted_at IS NULL
    GROUP BY d.campaign_id, c.title_ar, c.title_fr
    ORDER BY min(d.scheduled_at) ASC
    LIMIT 20
  `);
  const rows = (result.rows as Array<Record<string, unknown>>).map((row) => ({
    campaignId: String(row.campaign_id),
    titleAr: String(row.title_ar ?? ""),
    titleFr: String(row.title_fr ?? ""),
    pending: toInt(row.pending),
  }));
  return { pending: rows.reduce((sum, row) => sum + row.pending, 0), campaigns: rows };
}

/** The `?draft=` composer state: a draft campaign and its frozen audience. */
export async function getDraftForComposer(campaignId: string): Promise<CampaignRecord | null> {
  const record = await getCampaignRecord(campaignId);
  if (!record || record.status !== "draft") return null;
  return record;
}

import "server-only";

import { and, eq, inArray, lte, sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import {
  campaigns,
  messageDeliveries,
  settings,
  type Campaign,
  type Settings,
} from "@/lib/db/schema";
import { getSettingsRow } from "@/lib/db/queries/public";
import { cardUrl } from "@/lib/domain/urls";
import type { Locale } from "@/lib/domain/locales";
import {
  approvedTemplateLocales,
  clampScheduledInstant,
  evaluateMessagingGates,
  estimateCampaignCostDa,
  isSendWindowInstant,
  isTemplateApproved,
  nextSendWindowInstant,
  type AudienceSummary,
  type CampaignChannelId,
  type ExclusionCounts,
  type MessagingGateResult,
} from "@/lib/domain/messaging";
import {
  buildAudienceSnapshot,
  resolveAudience,
  sendableCandidates,
  type AudienceInput,
  type AudienceResolution,
} from "@/lib/notifications/messaging/audience";
import { renderCampaignContent, validateCampaignCopy } from "@/lib/notifications/messaging/content";
import { loadTemplatePair } from "@/lib/notifications/messaging/templates";
import { createManualTaskProvider } from "@/lib/notifications/providers/manual";
import { createGraphWhatsAppProvider } from "@/lib/notifications/providers/whatsapp-cloud";
import { getVapidConfig } from "@/lib/env";
import {
  getWhatsAppWebhookSecrets,
  isWhatsAppCloudConfigured,
} from "@/lib/notifications/channels/whatsapp-cloud";

// ── Result and record types ────────────────────────────────────────────────

export type CampaignRecord = {
  id: string;
  titleAr: string;
  titleFr: string;
  bodyAr: string;
  bodyFr: string;
  url: string | null;
  channel: CampaignChannelId;
  type: "campaign" | "automation";
  segment: string;
  status: Campaign["status"];
  total: number;
  sent: number;
  failed: number;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  templateId: string | null;
  scheduledAt: Date | null;
  timezone: string;
  createdById: string | null;
  approvedById: string | null;
  approvedAt: Date | null;
  provider: string | null;
  costEstimate: number;
  spendCap: number | null;
  audience: Record<string, unknown> | null;
};

export type CampaignBlockedError =
  | "invalid"
  | "not_found"
  | "not_draft"
  | "not_schedulable"
  | "kill_switch"
  | "outside_window"
  | "zero_sendable"
  | "manual_too_many"
  | "gates_blocked"
  | "pause_reason_missing";

export type CampaignActionFailure = {
  ok: false;
  error: CampaignBlockedError;
  reason?: string;
  gates?: MessagingGateResult;
  preview?: CampaignPreview;
};

export type CampaignAudienceInput = AudienceInput & {
  templateValues?: Record<string, string> | null;
};

export type CampaignDraftInput = {
  titleAr: string;
  titleFr: string;
  bodyAr: string;
  bodyFr: string;
  url: string | null;
  channel: CampaignChannelId;
  templateId: string | null;
  audience: CampaignAudienceInput;
  costEstimate: number;
  spendCap: number | null;
  createdById: string | null;
};

export type ChannelPreview = {
  channel: CampaignChannelId;
  sendable: number;
  excluded: ExclusionCounts;
  available: boolean;
  reason: string | null;
  languages: Locale[];
};

export type CampaignPreview = {
  selected: number;
  excluded: ExclusionCounts;
  sendable: Record<CampaignChannelId, number>;
  perChannel: AudienceSummary["perChannel"];
  languageSplit: { ar: number; fr: number };
  truncated: boolean;
  channel: CampaignChannelId;
  currentChannel: ChannelPreview;
  gates: MessagingGateResult;
  cost: { known: boolean; amountDa: number | null };
  manualCapExceeded: boolean;
  zeroSendable: boolean;
  /** Cloud needs one successful test-to-self per template + locale first. */
  testRequired: boolean;
  storedSnapshot: Record<string, unknown> | null;
};

function mapCampaign(row: Campaign): CampaignRecord {
  return {
    id: row.id,
    titleAr: row.titleAr,
    titleFr: row.titleFr,
    bodyAr: row.bodyAr,
    bodyFr: row.bodyFr,
    url: row.url,
    channel: row.channel as CampaignChannelId,
    type: row.type === "automation" ? "automation" : "campaign",
    segment: row.segment,
    status: row.status as CampaignRecord["status"],
    total: row.total,
    sent: row.sent,
    failed: row.failed,
    createdAt: row.createdAt,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    templateId: row.templateId,
    scheduledAt: row.scheduledAt,
    timezone: row.timezone,
    createdById: row.createdById,
    approvedById: row.approvedById,
    approvedAt: row.approvedAt,
    provider: row.provider,
    costEstimate: row.costEstimate,
    spendCap: row.spendCap,
    audience: row.audience,
  };
}

export async function getCampaignRecord(id: string): Promise<CampaignRecord | null> {
  const rows = await getReadDb().select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
  return rows[0] ? mapCampaign(rows[0]) : null;
}

export async function listCampaignRecords(limit = 50): Promise<CampaignRecord[]> {
  const safe = Math.min(Math.max(1, Math.trunc(limit)), 100);
  const rows = await getReadDb()
    .select()
    .from(campaigns)
    .orderBy(sql`${campaigns.createdAt} DESC`)
    .limit(safe);
  return rows.map(mapCampaign);
}

// ── Runtime configuration snapshot ─────────────────────────────────────────

export type MessagingSettingsSnapshot = {
  settings: Settings;
  killSwitch: boolean;
  pushEnabled: boolean;
  pushConfigured: boolean;
  whatsappManualEnabled: boolean;
  whatsappCloudEnabled: boolean;
  whatsappCloudConfigured: boolean;
  webhookConfigured: boolean;
};

export async function loadMessagingSettings(): Promise<MessagingSettingsSnapshot | null> {
  const settings = await getSettingsRow();
  if (!settings) return null;
  return {
    settings,
    killSwitch: settings.messagingKillSwitch,
    pushEnabled: settings.pushChannelEnabled,
    pushConfigured: Boolean(getVapidConfig()),
    whatsappManualEnabled: settings.whatsappManualEnabled,
    whatsappCloudEnabled: settings.whatsappCloudEnabled,
    whatsappCloudConfigured: isWhatsAppCloudConfigured(),
    webhookConfigured: Boolean(getWhatsAppWebhookSecrets().appSecret),
  };
}

async function countAcceptedCloudThisMonth(now: Date): Promise<number> {
  const result = await getReadDb().execute(sql`
    SELECT count(*)::int AS total
    FROM message_deliveries
    WHERE channel = 'whatsapp_cloud'
      AND status IN ('sent', 'delivered', 'read')
      AND sent_at >= (
        date_trunc('month', ${now.toISOString()}::timestamptz AT TIME ZONE 'Africa/Algiers')
        AT TIME ZONE 'Africa/Algiers'
      )
  `);
  const row = result.rows[0] as { total?: number | string } | undefined;
  return Number(row?.total ?? 0);
}

// ── Preview ────────────────────────────────────────────────────────────────

type PreviewInput = {
  channel: CampaignChannelId;
  audience: CampaignAudienceInput;
  templateId: string | null;
  category: "utility" | "marketing";
  costEstimate: number;
  spendCap: number | null;
  /** Existing campaign total used to derive the per-message estimate. */
  plannedTotal?: number;
  excludeCampaignId?: string | null;
};

function templateValuesFor(
  campaignValues: Record<string, string> | null | undefined,
  snapshot: MessagingSettingsSnapshot,
): Record<string, string> {
  return {
    name: "—",
    shop: snapshot.settings.shopNameAr,
    gift: snapshot.settings.giftNameAr,
    ...campaignValues,
  };
}

/**
 * Computes the server counts, exclusions, gates and cost for a composer/review.
 *
 * The client never supplies counts: `selected`, `sendable` and every exclusion
 * bucket are recomputed here, and the same classifier runs again at dispatch.
 */
export async function previewCampaign(
  input: PreviewInput,
  options: { resolution?: AudienceResolution; now?: Date } = {},
): Promise<CampaignPreview | null> {
  const snapshot = await loadMessagingSettings();
  if (!snapshot) return null;
  const now = options.now ?? new Date();

  let resolution = options.resolution;
  if (!resolution) {
    resolution = await resolveAudience(input.audience, {
      now,
      excludeCampaignId: input.excludeCampaignId ?? null,
    });
  }
  if (!resolution) return null;

  const channelSendable = sendableCandidates(resolution, input.channel, now);
  const languages = [...new Set(channelSendable.map((candidate) => candidate.locale))];
  const templateId = input.templateId;
  const templatePair = templateId ? await loadTemplatePair(templateId) : null;

  const plannedTotal =
    input.plannedTotal && input.plannedTotal > 0 ? input.plannedTotal : channelSendable.length;
  const projectedCostDa = estimateCampaignCostDa({
    channel: input.channel,
    sendable: channelSendable.length,
    costEstimate: input.costEstimate,
    total: plannedTotal,
  });

  const unitCost =
    input.costEstimate > 0 && plannedTotal > 0 ? input.costEstimate / plannedTotal : null;
  const spentThisMonthDa =
    input.channel === "whatsapp_cloud" && unitCost !== null
      ? (await countAcceptedCloudThisMonth(now)) * unitCost
      : 0;

  const primaryTemplate = templatePair?.primary ?? null;
  const values = templateValuesFor(input.audience.templateValues, snapshot);
  const templateVariables = primaryTemplate?.variables ?? [];
  const variablesComplete = templateVariables.every((name) => Boolean(values[name]?.trim()));

  const gates = evaluateMessagingGates({
    channel: input.channel,
    killSwitch: snapshot.killSwitch,
    inSendWindow: isSendWindowInstant(now),
    whatsappCloudEnabled: snapshot.whatsappCloudEnabled,
    whatsappCloudConfigured: snapshot.whatsappCloudConfigured,
    webhookConfigured: snapshot.webhookConfigured,
    template: {
      present: Boolean(templatePair?.pair && Object.keys(templatePair.pair).length > 0),
      approvedForLocales: templatePair
        ? approvedTemplateLocales(templatePair.pair, input.category)
        : [],
      audienceLocales: languages,
      category: primaryTemplate?.category ?? input.category,
      requiredCategory: input.category,
      variablesComplete,
    },
    consentComplete: channelSendable.length > 0,
    spendCapDa: input.spendCap,
    projectedCostDa,
    spentThisMonthDa,
  });

  const manualCapExceeded = input.channel === "whatsapp_manual" && channelSendable.length > 20;

  const testRequired =
    input.channel === "whatsapp_cloud" && templateId
      ? !(await hasSuccessfulTemplateTest(templateId, languages))
      : false;

  return {
    selected: resolution.selected,
    excluded: resolution.excluded,
    sendable: resolution.sendable,
    perChannel: resolution.perChannel,
    languageSplit: resolution.languageSplit,
    truncated: resolution.truncated,
    channel: input.channel,
    currentChannel: {
      channel: input.channel,
      sendable: channelSendable.length,
      excluded: resolution.perChannel[input.channel].excluded,
      available: channelAvailability(input.channel, snapshot, gates, manualCapExceeded),
      reason: channelAvailabilityReason(input.channel, snapshot, gates, manualCapExceeded),
      languages,
    },
    gates,
    cost: {
      known: projectedCostDa !== null,
      amountDa: projectedCostDa,
    },
    manualCapExceeded,
    zeroSendable: channelSendable.length === 0,
    testRequired,
    storedSnapshot: null,
  };
}

/**
 * True when every required locale already got a successful test-to-self for
 * this template (recorded by the test action in `audit_log`). The first Cloud
 * campaign for a template+locale is blocked until that test exists.
 */
async function hasSuccessfulTemplateTest(templateId: string, locales: Locale[]): Promise<boolean> {
  if (locales.length === 0) return true;
  const result = await getReadDb().execute(sql`
    SELECT count(*)::int AS total
    FROM audit_log
    WHERE action = 'campaign.test'
      AND meta->>'templateId' = ${templateId}
      AND meta->>'ok' = 'true'
      AND meta->>'locale' = ANY(${locales}::text[])
  `);
  const tested = Number((result.rows[0] as Record<string, unknown> | undefined)?.total ?? 0);
  return tested >= locales.length;
}

function channelAvailability(
  channel: CampaignChannelId,
  snapshot: MessagingSettingsSnapshot,
  gates: MessagingGateResult,
  manualCapExceeded: boolean,
): boolean {
  if (snapshot.killSwitch) return false;
  if (channel === "push") return snapshot.pushEnabled && snapshot.pushConfigured;
  if (channel === "whatsapp_manual") return snapshot.whatsappManualEnabled && !manualCapExceeded;
  return gates.ready;
}

function channelAvailabilityReason(
  channel: CampaignChannelId,
  snapshot: MessagingSettingsSnapshot,
  gates: MessagingGateResult,
  manualCapExceeded: boolean,
): string | null {
  if (snapshot.killSwitch) return "kill_switch";
  if (channel === "push") {
    if (!snapshot.pushEnabled) return "push_disabled";
    if (!snapshot.pushConfigured) return "push_not_configured";
    return null;
  }
  if (channel === "whatsapp_manual") {
    if (!snapshot.whatsappManualEnabled) return "whatsapp_disabled";
    if (manualCapExceeded) return "manual_too_many";
    return null;
  }
  if (gates.blockers.length > 0) return gates.blockers[0] ?? null;
  return gates.gates.find((gate) => !gate.ok)?.reason ?? null;
}

// ── Draft create / update ─────────────────────────────────────────────────

/** Creates a draft campaign with the frozen audience snapshot. No delivery rows
 * exist yet: planning happens only when the owner starts/schedules the send.
 */
export async function createCampaignDraft(
  input: CampaignDraftInput,
  options: { now?: Date } = {},
): Promise<{ ok: true; campaign: CampaignRecord } | CampaignActionFailure> {
  const now = options.now ?? new Date();
  const snapshot = await loadMessagingSettings();
  if (!snapshot) return { ok: false, error: "invalid" };

  const copy = validateCampaignCopy({
    channel: input.channel,
    titleAr: input.titleAr,
    titleFr: input.titleFr,
    bodyAr: input.bodyAr,
    bodyFr: input.bodyFr,
    url: input.url,
    templateValues: input.audience.templateValues,
  });
  if (!copy.ok) return { ok: false, error: "invalid", reason: copy.errors.join(",") };

  const resolution = await resolveAudience(input.audience, { now });
  const audience = {
    ...buildAudienceSnapshot({
      audience: input.audience,
      resolution,
      now,
    }),
    templateValues: input.audience.templateValues ?? null,
  };

  const inserted = await getWriteDb()
    .insert(campaigns)
    .values({
      titleAr: input.titleAr.trim(),
      titleFr: input.titleFr.trim(),
      bodyAr: input.bodyAr.trim(),
      bodyFr: input.bodyFr.trim(),
      url: input.url,
      segment: input.audience.segment,
      status: "draft",
      channel: input.channel,
      type: "campaign",
      audience,
      templateId: input.templateId,
      timezone: "Africa/Algiers",
      createdById: input.createdById,
      provider: input.channel === "whatsapp_cloud" ? "meta" : null,
      costEstimate: Math.max(0, Math.trunc(input.costEstimate)),
      spendCap: input.spendCap,
    })
    .returning();

  const row = inserted[0];
  if (!row) return { ok: false, error: "invalid" };
  return { ok: true, campaign: mapCampaign(row) };
}

/** Edits a draft only; a scheduled/sending campaign is never rewritten. */
export async function updateCampaignDraft(
  campaignId: string,
  input: CampaignDraftInput,
  options: { now?: Date } = {},
): Promise<{ ok: true; campaign: CampaignRecord } | CampaignActionFailure> {
  const now = options.now ?? new Date();
  const current = await getCampaignRecord(campaignId);
  if (!current) return { ok: false, error: "not_found" };
  if (current.status !== "draft") return { ok: false, error: "not_draft" };

  const copy = validateCampaignCopy({
    channel: input.channel,
    titleAr: input.titleAr,
    titleFr: input.titleFr,
    bodyAr: input.bodyAr,
    bodyFr: input.bodyFr,
    url: input.url,
    templateValues: input.audience.templateValues,
  });
  if (!copy.ok) return { ok: false, error: "invalid", reason: copy.errors.join(",") };

  const resolution = await resolveAudience(input.audience, {
    now,
    excludeCampaignId: campaignId,
  });
  const audience = {
    ...buildAudienceSnapshot({ audience: input.audience, resolution, now }),
    templateValues: input.audience.templateValues ?? null,
  };
  const updated = await getWriteDb()
    .update(campaigns)
    .set({
      titleAr: input.titleAr.trim(),
      titleFr: input.titleFr.trim(),
      bodyAr: input.bodyAr.trim(),
      bodyFr: input.bodyFr.trim(),
      url: input.url,
      segment: input.audience.segment,
      channel: input.channel,
      audience,
      templateId: input.templateId,
      costEstimate: Math.max(0, Math.trunc(input.costEstimate)),
      spendCap: input.spendCap,
    })
    .where(and(eq(campaigns.id, campaignId), eq(campaigns.status, "draft")))
    .returning();
  const row = updated[0];
  if (!row) return { ok: false, error: "not_draft" };
  return { ok: true, campaign: mapCampaign(row) };
}

// ── Scheduling ────────────────────────────────────────────────────────────

export type ScheduleResult =
  | { ok: true; campaign: CampaignRecord; scheduledAt: Date; shifted: boolean }
  | CampaignActionFailure;

/**
 * Schedules a draft campaign inside 09:00–19:00 Algiers, auto-shifting with a
 * visible reason when the chosen instant is outside the window.
 */
export async function scheduleCampaign(
  campaignId: string,
  scheduledAt: Date,
  options: { now?: Date } = {},
): Promise<ScheduleResult> {
  const now = options.now ?? new Date();
  const snapshot = await loadMessagingSettings();
  if (!snapshot) return { ok: false, error: "invalid" };
  if (snapshot.killSwitch) return { ok: false, error: "kill_switch", reason: "kill_switch" };

  const current = await getCampaignRecord(campaignId);
  if (!current) return { ok: false, error: "not_found" };
  if (current.status !== "draft" && current.status !== "scheduled") {
    return { ok: false, error: "not_schedulable" };
  }

  const preview = await previewCampaign(
    {
      channel: current.channel,
      audience: audienceInputOf(current),
      templateId: current.templateId,
      category: "marketing",
      costEstimate: current.costEstimate,
      spendCap: current.spendCap,
      excludeCampaignId: current.id,
    },
    { now },
  );
  if (!preview) return { ok: false, error: "invalid" };
  if (preview.zeroSendable) {
    return { ok: false, error: "zero_sendable", preview };
  }
  if (preview.manualCapExceeded) {
    return { ok: false, error: "manual_too_many", preview };
  }

  const clamped = clampScheduledInstant(scheduledAt, now);
  const updated = await getWriteDb()
    .update(campaigns)
    .set({
      status: "scheduled",
      scheduledAt: clamped.at,
      audience: {
        ...(current.audience ?? {}),
        snapshot: {
          selected: preview.selected,
          excluded: preview.excluded,
          sendable: preview.sendable,
          languageSplit: preview.languageSplit,
        },
        snapshotAt: now.toISOString(),
      },
    })
    .where(and(eq(campaigns.id, campaignId), inArray(campaigns.status, ["draft", "scheduled"])))
    .returning();
  const row = updated[0];
  if (!row) return { ok: false, error: "not_schedulable" };
  return {
    ok: true,
    campaign: mapCampaign(row),
    scheduledAt: clamped.at,
    shifted: clamped.shifted,
  };
}

function audienceInputOf(campaign: CampaignRecord): CampaignAudienceInput {
  const stored = (campaign.audience ?? {}) as {
    kind?: string;
    segment?: string;
    customerIds?: unknown;
    savedSegmentId?: unknown;
    templateValues?: unknown;
  };
  const segment =
    stored.segment === "visitors" || stored.segment === "buyers"
      ? stored.segment
      : campaign.segment === "visitors" || campaign.segment === "buyers"
        ? campaign.segment
        : "all";
  return {
    segment,
    customerIds: Array.isArray(stored.customerIds)
      ? stored.customerIds.filter((value): value is string => typeof value === "string")
      : null,
    savedSegmentId: typeof stored.savedSegmentId === "string" ? stored.savedSegmentId : null,
    templateValues:
      stored.templateValues && typeof stored.templateValues === "object"
        ? (stored.templateValues as Record<string, string>)
        : null,
  };
}

// ── Planning and starting ─────────────────────────────────────────────────

export type StartCampaignResult =
  | {
      ok: true;
      campaign: CampaignRecord;
      planned: number;
      sendable: number;
      skippedDuplicates: number;
    }
  | (CampaignActionFailure & { failedCampaign?: boolean });

type PlannedDelivery = {
  campaignId: string;
  customerId: string;
  channel: CampaignChannelId;
  subscriptionId: string | null;
  phone: string | null;
  idempotencyKey: string;
  scheduledAt: Date;
  meta: Record<string, unknown>;
};

/**
 * Plans one delivery row per recipient/channel (push: per device), then starts
 * the campaign. The unique `idempotency_key` makes a second call a no-op even
 * under a duplicated cron tick or a double send-now click.
 */
async function planAndStart(
  campaign: CampaignRecord,
  options: { now: Date; actorStaffId: string | null; source: "manual" | "schedule" | "retry" },
): Promise<StartCampaignResult> {
  const { now } = options;
  const snapshot = await loadMessagingSettings();
  if (!snapshot) return { ok: false, error: "invalid" };
  if (snapshot.killSwitch) {
    return { ok: false, error: "kill_switch", reason: "kill_switch" };
  }

  const audienceInput = audienceInputOf(campaign);
  const resolution = await resolveAudience(audienceInput, {
    now,
    excludeCampaignId: campaign.id,
  });
  const preview = await previewCampaign(
    {
      channel: campaign.channel,
      audience: audienceInput,
      templateId: campaign.templateId,
      category: "marketing",
      costEstimate: campaign.costEstimate,
      spendCap: campaign.spendCap,
      plannedTotal: campaign.total,
      excludeCampaignId: campaign.id,
    },
    { now, resolution },
  );
  if (!preview) return { ok: false, error: "invalid" };

  if (preview.zeroSendable) {
    return { ok: false, error: "zero_sendable", preview };
  }
  if (preview.manualCapExceeded) {
    return { ok: false, error: "manual_too_many", preview };
  }

  const blockStart = async (
    error: CampaignBlockedError,
    reason: string,
  ): Promise<StartCampaignResult> => {
    const permanent =
      error === "gates_blocked" || error === "manual_too_many" || error === "zero_sendable";
    if (options.source === "schedule" && permanent) {
      await getWriteDb()
        .update(campaigns)
        .set({
          status: "failed",
          finishedAt: now,
          audience: {
            ...(campaign.audience ?? {}),
            pauseReason: reason,
            failedAt: now.toISOString(),
          },
        })
        .where(and(eq(campaigns.id, campaign.id), eq(campaigns.status, "scheduled")));
      return { ok: false, error, reason, preview, gates: preview.gates, failedCampaign: true };
    }
    return { ok: false, error, reason, preview, gates: preview.gates };
  };

  if (campaign.channel === "whatsapp_cloud" && !preview.gates.ready) {
    return blockStart(
      "gates_blocked",
      preview.gates.blockers[0] ??
        preview.gates.gates.find((gate) => !gate.ok)?.reason ??
        "gates_blocked",
    );
  }
  if (campaign.channel === "whatsapp_cloud" && preview.testRequired) {
    return blockStart("gates_blocked", "test_required");
  }
  if (campaign.channel === "push" && (!snapshot.pushEnabled || !snapshot.pushConfigured)) {
    return blockStart(
      "gates_blocked",
      !snapshot.pushEnabled ? "push_disabled" : "push_not_configured",
    );
  }
  if (campaign.channel === "whatsapp_manual" && !snapshot.whatsappManualEnabled) {
    return blockStart("gates_blocked", "whatsapp_disabled");
  }

  const templatePair = campaign.templateId ? await loadTemplatePair(campaign.templateId) : null;
  const templateContentPair = templatePair?.contentPair ?? null;
  const manualProvider = createManualTaskProvider();

  const sendable = sendableCandidates(resolution, campaign.channel, now);
  const planned: PlannedDelivery[] = [];
  let skippedDuplicates = 0;

  for (const candidate of sendable) {
    const url = campaign.url ?? cardUrl(candidate.locale, candidate.publicToken);
    if (campaign.channel === "push") {
      for (const subscriptionId of candidate.subscriptionIds) {
        planned.push({
          campaignId: campaign.id,
          customerId: candidate.customerId,
          channel: "push",
          subscriptionId,
          phone: null,
          idempotencyKey: `campaign:${campaign.id}:${candidate.customerId}:push:${subscriptionId}:v1`,
          scheduledAt: now,
          meta: { url },
        });
      }
      continue;
    }

    const rendered = renderCampaignContent({
      campaign: {
        titleAr: campaign.titleAr,
        titleFr: campaign.titleFr,
        bodyAr: campaign.bodyAr,
        bodyFr: campaign.bodyFr,
        url: campaign.url,
      },
      customer: { name: candidate.name, locale: candidate.locale },
      shop: {
        shopNameAr: snapshot.settings.shopNameAr,
        shopNameFr: snapshot.settings.shopNameFr,
        giftNameAr: snapshot.settings.giftNameAr,
        giftNameFr: snapshot.settings.giftNameFr,
      },
      template: templateContentPair ?? undefined,
      templateValues: audienceInput.templateValues,
      url,
    });

    if (campaign.channel === "whatsapp_manual") {
      if (!candidate.phone) continue;
      const task = await manualProvider.createTask({
        phoneE164: candidate.phone,
        bodyText: rendered.whatsappBody,
        templateLang: rendered.locale,
        templateParams: rendered.templateParams,
      });
      planned.push({
        campaignId: campaign.id,
        customerId: candidate.customerId,
        channel: "whatsapp_manual",
        subscriptionId: null,
        phone: candidate.phone,
        idempotencyKey: `campaign:${campaign.id}:${candidate.customerId}:whatsapp_manual:v1`,
        scheduledAt: now,
        meta: {
          manual: true,
          href: task.task.href,
          bodyText: task.task.bodyText,
          url,
          templateValues: audienceInput.templateValues,
        },
      });
      continue;
    }

    if (!candidate.phone) continue;
    planned.push({
      campaignId: campaign.id,
      customerId: candidate.customerId,
      channel: "whatsapp_cloud",
      subscriptionId: null,
      phone: candidate.phone,
      idempotencyKey: `campaign:${campaign.id}:${candidate.customerId}:whatsapp_cloud:v1`,
      scheduledAt: now,
      meta: { url, templateValues: audienceInput.templateValues },
    });
  }

  let inserted = 0;
  const db = getWriteDb();
  for (let index = 0; index < planned.length; index += 100) {
    const chunk = planned.slice(index, index + 100);
    const rows = await db
      .insert(messageDeliveries)
      .values(
        chunk.map((delivery) => ({
          campaignId: delivery.campaignId,
          customerId: delivery.customerId,
          channel: delivery.channel,
          subscriptionId: delivery.subscriptionId,
          phone: delivery.phone,
          status: "queued" as const,
          scheduledAt: delivery.scheduledAt,
          idempotencyKey: delivery.idempotencyKey,
          meta: delivery.meta,
        })),
      )
      .onConflictDoNothing({ target: messageDeliveries.idempotencyKey })
      .returning({ id: messageDeliveries.id });
    inserted += rows.length;
  }
  skippedDuplicates = planned.length - inserted;

  const updated = await db
    .update(campaigns)
    .set({
      status: "sending",
      startedAt: sql`coalesce(${campaigns.startedAt}, ${now.toISOString()}::timestamptz)`,
      finishedAt: null,
      approvedById: options.actorStaffId,
      approvedAt: now,
      total: sql`(SELECT count(*) FROM message_deliveries WHERE campaign_id = ${campaign.id}::uuid)`,
      audience: {
        ...(campaign.audience ?? {}),
        snapshot: {
          selected: resolution.selected,
          excluded: resolution.excluded,
          sendable: resolution.sendable,
          languageSplit: resolution.languageSplit,
        },
        snapshotAt: now.toISOString(),
      },
    })
    .where(
      and(
        eq(campaigns.id, campaign.id),
        inArray(campaigns.status, ["draft", "scheduled", "paused", "completed", "failed"]),
      ),
    )
    .returning();
  const row = updated[0];
  if (!row) return { ok: false, error: "not_schedulable" };
  return {
    ok: true,
    campaign: mapCampaign(row),
    planned: inserted,
    sendable: sendable.length,
    skippedDuplicates,
  };
}

/**
 * Starts (plans + activates) a campaign. Send-now refuses outside the window
 * and becomes a schedule at the next 09:00 slot instead.
 */
export async function startCampaign(
  campaignId: string,
  options: { now?: Date; actorStaffId?: string | null } = {},
): Promise<StartCampaignResult> {
  const now = options.now ?? new Date();
  const campaign = await getCampaignRecord(campaignId);
  if (!campaign) return { ok: false, error: "not_found" };
  if (
    campaign.status !== "draft" &&
    campaign.status !== "scheduled" &&
    campaign.status !== "paused" &&
    campaign.status !== "completed" &&
    campaign.status !== "failed"
  ) {
    return { ok: false, error: "not_schedulable" };
  }
  return planAndStart(campaign, {
    now,
    actorStaffId: options.actorStaffId ?? null,
    source: "manual",
  });
}

/** "Send now" inside the window; outside it becomes a schedule, never a late send. */
export async function sendCampaignNow(
  campaignId: string,
  options: { now?: Date; actorStaffId?: string | null } = {},
): Promise<
  StartCampaignResult | { ok: true; scheduled: true; campaign: CampaignRecord; scheduledAt: Date }
> {
  const now = options.now ?? new Date();
  const snapshot = await loadMessagingSettings();
  if (!snapshot) return { ok: false, error: "invalid" };
  if (snapshot.killSwitch) return { ok: false, error: "kill_switch", reason: "kill_switch" };

  if (!isSendWindowInstant(now)) {
    const scheduledAt = nextSendWindowInstant(now);
    const campaign = await getCampaignRecord(campaignId);
    if (!campaign) return { ok: false, error: "not_found" };
    const scheduled = await scheduleCampaign(campaignId, scheduledAt, { now });
    if (!scheduled.ok) return scheduled;
    return {
      ok: true,
      scheduled: true,
      campaign: scheduled.campaign,
      scheduledAt: scheduled.scheduledAt,
    };
  }
  return startCampaign(campaignId, { now, actorStaffId: options.actorStaffId });
}

/**
 * Cron entry: starts scheduled campaigns whose instant arrived. A campaign
 * blocked by a permanent gate fails with the named reason (and the caller
 * notifies the owner); the kill switch/window are handled globally.
 */
export async function startDueCampaigns(
  now: Date,
  limit = 10,
): Promise<{
  started: number;
  failed: Array<{ campaignId: string; titleAr: string; titleFr: string; reason: string }>;
}> {
  const due = await getReadDb()
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(and(eq(campaigns.status, "scheduled"), lte(campaigns.scheduledAt, now)))
    .orderBy(sql`${campaigns.scheduledAt} ASC`)
    .limit(Math.min(Math.max(1, limit), 25));

  let started = 0;
  const failed: Array<{
    campaignId: string;
    titleAr: string;
    titleFr: string;
    reason: string;
  }> = [];
  for (const row of due) {
    const campaign = await getCampaignRecord(row.id);
    if (!campaign) continue;
    const result = await planAndStart(campaign, {
      now,
      actorStaffId: null,
      source: "schedule",
    });
    if (result.ok) {
      started += 1;
    } else if (result.failedCampaign) {
      failed.push({
        campaignId: campaign.id,
        titleAr: campaign.titleAr,
        titleFr: campaign.titleFr,
        reason: result.reason ?? result.error,
      });
    }
  }
  return { started, failed };
}

// ── Pause / resume / cancel / retry ────────────────────────────────────────

export type SimpleCampaignResult =
  { ok: true; campaign: CampaignRecord; affected: number } | CampaignActionFailure;

async function setCampaignStatusIf(
  campaignId: string,
  from: Array<CampaignRecord["status"]>,
  patch: Record<string, unknown>,
): Promise<CampaignRecord | null> {
  const updated = await getWriteDb()
    .update(campaigns)
    .set(patch)
    .where(and(eq(campaigns.id, campaignId), inArray(campaigns.status, from)))
    .returning();
  const row = updated[0];
  return row ? mapCampaign(row) : null;
}

/** Pause stops queued work; an in-flight attempt finishes honestly. */
export async function pauseCampaign(
  campaignId: string,
  reason = "owner_paused",
): Promise<SimpleCampaignResult> {
  const campaign = await getCampaignRecord(campaignId);
  if (!campaign) return { ok: false, error: "not_found" };
  const row = await setCampaignStatusIf(campaignId, ["scheduled", "sending"], {
    status: "paused",
    audience: {
      ...(campaign.audience ?? {}),
      pauseReason: reason,
      pausedAt: new Date().toISOString(),
    },
  });
  if (!row) return { ok: false, error: "not_schedulable" };
  return { ok: true, campaign: row, affected: 0 };
}

export async function resumeCampaign(
  campaignId: string,
  options: { now?: Date; actorStaffId?: string | null } = {},
): Promise<StartCampaignResult> {
  const now = options.now ?? new Date();
  const snapshot = await loadMessagingSettings();
  if (!snapshot) return { ok: false, error: "invalid" };
  if (snapshot.killSwitch) return { ok: false, error: "kill_switch", reason: "kill_switch" };
  const campaign = await getCampaignRecord(campaignId);
  if (!campaign) return { ok: false, error: "not_found" };
  if (campaign.status !== "paused") return { ok: false, error: "not_schedulable" };
  if (campaign.total <= 0) {
    return startCampaign(campaignId, { now, actorStaffId: options.actorStaffId ?? null });
  }
  const row = await setCampaignStatusIf(campaignId, ["paused"], {
    status: "sending",
    audience: {
      ...(campaign.audience ?? {}),
      pauseReason: null,
    },
  });
  if (!row) return { ok: false, error: "not_schedulable" };
  return { ok: true, campaign: row, planned: 0, sendable: 0, skippedDuplicates: 0 };
}

/**
 * Cancel stops pending rows only. Rows the provider already accepted stay
 * accepted, and an owner is never told otherwise.
 */
export async function cancelCampaign(
  campaignId: string,
  reason = "owner_cancelled",
  options: { now?: Date } = {},
): Promise<SimpleCampaignResult> {
  const now = options.now ?? new Date();
  const campaign = await getCampaignRecord(campaignId);
  if (!campaign) return { ok: false, error: "not_found" };
  const row = await setCampaignStatusIf(campaignId, ["draft", "scheduled", "sending", "paused"], {
    status: "cancelled",
    finishedAt: now,
    audience: {
      ...(campaign.audience ?? {}),
      cancelReason: reason,
      cancelledAt: now.toISOString(),
    },
  });
  if (!row) return { ok: false, error: "not_schedulable" };
  const skipped = await getWriteDb().execute(sql`
    UPDATE message_deliveries
    SET status = 'skipped', error = ${reason}, updated_at = now()
    WHERE campaign_id = ${campaignId}::uuid AND status = 'queued'
    RETURNING id
  `);
  return { ok: true, campaign: row, affected: skipped.rows.length };
}

/**
 * "Retry failed only": re-queues terminal failures after re-checking the kill
 * switch and the window. The worker re-checks consent/cap per recipient, and a
 * `sent|delivered|read` row is never reopened.
 */
export async function retryFailedCampaign(
  campaignId: string,
  options: { now?: Date } = {},
): Promise<SimpleCampaignResult> {
  const now = options.now ?? new Date();
  const snapshot = await loadMessagingSettings();
  if (!snapshot) return { ok: false, error: "invalid" };
  if (snapshot.killSwitch) return { ok: false, error: "kill_switch", reason: "kill_switch" };
  if (!isSendWindowInstant(now)) {
    return { ok: false, error: "outside_window", reason: nextSendWindowInstant(now).toISOString() };
  }
  const campaign = await getCampaignRecord(campaignId);
  if (!campaign) return { ok: false, error: "not_found" };

  const result = await getWriteDb().execute(sql`
    UPDATE message_deliveries
    SET status = 'queued', attempts = 0, next_attempt_at = NULL, error = NULL,
        lease_until = NULL, claimed_at = NULL, updated_at = now()
    WHERE campaign_id = ${campaignId}::uuid
      AND status = 'failed'
      AND next_attempt_at IS NULL
    RETURNING id
  `);
  if (result.rows.length === 0) return { ok: false, error: "not_schedulable" };

  const row = await setCampaignStatusIf(campaignId, ["sending", "paused", "completed", "failed"], {
    status: "sending",
    finishedAt: null,
  });
  if (!row) return { ok: false, error: "not_schedulable" };
  return { ok: true, campaign: row, affected: result.rows.length };
}

// ── Test-to-self ──────────────────────────────────────────────────────────

export type TestSendResult =
  | { ok: true; providerMessageId: string; providerStatus: string; whatsappHref?: string }
  | { ok: false; error: string; reason?: string };

/**
 * Test send to the shop's own WhatsApp number (Cloud) or a manual deep link.
 * It never creates a campaign/delivery row and is excluded from every counter
 * and attribution.
 */
export async function testSendCampaign(
  campaignId: string,
  options: { now?: Date; locale?: Locale } = {},
): Promise<TestSendResult> {
  void options.now;
  const snapshot = await loadMessagingSettings();
  if (!snapshot) return { ok: false, error: "invalid" };
  const campaign = await getCampaignRecord(campaignId);
  if (!campaign) return { ok: false, error: "not_found" };
  const locale: Locale =
    options.locale ?? (snapshot.settings.whatsappTemplateFinalLang === "fr" ? "fr" : "ar");
  const audience = audienceInputOf(campaign);
  const templatePair = campaign.templateId ? await loadTemplatePair(campaign.templateId) : null;
  const url = campaign.url ?? "";
  const rendered = renderCampaignContent({
    campaign: {
      titleAr: campaign.titleAr,
      titleFr: campaign.titleFr,
      bodyAr: campaign.bodyAr,
      bodyFr: campaign.bodyFr,
      url: campaign.url,
    },
    customer: { name: snapshot.settings.shopNameAr, locale },
    shop: {
      shopNameAr: snapshot.settings.shopNameAr,
      shopNameFr: snapshot.settings.shopNameFr,
      giftNameAr: snapshot.settings.giftNameAr,
      giftNameFr: snapshot.settings.giftNameFr,
    },
    template: templatePair?.contentPair,
    templateValues: audience.templateValues,
    url,
  });

  if (campaign.channel === "whatsapp_manual") {
    const task = await createManualTaskProvider().createTask({
      phoneE164: snapshot.settings.whatsappE164,
      bodyText: rendered.whatsappBody,
      templateLang: rendered.locale,
      templateParams: rendered.templateParams,
    });
    return {
      ok: true,
      providerMessageId: "manual",
      providerStatus: "owner_pending",
      whatsappHref: task.task.href,
    };
  }

  if (campaign.channel !== "whatsapp_cloud") {
    return { ok: false, error: "test_not_supported" };
  }
  if (
    !isTemplateApproved(
      templatePair?.contentPair[locale]
        ? {
            providerStatus: templatePair.contentPair[locale]!.providerStatus,
            category: templatePair.contentPair[locale]!.category,
            locale,
            providerName: templatePair.contentPair[locale]!.providerName,
            variables: templatePair.contentPair[locale]!.variables,
            bodyAr: templatePair.contentPair[locale]!.bodyAr,
            bodyFr: templatePair.contentPair[locale]!.bodyFr,
          }
        : null,
    )
  ) {
    return { ok: false, error: "template_not_approved" };
  }

  const provider = createGraphWhatsAppProvider();
  const result = await provider.send({
    phoneE164: snapshot.settings.whatsappE164,
    templateName: rendered.templateName ?? "",
    templateLang: rendered.templateLang,
    templateParams: rendered.templateParams,
    bodyText: rendered.templateBody,
  });
  if (!result.accepted || !result.providerMessageId) {
    return { ok: false, error: result.error ?? "test_send_failed" };
  }
  return {
    ok: true,
    providerMessageId: result.providerMessageId,
    providerStatus: result.providerStatus,
  };
}

// ── Messaging settings (kill switch and Cloud flags) ─────────────────────

export type MessagingSettingsPatch = {
  messagingKillSwitch?: boolean;
  whatsappCloudEnabled?: boolean;
  whatsappManualEnabled?: boolean;
  pushChannelEnabled?: boolean;
};

/** Applies the owner settings that gate the lane; audited by the action. */
export async function patchMessagingSettings(
  patch: MessagingSettingsPatch,
): Promise<{ before: Settings; after: Settings }> {
  const before = await getSettingsRow();
  if (!before) throw new Error("settings_not_found");
  const updated = await getWriteDb()
    .update(settings)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(settings.id, 1))
    .returning();
  const after = updated[0];
  if (!after) throw new Error("settings_not_found");
  return { before, after };
}

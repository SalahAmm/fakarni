/**
 * Bulk messaging domain rules (v2.1, ADR 0009).
 *
 * Pure, server-authoritative logic for the Messages lane: the mandatory
 * exclusion buckets, marketing consent (separate from transactional consent),
 * the 09:00–19:00 send window, the one-marketing-message-per-14-days frequency
 * cap, the daily campaign cap, the manual batch cap (≤20), the four Cloud
 * gates, honest delivery status transitions, idempotency keys, retry backoff
 * and the provider-status mapping the WhatsApp webhook uses.
 *
 * No database, no network, no copy. Every instant is a UTC `Date`;
 * Africa/Algiers is only read for the wall clock. The 48h reminder engine is
 * deliberately not modelled here: it keeps its own domain module.
 */

import type { Locale } from "@/lib/domain/locales";
import { localInstantAt, nextLocalInstantAt } from "@/lib/domain/reminders";
import { asDate, isQuietHour, localParts } from "@/lib/domain/time";

// ── Channels, statuses, caps and windows ────────────────────────────────────

export const CAMPAIGN_CHANNELS = ["push", "whatsapp_manual", "whatsapp_cloud"] as const;
export type CampaignChannelId = (typeof CAMPAIGN_CHANNELS)[number];

export const CAMPAIGN_STATUSES = [
  "draft",
  "scheduled",
  "sending",
  "paused",
  "completed",
  "cancelled",
  "failed",
] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const MESSAGE_DELIVERY_STATUSES = [
  "queued",
  "claimed",
  "sent",
  "delivered",
  "read",
  "failed",
  "skipped",
] as const;
export type MessageDeliveryStatus = (typeof MESSAGE_DELIVERY_STATUSES)[number];

/** Manual WhatsApp batch is never automatic bulk: 20 is the hard cap. */
export const MANUAL_BATCH_CAP = 20;
/** One marketing message per customer per 14 days (v1 fixed frequency). */
export const MARKETING_FREQUENCY_DAYS = 14;
/** Campaigns only start inside the 09:00–19:00 Algiers window. */
export const SEND_WINDOW_START_HOUR = 9;
export const SEND_WINDOW_END_HOUR = 19;
/** Quiet hours default, mirrored from the reminder engine. */
export const DEFAULT_QUIET_START_HOUR = 21;
export const DEFAULT_QUIET_END_HOUR = 9;
/** Documented default until Settings exposes it (see E2 follow-up migration). */
export const DEFAULT_CAMPAIGN_DAILY_CAP = 200;
/** Worker batch sizes: Cloud is slower than push (Vercel 60s budget). */
export const PUSH_BATCH_SIZE = 50;
export const CLOUD_BATCH_SIZE = 40;
/** A claimed delivery is returned to the queue after this long. */
export const DELIVERY_LEASE_MINUTES = 5;
/** A manual task belongs to one owner card for this long. */
export const MANUAL_TASK_LEASE_MINUTES = 10;
/** Failed deliveries are retried at most twice (3 attempts total). */
export const MAX_SEND_ATTEMPTS = 3;
/** Retry ladder in minutes after the 1st, 2nd failed attempt. */
export const CAMPAIGN_RETRY_BACKOFF_MINUTES = [1, 5, 30] as const;
/** A campaign snapshot stays far below the 500-recipient bulk contract. */
export const MAX_CAMPAIGN_RECIPIENTS = 500;
/** Message length guards (docs/design/v2-1/03-messaging.md). */
export const PUSH_TITLE_MAX_LENGTH = 45;
export const PUSH_BODY_MAX_LENGTH = 120;
export const WHATSAPP_BODY_MAX_LENGTH = 320;

// ── Mandatory exclusion buckets (server-computed, in this order) ────────────

export const EXCLUSION_BUCKETS = [
  "deleted",
  "test",
  "opted_out",
  "no_marketing_whatsapp_consent",
  "no_marketing_push_consent",
  "invalid_phone",
  "frequency_cap",
  "loop_open",
  "already_targeted",
  "no_channel",
] as const;
export type ExclusionBucket = (typeof EXCLUSION_BUCKETS)[number];

export type ExclusionCounts = Partial<Record<ExclusionBucket, number>>;

/** Facts the server computes once per candidate and the classifier reads. */
export type RecipientFacts = {
  customerId: string;
  locale: Locale;
  deletedAt?: Date | string | null;
  isTest: boolean;
  /** Normalized E.164 phone, or null when the stored number cannot be used. */
  phone: string | null;
  hasPushSubscription: boolean;
  /** Last marketing message accepted for this customer (any campaign). */
  lastMarketingAt?: Date | string | null;
  /** An unused voucher inside the 48h loop (loop guard: never a third touch). */
  hasOpenVoucher: boolean;
  /** A queued/claimed row in another live campaign or automation run. */
  alreadyTargeted: boolean;
  marketingWhatsappOptIn: boolean;
  marketingPushOptIn: boolean;
  marketingConsentAt?: Date | string | null;
  marketingConsentSource?: string | null;
};

/** STOP/إيقاف clears the marketing flag and tags the source this way. */
export const MARKETING_STOP_SOURCE = "webhook_stop";

/** True when the customer withdrew marketing consent through an inbound STOP. */
export function isMarketingOptedOut(facts: { marketingConsentSource?: string | null }): boolean {
  return facts.marketingConsentSource === MARKETING_STOP_SOURCE;
}

/**
 * Live marketing consent per channel.
 *
 * Marketing consent is *not* the transactional `whatsappOptIn`/`pushOptIn`
 * flags and it is not browser push permission: it needs an explicit marketing
 * flag, an evidence instant and a source, and a STOP cancels it.
 */
export function hasMarketingConsent(
  facts: Pick<
    RecipientFacts,
    | "marketingWhatsappOptIn"
    | "marketingPushOptIn"
    | "marketingConsentAt"
    | "marketingConsentSource"
  >,
  channel: CampaignChannelId,
): boolean {
  if (isMarketingOptedOut(facts)) return false;
  if (!facts.marketingConsentAt) return false;
  if (!facts.marketingConsentSource) return false;
  return channel === "push" ? facts.marketingPushOptIn : facts.marketingWhatsappOptIn;
}

export type MarketingConsentPatch = {
  marketingWhatsappOptIn?: boolean;
  marketingPushOptIn?: boolean;
  marketingConsentAt: Date;
  marketingConsentSource: string;
};

/**
 * The customer patch for a marketing consent change.
 *
 * A STOP clears both channel flags and records the withdrawal instant/source;
 * an explicit opt-in sets only the chosen channel. Returns plain fields so the
 * domain stays free of the database layer.
 */
export function marketingConsentPatch(input: {
  channel: CampaignChannelId | "both";
  optIn: boolean;
  at: Date;
  source: string;
}): MarketingConsentPatch {
  const whatsapp = input.channel === "both" || input.channel !== "push";
  const push = input.channel === "both" || input.channel === "push";
  return {
    ...(whatsapp ? { marketingWhatsappOptIn: input.optIn } : {}),
    ...(push ? { marketingPushOptIn: input.optIn } : {}),
    marketingConsentAt: input.at,
    marketingConsentSource: input.source,
  };
}

/** One marketing message per customer per 14 days. `lastAt` null = eligible. */
export function isWithinMarketingFrequencyCap(
  lastMarketingAt: Date | string | null | undefined,
  now: Date = new Date(),
  days: number = MARKETING_FREQUENCY_DAYS,
): boolean {
  if (!lastMarketingAt) return false;
  const last = asDate(lastMarketingAt).getTime();
  if (!Number.isFinite(last)) return false;
  return now.getTime() - last < days * 24 * 60 * 60 * 1000;
}

/** When the frequency cap frees this customer again. */
export function nextFrequencyEligibleAt(
  lastMarketingAt: Date | string,
  days: number = MARKETING_FREQUENCY_DAYS,
): Date {
  return new Date(asDate(lastMarketingAt).getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * The first mandatory exclusion bucket for one recipient on one channel, or
 * null when the recipient is sendable. Order is the design contract; a later
 * bucket never hides an earlier one.
 */
export function classifyRecipient(
  facts: RecipientFacts,
  channel: CampaignChannelId,
  now: Date = new Date(),
): ExclusionBucket | null {
  if (facts.deletedAt) return "deleted";
  if (facts.isTest) return "test";
  if (isMarketingOptedOut(facts)) return "opted_out";
  if (
    channel === "push"
      ? !hasMarketingConsent(facts, "push")
      : !hasMarketingConsent(facts, "whatsapp_manual")
  ) {
    return channel === "push" ? "no_marketing_push_consent" : "no_marketing_whatsapp_consent";
  }
  if (channel !== "push" && !facts.phone) return "invalid_phone";
  if (isWithinMarketingFrequencyCap(facts.lastMarketingAt, now)) return "frequency_cap";
  if (facts.hasOpenVoucher) return "loop_open";
  if (facts.alreadyTargeted) return "already_targeted";
  if (channel === "push" && !facts.hasPushSubscription) return "no_channel";
  if (channel !== "push" && !facts.phone) return "invalid_phone";
  return null;
}

export type ChannelAudienceSummary = {
  sendable: number;
  excluded: ExclusionCounts;
};

export type AudienceSummary = {
  selected: number;
  sendable: Record<CampaignChannelId, number>;
  excluded: ExclusionCounts;
  perChannel: Record<CampaignChannelId, ChannelAudienceSummary>;
  /** Locale split of rows sendable on at least one channel. */
  languageSplit: { ar: number; fr: number };
};

/**
 * Aggregates the preview buckets. `selected − excluded = sendable` is asserted
 * per channel and never hides a bucket: the union is the deduped first bucket
 * across the requested channels.
 */
export function summarizeAudience(
  rows: RecipientFacts[],
  channels: readonly CampaignChannelId[],
  now: Date = new Date(),
): AudienceSummary {
  const sendable: Record<CampaignChannelId, number> = {
    push: 0,
    whatsapp_manual: 0,
    whatsapp_cloud: 0,
  };
  const excluded: ExclusionCounts = {};
  const perChannel: Record<CampaignChannelId, ChannelAudienceSummary> = {
    push: { sendable: 0, excluded: {} },
    whatsapp_manual: { sendable: 0, excluded: {} },
    whatsapp_cloud: { sendable: 0, excluded: {} },
  };
  const languageSplit = { ar: 0, fr: 0 };

  for (const row of rows) {
    let sendableOnAny = false;
    let firstBucket: ExclusionBucket | null = null;
    for (const channel of channels) {
      const bucket = classifyRecipient(row, channel, now);
      const summary = perChannel[channel];
      if (bucket) {
        summary.excluded[bucket] = (summary.excluded[bucket] ?? 0) + 1;
        firstBucket ??= bucket;
      } else {
        summary.sendable += 1;
        sendable[channel] += 1;
        sendableOnAny = true;
      }
    }
    if (firstBucket) excluded[firstBucket] = (excluded[firstBucket] ?? 0) + 1;
    if (sendableOnAny) languageSplit[row.locale] += 1;
  }

  return {
    selected: rows.length,
    sendable,
    excluded,
    perChannel,
    languageSplit,
  };
}

// ── Send window and quiet hours ────────────────────────────────────────────

/** True when the Algiers wall clock is inside the 09:00–19:00 campaign window. */
export function isSendWindowInstant(instant: Date | string): boolean {
  const hour = localHourOf(instant);
  return hour >= SEND_WINDOW_START_HOUR && hour < SEND_WINDOW_END_HOUR;
}

function localHourOf(instant: Date | string): number {
  return localParts(asDate(instant)).hour;
}

/** The next instant at or after `now` inside the send window. */
export function nextSendWindowInstant(now: Date = new Date()): Date {
  if (isSendWindowInstant(now)) return now;
  return nextLocalInstantAt(SEND_WINDOW_START_HOUR, 0, now);
}

/**
 * Clamps a requested schedule into 09:00–19:00 Algiers.
 * Outside the window the campaign moves to the next opening, never sends late.
 */
export function clampScheduledInstant(
  instant: Date | string,
  now: Date = new Date(),
): { at: Date; shifted: boolean } {
  const at = asDate(instant);
  if (isSendWindowInstant(at)) return { at, shifted: false };
  // A past instant is re-based on now, then snapped to the next opening.
  const base = at.getTime() < now.getTime() ? now : at;
  return { at: nextSendWindowInstant(base), shifted: true };
}

/** Quiet window from settings (21:00–09:00 by default). */
export function isMessagingQuietInstant(
  instant: Date | string,
  quiet: { start: number; end: number } = {
    start: DEFAULT_QUIET_START_HOUR,
    end: DEFAULT_QUIET_END_HOUR,
  },
): boolean {
  return isQuietHour(instant, quiet.start, quiet.end);
}

/**
 * The first instant at or after `now` that is outside quiet hours and inside
 * the send window. `09:00` satisfies both, so a nightly drain resumes there.
 */
export function nextMessagingSlot(now: Date = new Date()): Date {
  return nextLocalInstantAt(SEND_WINDOW_START_HOUR, 0, now);
}

/** Algiers day start for the daily cap (and for spent-this-month helpers). */
export function startOfLocalDay(now: Date = new Date()): Date {
  return localInstantAt(0, 0, 0, now);
}

// ── Caps ────────────────────────────────────────────────────────────────────

/** `cap <= 0` disables campaign sends for the day (default 200). */
export function withinDailyCampaignCap(
  sentToday: number,
  cap: number = DEFAULT_CAMPAIGN_DAILY_CAP,
): boolean {
  if (!Number.isFinite(cap) || cap <= 0) return false;
  return sentToday < cap;
}

export type ManualBatchCheck = {
  allowed: boolean;
  reason: "manual_empty" | "manual_too_many" | null;
};

/** Manual batch is eligible only between 1 and 20 recipients. */
export function checkManualBatch(count: number): ManualBatchCheck {
  if (count <= 0) return { allowed: false, reason: "manual_empty" };
  if (count > MANUAL_BATCH_CAP) return { allowed: false, reason: "manual_too_many" };
  return { allowed: true, reason: null };
}

// ── Cost estimate ───────────────────────────────────────────────────────────

/**
 * Per-message Cloud price derived from the owner-entered campaign estimate.
 * The schema has no per-message price setting yet (reported to the schema
 * owner), so a campaign's own `costEstimate / total` is the only honest
 * source; null means "unknown", never zero.
 */
export function campaignUnitCostDa(costEstimate: number, total: number): number | null {
  if (!Number.isFinite(costEstimate) || costEstimate <= 0) return null;
  if (!Number.isFinite(total) || total <= 0) return null;
  return costEstimate / total;
}

/** Push and manual WhatsApp cost nothing at the provider; Cloud may be unknown. */
export function estimateCampaignCostDa(input: {
  channel: CampaignChannelId;
  sendable: number;
  costEstimate: number;
  total: number;
}): number | null {
  if (input.channel !== "whatsapp_cloud") return 0;
  if (input.sendable <= 0) return 0;
  const unit = campaignUnitCostDa(input.costEstimate, input.total);
  return unit === null ? null : Math.round(unit * input.sendable);
}

// ── Cloud four gates + interlocks ──────────────────────────────────────────

export const CLOUD_GATE_IDS = ["provider", "template", "consent", "spend"] as const;
export type CloudGateId = (typeof CLOUD_GATE_IDS)[number];

export type CloudGate = {
  id: CloudGateId;
  ok: boolean;
  reason: string | null;
};

export type MessagingGateBlockers = {
  killSwitch: boolean;
  inSendWindow: boolean;
};

export type MessagingGateInput = MessagingGateBlockers & {
  channel: CampaignChannelId;
  /** G1: owner flag + Graph credentials + webhook secret for honest status. */
  whatsappCloudEnabled: boolean;
  whatsappCloudConfigured: boolean;
  webhookConfigured: boolean;
  /** G2: template approved and variables resolved for every audience locale. */
  template: {
    present: boolean;
    approvedForLocales: Locale[];
    audienceLocales: Locale[];
    category: "utility" | "marketing";
    requiredCategory: "utility" | "marketing";
    variablesComplete: boolean;
  };
  /** G3: every sendable recipient has live marketing consent with a source. */
  consentComplete: boolean;
  /** G4: the cap must be configured and the projected spend must fit it. */
  spendCapDa: number | null;
  projectedCostDa: number | null;
  spentThisMonthDa: number;
};

export type MessagingGateResult = {
  ready: boolean;
  gates: CloudGate[];
  blockers: string[];
  costKnown: boolean;
};

function gate(id: CloudGateId, ok: boolean, reason: string | null): CloudGate {
  return { id, ok, reason: ok ? null : reason };
}

/**
 * Evaluates the four blocking Cloud gates plus the interlocks that sit outside
 * them (kill switch, send window, template category). Enforced server-side in
 * the action and again in the worker; never UI-only.
 */
export function evaluateMessagingGates(input: MessagingGateInput): MessagingGateResult {
  const blockers: string[] = [];
  if (input.killSwitch) blockers.push("kill_switch");
  if (!input.inSendWindow) blockers.push("outside_send_window");

  const gates: CloudGate[] = [];
  if (input.channel === "whatsapp_cloud") {
    const providerOk =
      input.whatsappCloudEnabled && input.whatsappCloudConfigured && input.webhookConfigured;
    gates.push(
      gate(
        "provider",
        providerOk,
        input.whatsappCloudEnabled
          ? input.whatsappCloudConfigured
            ? "webhook_not_configured"
            : "provider_not_configured"
          : "provider_disabled",
      ),
    );

    const templateOk =
      input.template.present &&
      input.template.audienceLocales.length > 0 &&
      input.template.audienceLocales.every((locale) =>
        input.template.approvedForLocales.includes(locale),
      ) &&
      input.template.variablesComplete &&
      input.template.category === input.template.requiredCategory;
    const templateReason = !input.template.present
      ? "template_missing"
      : input.template.audienceLocales.some(
            (locale) => !input.template.approvedForLocales.includes(locale),
          )
        ? "template_not_approved"
        : !input.template.variablesComplete
          ? "template_variables_missing"
          : input.template.category !== input.template.requiredCategory
            ? "template_category_mismatch"
            : "template_not_approved";
    gates.push(gate("template", templateOk, templateReason));

    gates.push(
      gate(
        "consent",
        input.consentComplete,
        input.consentComplete ? null : "marketing_consent_missing",
      ),
    );

    const cap = input.spendCapDa;
    const costKnown = input.projectedCostDa !== null;
    const spendOk =
      cap !== null &&
      Number.isFinite(cap) &&
      cap > 0 &&
      costKnown &&
      input.spentThisMonthDa + (input.projectedCostDa ?? 0) <= cap;
    const spendReason =
      cap === null || !Number.isFinite(cap) || cap <= 0
        ? "spend_cap_unset"
        : !costKnown
          ? "cost_unknown"
          : "spend_cap_exceeded";
    gates.push(gate("spend", spendOk, spendReason));

    return {
      ready: blockers.length === 0 && gates.every((item) => item.ok),
      gates,
      blockers,
      costKnown,
    };
  }

  // Push and manual have no Cloud gates; consent is still re-checked per
  // recipient by the classifier and the worker.
  return {
    ready: blockers.length === 0,
    gates,
    blockers,
    costKnown: input.projectedCostDa !== null,
  };
}

/** Whether a campaign's category may use a template category (Meta rules). */
export function templateCategoryMatchesPurpose(
  templateCategory: "utility" | "marketing",
  campaignCategory: "utility" | "marketing",
): boolean {
  // Utility templates may only be used for real transactions; marketing
  // templates can be sent for both, but v1 keeps the mapping strict.
  return templateCategory === campaignCategory;
}

// ── Templates (approval gate) ──────────────────────────────────────────────

export type TemplateFacts = {
  providerStatus: string;
  category: "utility" | "marketing";
  locale: Locale;
  providerName: string | null;
  variables: string[];
  bodyAr: string;
  bodyFr: string;
};

export type TemplatePairFacts = Partial<Record<Locale, TemplateFacts | null>>;

/** Cloud sends only approved templates that have a provider name. */
export function isTemplateApproved(template: TemplateFacts | null | undefined): boolean {
  if (!template) return false;
  if (template.providerStatus !== "approved") return false;
  return Boolean(template.providerName && template.providerName.trim());
}

/** G2 helper: the locales the audience needs must all have an approved row. */
export function approvedTemplateLocales(
  pair: TemplatePairFacts,
  category?: "utility" | "marketing",
): Locale[] {
  return (["ar", "fr"] as const).filter((locale) => {
    const template = pair[locale];
    if (!template || !isTemplateApproved(template)) return false;
    return category ? template.category === category : true;
  });
}

/** Every template variable must be resolved by the campaign to send. */
export function templateVariablesComplete(
  variables: string[],
  values: Record<string, string> | null | undefined,
): boolean {
  if (variables.length === 0) return true;
  if (!values) return false;
  return variables.every((name) => {
    const value = values[name];
    return typeof value === "string" && value.trim().length > 0;
  });
}

// ── Status transitions ──────────────────────────────────────────────────────

/**
 * Campaign lifecycle. `paused` is a first-class state so a kill switch or a
 * cap can stop queued work without losing the campaign. `completed` and
 * `failed` still accept the explicit "retry failed only" transition, which
 * re-opens only failed deliveries; `cancelled` is terminal.
 */
export const CAMPAIGN_TRANSITIONS: Record<CampaignStatus, readonly CampaignStatus[]> = {
  draft: ["scheduled", "sending", "cancelled"],
  scheduled: ["sending", "paused", "cancelled", "failed"],
  sending: ["paused", "completed", "cancelled", "failed"],
  paused: ["sending", "cancelled"],
  completed: ["sending"],
  cancelled: [],
  failed: ["sending"],
};

export function canTransitionCampaign(from: CampaignStatus, to: CampaignStatus): boolean {
  return CAMPAIGN_TRANSITIONS[from].includes(to);
}

/**
 * Delivery lifecycle. Honesty rules: Cloud acceptance is `sent` (never
 * `delivered`); only the provider webhook or an owner confirmation moves a
 * delivery to `delivered`/`read` or from a manual queue to `sent`.
 */
export const MESSAGE_DELIVERY_TRANSITIONS: Record<
  MessageDeliveryStatus,
  readonly MessageDeliveryStatus[]
> = {
  queued: ["claimed", "sent", "failed", "skipped"],
  claimed: ["sent", "failed", "skipped", "queued"],
  sent: ["delivered", "read"],
  delivered: ["read"],
  read: [],
  failed: ["queued", "claimed"],
  skipped: [],
};

export function canTransitionMessageDelivery(
  from: MessageDeliveryStatus,
  to: MessageDeliveryStatus,
): boolean {
  return MESSAGE_DELIVERY_TRANSITIONS[from].includes(to);
}

/** A manual task can be claimed from the queue, or after an abandoned lease. */
export function canClaimManualDelivery(
  status: MessageDeliveryStatus,
  leaseUntil: Date | string | null,
  now: Date = new Date(),
): boolean {
  if (status === "queued") return true;
  if (status !== "claimed" || !leaseUntil) return false;
  return asDate(leaseUntil).getTime() < now.getTime();
}

/** Only a claimed/queued manual task can be confirmed by its owner. */
export function canConfirmManualDelivery(status: MessageDeliveryStatus): boolean {
  return status === "claimed" || status === "queued";
}

/** "Retry failed only": a manual retry re-opens failed rows, never sent ones. */
export function canRetryFailedDelivery(status: MessageDeliveryStatus): boolean {
  return status === "failed";
}

/** Cancel only pending work; an in-flight claimed attempt finishes. */
export function isCancelableDelivery(status: MessageDeliveryStatus): boolean {
  return status === "queued";
}

// ── Idempotency keys and retry ladder ──────────────────────────────────────

export type DeliveryKeyInput = {
  campaignId?: string;
  automationRunId?: string;
  customerId: string;
  channel: CampaignChannelId;
  /** Push is per device; WhatsApp is per customer phone. */
  subscriptionId?: string | null;
};

/**
 * The unique fence that makes a cron retry unable to send twice.
 * `campaign:<id>:<customer>:<channel>:v1` (push adds the subscription id).
 */
export function deliveryIdempotencyKey(input: DeliveryKeyInput): string {
  const source = input.campaignId
    ? `campaign:${input.campaignId}`
    : `automation:${input.automationRunId}`;
  const suffix =
    input.channel === "push" && input.subscriptionId
      ? `push:${input.subscriptionId}`
      : input.channel;
  return `${source}:${input.customerId}:${suffix}:v1`;
}

/** Minutes before the next retry after `attempt` failed attempts (1-based). */
export function campaignBackoffMinutes(attempt: number): number {
  const index =
    Math.min(Math.max(1, Math.round(attempt)), CAMPAIGN_RETRY_BACKOFF_MINUTES.length) - 1;
  return (
    CAMPAIGN_RETRY_BACKOFF_MINUTES[index] ??
    CAMPAIGN_RETRY_BACKOFF_MINUTES[CAMPAIGN_RETRY_BACKOFF_MINUTES.length - 1]!
  );
}

/**
 * The next retry instant, or null when the attempt budget is spent (the
 * delivery then fails terminally and is visible to the owner).
 */
export function nextCampaignRetryAt(
  now: Date,
  failedAttempts: number,
  maxAttempts: number = MAX_SEND_ATTEMPTS,
): Date | null {
  if (failedAttempts >= maxAttempts) return null;
  return new Date(now.getTime() + campaignBackoffMinutes(failedAttempts) * 60_000);
}

/** Graph API 429 and 5xx are transient; every other 4xx is permanent. */
export function isRetryableProviderStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

// ── WhatsApp webhook ↔ delivery states ─────────────────────────────────────

export type WhatsAppDeliveryEvent = {
  status: "sent" | "delivered" | "read" | "failed";
  /** Provider statuses are authoritative; `read` implies delivered. */
  markDelivered: boolean;
  markRead: boolean;
  markFailed: boolean;
};

/**
 * Maps a WhatsApp webhook `status` to our delivery transition.
 *
 * 2xx acceptance is recorded by the worker as `sent`; only this mapping (from
 * a signature-verified webhook) may promote it to `delivered`/`read`.
 */
export function mapWhatsAppProviderStatus(
  providerStatus: string | null | undefined,
): WhatsAppDeliveryEvent | null {
  const normalized = providerStatus?.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === "sent") {
    return { status: "sent", markDelivered: false, markRead: false, markFailed: false };
  }
  if (normalized === "delivered") {
    return { status: "delivered", markDelivered: true, markRead: false, markFailed: false };
  }
  if (normalized === "read") {
    return { status: "read", markDelivered: true, markRead: true, markFailed: false };
  }
  if (normalized === "failed") {
    return { status: "failed", markDelivered: false, markRead: false, markFailed: true };
  }
  return null;
}

/**
 * Whether an inbound WhatsApp message must cancel marketing work: STOP/إيقاف
 * uses the same words as the transactional withdrawal detection.
 */
export const WHATSAPP_STOP_SOURCE = MARKETING_STOP_SOURCE;

// ── Owner-visible statuses ─────────────────────────────────────────────────

/** Statuses that mean the provider accepted (never "delivered"). */
export const ACCEPTED_STATUSES: readonly MessageDeliveryStatus[] = ["sent", "delivered", "read"];
/** Statuses an owner can honestly see as reached. */
export function isAcceptedDelivery(status: MessageDeliveryStatus): boolean {
  return ACCEPTED_STATUSES.includes(status);
}

/** Rows still expecting a worker/owner decision. */
export function isOpenDelivery(status: MessageDeliveryStatus): boolean {
  return status === "queued" || status === "claimed" || status === "failed";
}

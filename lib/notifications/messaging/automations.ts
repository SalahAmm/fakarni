import "server-only";

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";

import { auditValues } from "@/lib/auth/audit";
import { getWriteDb } from "@/lib/db/write";
import { getSettingsRow } from "@/lib/db/queries/public";
import {
  auditLog,
  automationRuns,
  campaigns,
  messageDeliveries,
} from "@/lib/db/schema";
import { cardUrl } from "@/lib/domain/urls";
import type { Locale } from "@/lib/domain/locales";
import {
  MANUAL_BATCH_CAP,
  MAX_CAMPAIGN_RECIPIENTS,
  deliveryIdempotencyKey,
  isSendWindowInstant,
  isTemplateApproved,
  isMessagingQuietInstant,
  nextMessagingSlot,
  type AudienceSummary,
  type CampaignChannelId,
  type MessagingGateResult,
} from "@/lib/domain/messaging";
import { asDate } from "@/lib/domain/time";
import { getShopCopy } from "@/lib/i18n/v2";
import {
  resolveAudience,
  sendableCandidates,
  type AudienceResolution,
} from "@/lib/notifications/messaging/audience";
import {
  loadMessagingSettings,
  previewCampaign,
  type CampaignPreview,
  type MessagingSettingsSnapshot,
} from "@/lib/notifications/messaging/campaigns";

// Re-exported so the runner's public contract carries the campaign preview it
// projects (`previewAutomation`), and tests/UI never reach past this module.
export type { CampaignPreview } from "@/lib/notifications/messaging/campaigns";
import { renderCampaignContent } from "@/lib/notifications/messaging/content";
import { loadTemplatePair } from "@/lib/notifications/messaging/templates";
import { createManualTaskProvider } from "@/lib/notifications/providers/manual";
import { createGraphWhatsAppProvider } from "@/lib/notifications/providers/whatsapp-cloud";

/**
 * v2.1 automations lane (ADR 0009, D3 §Automations, 08-messaging-engine §Tables).
 *
 * Messages is playbooks first: the 48h reminder stays on the proven engine and
 * is read-only here; post-visit care (`gift_used`), win-back (`expired`) and
 * news are evaluated by the cron lane. A run is one `automation_runs` row plus a
 * campaign (`type = automation`) and its `message_deliveries` — exactly the
 * campaign primitives, so the worker keeps its own consent/quiet/cap re-checks
 * and the provider/webhook honesty rules. No journeys, no branches, no sends
 * from this module.
 *
 * Server-authoritative rules:
 * - every automation is a marketing playbook (transactional consent is refused);
 * - runs only plan inside 09:00–19:00 Algiers and never during quiet hours;
 * - every recipient is classified by the same exclusion buckets as a campaign
 *   (deleted, test, marketing consent, STOP, invalid phone, 14-day frequency,
 *   open-voucher loop, already-targeted, no channel);
 * - the kill switch blocks scheduling *and* the worker blocks dispatch;
 * - one attempt per trigger cycle: a delivery already created for an event
 *   consumes it, and the `next_run_at`/`last_run_at` fence stops a duplicated
 *   cron tick from creating a second run;
 * - the `idempotency_key` unique index is the final guard against a double row.
 */

// ── Playbook catalog ───────────────────────────────────────────────────────

export const AUTOMATION_PLAYBOOK_KEYS = [
  "reminder",
  "post_visit_care",
  "win_back",
  "news",
] as const;
export type AutomationPlaybookKey = (typeof AUTOMATION_PLAYBOOK_KEYS)[number];

/** Kinds the `automations.kind` check constraint accepts. */
export type AutomationRunKind = "post_visit_care" | "win_back" | "news" | "custom";
export type AutomationTrigger = "engine" | "gift_used" | "expired" | "manual";

export type AutomationPlaybook = {
  key: AutomationPlaybookKey;
  /** `null` for the engine-owned reminder card (no `automations` row). */
  kind: AutomationRunKind | null;
  trigger: AutomationTrigger;
  readOnly: boolean;
  /** Whether the cron lane may ever evaluate it automatically. */
  autoRunnable: boolean;
  requiresMarketingConsent: boolean;
  oneAttemptPerCycle: boolean;
  defaultChannel: CampaignChannelId;
  defaultDelayMinutes: number;
  fixedDelay: boolean;
  lookbackDays: number;
  defaultEnabled: boolean;
};

/** The cron lane checks each active playbook at most every 15 minutes. */
export const AUTOMATION_EVALUATION_MINUTES = 15;
/** D3: post-visit care is fixed at one day after the gift is used. */
export const POST_VISIT_DELAY_MINUTES = 24 * 60;
/** First evaluation looks back at most a week instead of the whole history. */
export const AUTOMATION_TRIGGER_LOOKBACK_DAYS = 7;
/** Least likely to be hit before the Vercel 60 s budget: five rules per tick. */
export const AUTOMATION_MAX_PER_TICK = 5;

export const AUTOMATION_PLAYBOOKS: Readonly<
  Record<AutomationPlaybookKey, AutomationPlaybook>
> = {
  reminder: {
    key: "reminder",
    kind: null,
    trigger: "engine",
    readOnly: true,
    autoRunnable: false,
    requiresMarketingConsent: false,
    oneAttemptPerCycle: false,
    defaultChannel: "push",
    defaultDelayMinutes: 0,
    fixedDelay: true,
    lookbackDays: 0,
    defaultEnabled: false,
  },
  post_visit_care: {
    key: "post_visit_care",
    kind: "post_visit_care",
    trigger: "gift_used",
    readOnly: false,
    autoRunnable: true,
    requiresMarketingConsent: true,
    oneAttemptPerCycle: true,
    defaultChannel: "whatsapp_manual",
    defaultDelayMinutes: POST_VISIT_DELAY_MINUTES,
    fixedDelay: true,
    lookbackDays: AUTOMATION_TRIGGER_LOOKBACK_DAYS,
    defaultEnabled: false,
  },
  win_back: {
    key: "win_back",
    kind: "win_back",
    trigger: "expired",
    readOnly: false,
    autoRunnable: true,
    requiresMarketingConsent: true,
    oneAttemptPerCycle: true,
    defaultChannel: "whatsapp_manual",
    defaultDelayMinutes: 0,
    fixedDelay: true,
    lookbackDays: AUTOMATION_TRIGGER_LOOKBACK_DAYS,
    defaultEnabled: false,
  },
  news: {
    key: "news",
    kind: "news",
    trigger: "manual",
    readOnly: false,
    autoRunnable: false,
    requiresMarketingConsent: true,
    oneAttemptPerCycle: false,
    defaultChannel: "whatsapp_manual",
    defaultDelayMinutes: 0,
    fixedDelay: true,
    lookbackDays: AUTOMATION_TRIGGER_LOOKBACK_DAYS,
    defaultEnabled: false,
  },
};

export function isAutomationPlaybookKey(value: unknown): value is AutomationPlaybookKey {
  return (
    typeof value === "string" &&
    (AUTOMATION_PLAYBOOK_KEYS as readonly string[]).includes(value)
  );
}

export function playbookOf(key: unknown): AutomationPlaybook | null {
  return isAutomationPlaybookKey(key) ? AUTOMATION_PLAYBOOKS[key] : null;
}

export function playbookFromKind(kind: unknown): AutomationPlaybook | null {
  if (typeof kind !== "string") return null;
  const match = AUTOMATION_PLAYBOOK_KEYS.find(
    (key) => AUTOMATION_PLAYBOOKS[key].kind === kind,
  );
  return match ? AUTOMATION_PLAYBOOKS[match] : null;
}

// ── Evaluation schedule (pure) ─────────────────────────────────────────────

/**
 * Next time the cron lane should evaluate a rule.
 *
 * Evaluation is clamped into the 09:00–19:00 shop window: 15-minute checks while
 * open, otherwise the next 09:00 opening. The worker then re-clamps at dispatch,
 * so a deferred evaluation can never turn into a late-night send.
 */
export function nextAutomationEvaluationAt(now: Date = new Date()): Date {
  const candidate = new Date(asDate(now).getTime() + AUTOMATION_EVALUATION_MINUTES * 60_000);
  return isSendWindowInstant(candidate) ? candidate : nextMessagingSlot(candidate);
}

/** The instant a trigger becomes sendable: trigger + the playbook delay. */
export function automationDelayInstant(
  triggerAt: Date | string,
  delayMinutes: number,
): Date {
  const delay = Number.isFinite(delayMinutes)
    ? Math.max(0, Math.round(delayMinutes))
    : 0;
  return new Date(asDate(triggerAt).getTime() + delay * 60_000);
}

export type AutomationEligibilityInput = {
  triggerAt: Date | string;
  delayMinutes: number;
  now: Date;
  /** Watermark of the last processed due instant (the run's `last_run_at`). */
  lastRunAt?: Date | string | null;
  /** Bounds the first evaluation so enabling a rule never blasts old history. */
  lookbackDays?: number;
};

/**
 * True when a trigger's due instant crossed since the previous evaluation.
 *
 * The watermark is the run's `last_run_at`: a due instant at/below it was
 * already consumed (one attempt per cycle). With no watermark yet, the playbook
 * lookback bounds the first scan.
 */
export function isAutomationEligible(input: AutomationEligibilityInput): boolean {
  const dueAt = automationDelayInstant(input.triggerAt, input.delayMinutes);
  const dueMs = dueAt.getTime();
  if (!Number.isFinite(dueMs)) return false;
  const nowMs = asDate(input.now).getTime();
  if (!Number.isFinite(nowMs) || dueMs > nowMs) return false;

  const lookbackDays = Number.isFinite(input.lookbackDays)
    ? Math.max(1, Math.round(input.lookbackDays as number))
    : AUTOMATION_TRIGGER_LOOKBACK_DAYS;
  const lowerBound = input.lastRunAt
    ? asDate(input.lastRunAt).getTime()
    : nowMs - lookbackDays * 24 * 60 * 60 * 1000;
  if (!Number.isFinite(lowerBound)) return false;
  return dueMs > lowerBound;
}

// ── Channel readiness (pure) ───────────────────────────────────────────────

/** The flags the campaign planner/worker reads, narrowed for a pure check. */
export type AutomationChannelSnapshot = {
  killSwitch: boolean;
  pushEnabled: boolean;
  pushConfigured: boolean;
  whatsappManualEnabled: boolean;
  whatsappCloudEnabled: boolean;
  whatsappCloudConfigured: boolean;
  webhookConfigured: boolean;
};

export type AutomationChannelCheckInput = {
  channel: CampaignChannelId;
  snapshot: AutomationChannelSnapshot;
  sendable: number;
  /** Reminders are transactional; every automations playbook is marketing. */
  consentScope?: string;
  gates?: MessagingGateResult | null;
  testRequired?: boolean;
};

/**
 * The single named reason an automation cannot plan on its channel right now,
 * or `null` when it can. This is the server gate; the detail card only renders
 * the reason it is handed.
 */
export function automationChannelBlockedReason(
  input: AutomationChannelCheckInput,
): string | null {
  if (input.consentScope !== undefined && input.consentScope !== "marketing") {
    return "consent_scope_unsupported";
  }
  if (input.snapshot.killSwitch) return "kill_switch";
  if (input.sendable <= 0) return "zero_sendable";

  if (input.channel === "whatsapp_manual") {
    if (!input.snapshot.whatsappManualEnabled) return "whatsapp_disabled";
    if (input.sendable > MANUAL_BATCH_CAP) return "manual_too_many";
    return null;
  }
  if (input.channel === "push") {
    if (!input.snapshot.pushEnabled) return "push_disabled";
    if (!input.snapshot.pushConfigured) return "push_not_configured";
    return null;
  }

  // Cloud: the four named gates, then the mandatory test-to-self.
  const gates = input.gates;
  if (!gates) return "gates_blocked";
  if (gates.blockers.length > 0) return gates.blockers[0] ?? "gates_blocked";
  const failed = gates.gates.find((gate) => !gate.ok);
  if (failed) return failed.reason ?? failed.id;
  if (input.testRequired) return "test_required";
  return null;
}

// ── Message copy (pure; config overrides the approved playbook default) ────

export type AutomationConfig = {
  titleAr?: string;
  titleFr?: string;
  bodyAr?: string;
  bodyFr?: string;
  url?: string | null;
  templateValues?: Record<string, string> | null;
  costEstimate?: number;
  spendCapDa?: number | null;
  [key: string]: unknown;
};

export type AutomationMessageCopy = {
  titleAr: string;
  titleFr: string;
  bodyAr: string;
  bodyFr: string;
  url: string | null;
  templateValues: Record<string, string> | null;
};

type AutomationCopyKey = "followup" | "winback" | "news";

function copyKeyOf(playbook: AutomationPlaybook): AutomationCopyKey | null {
  if (playbook.key === "post_visit_care") return "followup";
  if (playbook.key === "win_back") return "winback";
  if (playbook.key === "news") return "news";
  return null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function templateValuesOf(value: unknown): Record<string, string> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

/** Approved playbook defaults from `lib/i18n/v2`, overridable by `config`. */
export function automationMessageCopy(
  playbook: AutomationPlaybook,
  config: AutomationConfig | null | undefined,
): AutomationMessageCopy {
  const key = copyKeyOf(playbook);
  const ar = getShopCopy("ar");
  const fr = getShopCopy("fr");
  const defaults = key
    ? {
        titleAr: ar.messages.plan[key === "followup" ? "followup" : key === "winback" ? "winback" : "news"],
        titleFr:
          fr.messages.plan[key === "followup" ? "followup" : key === "winback" ? "winback" : "news"],
        bodyAr: ar.playbook[key].default,
        bodyFr: fr.playbook[key].default,
      }
    : { titleAr: "", titleFr: "", bodyAr: "", bodyFr: "" };
  const stored = config ?? {};
  return {
    titleAr: stringOrNull(stored.titleAr) ?? defaults.titleAr,
    titleFr: stringOrNull(stored.titleFr) ?? defaults.titleFr,
    bodyAr: stringOrNull(stored.bodyAr) ?? defaults.bodyAr,
    bodyFr: stringOrNull(stored.bodyFr) ?? defaults.bodyFr,
    url: stringOrNull(stored.url),
    templateValues: templateValuesOf(stored.templateValues),
  };
}

export type AutomationCostConfig = {
  costEstimate: number;
  spendCapDa: number | null;
  templateValues: Record<string, string> | null;
};

/** Honest cost/spend values: unknown stays `null`, never a fake zero bill. */
export function automationSettingsFromConfig(
  config: AutomationConfig | null | undefined,
): AutomationCostConfig {
  const stored = config ?? {};
  const costValue = Number(stored.costEstimate);
  const costEstimate =
    Number.isFinite(costValue) && costValue > 0 ? Math.floor(costValue) : 0;
  const capValue = Number(stored.spendCapDa);
  const spendCapDa =
    stored.spendCapDa !== null &&
    stored.spendCapDa !== undefined &&
    Number.isFinite(capValue) &&
    capValue >= 0
      ? Math.floor(capValue)
      : null;
  return {
    costEstimate,
    spendCapDa,
    templateValues: templateValuesOf(stored.templateValues),
  };
}

// ── Runtime preview types (pure assembly + DB functions below) ─────────────

export type AutomationRunStatus = "running" | "completed" | "failed" | "skipped" | "cancelled";

export type AutomationPreviewRun = {
  id: string;
  status: string;
  triggerSource: string;
  isTest: boolean;
  startedAt: Date;
  finishedAt: Date | null;
  total: number;
  sent: number;
  failed: number;
  skipped: number;
  error: string | null;
};

export type AutomationPreviewState = "engine" | "active" | "paused" | "missing";

export type AutomationPreview = {
  key: AutomationPlaybookKey;
  kind: AutomationRunKind | null;
  trigger: AutomationTrigger;
  state: AutomationPreviewState;
  readOnly: boolean;
  runnable: boolean;
  requiresMarketingConsent: boolean;
  channel: CampaignChannelId;
  delayMinutes: number;
  nextRunAt: Date | null;
  lastRunAt: Date | null;
  settingsReady: boolean;
  candidates: number;
  selected: number;
  excluded: AudienceSummary["excluded"];
  sendable: Record<CampaignChannelId, number>;
  languageSplit: { ar: number; fr: number };
  gates: MessagingGateResult | null;
  blockedReason: string | null;
  cost: { known: boolean; amountDa: number | null };
  manualCapExceeded: boolean;
  recentRuns: AutomationPreviewRun[];
};

export type AutomationPreviewInput = {
  playbook: AutomationPlaybook;
  automation: AutomationRecord | null;
  now: Date;
  settingsReady: boolean;
  snapshot: AutomationChannelSnapshot | null;
  candidates: number;
  summary: AudienceSummary | null;
  gates: MessagingGateResult | null;
  cost: { known: boolean; amountDa: number | null };
  recentRuns: AutomationPreviewRun[];
  testRequired?: boolean;
};

const EMPTY_SENDABLE: Record<CampaignChannelId, number> = {
  push: 0,
  whatsapp_manual: 0,
  whatsapp_cloud: 0,
};

/**
 * Assembles the owner-visible readiness: state, counts, next/last run and one
 * named blocked reason. Counts always come from the server-side audience
 * summary; the client never supplies them.
 */
export function summarizeAutomationPreview(
  input: AutomationPreviewInput,
): AutomationPreview {
  const channel = input.automation?.channel ?? input.playbook.defaultChannel;
  const sendable = input.summary?.sendable ?? EMPTY_SENDABLE;
  const channelSendable = sendable[channel] ?? 0;

  const state: AutomationPreviewState = input.playbook.readOnly
    ? "engine"
    : !input.automation
      ? "missing"
      : input.automation.status === "active"
        ? "active"
        : "paused";

  let blockedReason: string | null = null;
  if (!input.settingsReady || !input.snapshot) {
    blockedReason = "settings_missing";
  } else if (input.playbook.readOnly) {
    blockedReason = null;
  } else if (!input.playbook.autoRunnable) {
    blockedReason = "manual_only";
  } else if (!input.automation) {
    blockedReason = "not_configured";
  } else if (input.automation.status !== "active") {
    blockedReason = "paused";
  } else {
    // Configuration blockers first (kill switch, channel flags, Cloud gates,
    // caps); an empty batch is only "zero_sendable" when something was eligible.
    const channelBlocked = automationChannelBlockedReason({
      channel,
      snapshot: input.snapshot,
      sendable: Math.max(1, channelSendable),
      consentScope: input.automation.consentScope,
      gates: input.gates,
      testRequired: input.testRequired ?? false,
    });
    blockedReason =
      channelBlocked && channelBlocked !== "zero_sendable" ? channelBlocked : null;
    if (!blockedReason && input.candidates > 0 && channelSendable <= 0) {
      blockedReason = "zero_sendable";
    }
  }

  return {
    key: input.playbook.key,
    kind: input.automation?.kind ?? input.playbook.kind,
    trigger: input.playbook.trigger,
    state,
    readOnly: input.playbook.readOnly,
    runnable: input.playbook.autoRunnable,
    requiresMarketingConsent: input.playbook.requiresMarketingConsent,
    channel,
    delayMinutes: input.automation?.delayMinutes ?? input.playbook.defaultDelayMinutes,
    nextRunAt: input.automation?.nextRunAt ?? null,
    lastRunAt: input.automation?.lastRunAt ?? null,
    settingsReady: input.settingsReady,
    candidates: input.candidates,
    selected: input.summary?.selected ?? 0,
    excluded: input.summary?.excluded ?? {},
    sendable,
    languageSplit: input.summary?.languageSplit ?? { ar: 0, fr: 0 },
    gates: input.gates,
    blockedReason,
    cost: input.cost,
    manualCapExceeded: channel === "whatsapp_manual" && channelSendable > MANUAL_BATCH_CAP,
    recentRuns: input.recentRuns,
  };
}

// ── Database records ───────────────────────────────────────────────────────
//
// Automations read through the write connection on purpose: the owner enables a
// rule and immediately sees its preview/next run, and the cron lane re-reads the
// row it is about to claim. A replica-lag read here would show "not configured"
// for a rule that was just saved (or let two ticks plan the same run).

export type AutomationRecord = {
  id: string;
  name: string;
  kind: AutomationRunKind;
  status: string;
  consentScope: string;
  channel: CampaignChannelId;
  templateId: string | null;
  delayMinutes: number;
  config: AutomationConfig;
  lastRunAt: Date | null;
  nextRunAt: Date | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type Row = Record<string, unknown>;

function str(value: unknown): string {
  return String(value);
}

function strOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function dateOrNull(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value as string);
  return Number.isFinite(date.getTime()) ? date : null;
}

function channelOf(value: unknown): CampaignChannelId {
  return value === "push" || value === "whatsapp_cloud" ? value : "whatsapp_manual";
}

function configOf(value: unknown): AutomationConfig {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as AutomationConfig)
    : {};
}

function kindOf(value: unknown): AutomationRunKind | null {
  return value === "post_visit_care" || value === "win_back" || value === "news"
    ? value
    : value === "custom"
      ? "custom"
      : null;
}

function toAutomationRecord(row: Row): AutomationRecord {
  const kind = kindOf(row.kind);
  return {
    id: str(row.id),
    name: str(row.name ?? ""),
    kind: kind ?? "custom",
    status: str(row.status),
    consentScope: str(row.consent_scope ?? "marketing"),
    channel: channelOf(row.channel),
    templateId: strOrNull(row.template_id),
    delayMinutes: Number(row.delay_minutes ?? 0),
    config: configOf(row.config),
    lastRunAt: dateOrNull(row.last_run_at),
    nextRunAt: dateOrNull(row.next_run_at),
    createdById: strOrNull(row.created_by_id),
    createdAt: dateOrNull(row.created_at) ?? new Date(0),
    updatedAt: dateOrNull(row.updated_at) ?? new Date(0),
  };
}

const AUTOMATION_COLUMNS = sql`
  id, name, kind, status, consent_scope, channel, template_id,
  delay_minutes, config, last_run_at, next_run_at, created_by_id,
  created_at, updated_at
`;

export async function listAutomationRecords(): Promise<AutomationRecord[]> {
  const result = await getWriteDb().execute(sql`
    SELECT ${AUTOMATION_COLUMNS} FROM automations ORDER BY created_at ASC
  `);
  return (result.rows as Row[]).map(toAutomationRecord);
}

/** One playbook row per kind (the design has exactly one card per playbook). */
export async function getAutomationRecord(key: unknown): Promise<AutomationRecord | null> {
  const playbook = playbookOf(key);
  if (!playbook || !playbook.kind) return null;
  const result = await getWriteDb().execute(sql`
    SELECT ${AUTOMATION_COLUMNS} FROM automations
    WHERE kind = ${playbook.kind}
    ORDER BY created_at ASC
    LIMIT 1
  `);
  const row = (result.rows as Row[])[0];
  return row ? toAutomationRecord(row) : null;
}

async function getAutomationRecordById(id: string): Promise<AutomationRecord | null> {
  const result = await getWriteDb().execute(sql`
    SELECT ${AUTOMATION_COLUMNS} FROM automations WHERE id = ${id}::uuid LIMIT 1
  `);
  const row = (result.rows as Row[])[0];
  return row ? toAutomationRecord(row) : null;
}

function toRunPreview(row: Record<string, unknown>): AutomationPreviewRun {
  return {
    id: str(row.id),
    status: str(row.status),
    triggerSource: str(row.trigger_source ?? "schedule"),
    isTest: Boolean(row.is_test),
    startedAt: dateOrNull(row.started_at) ?? new Date(0),
    finishedAt: dateOrNull(row.finished_at),
    total: Number(row.total ?? 0),
    sent: Number(row.sent ?? 0),
    failed: Number(row.failed ?? 0),
    skipped: Number(row.skipped ?? 0),
    error: strOrNull(row.error),
  };
}

async function listRecentRuns(
  automationId: string,
  limit = 5,
): Promise<AutomationPreviewRun[]> {
  const result = await getWriteDb().execute(sql`
    SELECT id, status, trigger_source, is_test, started_at, finished_at,
           total, sent, failed, skipped, error
    FROM automation_runs
    WHERE automation_id = ${automationId}::uuid
    ORDER BY started_at DESC
    LIMIT ${Math.min(Math.max(1, limit), 20)}::int
  `);
  return (result.rows as Row[]).map(toRunPreview);
}

function snapshotOf(settings: MessagingSettingsSnapshot): AutomationChannelSnapshot {
  return {
    killSwitch: settings.killSwitch,
    pushEnabled: settings.pushEnabled,
    pushConfigured: settings.pushConfigured,
    whatsappManualEnabled: settings.whatsappManualEnabled,
    whatsappCloudEnabled: settings.whatsappCloudEnabled,
    whatsappCloudConfigured: settings.whatsappCloudConfigured,
    webhookConfigured: settings.webhookConfigured,
  };
}

// ── Trigger candidates ─────────────────────────────────────────────────────

export type AutomationTriggerEvent = {
  customerId: string;
  /** The event instant that determines the due time (used_at / expiry / outcome). */
  triggerAt: Date;
};

type CandidateOptions = {
  kind: AutomationRunKind;
  /** `null` when previewing a playbook that has no row yet. */
  automationId: string | null;
  delayMinutes: number;
  lastRunAt: Date | null;
  lookbackDays: number;
  now: Date;
};

function watermarkOf(options: CandidateOptions): Date {
  if (options.lastRunAt) return options.lastRunAt;
  const lookback = Math.max(1, Math.round(options.lookbackDays || 1));
  return new Date(options.now.getTime() - lookback * 24 * 60 * 60 * 1000);
}

/**
 * Loads the trigger instants whose due moment crossed since the watermark.
 *
 * Both playbooks are one-attempt-per-cycle: an existing delivery created for
 * this automation at/after the trigger instant consumes the event, so even a
 * crashed/retried tick cannot message the same cycle twice.
 */
export async function loadAutomationTriggerEvents(
  options: CandidateOptions,
): Promise<AutomationTriggerEvent[]> {
  if (options.kind !== "post_visit_care" && options.kind !== "win_back") return [];
  const watermark = watermarkOf(options);
  const delay = Math.max(0, Math.round(options.delayMinutes));
  const automationId = options.automationId;
  const dedupe = automationId
    ? sql`NOT EXISTS (
        SELECT 1
        FROM message_deliveries d
        JOIN automation_runs r ON r.id = d.automation_run_id
        WHERE r.automation_id = ${automationId}::uuid
          AND d.customer_id = candidates.customer_id
          AND d.created_at >= candidates.trigger_at
      )`
    : sql`TRUE`;

  const result =
    options.kind === "post_visit_care"
      ? await getWriteDb().execute(sql`
          WITH occurrences AS (
            SELECT v.customer_id, v.used_at AS trigger_at
            FROM vouchers v
            WHERE v.used_at IS NOT NULL
            UNION ALL
            SELECT o.customer_id, o.created_at AS trigger_at
            FROM outcomes o
            WHERE o.kind IN ('gift_used', 'bought')
              AND o.reverted_at IS NULL
          ),
          candidates AS (
            SELECT customer_id, max(trigger_at) AS trigger_at
            FROM occurrences
            GROUP BY customer_id
          )
          SELECT candidates.customer_id, candidates.trigger_at
          FROM candidates
          WHERE candidates.trigger_at + make_interval(mins => ${delay}::int)
              <= ${options.now.toISOString()}::timestamptz
            AND candidates.trigger_at + make_interval(mins => ${delay}::int)
              > ${watermark.toISOString()}::timestamptz
            AND ${dedupe}
          ORDER BY candidates.trigger_at + make_interval(mins => ${delay}::int) ASC
          LIMIT ${MAX_CAMPAIGN_RECIPIENTS}::int
        `)
      : await getWriteDb().execute(sql`
          WITH candidates AS (
            SELECT DISTINCT ON (v.customer_id)
              v.customer_id, v.expires_at AS trigger_at
            FROM vouchers v
            WHERE v.used_at IS NULL
              AND v.expires_at + make_interval(mins => ${delay}::int)
                <= ${options.now.toISOString()}::timestamptz
              AND v.expires_at + make_interval(mins => ${delay}::int)
                > ${watermark.toISOString()}::timestamptz
              AND NOT EXISTS (
                SELECT 1 FROM outcomes o
                WHERE o.voucher_id = v.id
                  AND o.kind IN ('returned', 'bought', 'lost')
                  AND o.reverted_at IS NULL
              )
              AND NOT EXISTS (
                SELECT 1 FROM outcomes o2
                WHERE o2.customer_id = v.customer_id
                  AND o2.created_at >= v.expires_at
                  AND o2.kind IN ('returned', 'bought', 'lost', 'gift_used')
              )
            ORDER BY v.customer_id, v.expires_at DESC
          )
          SELECT candidates.customer_id, candidates.trigger_at
          FROM candidates
          WHERE ${dedupe}
          ORDER BY candidates.trigger_at ASC
          LIMIT ${MAX_CAMPAIGN_RECIPIENTS}::int
        `);

  return (result.rows as Row[]).map((row) => ({
    customerId: str(row.customer_id),
    triggerAt: new Date(str(row.trigger_at)),
  }));
}

// ── Preview ────────────────────────────────────────────────────────────────

/** Read-only reminder card: state, next/last run, scheduled count. */
export type ReminderAutomationState = {
  enabled: boolean;
  scheduled: number;
  nextRunAt: Date | null;
  lastRunAt: Date | null;
};

export async function getReminderAutomationState(): Promise<ReminderAutomationState> {
  const settings = await getSettingsRow();
  const result = await getWriteDb().execute(sql`
    SELECT
      count(*)::int AS scheduled,
      min(due_at) AS next_due_at,
      max(updated_at) FILTER (WHERE status = 'sent') AS last_sent_at
    FROM reminder_plans
    WHERE status IN ('scheduled', 'due', 'sending')
  `);
  const row = (result.rows[0] ?? {}) as Row;
  return {
    enabled: Boolean(settings?.reminderEnabled),
    scheduled: Number(row.scheduled ?? 0),
    nextRunAt: dateOrNull(row.next_due_at),
    lastRunAt: dateOrNull(row.last_sent_at),
  };
}

/**
 * Server-computed preview for one playbook: eligible trigger count, exclusion
 * buckets, sendable per channel, gates, cost, readiness and recent runs.
 *
 * Read-only; no run/campaign/delivery rows are written.
 */
export async function previewAutomation(
  key: unknown,
  options: { now?: Date } = {},
): Promise<AutomationPreview | null> {
  const playbook = playbookOf(key);
  if (!playbook || playbook.readOnly) return null;

  const now = options.now ?? new Date();
  const settings = await loadMessagingSettings();
  if (!settings) {
    return summarizeAutomationPreview({
      playbook,
      automation: null,
      now,
      settingsReady: false,
      snapshot: null,
      candidates: 0,
      summary: null,
      gates: null,
      cost: { known: false, amountDa: null },
      recentRuns: [],
    });
  }

  const automation = await getAutomationRecord(playbook.key);
  const evaluationNow = isSendWindowInstant(now) ? now : nextMessagingSlot(now);
  const channel = automation?.channel ?? playbook.defaultChannel;
  const delayMinutes = automation?.delayMinutes ?? playbook.defaultDelayMinutes;
  const config = automation?.config ?? {};
  const costConfig = automationSettingsFromConfig(config);

  const events = playbook.autoRunnable
    ? await loadAutomationTriggerEvents({
        kind: playbook.kind ?? "custom",
        automationId: automation?.id ?? null,
        delayMinutes,
        lastRunAt: automation?.lastRunAt ?? null,
        lookbackDays: playbook.lookbackDays,
        now: evaluationNow,
      })
    : [];
  const customerIds = [...new Set(events.map((event) => event.customerId))];

  let resolution: AudienceResolution | null = null;
  let campaignPreview: CampaignPreview | null = null;
  if (customerIds.length > 0) {
    try {
      resolution = await resolveAudience(
        { segment: "all", customerIds },
        { now: evaluationNow, channels: [channel] },
      );
      campaignPreview = await previewCampaign(
        {
          channel,
          audience: {
            segment: "all",
            customerIds,
            templateValues: costConfig.templateValues,
          },
          templateId: automation?.templateId ?? null,
          category: "marketing",
          costEstimate: costConfig.costEstimate,
          spendCap: costConfig.spendCapDa,
        },
        { now: evaluationNow, resolution },
      );
    } catch (error) {
      console.error("automation preview audience failed", error);
    }
  }

  const recentRuns = automation ? await listRecentRuns(automation.id) : [];
  return summarizeAutomationPreview({
    playbook,
    automation,
    now,
    settingsReady: true,
    snapshot: snapshotOf(settings),
    candidates: events.length,
    summary: resolution,
    gates: campaignPreview?.gates ?? null,
    cost:
      campaignPreview?.cost ??
      (channel === "whatsapp_cloud"
        ? { known: false, amountDa: null }
        : { known: true, amountDa: 0 }),
    recentRuns,
    testRequired: campaignPreview?.testRequired ?? false,
  });
}

// ── Enable / pause ─────────────────────────────────────────────────────────

export type AutomationStateResult =
  | { ok: true; automation: AutomationRecord; created: boolean }
  | { ok: false; error: string };

function automationNameOf(playbook: AutomationPlaybook): string {
  return `playbook:${playbook.key}`;
}

/**
 * Creates the playbook row on first enable (E2 ships the table, not the seed).
 *
 * An advisory lock keyed by the kind makes concurrent first enables converge on
 * exactly one row; the playbook card is unique per kind by design.
 */
async function ensureAutomationRecord(
  playbook: AutomationPlaybook,
  actorStaffId: string | null,
  now: Date,
): Promise<{ automation: AutomationRecord; created: boolean }> {
  if (!playbook.kind) throw new Error("automation_kind_missing");
  const write = getWriteDb();
  return write.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`automation:${playbook.kind}`}))`);
    const existing = await tx.execute(sql`
      SELECT id, name, kind, status, consent_scope, channel, template_id,
             delay_minutes, config, last_run_at, next_run_at, created_by_id,
             created_at, updated_at
      FROM automations
      WHERE kind = ${playbook.kind}
      ORDER BY created_at ASC
      LIMIT 1
      FOR UPDATE
    `);
    const row = (existing.rows as Row[])[0];
    if (row) {
      return { automation: toAutomationRecord(row), created: false };
    }
    const inserted = await tx.execute(sql`
      INSERT INTO automations (
        name, kind, status, consent_scope, channel, template_id,
        delay_minutes, config, created_by_id, created_at, updated_at
      )
      VALUES (
        ${automationNameOf(playbook)}, ${playbook.kind}, 'paused', 'marketing',
        ${playbook.defaultChannel}, NULL, ${playbook.defaultDelayMinutes},
        '{}'::jsonb, ${actorStaffId}, ${now.toISOString()}::timestamptz,
        ${now.toISOString()}::timestamptz
      )
      RETURNING id, name, kind, status, consent_scope, channel, template_id,
                delay_minutes, config, last_run_at, next_run_at, created_by_id,
                created_at, updated_at
    `);
    const createdRow = (inserted.rows as Row[])[0];
    if (!createdRow) throw new Error("automation_not_created");
    return { automation: toAutomationRecord(createdRow), created: true };
  });
}

/**
 * Owner/manager enable or pause. Enabling schedules the first evaluation inside
 * the shop window (never an immediate out-of-hours send); pausing clears the
 * next run so the cron lane stops evaluating it.
 */
export async function setAutomationEnabled(
  key: unknown,
  enabled: boolean,
  options: { now?: Date; actorStaffId?: string | null } = {},
): Promise<AutomationStateResult> {
  const playbook = playbookOf(key);
  if (!playbook) return { ok: false, error: "unknown_playbook" };
  if (playbook.readOnly) return { ok: false, error: "read_only" };
  if (!playbook.autoRunnable) return { ok: false, error: "manual_only" };

  const now = options.now ?? new Date();
  const actorStaffId = options.actorStaffId ?? null;
  try {
    const ensured = await ensureAutomationRecord(playbook, actorStaffId, now);
    const nextRunAt = enabled ? nextAutomationEvaluationAt(now) : null;
    const updated = await getWriteDb().execute(sql`
      UPDATE automations
      SET status = ${enabled ? "active" : "paused"},
          next_run_at = ${nextRunAt ? nextRunAt.toISOString() : null}::timestamptz,
          updated_at = ${now.toISOString()}::timestamptz
      WHERE id = ${ensured.automation.id}::uuid
      RETURNING id, name, kind, status, consent_scope, channel, template_id,
                delay_minutes, config, last_run_at, next_run_at, created_by_id,
                created_at, updated_at
    `);
    const row = (updated.rows as Row[])[0];
    if (!row) return { ok: false, error: "not_found" };
    await getWriteDb().insert(auditLog).values(
      auditValues({
        action: enabled ? "automation.enable" : "automation.pause",
        entity: "automation",
        entityId: ensured.automation.id,
        actorStaffId,
        meta: {
          key: playbook.key,
          channel: ensured.automation.channel,
          nextRunAt: nextRunAt ? nextRunAt.toISOString() : null,
          created: ensured.created,
        },
      }),
    );
    return { ok: true, automation: toAutomationRecord(row), created: ensured.created };
  } catch (error) {
    console.error("automation enable failed", error);
    return { ok: false, error: "failed" };
  }
}

// ── Test-to-self (campaign primitives; never creates rows) ─────────────────

export type AutomationTestResult =
  | {
      ok: true;
      providerMessageId: string;
      providerStatus: string;
      /** Locale actually rendered/sent; recorded for the Cloud test gate. */
      locale: Locale;
      whatsappHref?: string;
    }
  | { ok: false; error: string; reason?: string };

/**
 * Renders the playbook with the same campaign content primitive a real run uses
 * and sends it to the shop's own number. No campaign/delivery/run row is
 * created and nothing is counted. Manual stays a wa.me link the owner opens.
 */
export async function testAutomationSend(
  key: unknown,
  options: { now?: Date; locale?: Locale } = {},
): Promise<AutomationTestResult> {
  void options.now;
  const playbook = playbookOf(key);
  if (!playbook) return { ok: false, error: "unknown_playbook" };
  if (playbook.readOnly) return { ok: false, error: "read_only" };
  if (!playbook.autoRunnable) return { ok: false, error: "manual_only" };

  const snapshot = await loadMessagingSettings();
  if (!snapshot) return { ok: false, error: "settings_missing" };
  if (snapshot.killSwitch) return { ok: false, error: "kill_switch" };

  const automation = await getAutomationRecord(playbook.key);
  const channel = automation?.channel ?? playbook.defaultChannel;
  const config = automation?.config ?? {};
  const copy = automationMessageCopy(playbook, config);
  const costConfig = automationSettingsFromConfig(config);
  const locale: Locale =
    options.locale ?? (snapshot.settings.whatsappTemplateFinalLang === "fr" ? "fr" : "ar");
  const templatePair = automation?.templateId
    ? await loadTemplatePair(automation.templateId)
    : null;

  const rendered = renderCampaignContent({
    campaign: {
      titleAr: copy.titleAr,
      titleFr: copy.titleFr,
      bodyAr: copy.bodyAr,
      bodyFr: copy.bodyFr,
      url: copy.url,
    },
    customer: { name: snapshot.settings.shopNameAr, locale },
    shop: {
      shopNameAr: snapshot.settings.shopNameAr,
      shopNameFr: snapshot.settings.shopNameFr,
      giftNameAr: snapshot.settings.giftNameAr,
      giftNameFr: snapshot.settings.giftNameFr,
    },
    template: templatePair?.contentPair,
    templateValues: costConfig.templateValues,
    url: copy.url,
  });

  if (channel === "whatsapp_manual") {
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
      locale: rendered.locale,
      whatsappHref: task.task.href,
    };
  }
  if (channel !== "whatsapp_cloud") {
    return { ok: false, error: "test_not_supported" };
  }
  if (!isTemplateApproved(templatePair?.pair[locale] ?? null)) {
    return { ok: false, error: "template_not_approved" };
  }
  const result = await createGraphWhatsAppProvider().send({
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
    locale: rendered.locale,
  };
}

// ── Run planning (atomic: run + campaign + deliveries) ─────────────────────

type PlannedDelivery = {
  customerId: string;
  channel: CampaignChannelId;
  subscriptionId: string | null;
  phone: string | null;
  idempotencyKey: string;
  scheduledAt: Date;
  meta: Record<string, unknown>;
};

type StartRunResult =
  | {
      ok: true;
      runId: string;
      campaignId: string;
      planned: number;
      sendable: number;
    }
  | { ok: false; reason: string };

async function startAutomationRun(input: {
  automation: AutomationRecord;
  playbook: AutomationPlaybook;
  events: AutomationTriggerEvent[];
  resolution: AudienceResolution;
  snapshot: MessagingSettingsSnapshot;
  now: Date;
}): Promise<StartRunResult> {
  const { automation, playbook, events, resolution, snapshot, now } = input;
  const channel = automation.channel;
  const config = automation.config;
  const copy = automationMessageCopy(playbook, config);
  const costConfig = automationSettingsFromConfig(config);
  const runId = randomUUID();
  const settings = snapshot.settings;

  const triggerById: Record<string, string> = {};
  let maxDue = 0;
  for (const event of events) {
    triggerById[event.customerId] = event.triggerAt.toISOString();
    maxDue = Math.max(
      maxDue,
      automationDelayInstant(event.triggerAt, automation.delayMinutes).getTime(),
    );
  }

  const templatePair = automation.templateId
    ? await loadTemplatePair(automation.templateId)
    : null;
  const sendable = sendableCandidates(resolution, channel, now);

  const deliveries: PlannedDelivery[] = [];
  for (const candidate of sendable) {
    const url = copy.url ?? cardUrl(candidate.locale, candidate.publicToken);
    if (channel === "push") {
      for (const subscriptionId of candidate.subscriptionIds) {
        deliveries.push({
          customerId: candidate.customerId,
          channel: "push",
          subscriptionId,
          phone: null,
          idempotencyKey: deliveryIdempotencyKey({
            automationRunId: runId,
            customerId: candidate.customerId,
            channel: "push",
            subscriptionId,
          }),
          scheduledAt: now,
          meta: { url },
        });
      }
      continue;
    }
    if (!candidate.phone) continue;
    if (channel === "whatsapp_manual") {
      const rendered = renderCampaignContent({
        campaign: {
          titleAr: copy.titleAr,
          titleFr: copy.titleFr,
          bodyAr: copy.bodyAr,
          bodyFr: copy.bodyFr,
          url: copy.url,
        },
        customer: { name: candidate.name, locale: candidate.locale },
        shop: {
          shopNameAr: settings.shopNameAr,
          shopNameFr: settings.shopNameFr,
          giftNameAr: settings.giftNameAr,
          giftNameFr: settings.giftNameFr,
        },
        template: templatePair?.contentPair,
        templateValues: costConfig.templateValues,
        url,
      });
      const task = await createManualTaskProvider().createTask({
        phoneE164: candidate.phone,
        bodyText: rendered.whatsappBody,
        templateLang: rendered.locale,
        templateParams: rendered.templateParams,
      });
      deliveries.push({
        customerId: candidate.customerId,
        channel: "whatsapp_manual",
        subscriptionId: null,
        phone: candidate.phone,
        idempotencyKey: deliveryIdempotencyKey({
          automationRunId: runId,
          customerId: candidate.customerId,
          channel: "whatsapp_manual",
        }),
        scheduledAt: now,
        meta: {
          manual: true,
          href: task.task.href,
          bodyText: task.task.bodyText,
          url,
          templateValues: costConfig.templateValues,
        },
      });
      continue;
    }
    deliveries.push({
      customerId: candidate.customerId,
      channel: "whatsapp_cloud",
      subscriptionId: null,
      phone: candidate.phone,
      idempotencyKey: deliveryIdempotencyKey({
        automationRunId: runId,
        customerId: candidate.customerId,
        channel: "whatsapp_cloud",
      }),
      scheduledAt: now,
      meta: { url, templateValues: costConfig.templateValues },
    });
  }

  if (deliveries.length === 0) return { ok: false, reason: "no_deliveries" };

  const audience = {
    version: 1,
    kind: "segment",
    segment: "all",
    customerIds: events.map((event) => event.customerId),
    savedSegmentId: null,
    snapshot: {
      selected: resolution.selected,
      excluded: resolution.excluded,
      sendable: resolution.sendable,
      languageSplit: resolution.languageSplit,
    },
    snapshotAt: now.toISOString(),
    automation: {
      automationId: automation.id,
      runId,
      playbook: playbook.key,
      maxTriggerDueAt: maxDue > 0 ? new Date(maxDue).toISOString() : null,
      candidateIds: events.map((event) => event.customerId),
      triggerById,
      detectedAt: now.toISOString(),
    },
  };

  const write = getWriteDb();
  const committed = await write.transaction(async (tx) => {
    const locked = await tx.execute(sql`
      SELECT id, status, next_run_at
      FROM automations
      WHERE id = ${automation.id}::uuid
      FOR UPDATE
    `);
    const lockedRow = (locked.rows as Row[])[0];
    if (!lockedRow) return { started: false as const, reason: "not_found" };
    if (str(lockedRow.status) !== "active") {
      return { started: false as const, reason: "not_active" };
    }
    const dueAt = dateOrNull(lockedRow.next_run_at);
    if (dueAt && dueAt.getTime() > now.getTime()) {
      return { started: false as const, reason: "already_processed" };
    }

    await tx.insert(automationRuns).values({
      id: runId,
      automationId: automation.id,
      status: "running",
      triggerSource: "schedule",
      isTest: false,
      startedAt: now,
      total: deliveries.length,
      sent: 0,
      failed: 0,
      skipped: Math.max(0, events.length - resolution.sendable[channel]),
      error: null,
    });

    const insertedCampaign = await tx
      .insert(campaigns)
      .values({
        titleAr: copy.titleAr,
        titleFr: copy.titleFr,
        bodyAr: copy.bodyAr,
        bodyFr: copy.bodyFr,
        url: copy.url,
        segment: "all",
        status: "sending",
        channel,
        type: "automation",
        audience,
        templateId: automation.templateId,
        scheduledAt: null,
        timezone: "Africa/Algiers",
        createdById: automation.createdById,
        approvedById: null,
        approvedAt: now,
        provider: channel === "whatsapp_cloud" ? "meta" : null,
        costEstimate: costConfig.costEstimate,
        spendCap: costConfig.spendCapDa,
        total: deliveries.length,
        startedAt: now,
      })
      .returning({ id: campaigns.id });
    const campaignId = insertedCampaign[0]?.id;
    if (!campaignId) throw new Error("automation_campaign_not_created");

    for (let index = 0; index < deliveries.length; index += 100) {
      const chunk = deliveries.slice(index, index + 100);
      await tx
        .insert(messageDeliveries)
        .values(
          chunk.map((delivery) => ({
            campaignId,
            automationRunId: runId,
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
        .onConflictDoNothing({ target: messageDeliveries.idempotencyKey });
    }

    const nextRunAt = nextAutomationEvaluationAt(now);
    await tx.execute(sql`
      UPDATE automations
      SET next_run_at = ${nextRunAt.toISOString()}::timestamptz,
          last_run_at = ${now.toISOString()}::timestamptz,
          updated_at = ${now.toISOString()}::timestamptz
      WHERE id = ${automation.id}::uuid
    `);
    return { started: true as const, campaignId, runId };
  });

  if (!committed.started) return { ok: false, reason: committed.reason };
  return {
    ok: true,
    runId: committed.runId,
    campaignId: committed.campaignId,
    planned: deliveries.length,
    sendable: resolution.sendable[channel] ?? 0,
  };
}

// ── Skipped / deferred advancement ─────────────────────────────────────────

async function recordSkippedRun(input: {
  automation: AutomationRecord;
  events: AutomationTriggerEvent[];
  reason: string;
  now: Date;
}): Promise<boolean> {
  const nextRunAt = nextAutomationEvaluationAt(input.now);
  const committed = await getWriteDb().transaction(async (tx) => {
    const locked = await tx.execute(sql`
      SELECT id, status, next_run_at FROM automations
      WHERE id = ${input.automation.id}::uuid FOR UPDATE
    `);
    const row = (locked.rows as Row[])[0];
    if (!row || str(row.status) !== "active") return false;
    const dueAt = dateOrNull(row.next_run_at);
    if (dueAt && dueAt.getTime() > input.now.getTime()) return false;
    await tx.insert(automationRuns).values({
      automationId: input.automation.id,
      status: "skipped",
      triggerSource: "schedule",
      isTest: false,
      startedAt: input.now,
      finishedAt: input.now,
      total: input.events.length,
      sent: 0,
      failed: 0,
      skipped: input.events.length,
      error: input.reason,
    });
    await tx.execute(sql`
      UPDATE automations
      SET next_run_at = ${nextRunAt.toISOString()}::timestamptz,
          last_run_at = ${input.now.toISOString()}::timestamptz,
          updated_at = ${input.now.toISOString()}::timestamptz
      WHERE id = ${input.automation.id}::uuid
    `);
    return true;
  });
  return committed;
}

/** Advances the evaluation clock without consuming the trigger watermark. */
async function deferAutomationEvaluation(
  automation: AutomationRecord,
  now: Date,
): Promise<boolean> {
  const nextRunAt = nextAutomationEvaluationAt(now);
  const result = await getWriteDb().execute(sql`
    UPDATE automations
    SET next_run_at = ${nextRunAt.toISOString()}::timestamptz,
        updated_at = ${now.toISOString()}::timestamptz
    WHERE id = ${automation.id}::uuid
      AND status = 'active'
      AND (next_run_at IS NULL OR next_run_at <= ${now.toISOString()}::timestamptz)
    RETURNING id
  `);
  return result.rows.length > 0;
}

// ── Run sync (campaign honesty back into automation_runs) ──────────────────

/**
 * Copies the campaign/delivery truth into the run row: running while the
 * campaign runs, terminal (completed/cancelled/failed) only when the campaign
 * actually reached that state, with bucket counters from `message_deliveries`.
 */
export async function syncAutomationRuns(now: Date = new Date()): Promise<{
  updated: number;
  finished: number;
}> {
  const result = await getWriteDb().execute(sql`
    UPDATE automation_runs r
    SET status = CASE c.status
          WHEN 'completed' THEN 'completed'
          WHEN 'cancelled' THEN 'cancelled'
          WHEN 'failed' THEN 'failed'
          ELSE r.status
        END,
        finished_at = CASE
          WHEN c.status IN ('completed', 'cancelled', 'failed')
            THEN coalesce(r.finished_at, ${now.toISOString()}::timestamptz)
          ELSE r.finished_at
        END,
        total = (SELECT count(*)::int FROM message_deliveries d WHERE d.campaign_id = c.id),
        sent = (
          SELECT count(*)::int FROM message_deliveries d
          WHERE d.campaign_id = c.id AND d.status IN ('sent', 'delivered', 'read')
        ),
        failed = (
          SELECT count(*)::int FROM message_deliveries d
          WHERE d.campaign_id = c.id AND d.status = 'failed' AND d.next_attempt_at IS NULL
        ),
        skipped = (
          SELECT count(*)::int FROM message_deliveries d
          WHERE d.campaign_id = c.id AND d.status = 'skipped'
        ),
        updated_at = ${now.toISOString()}::timestamptz
    FROM campaigns c
    WHERE r.status = 'running'
      AND c.type = 'automation'
      AND c.audience->'automation'->>'runId' = r.id::text
    RETURNING r.id, r.status
  `);
  const rows = result.rows as Row[];
  return {
    updated: rows.length,
    finished: rows.filter((row) => str(row.status) !== "running").length,
  };
}

// ── Cron lane ──────────────────────────────────────────────────────────────

export type AutomationTickStats = {
  ok: boolean;
  evaluated: number;
  started: number;
  skipped: number;
  blocked: number;
  empty: number;
  deferred: number;
  errors: number;
  runs_synced: number;
  runs_finished: number;
  delivery_rows: number;
};

function emptyTickStats(): AutomationTickStats {
  return {
    ok: true,
    evaluated: 0,
    started: 0,
    skipped: 0,
    blocked: 0,
    empty: 0,
    deferred: 0,
    errors: 0,
    runs_synced: 0,
    runs_finished: 0,
    delivery_rows: 0,
  };
}

async function processDueAutomation(
  automation: AutomationRecord,
  playbook: AutomationPlaybook,
  snapshot: MessagingSettingsSnapshot,
  now: Date,
  stats: AutomationTickStats,
): Promise<void> {
  stats.evaluated += 1;

  const events = await loadAutomationTriggerEvents({
    kind: playbook.kind ?? "custom",
    automationId: automation.id,
    delayMinutes: automation.delayMinutes,
    lastRunAt: automation.lastRunAt,
    lookbackDays: playbook.lookbackDays,
    now,
  });
  if (events.length === 0) {
    stats.empty += 1;
    await deferAutomationEvaluation(automation, now);
    return;
  }

  const customerIds = [...new Set(events.map((event) => event.customerId))];
  const resolution = await resolveAudience(
    { segment: "all", customerIds },
    { now, channels: [automation.channel] },
  );
  const costConfig = automationSettingsFromConfig(automation.config);
  const preview = await previewCampaign(
    {
      channel: automation.channel,
      audience: {
        segment: "all",
        customerIds,
        templateValues: costConfig.templateValues,
      },
      templateId: automation.templateId,
      category: "marketing",
      costEstimate: costConfig.costEstimate,
      spendCap: costConfig.spendCapDa,
    },
    { now, resolution },
  );

  const channelSendable = resolution.sendable[automation.channel] ?? 0;
  if (channelSendable <= 0) {
    // Nothing survived the exclusion buckets: record one honest skipped run and
    // consume the cycle (D3's "one attempt", with the buckets shown live).
    stats.skipped += 1;
    await recordSkippedRun({ automation, events, reason: "zero_sendable", now });
    return;
  }

  const blockedReason = automationChannelBlockedReason({
    channel: automation.channel,
    snapshot: snapshotOf(snapshot),
    sendable: channelSendable,
    consentScope: automation.consentScope,
    gates: preview?.gates ?? null,
    testRequired: preview?.testRequired ?? false,
  });
  if (blockedReason) {
    stats.blocked += 1;
    await deferAutomationEvaluation(automation, now);
    return;
  }
  if (!preview) {
    stats.errors += 1;
    await deferAutomationEvaluation(automation, now);
    return;
  }

  const started = await startAutomationRun({
    automation,
    playbook,
    events,
    resolution,
    snapshot,
    now,
  });
  if (started.ok) {
    stats.started += 1;
    stats.delivery_rows += started.planned;
    return;
  }

  if (started.reason === "no_deliveries") {
    stats.skipped += 1;
    await recordSkippedRun({ automation, events, reason: "zero_sendable", now });
    return;
  }
  if (started.reason === "already_processed" || started.reason === "not_active") {
    return;
  }
  stats.errors += 1;
  await deferAutomationEvaluation(automation, now);
}

/**
 * One automations tick, called from `runAutomation` under the existing cron
 * lease after the reminder engine and the campaign drain.
 *
 * Never throws to the caller: a broken playbook is counted and retried on the
 * next evaluation, and the reminder/campaign lanes keep their own stats.
 */
export async function runDueAutomations(
  now: Date = new Date(),
): Promise<AutomationTickStats> {
  const stats = emptyTickStats();
  try {
    const synced = await syncAutomationRuns(now);
    stats.runs_synced = synced.updated;
    stats.runs_finished = synced.finished;

    const snapshot = await loadMessagingSettings();
    if (!snapshot) {
      stats.ok = false;
      return stats;
    }

    const quiet = isMessagingQuietInstant(now, {
      start: snapshot.settings.quietStart,
      end: snapshot.settings.quietEnd,
    });
    if (!isSendWindowInstant(now) || quiet) {
      stats.deferred = 1;
      return stats;
    }
    if (snapshot.killSwitch) {
      stats.blocked += 1;
      return stats;
    }

    const due = await getWriteDb().execute(sql`
      SELECT id FROM automations
      WHERE status = 'active'
        AND kind IN ('post_visit_care', 'win_back')
        AND (next_run_at IS NULL OR next_run_at <= ${now.toISOString()}::timestamptz)
      ORDER BY next_run_at ASC NULLS FIRST
      LIMIT ${AUTOMATION_MAX_PER_TICK}::int
    `);

    for (const row of due.rows as Row[]) {
      const automation = await getAutomationRecordById(str(row.id));
      if (!automation) continue;
      const playbook = playbookFromKind(automation.kind);
      if (!playbook) {
        await deferAutomationEvaluation(automation, now);
        stats.blocked += 1;
        continue;
      }
      try {
        await processDueAutomation(automation, playbook, snapshot, now, stats);
      } catch (error) {
        console.error("automation evaluation failed", automation.id, error);
        stats.errors += 1;
        await deferAutomationEvaluation(automation, now).catch(() => undefined);
      }
    }
    return stats;
  } catch (error) {
    console.error("automations lane failed", error);
    return { ...stats, ok: false };
  }
}


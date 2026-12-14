/**
 * Pure state helpers for the Messages lane UI (D3 `03-messaging.md`).
 *
 * Kept free of React, `server-only` and any database import so the honest
 * vocabulary (accepted ≠ delivered, manual confirmed ≠ delivery) is unit-tested
 * once and reused by the home, live and history screens. Every label is looked
 * up in `lib/i18n/v2/messages.ts`; no owner copy is hard-coded here.
 */

import type { Locale } from "@/lib/domain/locales";
import type { MessagesCopy } from "@/lib/i18n/v2/messages";

export const CAMPAIGN_STATES = [
  "draft",
  "scheduled",
  "sending",
  "paused",
  "completed",
  "cancelled",
  "failed",
] as const;

export type CampaignState = (typeof CAMPAIGN_STATES)[number];

export function isCampaignState(value: string): value is CampaignState {
  return (CAMPAIGN_STATES as readonly string[]).includes(value);
}

export type CampaignStateLabelKey = keyof MessagesCopy["messages"]["state"];

/** Unknown/legacy rows fall back to the closest honest state, never a raw code. */
export function campaignStateLabelKey(state: string): CampaignStateLabelKey {
  return isCampaignState(state) ? state : "draft";
}

export type DeliveryStatusLabelKey = keyof MessagesCopy["messages"]["status"];

/**
 * Delivery status → owner word.
 *
 * `sent` means the provider accepted (2xx); it is never shown as delivered.
 * `delivered`/`read` only exist because a webhook wrote them. A manual row can
 * only become `sent` through the owner's own confirmation, so it gets its own
 * word («بعثت»).
 */
export function deliveryStatusLabelKey(
  status: string,
  options: { channel?: string; providerStatus?: string | null } = {},
): DeliveryStatusLabelKey {
  switch (status) {
    case "queued":
    case "claimed":
      return "queued";
    case "sent":
      if (options.providerStatus === "owner_confirmed") return "manualConfirmed";
      if (options.channel === "push") return "pushSent";
      return "accepted";
    case "delivered":
    case "read":
      return "delivered";
    case "failed":
      return "failed";
    case "skipped":
      return "skipped";
    default:
      return "unconfirmed";
  }
}

export type DeliveryCounters = {
  total: number;
  queued: number;
  accepted: number;
  delivered: number;
  failed: number;
  skipped: number;
  /** Rows the provider accepted but no webhook has confirmed yet. */
  unconfirmed: number;
  /** Attempted rows (everything that is no longer queued). */
  done: number;
};

export function summarizeDeliveryBuckets(
  byStatus: ReadonlyArray<{ status: string; count: number }>,
): DeliveryCounters {
  const counter = { total: 0, queued: 0, accepted: 0, delivered: 0, failed: 0, skipped: 0 };
  for (const row of byStatus) {
    const count = Math.max(0, Number(row.count) || 0);
    counter.total += count;
    switch (row.status) {
      case "queued":
      case "claimed":
        counter.queued += count;
        break;
      case "sent":
        counter.accepted += count;
        break;
      case "delivered":
      case "read":
        counter.delivered += count;
        break;
      case "failed":
        counter.failed += count;
        break;
      case "skipped":
        counter.skipped += count;
        break;
    }
  }
  return {
    ...counter,
    // `delivered` stays a subset of accepted (a webhook promotes the row, it
    // does not add a second one).
    unconfirmed: Math.max(0, counter.accepted - counter.delivered),
    done: Math.max(0, counter.total - counter.queued),
  };
}

/** One line under the status rail: exact key `messages.live.counters`. */
export function countersLine(
  template: string,
  counters: Pick<DeliveryCounters, "queued" | "accepted" | "delivered" | "failed" | "skipped">,
): string {
  return template
    .replace("{queued}", String(counters.queued))
    .replace("{accepted}", String(counters.accepted))
    .replace("{delivered}", String(counters.delivered))
    .replace("{failed}", String(counters.failed))
    .replace("{skipped}", String(counters.skipped));
}

export function progressLine(template: string, done: number, total: number): string {
  return template.replace("{done}", String(done)).replace("{total}", String(total));
}

/** The one Messages primary, by the deterministic rule in D3 §Home. */
export type MessagesNextKey = "pendingManual" | "continueDraft" | "viewScheduled" | "start";

export function nextMessagesPrimary(input: {
  pendingManual: number;
  drafts: number;
  scheduledToday: number;
}): MessagesNextKey {
  if (input.pendingManual > 0) return "pendingManual";
  if (input.drafts > 0) return "continueDraft";
  if (input.scheduledToday > 0) return "viewScheduled";
  return "start";
}

export const STALLED_AFTER_MINUTES = 15;

/**
 * A worker that has not touched a delivery for 15 minutes while sending is
 * stalled; the UI says so instead of inventing progress.
 */
export function isStalled(
  status: string,
  lastActivityAt: string | null,
  now: Date,
  thresholdMinutes = STALLED_AFTER_MINUTES,
): boolean {
  if (status !== "sending") return false;
  if (!lastActivityAt) return true;
  const last = new Date(lastActivityAt).getTime();
  if (!Number.isFinite(last)) return true;
  return now.getTime() - last > thresholdMinutes * 60_000;
}

export type ExclusionRow = {
  key: string;
  count: number;
  labelKey: keyof MessagesCopy["messages"]["exclusion"];
};

/**
 * Exclusion bucket → owner word, in the server's classifier order. The two
 * consent buckets share one label because the owner decides the same thing
 * («بلا رضا الخبار»), and every count is shown, never hidden.
 */
export function exclusionRows(
  excluded: Readonly<Record<string, number | undefined>>,
): ExclusionRow[] {
  const order: Array<{ keys: string[]; labelKey: ExclusionRow["labelKey"] }> = [
    { keys: ["deleted"], labelKey: "deleted" },
    { keys: ["test"], labelKey: "test" },
    { keys: ["no_marketing_whatsapp_consent", "no_marketing_push_consent"], labelKey: "noConsent" },
    { keys: ["opted_out"], labelKey: "optedOut" },
    { keys: ["invalid_phone"], labelKey: "invalidPhone" },
    { keys: ["frequency_cap"], labelKey: "frequency" },
    { keys: ["loop_open"], labelKey: "loop" },
    { keys: ["already_targeted"], labelKey: "alreadyTargeted" },
    { keys: ["no_channel"], labelKey: "noChannel" },
  ];
  const rows: ExclusionRow[] = [];
  for (const entry of order) {
    const count = entry.keys.reduce((sum, key) => sum + Math.max(0, excluded[key] ?? 0), 0);
    if (count > 0) rows.push({ key: entry.keys[0] ?? entry.labelKey, count, labelKey: entry.labelKey });
  }
  return rows;
}

export function excludedTotal(
  excluded: Readonly<Record<string, number | undefined>>,
): number {
  return Object.values(excluded).reduce<number>(
    (sum, value) => sum + Math.max(0, value ?? 0),
    0,
  );
}

export const MANUAL_BATCH_CAP = 20;

/** Manual WhatsApp is one-by-one and capped; above 20 it is not offered. */
export function manualCapExceeded(sendable: number): boolean {
  return sendable > MANUAL_BATCH_CAP;
}

export type ChannelAvailability = "ready" | "blocked" | "managerOnly";

export function channelManagerOnly(role: string, gateLabel: string): string | null {
  return role === "owner" ? null : gateLabel;
}

/** Cloud gate order used by the composer/review strip (server-evaluated). */
export const CLOUD_GATE_KEYS = ["provider", "template", "consent", "spend"] as const;
export type CloudGateKey = (typeof CLOUD_GATE_KEYS)[number];

export function isCloudGateKey(value: string): value is CloudGateKey {
  return (CLOUD_GATE_KEYS as readonly string[]).includes(value);
}

export type CloudGateLabelKey = "provider" | "template" | "consent" | "spend";

export type GateRow = {
  id: CloudGateKey;
  ok: boolean;
  labelKey: CloudGateLabelKey;
  fixKey: CloudGateLabelKey;
};

/** The four blocking Cloud gates, each with one named fix action (D3 §Gates). */
export function gateRows(
  gates: ReadonlyArray<{ id: string; ok: boolean; reason: string | null }> | undefined,
): GateRow[] {
  const byId = new Map((gates ?? []).map((gate) => [gate.id, gate]));
  return CLOUD_GATE_KEYS.map((id) => ({
    id,
    ok: byId.get(id)?.ok ?? false,
    labelKey: id,
    fixKey: id,
  }));
}

export type PreviewCounts = {
  selected: number;
  sendable: number;
  excluded: number;
  languageSplit: { ar: number; fr: number };
};

export function toPreviewCounts(input: {
  selected: number;
  sendable: number;
  languageSplit: { ar: number; fr: number };
}): PreviewCounts {
  return {
    selected: input.selected,
    sendable: input.sendable,
    excluded: Math.max(0, input.selected - input.sendable),
    languageSplit: input.languageSplit,
  };
}

/** Review shows the server recompute delta, e.g. «34 → 32، 2 قالو توقف». */
export function reviewDiff(
  before: { sendable: number; selected: number },
  after: { sendable: number; selected: number },
): { changed: number; optedOut: number } {
  return {
    changed: Math.abs(before.sendable - after.sendable),
    optedOut: Math.max(0, before.sendable - after.sendable),
  };
}

/** A schedule picker value is shown for the owner; UTC stays the source. */
export function toAlgiersInputValue(instant: Date | string): string {
  const value = instant instanceof Date ? instant : new Date(instant);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Algiers",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** ISO string for a picker value that the owner typed in Algiers wall time. */
export function fromAlgiersInputValue(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  // Africa/Algiers is a fixed UTC+1 wall clock (no DST since 1981).
  const date = new Date(`${value}:00+01:00`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

export function formatCount(locale: Locale, value: number): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-DZ-u-nu-latn" : "fr-DZ").format(value);
}

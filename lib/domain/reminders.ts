/**
 * Reminder domain rules (v2).
 *
 * Pure, server-authoritative logic for the reminder engine: when a voucher
 * reminder is due, how quiet hours and shop hours clamp it, the backoff ladder,
 * the legal status transitions, and the channel gates. No database, no clocks
 * other than the instants passed in, no locale copy.
 *
 * Every instant is a UTC `Date`. Africa/Algiers is only used to read a wall
 * clock (21:00–09:00 quiet window, 09:00–19:00 shop hours), never to store.
 */

import { asDate, isQuietHour, localParts } from "@/lib/domain/time";
import { parseClockMinutes } from "@/lib/domain/promises";

// ── Kinds, channels, statuses ───────────────────────────────────────────────

export const REMINDER_KINDS = ["voucher_expiry", "voucher_final", "promise"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

export const REMINDER_CHANNELS = ["push", "whatsapp_manual", "whatsapp_cloud"] as const;
export type ReminderChannelId = (typeof REMINDER_CHANNELS)[number];

export const PLAN_STATUSES = [
  "scheduled",
  "due",
  "sending",
  "sent",
  "failed",
  "skipped",
  "cancelled",
] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export const DELIVERY_STATUSES = [
  "scheduled",
  "queued",
  "sending",
  "sent",
  "delivered",
  "failed",
  "skipped",
  "expired",
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

/**
 * Legal plan transitions.
 *
 * The happy path is `scheduled → due → sending → sent`; `failed` is a retry
 * gate only while `next_attempt_at` is set and before the plan expiry, and
 * `sending → due` recovers a plan whose worker died mid-send. Terminal states
 * never transition again.
 */
export const PLAN_TRANSITIONS: Record<PlanStatus, readonly PlanStatus[]> = {
  scheduled: ["due", "skipped", "cancelled"],
  due: ["sending", "skipped", "cancelled"],
  sending: ["sent", "failed", "skipped", "cancelled", "due"],
  sent: [],
  failed: ["due"],
  skipped: [],
  cancelled: [],
};

/**
 * Legal delivery transitions.
 *
 * Honesty rules encoded here: a manual WhatsApp delivery only becomes `sent`
 * from `queued` after the owner confirms; a Cloud WhatsApp delivery is `sent`
 * when the provider accepts it and `delivered`/`failed` only from the webhook.
 */
export const DELIVERY_TRANSITIONS: Record<DeliveryStatus, readonly DeliveryStatus[]> = {
  scheduled: ["queued", "sending", "skipped", "expired"],
  queued: ["sending", "sent", "failed", "skipped", "expired"],
  sending: ["sent", "delivered", "failed", "skipped", "expired"],
  sent: ["delivered"],
  delivered: [],
  failed: ["sending"],
  skipped: [],
  expired: [],
};

export function canTransitionPlan(from: PlanStatus, to: PlanStatus): boolean {
  return PLAN_TRANSITIONS[from].includes(to);
}

export function canTransitionDelivery(from: DeliveryStatus, to: DeliveryStatus): boolean {
  return DELIVERY_TRANSITIONS[from].includes(to);
}

// ── Owner WhatsApp task lifecycle ──────────────────────────────────────────

export const OUTBOX_STATUSES = [
  "queued",
  "claimed",
  "sending",
  "sent",
  "delivered",
  "read",
  "failed",
  "cancelled",
  "expired",
] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];

/**
 * How long an owner may hold a claimed manual WhatsApp task before it returns
 * to the queue. The claim is atomic (`queued → claimed` only), so two phones
 * can never send the same reminder.
 */
export const WHATSAPP_CLAIM_MINUTES = 10;

/**
 * Legal `whatsapp_outbox` transitions.
 *
 * Manual: `queued → claimed → sent` (the owner confirms), `claimed`/`sending`
 * can fail and be retried, and an expired claim returns to the queue through an
 * explicit reclaim. Cloud: `queued → sending → sent → delivered → read`.
 */
export const OUTBOX_TRANSITIONS: Record<OutboxStatus, readonly OutboxStatus[]> = {
  queued: ["claimed", "sending", "sent", "failed", "cancelled", "expired"],
  claimed: ["sending", "sent", "failed", "cancelled", "expired"],
  sending: ["sent", "failed", "cancelled", "expired"],
  sent: ["delivered", "read", "failed"],
  delivered: ["read"],
  read: [],
  failed: ["claimed", "sending", "sent", "cancelled", "expired"],
  cancelled: [],
  expired: [],
};

export function canTransitionOutbox(from: OutboxStatus, to: OutboxStatus): boolean {
  return OUTBOX_TRANSITIONS[from].includes(to);
}

// ── Windows and safety margins ──────────────────────────────────────────────

/** A plan becomes moot this long before the voucher expiry. */
export const PLAN_EXPIRY_SAFETY_MINUTES = 30;
/** Push is never attempted later than one hour before the voucher expiry. */
export const PUSH_EXPIRY_MARGIN_MINUTES = 60;
/** The engine's quiet window: never push between 21:00 and 09:00 Algiers. */
export const DEFAULT_QUIET_START = 21;
export const DEFAULT_QUIET_END = 9;
/** WhatsApp owner tasks are clamped into shop hours (settings open/close). */
export const DEFAULT_OPEN_TIME = "09:00";
export const DEFAULT_CLOSE_TIME = "19:00";
/** Retry ladder in minutes after the 1st, 2nd, 3rd… failed attempt. */
export const REMINDER_BACKOFF_MINUTES = [1, 5, 30] as const;
/** Two touches per voucher cycle: one expiry (T−12h), one final (T−6h). */
export const MAX_TOUCHES_PER_VOUCHER = 2;
/** Default number of tries per plan (settings.reminderMaxAttempts). */
export const DEFAULT_MAX_ATTEMPTS = 3;
/** Plans stuck in `sending` longer than this are reclaimed as `due`. */
export const SENDING_LEASE_MINUTES = 10;
/** Default lead and final windows, mirroring the settings defaults. */
export const DEFAULT_REMINDER_LEAD_HOURS = 12;
export const DEFAULT_FINAL_NUDGE_HOURS = 6;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

// ── Subject keys (the idempotency fence) ────────────────────────────────────

export function voucherExpirySubjectKey(voucherId: string): string {
  return `voucher:${voucherId}:expiry:v1`;
}

export function voucherFinalSubjectKey(voucherId: string): string {
  return `voucher:${voucherId}:final:v1`;
}

export function promiseReminderPlanSubjectKey(promiseId: string): string {
  return `promise:${promiseId}:reminder:v1`;
}

/** The one plan otherwise created for a promise: a single 60-minute heads-up. */
export function planSubjectKeyForVoucher(
  voucherId: string,
  kind: Extract<ReminderKind, "voucher_expiry" | "voucher_final">,
): string {
  return kind === "voucher_final"
    ? voucherFinalSubjectKey(voucherId)
    : voucherExpirySubjectKey(voucherId);
}

// ── Algiers wall clock → UTC ────────────────────────────────────────────────

type WallClock = { year: number; month: number; day: number; hour: number; minute: number };

/**
 * Converts Algiers wall-clock parts to the matching UTC instant.
 *
 * Africa/Algiers is UTC+1 with no DST, but the offset is measured instead of
 * hard-coded and corrected once, the same approach as the promise domain.
 */
function utcFromWallClock(parts: WallClock): Date {
  const wallClock = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    0,
    0,
  );
  let instant = wallClock;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const actual = localParts(new Date(instant));
    const actualWallClock = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
      0,
    );
    instant += wallClock - actualWallClock;
  }
  return new Date(instant);
}

/** The instant at `hour:minute` Algiers on the local day `dayOffset` days after `now`. */
export function localInstantAt(
  dayOffset: number,
  hour: number,
  minute = 0,
  now: Date = new Date(),
): Date {
  const parts = localParts(now);
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + dayOffset));
  return utcFromWallClock({
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour,
    minute,
  });
}

/** The first instant at or after `now` whose Algiers wall clock is `hour:minute`. */
export function nextLocalInstantAt(hour: number, minute = 0, now: Date = new Date()): Date {
  const today = localInstantAt(0, hour, minute, now);
  if (today.getTime() > now.getTime()) return today;
  return localInstantAt(1, hour, minute, now);
}

/** Start of the next Algiers day (the instant the daily reminder cap resets). */
export function nextLocalDayStart(now: Date = new Date()): Date {
  return localInstantAt(1, 0, 0, now);
}

// ── Voucher reminder instants ───────────────────────────────────────────────

export type VoucherReminderTimesInput = {
  expiresAt: Date | string;
  leadHours: number;
  finalHours: number;
  now?: Date;
};

export type VoucherReminderTimes = {
  /** Voucher expiry (echo, normalised). */
  expiresAt: Date;
  /** After this instant the plan is moot (voucher expiry − 30 min). */
  planExpiresAt: Date;
  /** Push is never attempted after this instant (voucher expiry − 1 h). */
  expiryAllowedUntil: Date;
  /** When the T−lead push plan becomes due (never in the past). */
  expiryDueAt: Date;
  /** When the T−final WhatsApp plan becomes due (never in the past). */
  finalDueAt: Date;
};

function clampHours(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(72, Math.max(1, Math.round(value)));
}

/**
 * The expiry reminder (T−leadHours, push) and the final nudge (T−finalHours,
 * WhatsApp) for one voucher.
 *
 * Returns `null` when the voucher is already too close to expiry for any plan
 * to be useful (now is inside the 30-minute safety margin, or the expiry is
 * invalid). A due instant in the past is clamped to `now` so a late materialise
 * sends immediately instead of never.
 */
export function voucherReminderTimes(
  input: VoucherReminderTimesInput,
): VoucherReminderTimes | null {
  const expiresAt = asDate(input.expiresAt);
  if (!Number.isFinite(expiresAt.getTime())) return null;
  const now = input.now ?? new Date();
  const leadHours = clampHours(input.leadHours, DEFAULT_REMINDER_LEAD_HOURS);
  const finalHours = clampHours(input.finalHours, DEFAULT_FINAL_NUDGE_HOURS);

  const planExpiresAt = new Date(expiresAt.getTime() - PLAN_EXPIRY_SAFETY_MINUTES * MINUTE_MS);
  if (now.getTime() >= planExpiresAt.getTime()) return null;

  const expiryAllowedUntil = new Date(expiresAt.getTime() - PUSH_EXPIRY_MARGIN_MINUTES * MINUTE_MS);
  const rawExpiryDue = new Date(expiresAt.getTime() - leadHours * HOUR_MS);
  const rawFinalDue = new Date(expiresAt.getTime() - finalHours * HOUR_MS);

  const expiryDueAt = new Date(
    Math.min(Math.max(rawExpiryDue.getTime(), now.getTime()), planExpiresAt.getTime()),
  );
  const finalDueAt = new Date(
    Math.min(Math.max(rawFinalDue.getTime(), now.getTime()), planExpiresAt.getTime()),
  );

  return { expiresAt, planExpiresAt, expiryAllowedUntil, expiryDueAt, finalDueAt };
}

// ── Quiet hours (push) ──────────────────────────────────────────────────────

export type QuietHours = { start: number; end: number };

export const DEFAULT_QUIET_HOURS: QuietHours = {
  start: DEFAULT_QUIET_START,
  end: DEFAULT_QUIET_END,
};

/** True when a push must not be sent at `instant` (21:00–09:00 by default). */
export function isPushQuietInstant(
  instant: Date | string,
  quiet: QuietHours = DEFAULT_QUIET_HOURS,
): boolean {
  return isQuietHour(instant, quiet.start, quiet.end);
}

export type ClampedInstant =
  { allowed: true; at: Date; shifted: boolean } | { allowed: false; reason: "after_expiry" };

/**
 * Clamps a push instant out of quiet hours.
 *
 * Push never lands between 21:00 and 09:00 Algiers: the instant shifts to 09:00
 * the same day (early morning) or the next day (evening), and is refused when
 * that lands after `expiryAllowedUntil` (voucher expiry − 1 h).
 */
export function clampPushInstant(input: {
  instant: Date | string;
  now: Date;
  quiet?: QuietHours;
  expiryAllowedUntil: Date | string;
}): ClampedInstant {
  const quiet = input.quiet ?? DEFAULT_QUIET_HOURS;
  const instant = asDate(input.instant);
  const expiryAllowedUntil = asDate(input.expiryAllowedUntil);
  if (!isPushQuietInstant(instant, quiet)) {
    return { allowed: true, at: instant, shifted: false };
  }

  const parts = localParts(instant);
  const sameDayWake = localInstantAt(0, quiet.end, 0, instant);
  const nextDayWake = localInstantAt(1, quiet.end, 0, instant);
  // Early morning (hour < quiet.end) wakes the same day; evening wakes tomorrow.
  const at = parts.hour < quiet.end ? sameDayWake : nextDayWake;
  if (at.getTime() > expiryAllowedUntil.getTime()) {
    return { allowed: false, reason: "after_expiry" };
  }
  return { allowed: true, at, shifted: true };
}

// ── Shop hours (manual WhatsApp owner tasks) ────────────────────────────────

export type ShopHours = { openTime: string; closeTime: string };

export const DEFAULT_SHOP_HOURS: ShopHours = {
  openTime: DEFAULT_OPEN_TIME,
  closeTime: DEFAULT_CLOSE_TIME,
};

type ParsedShopHours = { openMinutes: number; closeMinutes: number };

function parseShopHours(shopHours: ShopHours): ParsedShopHours {
  const openMinutes = parseClockMinutes(shopHours.openTime);
  const closeMinutes = parseClockMinutes(shopHours.closeTime);
  if (openMinutes === null || closeMinutes === null || openMinutes >= closeMinutes) {
    const fallbackOpen = parseClockMinutes(DEFAULT_OPEN_TIME) ?? 9 * 60;
    const fallbackClose = parseClockMinutes(DEFAULT_CLOSE_TIME) ?? 19 * 60;
    return { openMinutes: fallbackOpen, closeMinutes: fallbackClose };
  }
  return { openMinutes, closeMinutes };
}

export type ShopClampedInstant =
  | { allowed: true; at: Date; shifted: boolean }
  | { allowed: false; reason: "no_slot_before_deadline" };

/**
 * Clamps an owner WhatsApp task into shop hours.
 *
 * A task due at 07:30 waits for 09:00 the same day; a task due at 21:30 waits
 * for 09:00 the next day. When the next open is already past `deadline` (the
 * plan expiry), the task is skipped and the owner queue keeps showing the
 * customer through the expiring segment instead.
 */
export function clampShopHoursInstant(input: {
  instant: Date | string;
  now: Date;
  shopHours?: ShopHours;
  deadline: Date | string;
}): ShopClampedInstant {
  const { openMinutes, closeMinutes } = parseShopHours(input.shopHours ?? DEFAULT_SHOP_HOURS);
  const deadline = asDate(input.deadline);
  const instant = asDate(input.instant);
  const base = instant.getTime() < input.now.getTime() ? input.now : instant;
  const parts = localParts(base);
  const minutes = parts.hour * 60 + parts.minute;

  if (minutes >= openMinutes && minutes < closeMinutes) {
    return { allowed: true, at: base, shifted: false };
  }
  if (minutes < openMinutes) {
    const at = localInstantAt(0, Math.floor(openMinutes / 60), openMinutes % 60, base);
    if (at.getTime() > deadline.getTime()) {
      return { allowed: false, reason: "no_slot_before_deadline" };
    }
    return { allowed: true, at, shifted: true };
  }
  const at = localInstantAt(1, Math.floor(openMinutes / 60), openMinutes % 60, base);
  if (at.getTime() > deadline.getTime()) {
    return { allowed: false, reason: "no_slot_before_deadline" };
  }
  return { allowed: true, at, shifted: true };
}

// ── Backoff ────────────────────────────────────────────────────────────────

/**
 * Delay before retrying after `attempt` failed attempts (1-based).
 * The ladder is 1, 5, 30 minutes and then stays at 30.
 */
export function backoffMinutesForAttempt(attempt: number): number {
  const index = Math.min(Math.max(1, Math.round(attempt)), REMINDER_BACKOFF_MINUTES.length) - 1;
  return (
    REMINDER_BACKOFF_MINUTES[index] ??
    REMINDER_BACKOFF_MINUTES[REMINDER_BACKOFF_MINUTES.length - 1]!
  );
}

/**
 * Next retry instant after a failed attempt, or `null` when the retry would
 * land past the plan expiry (the plan must fail terminally instead).
 */
export function nextRetryAt(
  now: Date,
  failedAttempts: number,
  planExpiresAt: Date | string,
): Date | null {
  const at = new Date(now.getTime() + backoffMinutesForAttempt(failedAttempts) * MINUTE_MS);
  return clampRetryInstant(at, planExpiresAt);
}

export function clampRetryInstant(instant: Date, planExpiresAt: Date | string): Date | null {
  return instant.getTime() <= asDate(planExpiresAt).getTime() ? instant : null;
}

/** A failed plan is retried only while it still has attempts and room before expiry. */
export function shouldRetryPlan(input: {
  attempts: number;
  maxAttempts: number;
  retryAt: Date | null;
  planExpiresAt: Date | string;
  retryable: boolean;
}): boolean {
  if (!input.retryable) return false;
  if (input.attempts >= input.maxAttempts) return false;
  if (!input.retryAt) return false;
  return input.retryAt.getTime() <= asDate(input.planExpiresAt).getTime();
}

// ── Channel gates ──────────────────────────────────────────────────────────

export type ReminderGateSettings = {
  reminderEnabled: boolean;
  pushChannelEnabled: boolean;
  whatsappManualEnabled: boolean;
  whatsappCloudEnabled: boolean;
  whatsappTemplateFinalName: string | null;
};

/**
 * Everything the channel gates need about one customer + the runtime config.
 * Built by the engine; pure here so the rules are testable without a database.
 */
export type ReminderChannelGates = {
  reminderEnabled: boolean;
  /** VAPID keys are present in the environment. */
  vapidConfigured: boolean;
  pushOptIn: boolean;
  hasPushSubscription: boolean;
  pushChannelEnabled: boolean;
  whatsappManualEnabled: boolean;
  whatsappOptIn: boolean;
  /** Consent evidence: opt-in instant must exist and not be cancelled by opt-out. */
  whatsappOptInAt: Date | string | null;
  whatsappOptOutAt: Date | string | null;
  whatsappCloudEnabled: boolean;
  /** Cloud API env vars are present (token, number id, app secret). */
  whatsappCloudConfigured: boolean;
  /** Approved template name; Cloud sends are impossible without one. */
  whatsappTemplateName: string | null;
};

export type ReminderSkipReason =
  | "reminders_disabled"
  | "push_not_configured"
  | "push_disabled"
  | "push_not_opted_in"
  | "no_push_subscription"
  | "whatsapp_disabled"
  | "whatsapp_not_opted_in"
  | "whatsapp_opted_out"
  | "cloud_not_configured"
  | "cloud_disabled"
  | "no_whatsapp_template"
  | "unknown_kind";

export type ChannelDecision =
  { channel: ReminderChannelId } | { channel: null; reason: ReminderSkipReason };

/** WhatsApp consent is live only when the opt-in is after any opt-out. */
export function hasWhatsappConsent(gates: ReminderChannelGates): boolean {
  if (!gates.whatsappOptIn) return false;
  if (!gates.whatsappOptInAt) return false;
  if (!gates.whatsappOptOutAt) return true;
  return asDate(gates.whatsappOptInAt).getTime() > asDate(gates.whatsappOptOutAt).getTime();
}

export function canSendPush(gates: ReminderChannelGates): boolean {
  return (
    gates.reminderEnabled &&
    gates.pushChannelEnabled &&
    gates.vapidConfigured &&
    gates.pushOptIn &&
    gates.hasPushSubscription
  );
}

export function canQueueManualWhatsapp(gates: ReminderChannelGates): boolean {
  return gates.reminderEnabled && gates.whatsappManualEnabled && hasWhatsappConsent(gates);
}

/**
 * Cloud has three independent gates on top of consent: the owner flag, the
 * environment credentials, and an approved template name from settings.
 */
export function canSendCloudWhatsapp(gates: ReminderChannelGates): boolean {
  return (
    gates.reminderEnabled &&
    gates.whatsappCloudEnabled &&
    gates.whatsappCloudConfigured &&
    hasWhatsappConsent(gates) &&
    Boolean(gates.whatsappTemplateName && gates.whatsappTemplateName.trim())
  );
}

/** The first gate that blocks push, for an honest skip reason. */
export function pushSkipReason(gates: ReminderChannelGates): ReminderSkipReason {
  if (!gates.reminderEnabled) return "reminders_disabled";
  if (!gates.pushChannelEnabled) return "push_disabled";
  if (!gates.vapidConfigured) return "push_not_configured";
  if (!gates.pushOptIn) return "push_not_opted_in";
  if (!gates.hasPushSubscription) return "no_push_subscription";
  return "push_disabled";
}

export function manualWhatsappSkipReason(gates: ReminderChannelGates): ReminderSkipReason {
  if (!gates.reminderEnabled) return "reminders_disabled";
  // Consent is the primary fact the owner needs: with no consent, no flag
  // configuration can make the contact legal.
  if (gates.whatsappOptOutAt && !hasWhatsappConsent(gates)) return "whatsapp_opted_out";
  if (!hasWhatsappConsent(gates)) return "whatsapp_not_opted_in";
  if (!gates.whatsappManualEnabled) return "whatsapp_disabled";
  return "whatsapp_not_opted_in";
}

export function cloudWhatsappSkipReason(gates: ReminderChannelGates): ReminderSkipReason {
  if (!gates.reminderEnabled) return "reminders_disabled";
  if (!gates.whatsappCloudEnabled) return "cloud_disabled";
  if (!gates.whatsappCloudConfigured) return "cloud_not_configured";
  if (!hasWhatsappConsent(gates)) return "whatsapp_not_opted_in";
  return "no_whatsapp_template";
}

/**
 * Picks the channel for one plan.
 *
 * - `voucher_expiry` (T−12h) prefers push and falls back to a manual WhatsApp
 *   task when push is unavailable (ADR 0001: every automated message has a
 *   manual fallback).
 * - `voucher_final` (T−6h) prefers Cloud only when it is fully enabled and the
 *   owner flag is on; in quiet hours it never sends automatically and queues the
 *   manual task instead. Manual is the default at every other time.
 * - `promise` prefers push and falls back to manual WhatsApp.
 */
export function decideChannel(
  kind: ReminderKind,
  gates: ReminderChannelGates,
  options: { inPushQuietHours?: boolean } = {},
): ChannelDecision {
  const pushAllowed = canSendPush(gates);
  const manualAllowed = canQueueManualWhatsapp(gates);
  const cloudAllowed = canSendCloudWhatsapp(gates);
  const quiet = options.inPushQuietHours ?? false;

  if (kind === "voucher_expiry") {
    if (pushAllowed) return { channel: "push" };
    if (manualAllowed) return { channel: "whatsapp_manual" };
    // Nothing can send: report why the manual fallback is unavailable, since
    // that is the channel the customer would otherwise get.
    return { channel: null, reason: manualWhatsappSkipReason(gates) };
  }

  if (kind === "voucher_final") {
    if (!quiet && cloudAllowed) return { channel: "whatsapp_cloud" };
    if (manualAllowed) return { channel: "whatsapp_manual" };
    if (cloudAllowed) {
      // Quiet hours and the manual channel is off: never send Cloud at night.
      return { channel: null, reason: "whatsapp_disabled" };
    }
    return { channel: null, reason: manualWhatsappSkipReason(gates) };
  }

  if (kind === "promise") {
    if (pushAllowed) return { channel: "push" };
    if (manualAllowed) return { channel: "whatsapp_manual" };
    return { channel: null, reason: manualWhatsappSkipReason(gates) };
  }

  return { channel: null, reason: "unknown_kind" };
}

// ── Caps and honesty helpers ───────────────────────────────────────────────

/** The per-day global cap counts every plan that produced a customer touch. */
export function withinDailyCap(touchesToday: number, dailyCap: number): boolean {
  if (!Number.isFinite(dailyCap) || dailyCap <= 0) return false;
  return touchesToday < dailyCap;
}

export function withinVoucherTouchCap(touchesForVoucher: number): boolean {
  return touchesForVoucher < MAX_TOUCHES_PER_VOUCHER;
}

/**
 * The honest delivery statuses that count as reach: push acceptance
 * (`sent`), Cloud acceptance (`sent`/`delivered`), and owner-confirmed manual
 * sends. A queued manual task is NOT reach until the owner confirms it.
 */
export const REACHED_DELIVERY_STATUSES: readonly DeliveryStatus[] = ["sent", "delivered"];

export function isReachedDeliveryStatus(status: DeliveryStatus): boolean {
  return REACHED_DELIVERY_STATUSES.includes(status);
}

/** Statuses that still expect the owner to act (never counted as reach). */
export const PENDING_OWNER_STATUSES: readonly DeliveryStatus[] = ["queued"];

export function isPendingOwnerDeliveryStatus(status: DeliveryStatus): boolean {
  return PENDING_OWNER_STATUSES.includes(status);
}

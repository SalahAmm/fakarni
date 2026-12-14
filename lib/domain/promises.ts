/**
 * «الوعد» — the Promise domain rules.
 *
 * Pure, server-authoritative logic: every option list and every validation is
 * computed here from the voucher + settings + the current instant, in
 * Africa/Algiers. Client-submitted slot values are never trusted; the Server
 * Actions recompute the options and match the submitted option kind.
 *
 * Rules (approved plan):
 * - today <slotHour>:00 is offered only when now < slot and slot <= voucher expiry;
 * - tomorrow <slotHour>:00 is offered only when it is <= voucher expiry;
 * - a fixed slot's hold ends at shop close or voucher expiry, whichever earlier;
 * - the flexible option ("no fixed time") is always offered while the gift is
 *   active and promises are enabled — its hold is the regular voucher expiry;
 * - a slot is never offered after the voucher expires.
 */

import { ALGIERS_TZ, asDate, localDateKey, localParts, type LocalParts } from "@/lib/domain/time";
import { voucherState, type VoucherLike } from "@/lib/domain/vouchers";

export const PROMISE_OPTION_KINDS = ["today", "tomorrow", "flexible"] as const;
export type PromiseOptionKind = (typeof PROMISE_OPTION_KINDS)[number];

export const PROMISE_STATUSES = [
  "scheduled",
  "arrived",
  "no_show",
  "cancelled",
  "expired",
] as const;
export type PromiseStatus = (typeof PROMISE_STATUSES)[number];

export const PROMISE_SOURCES = ["card", "staff"] as const;
export type PromiseSource = (typeof PROMISE_SOURCES)[number];

/** The reminder time is the plan's canonical 60-minute heads-up. */
export const PROMISE_REMINDER_KEY_MINUTES = 60;
/** Tolerance around the reminder instant so an hourly cron cannot miss it. */
export const PROMISE_REMINDER_WINDOW_MINUTES = 5;

export type PromiseSettingsLike = {
  promiseEnabled: boolean;
  promiseKillSwitch: boolean;
  openTime: string;
  closeTime: string;
  promiseSlotHour: number;
  promiseReminderMinutes: number;
};

export type PromiseOption = {
  kind: PromiseOptionKind;
  /** UTC ISO instant of the appointment; null for the flexible option. */
  slotAt: string | null;
  /** UTC ISO instant up to which the gift is held for this promise. */
  holdUntil: string;
};

export type PromiseVoucherLike = VoucherLike;

export type PromiseRecordLike = {
  slotAt: Date | string | null;
  holdUntil: Date | string;
  status: string;
};

/**
 * Both gates must be open: the owner-facing switch and the operator kill
 * switch. The kill switch can hard-disable promises without touching the
 * owner's preference.
 */
export function isPromiseFeatureEnabled(
  settings: Pick<PromiseSettingsLike, "promiseEnabled" | "promiseKillSwitch">,
): boolean {
  return Boolean(settings.promiseEnabled && settings.promiseKillSwitch);
}

/** Parses `HH:MM`, `HH:MM:SS` or `HH:MM:SS.sss` into minutes after midnight. */
export function parseClockMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(value.trim());
  if (!match) return null;
  const hours = Number.parseInt(match[1] ?? "", 10);
  const minutes = Number.parseInt(match[2] ?? "", 10);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Converts Algiers wall-clock parts to the matching UTC instant.
 *
 * Africa/Algiers is UTC+1 with no DST, but the offset is measured instead of
 * hard-coded and the correction is iterated once so a policy change still
 * resolves correctly around a transition.
 */
function utcFromLocalParts(parts: Omit<LocalParts, "second">): Date {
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

function shiftLocalDate(parts: LocalParts, days: number): Omit<LocalParts, "second"> {
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: 0,
    minute: 0,
  };
}

function dayAtMinute(parts: LocalParts, minutesAfterMidnight: number): Date {
  return utcFromLocalParts({
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: Math.floor(minutesAfterMidnight / 60),
    minute: minutesAfterMidnight % 60,
  });
}

function earlier(first: Date, second: Date): Date {
  return first.getTime() <= second.getTime() ? first : second;
}

/**
 * Computes the promise options a customer may actually pick, right now.
 *
 * Returns `[]` when promises are disabled, killed, or the gift is not active
 * (used / expired). Never returns a slot after the voucher expiry.
 */
export function computePromiseOptions(
  voucher: PromiseVoucherLike,
  settings: PromiseSettingsLike,
  now: Date = new Date(),
): PromiseOption[] {
  if (!isPromiseFeatureEnabled(settings)) return [];
  if (voucherState(voucher, now) !== "active") return [];

  const expiresAt = asDate(voucher.expiresAt);
  const nowParts = localParts(now);
  const openMinutes = parseClockMinutes(settings.openTime);
  const closeMinutes = parseClockMinutes(settings.closeTime);
  const slotMinutes = settings.promiseSlotHour * 60;

  const options: PromiseOption[] = [];
  const slotHourValid =
    Number.isInteger(settings.promiseSlotHour) &&
    settings.promiseSlotHour >= 0 &&
    settings.promiseSlotHour <= 23;
  const slotWithinShopHours =
    openMinutes !== null &&
    closeMinutes !== null &&
    openMinutes < closeMinutes &&
    slotMinutes >= openMinutes &&
    slotMinutes < closeMinutes;

  if (slotHourValid && slotWithinShopHours && closeMinutes !== null) {
    const todaySlot = utcFromLocalParts({
      year: nowParts.year,
      month: nowParts.month,
      day: nowParts.day,
      hour: settings.promiseSlotHour,
      minute: 0,
    });
    if (todaySlot.getTime() > now.getTime() && todaySlot.getTime() <= expiresAt.getTime()) {
      const todayClose = dayAtMinute(nowParts, closeMinutes);
      options.push({
        kind: "today",
        slotAt: todaySlot.toISOString(),
        holdUntil: earlier(todayClose, expiresAt).toISOString(),
      });
    }

    const tomorrowParts = shiftLocalDate(nowParts, 1);
    const tomorrowSlot = utcFromLocalParts({
      year: tomorrowParts.year,
      month: tomorrowParts.month,
      day: tomorrowParts.day,
      hour: settings.promiseSlotHour,
      minute: 0,
    });
    if (tomorrowSlot.getTime() > now.getTime() && tomorrowSlot.getTime() <= expiresAt.getTime()) {
      const tomorrowClose = dayAtMinute({ ...tomorrowParts, second: 0 }, closeMinutes);
      options.push({
        kind: "tomorrow",
        slotAt: tomorrowSlot.toISOString(),
        holdUntil: earlier(tomorrowClose, expiresAt).toISOString(),
      });
    }
  }

  // The flexible option is always available while the gift is active: the
  // customer keeps the normal 48 h reservation but promises to come back.
  options.push({
    kind: "flexible",
    slotAt: null,
    holdUntil: expiresAt.toISOString(),
  });

  return options;
}

/** Finds the option a submitted form asks for, or null when it is not offered. */
export function findPromiseOption(
  options: PromiseOption[],
  kind: PromiseOptionKind,
): PromiseOption | null {
  return options.find((option) => option.kind === kind) ?? null;
}

/**
 * Classifies a stored slot for display: `flexible` when there is no slot,
 * `today` when it falls on the current Algiers day, otherwise `tomorrow`
 * (the only two slot days the flow ever offers).
 */
export function promiseOptionKindForSlot(
  slotAt: Date | string | null,
  now: Date = new Date(),
): PromiseOptionKind {
  if (!slotAt) return "flexible";
  return localDateKey(slotAt) === localDateKey(now) ? "today" : "tomorrow";
}

/** True for the only status that still expects the customer. */
export function isPromiseActive(status: string): boolean {
  return status === "scheduled";
}

/** True when the promise can still be cancelled (scheduled and before its slot). */
export function isPromiseCancellable(
  promise: Pick<PromiseRecordLike, "slotAt" | "holdUntil" | "status">,
  now: Date = new Date(),
): boolean {
  if (!isPromiseActive(promise.status)) return false;
  const limit = promise.slotAt ? asDate(promise.slotAt) : asDate(promise.holdUntil);
  return now.getTime() < limit.getTime();
}

/**
 * A no-show can only be recorded once the appointment time has passed (for the
 * flexible option: once its hold is over), so the owner cannot mark a customer
 * absent before the promised instant.
 */
export function canRecordPromiseNoShow(
  promise: Pick<PromiseRecordLike, "slotAt" | "holdUntil" | "status">,
  now: Date = new Date(),
): boolean {
  if (!isPromiseActive(promise.status)) return false;
  const reference = promise.slotAt ? asDate(promise.slotAt) : asDate(promise.holdUntil);
  return now.getTime() >= reference.getTime();
}

/** True when the pending/active promise holds the same voucher slot open. */
export function promiseBlocksNewBooking(status: string): boolean {
  return status === "scheduled" || status === "arrived";
}

/**
 * The reminder is due 55–65 minutes before the slot (default lead: 60).
 * The 5-minute tolerance lets an hourly cron land anywhere in the window
 * without ever sending a second reminder.
 */
export function isPromiseReminderDue(
  slotAt: Date | string,
  now: Date = new Date(),
  reminderMinutes: number = PROMISE_REMINDER_KEY_MINUTES,
): boolean {
  const minutesUntilSlot = (asDate(slotAt).getTime() - now.getTime()) / 60_000;
  return (
    minutesUntilSlot >= reminderMinutes - PROMISE_REMINDER_WINDOW_MINUTES &&
    minutesUntilSlot <= reminderMinutes + PROMISE_REMINDER_WINDOW_MINUTES
  );
}

/**
 * Late catch-up window: a reminder deferred by quiet hours still fires
 * afterwards, until 10 minutes before the slot. Without this a promise
 * whose 55–65 minute window falls inside quiet hours loses its reminder
 * forever (the cron never revisits it).
 */
export function isPromiseReminderDueLate(
  slotAt: Date | string,
  now: Date = new Date(),
  reminderMinutes: number = PROMISE_REMINDER_KEY_MINUTES,
): boolean {
  const minutesUntilSlot = (asDate(slotAt).getTime() - now.getTime()) / 60_000;
  return (
    minutesUntilSlot >= 10 &&
    minutesUntilSlot <= reminderMinutes + PROMISE_REMINDER_WINDOW_MINUTES
  );
}

/**
 * Stable dedupe key for the single reminder push. The `:60` suffix is the
 * canonical 60-minute reminder slot; keeping it constant means changing the
 * lead-time setting can never produce a second reminder row for a promise.
 */
export function promiseReminderSubjectKey(promiseId: string): string {
  return `promise:${promiseId}:${PROMISE_REMINDER_KEY_MINUTES}`;
}

/** Number of minutes a promise is held before it auto-expires in the cron. */
export const PROMISE_EXPIRY_GRACE_MINUTES = 120;

/** Africa/Algiers is the display zone for every promise timestamp. */
export const PROMISE_TIMEZONE = ALGIERS_TZ;

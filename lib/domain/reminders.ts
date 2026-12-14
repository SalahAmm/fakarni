import { asDate, isQuietHour, localParts } from "@/lib/domain/time";
import { parseClockMinutes } from "@/lib/domain/promises";

/**
 * Reminder domain rules (v3 lite, ADR 0006): two voucher moments
 * (expiry push T−12h, final WhatsApp T−6h) + one promise heads-up.
 * Pure functions only — every instant is a UTC Date passed in,
 * Africa/Algiers is used only to read the wall clock. No Cloud channel:
 * WhatsApp is always a manual owner task.
 */

export const REMINDER_KINDS = ["voucher_expiry", "voucher_final", "promise"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

export const REMINDER_CHANNELS = ["push", "whatsapp_manual"] as const;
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
  "failed",
  "skipped",
  "expired",
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const PLAN_TRANSITIONS: Record<PlanStatus, readonly PlanStatus[]> = {
  scheduled: ["due", "skipped", "cancelled"],
  due: ["sending", "skipped", "cancelled", "sent"],
  sending: ["sent", "failed", "skipped", "cancelled", "due"],
  sent: [],
  failed: ["due"],
  skipped: [],
  cancelled: [],
};

export const DELIVERY_TRANSITIONS: Record<DeliveryStatus, readonly DeliveryStatus[]> = {
  scheduled: ["queued", "sending", "skipped", "expired"],
  queued: ["sending", "sent", "failed", "skipped", "expired"],
  sending: ["sent", "failed", "skipped", "expired"],
  sent: [],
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

/** Two touches per voucher cycle, ever (ADR 0006 plan). */
export const MAX_TOUCHES_PER_VOUCHER = 2;
export const DEFAULT_MAX_ATTEMPTS = 3;
export const REMINDER_BACKOFF_MINUTES = [1, 5, 30] as const;
export const PLAN_EXPIRY_SAFETY_MINUTES = 30;
export const PUSH_EXPIRY_MARGIN_MINUTES = 60;
export const DEFAULT_LEAD_HOURS = 12;
export const DEFAULT_FINAL_HOURS = 6;
export const WHATSAPP_CLAIM_MINUTES = 10;

export function voucherExpirySubjectKey(voucherId: string): string {
  return `voucher:${voucherId}:expiry:v1`;
}

export function voucherFinalSubjectKey(voucherId: string): string {
  return `voucher:${voucherId}:final:v1`;
}

export function promiseReminderPlanSubjectKey(promiseId: string): string {
  return `promise:${promiseId}:reminder:v1`;
}

export function outboxIdempotencyKey(planId: string): string {
  return `outbox:${planId}:manual:v1`;
}

// ── Algiers wall clock -> UTC (offset measured, not hard-coded) ────────────

type WallClock = { year: number; month: number; day: number; hour: number; minute: number };

function utcFromWallClock(parts: WallClock): Date {
  const wallClock = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0, 0);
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

export function localInstantAt(dayOffset: number, hour: number, minute = 0, now: Date = new Date()): Date {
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

// ── Voucher reminder instants ───────────────────────────────────────────────

export type VoucherReminderTimes = {
  expiresAt: Date;
  planExpiresAt: Date;
  expiryAllowedUntil: Date;
  expiryDueAt: Date;
  finalDueAt: Date;
};

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

function clampHours(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(72, Math.max(1, Math.round(value)));
}

/** Null when the voucher is already inside the 30-minute safety margin. */
export function voucherReminderTimes(input: {
  expiresAt: Date | string;
  leadHours?: number;
  finalHours?: number;
  now?: Date;
}): VoucherReminderTimes | null {
  const expiresAt = asDate(input.expiresAt);
  if (!Number.isFinite(expiresAt.getTime())) return null;
  const now = input.now ?? new Date();
  const leadHours = clampHours(input.leadHours ?? DEFAULT_LEAD_HOURS, DEFAULT_LEAD_HOURS);
  const finalHours = clampHours(input.finalHours ?? DEFAULT_FINAL_HOURS, DEFAULT_FINAL_HOURS);
  const planExpiresAt = new Date(expiresAt.getTime() - PLAN_EXPIRY_SAFETY_MINUTES * MINUTE_MS);
  if (now.getTime() >= planExpiresAt.getTime()) return null;
  const expiryAllowedUntil = new Date(expiresAt.getTime() - PUSH_EXPIRY_MARGIN_MINUTES * MINUTE_MS);
  const clampDue = (raw: Date) =>
    new Date(Math.min(Math.max(raw.getTime(), now.getTime()), planExpiresAt.getTime()));
  return {
    expiresAt,
    planExpiresAt,
    expiryAllowedUntil,
    expiryDueAt: clampDue(new Date(expiresAt.getTime() - leadHours * HOUR_MS)),
    finalDueAt: clampDue(new Date(expiresAt.getTime() - finalHours * HOUR_MS)),
  };
}

// ── Quiet hours (push) ──────────────────────────────────────────────────────

export type ClampedInstant =
  | { allowed: true; at: Date; shifted: boolean }
  | { allowed: false; reason: "after_expiry" };

export function clampPushInstant(input: {
  instant: Date | string;
  quietStart: number;
  quietEnd: number;
  expiryAllowedUntil: Date | string;
}): ClampedInstant {
  const instant = asDate(input.instant);
  const expiryAllowedUntil = asDate(input.expiryAllowedUntil);
  if (!isQuietHour(instant, input.quietStart, input.quietEnd)) {
    return { allowed: true, at: instant, shifted: false };
  }
  const parts = localParts(instant);
  const at =
    parts.hour < input.quietEnd
      ? localInstantAt(0, input.quietEnd, 0, instant)
      : localInstantAt(1, input.quietEnd, 0, instant);
  if (at.getTime() > expiryAllowedUntil.getTime()) {
    return { allowed: false, reason: "after_expiry" };
  }
  return { allowed: true, at, shifted: true };
}

// ── Shop hours (manual WhatsApp owner tasks) ────────────────────────────────

export type ShopClampedInstant =
  | { allowed: true; at: Date; shifted: boolean }
  | { allowed: false; reason: "no_slot_before_deadline" };

export function clampShopInstant(input: {
  instant: Date | string;
  now: Date;
  openTime: string;
  closeTime: string;
  deadline: Date | string;
}): ShopClampedInstant {
  const openMinutes = parseClockMinutes(input.openTime) ?? 9 * 60;
  const closeMinutes = parseClockMinutes(input.closeTime) ?? 19 * 60;
  const deadline = asDate(input.deadline);
  const instant = asDate(input.instant);
  const base = instant.getTime() < input.now.getTime() ? input.now : instant;
  const parts = localParts(base);
  const minutes = parts.hour * 60 + parts.minute;

  if (openMinutes < closeMinutes && minutes >= openMinutes && minutes < closeMinutes) {
    return { allowed: true, at: base, shifted: false };
  }
  const openHour = Math.floor(openMinutes / 60);
  const openMinute = openMinutes % 60;
  const at =
    minutes < openMinutes
      ? localInstantAt(0, openHour, openMinute, base)
      : localInstantAt(1, openHour, openMinute, base);
  if (at.getTime() > deadline.getTime()) {
    return { allowed: false, reason: "no_slot_before_deadline" };
  }
  return { allowed: true, at, shifted: true };
}

// ── Consent + channel decision ──────────────────────────────────────────────

export function hasWhatsappConsent(customer: {
  whatsappOptIn: boolean;
  whatsappOptInAt?: Date | string | null;
  whatsappOptOutAt?: Date | string | null;
}): boolean {
  if (!customer.whatsappOptIn) return false;
  const inAt = customer.whatsappOptInAt ? asDate(customer.whatsappOptInAt).getTime() : null;
  if (inAt === null) {
    // Legacy rows consented before timestamps existed (optIn + consentAt era):
    // fall back to the flag unless a later opt-out exists.
    return !customer.whatsappOptOutAt;
  }
  if (!customer.whatsappOptOutAt) return true;
  return inAt > asDate(customer.whatsappOptOutAt).getTime();
}

export type ChannelDecision =
  | { channel: ReminderChannelId }
  | { channel: null; reason: "push_unavailable" | "whatsapp_not_opted_in" | "unknown_kind" };

/**
 * voucher_expiry prefers push, falls back to manual WhatsApp.
 * voucher_final is WhatsApp-manual only (the second touch).
 * promise prefers push, falls back to manual WhatsApp.
 */
export function decideChannel(
  kind: ReminderKind,
  gates: { pushOk: boolean; whatsappOk: boolean },
): ChannelDecision {
  if (kind === "voucher_expiry" || kind === "promise") {
    if (gates.pushOk) return { channel: "push" };
    if (gates.whatsappOk) return { channel: "whatsapp_manual" };
    return { channel: null, reason: "whatsapp_not_opted_in" };
  }
  if (kind === "voucher_final") {
    if (gates.whatsappOk) return { channel: "whatsapp_manual" };
    return { channel: null, reason: "whatsapp_not_opted_in" };
  }
  return { channel: null, reason: "unknown_kind" };
}

// ── Retry ladder ────────────────────────────────────────────────────────────

export function backoffMinutesForAttempt(attempt: number): number {
  const index = Math.min(Math.max(1, Math.round(attempt)), REMINDER_BACKOFF_MINUTES.length) - 1;
  return REMINDER_BACKOFF_MINUTES[index] ?? REMINDER_BACKOFF_MINUTES[REMINDER_BACKOFF_MINUTES.length - 1]!;
}

export function nextRetryAt(now: Date, failedAttempts: number, planExpiresAt: Date | string): Date | null {
  const at = new Date(now.getTime() + backoffMinutesForAttempt(failedAttempts) * MINUTE_MS);
  return at.getTime() <= asDate(planExpiresAt).getTime() ? at : null;
}

export function withinVoucherTouchCap(touches: number): boolean {
  return touches < MAX_TOUCHES_PER_VOUCHER;
}

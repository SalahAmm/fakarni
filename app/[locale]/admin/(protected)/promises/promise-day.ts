import "server-only";

import {
  getLatestPromiseForCustomer,
  getPromiseBadgesForCustomers,
  getPromiseMetrics,
  getPromisesForDay,
  type PromiseBadge,
  type PromiseMetrics,
} from "@/lib/db/queries/promises";
import {
  canRecordPromiseNoShow,
  isPromiseCancellable,
  type PromiseSource,
  type PromiseStatus,
} from "@/lib/domain/promises";
import type { Locale } from "@/lib/domain/locales";
import { formatTime, localDateKey } from "@/lib/domain/time";
import { getOwnerCopy } from "@/lib/i18n/owner";

/**
 * Owner UI view model for «الوعد» (the Promise).
 *
 * Thin adapter over the task-13 backend (`lib/db/queries/promises.ts`). Pages
 * and components only consume these types, so masking/normalising stays in one
 * place. Flexible promises have `slotAt: null` — never render them as a clock.
 */

export type OwnerPromise = {
  id: string;
  customerId: string;
  customerName: string;
  phone: string;
  publicToken: string;
  /** UTC ISO instant, or null for the flexible ("no fixed time") promise. */
  slotAt: string | null;
  slotKind: "today" | "tomorrow" | "flexible";
  holdUntil: string;
  status: PromiseStatus;
  source: PromiseSource;
  voucherTitle: string;
  note: string | null;
  createdAt: string;
  canMarkNoShow: boolean;
  canCancel: boolean;
};

export type PromiseDayData = {
  /** Local Africa/Algiers day key, e.g. `2026-12-11`. */
  dayKey: string;
  promises: OwnerPromise[];
  metrics: PromiseMetrics;
};

export type CustomerPromiseBadge = {
  promiseId: string;
  status: PromiseStatus;
  slotAt: string | null;
};

export const PROMISE_BACKEND_READY = true;

export async function getPromiseDayData(locale: Locale): Promise<PromiseDayData> {
  const dayKey = localDateKey();
  const now = new Date();
  const [rows, metrics] = await Promise.all([getPromisesForDay(dayKey), getPromiseMetrics(now)]);

  return {
    dayKey,
    metrics,
    promises: rows.map((row) => ({
      id: row.id,
      customerId: row.customerId,
      customerName: row.customerName,
      phone: row.phone,
      publicToken: row.publicToken,
      slotAt: row.slotAt,
      slotKind: row.slotKind,
      holdUntil: row.holdUntil,
      status: row.status,
      source: row.source,
      voucherTitle: locale === "ar" ? row.voucherTitleAr : row.voucherTitleFr,
      note: row.note,
      createdAt: row.createdAt,
      canMarkNoShow: canRecordPromiseNoShow(row, now),
      canCancel: isPromiseCancellable(row, now),
    })),
  };
}

/** Badge lookup for the Today list and the visitor directory (one query). */
export async function getPromiseCustomerStatuses(
  customerIds: string[],
): Promise<Map<string, CustomerPromiseBadge>> {
  const badges = await getPromiseBadgesForCustomers(customerIds);
  return new Map(
    badges.map((badge: PromiseBadge) => [
      badge.customerId,
      {
        promiseId: badge.promiseId,
        status: badge.status,
        slotAt: badge.slotAt,
      },
    ]),
  );
}

/** Latest promise of any status, for the visitor detail sheet. */
export async function getCustomerPromise(
  customerId: string,
): Promise<CustomerPromiseBadge | null> {
  const latest = await getLatestPromiseForCustomer(customerId);
  if (!latest) return null;
  return {
    promiseId: latest.id,
    status: latest.status,
    slotAt: latest.slotAt,
  };
}

export function isActivePromiseStatus(status: PromiseStatus): boolean {
  return status === "scheduled";
}

export function promiseStatusLabel(status: PromiseStatus, locale: Locale): string {
  const copy = getOwnerCopy(locale).promise;
  const labels: Record<PromiseStatus, string> = {
    scheduled: copy.statusScheduled,
    arrived: copy.statusArrived,
    no_show: copy.statusNoShow,
    cancelled: copy.statusCancelled,
    expired: copy.statusExpired,
  };
  return labels[status];
}

export function promiseSourceLabel(source: PromiseSource, locale: Locale): string {
  const copy = getOwnerCopy(locale).promise;
  return source === "staff" ? copy.sourceStaff : copy.sourceCard;
}

/** Fixed slot → 24h clock time; flexible → "horaire libre" copy (never a fake time). */
export function promiseSlotLabel(slotAt: string | null, locale: Locale): string {
  if (!slotAt) return getOwnerCopy(locale).promise.flexibleOption;
  return formatPromiseClock(slotAt, locale);
}

/**
 * The owner screens always speak 24-hour time: "17:00", not "5:00 م/PM".
 * Locale only changes the surrounding prose, never the clock or its digits.
 */
export function formatPromiseClock(value: string, locale: Locale): string {
  return formatTime(value, locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    numberingSystem: "latn",
  });
}

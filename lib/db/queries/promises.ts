import "server-only";

import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { promises } from "@/lib/db/schema";
import type {
  PromiseOption,
  PromiseOptionKind,
  PromiseSource,
  PromiseStatus,
} from "@/lib/domain/promises";
import { displayCustomerName } from "@/lib/domain/customer-name";
import { promiseOptionKindForSlot } from "@/lib/domain/promises";
import { localDateKey } from "@/lib/domain/time";
import type { Locale } from "@/lib/domain/locales";

/** Public (card-scoped) lookup result for a promise. */
export type PromiseVoucherContext = {
  voucherId: string;
  issuedAt: string;
  expiresAt: string;
  usedAt: string | null;
};

export type PromiseCustomerContext = {
  customerId: string;
  publicToken: string;
  name: string;
  locale: Locale;
};

export type PromiseContext = {
  customer: PromiseCustomerContext;
  /** The currently redeemable gift, or null when there is none. */
  voucher: PromiseVoucherContext | null;
};

export type ActivePromiseSummary = {
  id: string;
  slotAt: string | null;
  slotKind: PromiseOptionKind;
  holdUntil: string;
  status: PromiseStatus;
  source: PromiseSource;
  notifiedAt: string | null;
};

export type PromiseCardState = {
  /** False when the owner switch or the operator kill switch is off. */
  enabled: boolean;
  reason: "unconfigured" | "disabled" | "card_not_found" | "no_active_voucher" | null;
  options: PromiseOption[];
  activePromise: ActivePromiseSummary | null;
  customer: PromiseCustomerContext | null;
  voucher: PromiseVoucherContext | null;
};

export type PromiseDayRow = {
  id: string;
  customerId: string;
  customerName: string;
  phone: string;
  publicToken: string;
  locale: Locale;
  voucherId: string;
  voucherCode: string;
  voucherTitleAr: string;
  voucherTitleFr: string;
  slotAt: string | null;
  slotKind: PromiseOptionKind;
  holdUntil: string;
  status: PromiseStatus;
  source: PromiseSource;
  notifiedAt: string | null;
  outcomeAt: string | null;
  note: string | null;
  createdAt: string;
};

export type PromiseMetrics = {
  /** All promises whose appointment falls today (any status). */
  total: number;
  /** Still expected today (fixed slots today + flexible promises still open). */
  scheduled: number;
  arrived: number;
  noShow: number;
  cancelled: number;
  expired: number;
  /** Scheduled promises due in the next 24 hours. */
  upcoming24h: number;
  /** Flexible promises still expecting the customer. */
  flexible: number;
  /** Reminder pushes actually sent today. */
  remindersSent: number;
  /** arrived / (arrived + noShow) as an integer percent; 0 on an empty sample. */
  arrivalRate: number;
};

export type PromiseReminderCandidate = {
  id: string;
  slotAt: string;
  customerId: string;
  publicToken: string;
  name: string;
  locale: Locale;
  hasPushSubscription: boolean;
};

export type PromiseBadge = {
  customerId: string;
  promiseId: string;
  status: PromiseStatus;
  slotAt: string | null;
};

export type PromiseReminderWindow = {
  /** Exclusive lower bound: slot_at must be after this instant. */
  from: Date;
  /** Inclusive upper bound: slot_at must be at or before this instant. */
  to: Date;
};

function iso(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  return new Date(value as string).toISOString();
}

function isoRequired(value: unknown): string {
  return new Date(value as string).toISOString();
}

/**
 * Resolves a card token to its customer and the one gift that can still be
 * used. Deleted cards resolve to null (the card page 404s in that case too).
 */
export async function getPromiseContextByToken(token: string): Promise<PromiseContext | null> {
  const db = getReadDb();
  const result = await db.execute(sql`
    SELECT
      c.id AS customer_id, c.public_token, c.name, c.locale,
      v.id AS voucher_id, v.issued_at, v.expires_at, v.used_at
    FROM customers c
    LEFT JOIN LATERAL (
      SELECT id, issued_at, expires_at, used_at
      FROM vouchers
      WHERE customer_id = c.id
        AND used_at IS NULL
        AND expires_at > now()
      ORDER BY issued_at DESC
      LIMIT 1
    ) v ON true
    WHERE c.public_token = ${token} AND c.deleted_at IS NULL
    LIMIT 1
  `);
  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;

  return {
    customer: {
      customerId: String(row.customer_id),
      publicToken: String(row.public_token),
      name: displayCustomerName(row.name ? String(row.name) : null, row.locale === "fr" ? "fr" : "ar"),
      locale: row.locale === "fr" ? "fr" : "ar",
    },
    voucher: row.voucher_id
      ? {
          voucherId: String(row.voucher_id),
          issuedAt: isoRequired(row.issued_at),
          expiresAt: isoRequired(row.expires_at),
          usedAt: iso(row.used_at),
        }
      : null,
  };
}

/** The one scheduled promise for a gift, if the customer already made one. */
export async function getActivePromiseForVoucher(
  voucherId: string,
): Promise<ActivePromiseSummary | null> {
  const db = getReadDb();
  const rows = await db
    .select({
      id: promises.id,
      slotAt: promises.slotAt,
      holdUntil: promises.holdUntil,
      status: promises.status,
      source: promises.source,
      notifiedAt: promises.notifiedAt,
    })
    .from(promises)
    .where(and(eq(promises.voucherId, voucherId), eq(promises.status, "scheduled")))
    .orderBy(desc(promises.createdAt))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    slotAt: iso(row.slotAt),
    slotKind: promiseOptionKindForSlot(row.slotAt),
    holdUntil: isoRequired(row.holdUntil),
    status: row.status as PromiseStatus,
    source: row.source as PromiseSource,
    notifiedAt: iso(row.notifiedAt),
  };
}

/** The most recent promise of any status for a customer (visitor sheet badge). */
export async function getLatestPromiseForCustomer(
  customerId: string,
): Promise<ActivePromiseSummary | null> {
  const db = getReadDb();
  const rows = await db
    .select({
      id: promises.id,
      slotAt: promises.slotAt,
      holdUntil: promises.holdUntil,
      status: promises.status,
      source: promises.source,
      notifiedAt: promises.notifiedAt,
    })
    .from(promises)
    .where(eq(promises.customerId, customerId))
    .orderBy(desc(promises.createdAt))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    slotAt: iso(row.slotAt),
    slotKind: promiseOptionKindForSlot(row.slotAt),
    holdUntil: isoRequired(row.holdUntil),
    status: row.status as PromiseStatus,
    source: row.source as PromiseSource,
    notifiedAt: iso(row.notifiedAt),
  };
}

/**
 * Promises the owner should see for one Africa/Algiers day: appointments that
 * day, anything resolved that day, and flexible promises still open.
 */
export async function getPromisesForDay(
  dayKey: string = localDateKey(),
  now: Date = new Date(),
): Promise<PromiseDayRow[]> {
  const db = getReadDb();
  const result = await db.execute(sql`
    WITH bounds AS (
      SELECT (${dayKey}::date::timestamp AT TIME ZONE 'Africa/Algiers') AS day_start
    )
    SELECT
      p.id, p.customer_id, p.voucher_id, p.slot_at, p.hold_until,
      p.status, p.source, p.notified_at, p.outcome_at, p.note, p.created_at,
      c.name AS customer_name, c.phone, c.public_token, c.locale,
      v.code AS voucher_code, v.title_ar, v.title_fr
    FROM promises p
    JOIN customers c ON c.id = p.customer_id
    JOIN vouchers v ON v.id = p.voucher_id
    CROSS JOIN bounds b
    WHERE c.deleted_at IS NULL
      AND (
        (p.slot_at IS NOT NULL AND p.slot_at >= b.day_start AND p.slot_at < b.day_start + interval '1 day')
        OR (p.outcome_at >= b.day_start AND p.outcome_at < b.day_start + interval '1 day')
        OR (p.slot_at IS NULL AND p.status = 'scheduled' AND p.hold_until > now())
      )
    ORDER BY p.slot_at ASC NULLS LAST, p.created_at ASC
    LIMIT 200
  `);

  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    customerId: String(row.customer_id),
    customerName: displayCustomerName(row.customer_name ? String(row.customer_name) : null, row.locale === "fr" ? "fr" : "ar"),
    phone: String(row.phone),
    publicToken: String(row.public_token),
    locale: row.locale === "fr" ? "fr" : "ar",
    voucherId: String(row.voucher_id),
    voucherCode: String(row.voucher_code),
    voucherTitleAr: String(row.title_ar),
    voucherTitleFr: String(row.title_fr),
    slotAt: iso(row.slot_at),
    slotKind: promiseOptionKindForSlot(row.slot_at as string | null, now),
    holdUntil: isoRequired(row.hold_until),
    status: row.status as PromiseStatus,
    source: row.source as PromiseSource,
    notifiedAt: iso(row.notified_at),
    outcomeAt: iso(row.outcome_at),
    note: row.note ? String(row.note) : null,
    createdAt: isoRequired(row.created_at),
  }));
}

/** One round trip for the owner promise counters. */
export async function getPromiseMetrics(now: Date = new Date()): Promise<PromiseMetrics> {
  void now;
  const db = getReadDb();
  const result = await db.execute(sql`
    WITH bounds AS (
      SELECT (date_trunc('day', now() AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers') AS day_start
    )
    SELECT
      (SELECT count(*)::int FROM promises p, bounds b
        WHERE p.slot_at >= b.day_start AND p.slot_at < b.day_start + interval '1 day') AS total,
      (SELECT count(*)::int FROM promises p, bounds b
        WHERE p.status = 'scheduled'
          AND (
            (p.slot_at >= b.day_start AND p.slot_at < b.day_start + interval '1 day')
            OR (p.slot_at IS NULL AND p.hold_until > now())
          )) AS scheduled,
      (SELECT count(*)::int FROM promises p, bounds b
        WHERE p.status = 'arrived'
          AND p.outcome_at >= b.day_start AND p.outcome_at < b.day_start + interval '1 day') AS arrived,
      (SELECT count(*)::int FROM promises p, bounds b
        WHERE p.status = 'no_show'
          AND p.outcome_at >= b.day_start AND p.outcome_at < b.day_start + interval '1 day') AS no_show,
      (SELECT count(*)::int FROM promises p, bounds b
        WHERE p.status = 'cancelled'
          AND p.outcome_at >= b.day_start AND p.outcome_at < b.day_start + interval '1 day') AS cancelled,
      (SELECT count(*)::int FROM promises p, bounds b
        WHERE p.status = 'expired'
          AND p.hold_until >= b.day_start AND p.hold_until < b.day_start + interval '1 day') AS expired,
      (SELECT count(*)::int FROM promises p
        WHERE p.status = 'scheduled' AND p.slot_at > now()
          AND p.slot_at <= now() + interval '24 hours') AS upcoming_24h,
      (SELECT count(*)::int FROM promises p
        WHERE p.status = 'scheduled' AND p.slot_at IS NULL AND p.hold_until > now()) AS flexible,
      (SELECT count(*)::int FROM notifications n, bounds b
        WHERE n.kind = 'promise' AND n.status = 'sent'
          AND n.sent_at >= b.day_start AND n.sent_at < b.day_start + interval '1 day') AS reminders_sent
  `);

  const row = (result.rows[0] ?? {}) as Record<string, number | string | null>;
  const arrived = Number(row.arrived ?? 0);
  const noShow = Number(row.no_show ?? 0);
  const resolved = arrived + noShow;

  return {
    total: Number(row.total ?? 0),
    scheduled: Number(row.scheduled ?? 0),
    arrived,
    noShow,
    cancelled: Number(row.cancelled ?? 0),
    expired: Number(row.expired ?? 0),
    upcoming24h: Number(row.upcoming_24h ?? 0),
    flexible: Number(row.flexible ?? 0),
    remindersSent: Number(row.reminders_sent ?? 0),
    arrivalRate: resolved > 0 ? Math.round((arrived / resolved) * 100) : 0,
  };
}

/**
 * Cron input: scheduled promises whose slot enters the reminder window.
 * Push-capability is resolved in the same query so the cron never queues a
 * WhatsApp fallback for a promise reminder.
 */
export async function getDuePromiseReminders(
  window: PromiseReminderWindow,
  limit = 25,
): Promise<PromiseReminderCandidate[]> {
  const db = getReadDb();
  const result = await db.execute(sql`
    SELECT
      p.id, p.slot_at,
      c.id AS customer_id, c.public_token, c.name, c.locale,
      EXISTS (
        SELECT 1 FROM push_subscriptions ps WHERE ps.customer_id = c.id
      ) AS has_push_subscription
    FROM promises p
    JOIN customers c ON c.id = p.customer_id
    WHERE p.status = 'scheduled'
      AND p.notified_at IS NULL
      AND p.slot_at IS NOT NULL
      AND c.deleted_at IS NULL
      AND p.slot_at >= ${window.from.toISOString()}::timestamptz
      AND p.slot_at <= ${window.to.toISOString()}::timestamptz
    ORDER BY p.slot_at ASC
    LIMIT ${limit}
  `);

  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    slotAt: isoRequired(row.slot_at),
    customerId: String(row.customer_id),
    publicToken: String(row.public_token),
    name: displayCustomerName(row.name ? String(row.name) : null, row.locale === "fr" ? "fr" : "ar"),
    locale: row.locale === "fr" ? "fr" : "ar",
    hasPushSubscription: Boolean(row.has_push_subscription),
  }));
}

/**
 * Promise badges for the Today/visitor lists in one query. The latest
 * scheduled/arrived promise wins per customer.
 */
export async function getPromiseBadgesForCustomers(customerIds: string[]): Promise<PromiseBadge[]> {
  const unique = [...new Set(customerIds.filter(Boolean))];
  if (unique.length === 0) return [];
  const db = getReadDb();
  const rows = await db
    .select({
      customerId: promises.customerId,
      promiseId: promises.id,
      status: promises.status,
      slotAt: promises.slotAt,
      createdAt: promises.createdAt,
    })
    .from(promises)
    .where(
      and(inArray(promises.customerId, unique), inArray(promises.status, ["scheduled", "arrived"])),
    )
    .orderBy(desc(promises.createdAt))
    .limit(500);

  const badges = new Map<string, PromiseBadge>();
  for (const row of rows) {
    if (badges.has(row.customerId)) continue;
    badges.set(row.customerId, {
      customerId: row.customerId,
      promiseId: row.promiseId,
      status: row.status as PromiseStatus,
      slotAt: iso(row.slotAt),
    });
  }
  return [...badges.values()];
}

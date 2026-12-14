import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";

/**
 * Owner Queue reads.
 *
 * The reminder engine queries are landing in `lib/db/queries/reminders.ts`;
 * until they exist this module reads the same migrated tables directly and
 * degrades to an empty reminders segment when the engine has not written yet.
 */

export type QueueSegment = "expiring" | "notContacted" | "promises" | "reminders";

export const QUEUE_SEGMENTS: QueueSegment[] = [
  "expiring",
  "notContacted",
  "promises",
  "reminders",
];

export type QueuePromise = {
  status: "scheduled" | "arrived";
  slotAt: string | null;
  holdUntil: string;
};

export type QueueCard = {
  customerId: string;
  publicToken: string;
  name: string;
  phone: string;
  whatsappOptIn: boolean;
  giftTitle: string | null;
  expiresAt: string | null;
  usedAt: string | null;
  lastOutcome: string | null;
  lastOutcomeAt: string | null;
  lastContactedAt: string | null;
  note: string | null;
  promise: QueuePromise | null;
  /** Why this card is in the queue, and the message to send for it. */
  kind: "expiring" | "notContacted" | "promise" | "reminder";
  reminderBody: string | null;
  /** The queued manual task behind a `reminder` card, when one exists. */
  outboxId?: string | null;
  planId?: string | null;
};

export type QueueData = {
  counts: Record<QueueSegment, number>;
  cards: Record<QueueSegment, QueueCard[]>;
};

const FOCUS_LIMIT = 8;

type BaseRow = Omit<QueueCard, "kind" | "reminderBody" | "promise">;

async function readOpenCustomers(locale: "ar" | "fr"): Promise<BaseRow[]> {
  const db = getReadDb();
  const result = await db.execute(sql`
    SELECT
      c.id AS customer_id,
      c.public_token,
      c.name,
      c.phone,
      c.whatsapp_opt_in,
      c.notes,
      v.title_ar,
      v.title_fr,
      v.expires_at,
      v.used_at,
      (
        SELECT o.kind FROM outcomes o
        WHERE o.customer_id = c.id AND o.reverted_at IS NULL
        ORDER BY o.created_at DESC LIMIT 1
      ) AS last_outcome,
      (
        SELECT o.created_at FROM outcomes o
        WHERE o.customer_id = c.id AND o.reverted_at IS NULL
        ORDER BY o.created_at DESC LIMIT 1
      ) AS last_outcome_at,
      (
        SELECT o.created_at FROM outcomes o
        WHERE o.customer_id = c.id AND o.kind = 'contacted' AND o.reverted_at IS NULL
        ORDER BY o.created_at DESC LIMIT 1
      ) AS last_contacted_at
    FROM customers c
    LEFT JOIN LATERAL (
      SELECT * FROM vouchers
      WHERE customer_id = c.id AND kind = 'visitor'
      ORDER BY issued_at DESC LIMIT 1
    ) v ON true
    WHERE c.deleted_at IS NULL
      AND v.id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM outcomes o
        WHERE o.customer_id = c.id
          AND o.kind IN ('returned', 'bought', 'lost')
          AND o.reverted_at IS NULL
      )
    ORDER BY
      CASE WHEN v.used_at IS NULL AND v.expires_at > now() THEN 0 ELSE 1 END,
      v.expires_at ASC NULLS LAST,
      c.created_at DESC
    LIMIT 120
  `);

  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    customerId: String(row.customer_id),
    publicToken: String(row.public_token),
    name: String(row.name),
    phone: String(row.phone),
    whatsappOptIn: Boolean(row.whatsapp_opt_in),
    giftTitle:
      locale === "ar"
        ? row.title_ar
          ? String(row.title_ar)
          : null
        : row.title_fr
          ? String(row.title_fr)
          : null,
    expiresAt: row.expires_at ? new Date(row.expires_at as string).toISOString() : null,
    usedAt: row.used_at ? new Date(row.used_at as string).toISOString() : null,
    lastOutcome: row.last_outcome ? String(row.last_outcome) : null,
    lastOutcomeAt: row.last_outcome_at
      ? new Date(row.last_outcome_at as string).toISOString()
      : null,
    lastContactedAt: row.last_contacted_at
      ? new Date(row.last_contacted_at as string).toISOString()
      : null,
    note: row.notes ? String(row.notes) : null,
  }));
}

async function readScheduledPromises(): Promise<Map<string, QueuePromise>> {
  const db = getReadDb();
  const result = await db.execute(sql`
    SELECT customer_id, status, slot_at, hold_until
    FROM promises
    WHERE status = 'scheduled'
    ORDER BY slot_at ASC NULLS LAST
    LIMIT 120
  `);
  const map = new Map<string, QueuePromise>();
  for (const row of result.rows as Array<Record<string, unknown>>) {
    const customerId = String(row.customer_id);
    if (map.has(customerId)) continue;
    map.set(customerId, {
      status: "scheduled",
      slotAt: row.slot_at ? new Date(row.slot_at as string).toISOString() : null,
      holdUntil: new Date(row.hold_until as string).toISOString(),
    });
  }
  return map;
}

async function readReminderCards(locale: "ar" | "fr"): Promise<QueueCard[]> {
  try {
    const db = getReadDb();
    const result = await db.execute(sql`
      SELECT
        wo.id AS outbox_id,
        wo.plan_id,
        c.id AS customer_id,
        c.public_token,
        c.name,
        c.phone,
        c.whatsapp_opt_in,
        c.notes,
        wo.body_text,
        v.title_ar,
        v.title_fr,
        v.expires_at,
        v.used_at
      FROM whatsapp_outbox wo
      JOIN customers c ON c.id = wo.customer_id
      LEFT JOIN LATERAL (
        SELECT * FROM vouchers
        WHERE customer_id = c.id AND kind = 'visitor'
        ORDER BY issued_at DESC LIMIT 1
      ) v ON true
      WHERE wo.status = 'queued' AND c.deleted_at IS NULL
      ORDER BY wo.created_at ASC
      LIMIT ${FOCUS_LIMIT}
    `);

    return (result.rows as Array<Record<string, unknown>>).map((row) => ({
      customerId: String(row.customer_id),
      publicToken: String(row.public_token),
      name: String(row.name),
      phone: String(row.phone),
      whatsappOptIn: Boolean(row.whatsapp_opt_in),
      giftTitle:
        locale === "ar"
          ? row.title_ar
            ? String(row.title_ar)
            : null
          : row.title_fr
            ? String(row.title_fr)
            : null,
      expiresAt: row.expires_at ? new Date(row.expires_at as string).toISOString() : null,
      usedAt: row.used_at ? new Date(row.used_at as string).toISOString() : null,
      lastOutcome: null,
      lastOutcomeAt: null,
      lastContactedAt: null,
      note: row.notes ? String(row.notes) : null,
      promise: null,
      kind: "reminder" as const,
      reminderBody: row.body_text ? String(row.body_text) : null,
      outboxId: String(row.outbox_id),
      planId: row.plan_id ? String(row.plan_id) : null,
    }));
  } catch (error) {
    // The reminder engine may not have run (or its tables may not be migrated
    // on a fresh environment). The Queue still works without the segment.
    console.error("queue_reminders_unavailable", error);
    return [];
  }
}

export async function getQueueData(locale: "ar" | "fr"): Promise<QueueData> {
  const [customers, promiseMap, reminders] = await Promise.all([
    readOpenCustomers(locale),
    readScheduledPromises(),
    readReminderCards(locale),
  ]);
  const now = Date.now();
  const in24h = now + 24 * 60 * 60 * 1000;

  const expiring: QueueCard[] = [];
  const notContacted: QueueCard[] = [];
  const promises: QueueCard[] = [];

  for (const customer of customers) {
    const promise = promiseMap.get(customer.customerId) ?? null;
    const base = { ...customer, promise } as QueueCard;
    if (
      customer.expiresAt &&
      !customer.usedAt &&
      new Date(customer.expiresAt).getTime() > now &&
      new Date(customer.expiresAt).getTime() <= in24h
    ) {
      expiring.push({ ...base, kind: "expiring", reminderBody: null });
    }
    if (!customer.lastContactedAt) {
      notContacted.push({ ...base, kind: "notContacted", reminderBody: null });
    }
    if (promise) {
      promises.push({ ...base, kind: "promise", reminderBody: null });
    }
  }

  return {
    counts: {
      expiring: expiring.length,
      notContacted: notContacted.length,
      promises: promises.length,
      reminders: reminders.length,
    },
    cards: {
      expiring: expiring.slice(0, FOCUS_LIMIT),
      notContacted: notContacted.slice(0, FOCUS_LIMIT),
      promises: promises.slice(0, FOCUS_LIMIT),
      reminders: reminders.slice(0, FOCUS_LIMIT),
    },
  };
}

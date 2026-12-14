import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";

/**
 * Read-only projections for the owner Visitor directory and Today's completed
 * outcomes. They are deliberately colocated with the owner routes (not under
 * `lib/db/queries/`) so they stay inside the Owner UX write scope while the
 * shared backend is being reworked by other tasks.
 *
 * Only existing, migrated tables are read here (`customers`, `vouchers`,
 * `outcomes`). No promise table is referenced: the promise badge comes from the
 * typed adapter in `../promises/promise-day.ts` until task-13 lands.
 */

export type VisitorListRow = {
  customerId: string;
  publicToken: string;
  name: string | null;
  phone: string;
  locale: "ar" | "fr";
  stage: "visitor" | "buyer";
  points: number;
  whatsappOptIn: boolean;
  createdAt: string;
  voucherCode: string | null;
  voucherTitleAr: string | null;
  voucherTitleFr: string | null;
  expiresAt: string | null;
  usedAt: string | null;
  urgent: boolean;
  expired: boolean;
  archivedAt: string | null;
  lastOutcome: string | null;
  lastOutcomeAt: string | null;
};

export type TodayOutcomeRow = {
  customerId: string;
  publicToken: string;
  name: string | null;
  phone: string;
  kind: "returned" | "bought";
  createdAt: string;
};

const DIRECTORY_LIMIT = 250;
const TODAY_OUTCOMES_LIMIT = 100;

export async function getVisitorDirectory(): Promise<VisitorListRow[]> {
  const db = getReadDb();
  const result = await db.execute(sql`
    SELECT
      c.id AS customer_id,
      c.public_token,
      c.name,
      c.phone,
      c.locale,
      c.stage,
      c.points,
      c.whatsapp_opt_in,
      c.archived_at,
      c.created_at,
      v.code AS voucher_code,
      v.title_ar AS voucher_title_ar,
      v.title_fr AS voucher_title_fr,
      v.expires_at,
      v.used_at,
      (v.used_at IS NULL AND v.expires_at <= now() + interval '24 hours') AS urgent,
      (v.used_at IS NULL AND v.expires_at <= now()) AS expired,
      (
        SELECT o.kind FROM outcomes o
        WHERE o.customer_id = c.id
        ORDER BY o.created_at DESC LIMIT 1
      ) AS last_outcome,
      (
        SELECT o.created_at FROM outcomes o
        WHERE o.customer_id = c.id
        ORDER BY o.created_at DESC LIMIT 1
      ) AS last_outcome_at
    FROM customers c
    LEFT JOIN LATERAL (
      SELECT * FROM vouchers
      WHERE customer_id = c.id
      ORDER BY issued_at DESC LIMIT 1
    ) v ON true
    WHERE c.deleted_at IS NULL
    ORDER BY c.created_at DESC
    LIMIT ${DIRECTORY_LIMIT}
  `);

  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    customerId: String(row.customer_id),
    publicToken: String(row.public_token),
    name: row.name ? String(row.name) : null,
    phone: String(row.phone),
    locale: row.locale === "fr" ? "fr" : "ar",
    stage: row.stage === "buyer" ? "buyer" : "visitor",
    points: Number(row.points ?? 0),
    whatsappOptIn: Boolean(row.whatsapp_opt_in),
    createdAt: new Date(row.created_at as string).toISOString(),
    voucherCode: row.voucher_code ? String(row.voucher_code) : null,
    voucherTitleAr: row.voucher_title_ar ? String(row.voucher_title_ar) : null,
    voucherTitleFr: row.voucher_title_fr ? String(row.voucher_title_fr) : null,
    expiresAt: row.expires_at ? new Date(row.expires_at as string).toISOString() : null,
    usedAt: row.used_at ? new Date(row.used_at as string).toISOString() : null,
    urgent: Boolean(row.urgent),
    expired: Boolean(row.expired),
    archivedAt: row.archived_at ? new Date(row.archived_at as string).toISOString() : null,
    lastOutcome: row.last_outcome ? String(row.last_outcome) : null,
    lastOutcomeAt: row.last_outcome_at
      ? new Date(row.last_outcome_at as string).toISOString()
      : null,
  }));
}

/**
 * Completed outcomes recorded today in Africa/Algiers. Today's follow-up query
 * (`getTodayData`) intentionally excludes returned/bought visitors, so this is
 * the read that backs the owner's "returned/bought" filter and the visitors
 * directory. Read-only and bounded.
 */
export async function getTodayOutcomeRows(): Promise<TodayOutcomeRow[]> {
  const db = getReadDb();
  const result = await db.execute(sql`
    WITH bounds AS (
      SELECT (date_trunc('day', now() AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers') AS day_start
    )
    SELECT
      c.id AS customer_id,
      c.public_token,
      c.name,
      c.phone,
      o.kind,
      o.created_at
    FROM outcomes o
    JOIN customers c ON c.id = o.customer_id
    WHERE c.deleted_at IS NULL
      AND o.kind IN ('returned', 'bought')
      AND o.created_at >= (SELECT day_start FROM bounds)
    ORDER BY o.created_at DESC
    LIMIT ${TODAY_OUTCOMES_LIMIT}
  `);

  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    customerId: String(row.customer_id),
    publicToken: String(row.public_token),
    name: row.name ? String(row.name) : null,
    phone: String(row.phone),
    kind: row.kind === "bought" ? "bought" : "returned",
    createdAt: new Date(row.created_at as string).toISOString(),
  }));
}

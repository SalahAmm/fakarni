import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";

/**
 * Owner reads colocated with the routes. They stay inside the Owner UX scope
 * until the shared backend queries land; only migrated tables are read.
 */

export type VisitorListRow = {
  customerId: string;
  publicToken: string;
  name: string;
  phone: string;
  locale: "ar" | "fr";
  stage: "visitor" | "buyer";
  whatsappOptIn: boolean;
  createdAt: string;
  voucherTitle: string | null;
  expiresAt: string | null;
  usedAt: string | null;
  lastOutcome: string | null;
  lastOutcomeAt: string | null;
};

export type TodayOutcomeRow = {
  customerId: string;
  publicToken: string;
  name: string;
  phone: string;
  kind: "returned" | "bought";
  createdAt: string;
};

export type VisitorCard = VisitorListRow & {
  note: string | null;
  outcomes: Array<{ kind: string; at: string }>;
};

export const VISITORS_PAGE_SIZE = 50;

const TERMINAL = ["returned", "bought", "lost"] as const;

const NAME_NORMALIZED = sql`lower(translate(regexp_replace(c.name, '[ًٌٍَُِّْـٰ]', '', 'g'), 'أإآٱىة', 'ااايه'))`;

/** Latin/Arabic folding used by the server-side name search. */
export function normalizeSearch(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u064B-\u0652\u0640\u0670]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function phoneSearchDigits(value: string): string {
  return value.replace(/\D/g, "").slice(-9);
}

export type VisitorFilter = "all" | "returned" | "bought" | "lost";

export const VISITOR_FILTERS: VisitorFilter[] = ["all", "returned", "bought", "lost"];

export async function searchVisitors(input: {
  query: string;
  filter: VisitorFilter;
  page: number;
  locale: "ar" | "fr";
}): Promise<{ rows: VisitorListRow[]; total: number }> {
  const db = getReadDb();
  const query = normalizeSearch(input.query);
  const digits = phoneSearchDigits(input.query);
  const offset = Math.max(0, input.page) * VISITORS_PAGE_SIZE;

  const searchClause =
    query.length >= 2
      ? digits.length >= 2
        ? sql`AND (${NAME_NORMALIZED} LIKE ${`%${query}%`} OR c.phone LIKE ${`%${digits}%`})`
        : sql`AND ${NAME_NORMALIZED} LIKE ${`%${query}%`}`
      : sql``;

  const filterClause =
    input.filter === "all"
      ? sql``
      : sql`AND (
          SELECT o.kind FROM outcomes o
          WHERE o.customer_id = c.id AND o.reverted_at IS NULL
          ORDER BY o.created_at DESC LIMIT 1
        ) = ${input.filter}`;

  const rowsResult = await db.execute(sql`
    SELECT
      c.id AS customer_id,
      c.public_token,
      c.name,
      c.phone,
      c.locale,
      c.stage,
      c.whatsapp_opt_in,
      c.created_at,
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
      ) AS last_outcome_at
    FROM customers c
    LEFT JOIN LATERAL (
      SELECT * FROM vouchers
      WHERE customer_id = c.id AND kind = 'visitor'
      ORDER BY issued_at DESC LIMIT 1
    ) v ON true
    WHERE c.deleted_at IS NULL
      ${filterClause}
      ${searchClause}
    ORDER BY c.created_at DESC
    LIMIT ${VISITORS_PAGE_SIZE} OFFSET ${offset}
  `);

  const countResult = await db.execute(sql`
    SELECT count(*)::int AS total
    FROM customers c
    WHERE c.deleted_at IS NULL
      ${filterClause}
      ${searchClause}
  `);

  const total = Number((countResult.rows[0] as { total?: number } | undefined)?.total ?? 0);

  const rows = (rowsResult.rows as Array<Record<string, unknown>>).map((row) => ({
    customerId: String(row.customer_id),
    publicToken: String(row.public_token),
    name: String(row.name),
    phone: String(row.phone),
    locale: row.locale === "fr" ? "fr" : "ar",
    stage: row.stage === "buyer" ? "buyer" : "visitor",
    whatsappOptIn: Boolean(row.whatsapp_opt_in),
    createdAt: new Date(row.created_at as string).toISOString(),
    voucherTitle:
      input.locale === "ar"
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
  })) satisfies VisitorListRow[];

  return { rows, total };
}

export async function getVisitorCard(
  customerId: string,
  locale: "ar" | "fr",
): Promise<VisitorCard | null> {
  const db = getReadDb();
  const rowsResult = await db.execute(sql`
    SELECT
      c.id AS customer_id,
      c.public_token,
      c.name,
      c.phone,
      c.locale,
      c.stage,
      c.whatsapp_opt_in,
      c.created_at,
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
      ) AS last_outcome_at
    FROM customers c
    LEFT JOIN LATERAL (
      SELECT * FROM vouchers
      WHERE customer_id = c.id AND kind = 'visitor'
      ORDER BY issued_at DESC LIMIT 1
    ) v ON true
    WHERE c.id = ${customerId} AND c.deleted_at IS NULL
    LIMIT 1
  `);
  const row = rowsResult.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;

  const outcomesResult = await db.execute(sql`
    SELECT kind, created_at
    FROM outcomes
    WHERE customer_id = ${customerId} AND reverted_at IS NULL
    ORDER BY created_at DESC
    LIMIT 12
  `);

  return {
    customerId: String(row.customer_id),
    publicToken: String(row.public_token),
    name: String(row.name),
    phone: String(row.phone),
    locale: row.locale === "fr" ? "fr" : "ar",
    stage: row.stage === "buyer" ? "buyer" : "visitor",
    whatsappOptIn: Boolean(row.whatsapp_opt_in),
    createdAt: new Date(row.created_at as string).toISOString(),
    voucherTitle:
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
    note: row.notes ? String(row.notes) : null,
    outcomes: (outcomesResult.rows as Array<Record<string, unknown>>).map((outcome) => ({
      kind: String(outcome.kind),
      at: new Date(outcome.created_at as string).toISOString(),
    })),
  };
}

/** Completed arrivals today (returned/bought) for the Today log. */
export async function getTodayOutcomeRows(): Promise<TodayOutcomeRow[]> {
  const db = getReadDb();
  const result = await db.execute(sql`
    WITH bounds AS (
      SELECT (date_trunc('day', now() AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers') AS day_start
    )
    SELECT c.id AS customer_id, c.public_token, c.name, c.phone, o.kind, o.created_at
    FROM outcomes o
    JOIN customers c ON c.id = o.customer_id
    WHERE c.deleted_at IS NULL
      AND o.reverted_at IS NULL
      AND o.kind IN ('returned', 'bought')
      AND o.created_at >= (SELECT day_start FROM bounds)
    ORDER BY o.created_at DESC
    LIMIT 100
  `);

  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    customerId: String(row.customer_id),
    publicToken: String(row.public_token),
    name: String(row.name),
    phone: String(row.phone),
    kind: row.kind === "bought" ? "bought" : "returned",
    createdAt: new Date(row.created_at as string).toISOString(),
  }));
}

/** Re-export kept so other owner routes can branch on the terminal set. */
export const TERMINAL_OUTCOME_KINDS = TERMINAL;

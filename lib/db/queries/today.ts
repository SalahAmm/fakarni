import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";

export type TodayRow = {
  customerId: string;
  name: string;
  phone: string;
  publicToken: string;
  stage: "visitor" | "buyer";
  locale: "ar" | "fr";
  whatsappOptIn: boolean;
  createdAt: string;
  voucherCode: string | null;
  voucherTitleAr: string | null;
  voucherTitleFr: string | null;
  expiresAt: string | null;
  usedAt: string | null;
  urgent: boolean;
  expired: boolean;
  lastOutcome: string | null;
  lastOutcomeAt: string | null;
};

export type TodayData = {
  capturedToday: number;
  openVisitors: number;
  expiringSoon: number;
  giftUsedToday: number;
  returnedToday: number;
  completed30: number;
  returned30: number;
  giftUsed30: number;
  returnRate: number;
  rows: TodayRow[];
};

export async function getTodayData(): Promise<TodayData> {
  const db = getReadDb();

  const statsResult = await db.execute(sql`
    WITH bounds AS (
      SELECT (date_trunc('day', now() AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers') AS day_start
    ),
    captured AS (
      SELECT count(*)::int AS total
      FROM customers c, bounds b
      WHERE c.deleted_at IS NULL AND c.created_at >= b.day_start
    ),
    completed AS (
      SELECT c.id, c.created_at
      FROM customers c
      WHERE c.deleted_at IS NULL
        AND c.created_at <= now() - interval '48 hours'
      ORDER BY c.created_at DESC
      LIMIT 30
    ),
    completed_returns AS (
      SELECT count(DISTINCT c.id)::int AS total
      FROM completed c
      WHERE EXISTS (
        SELECT 1 FROM outcomes o
        WHERE o.customer_id = c.id
          AND o.kind IN ('returned','bought','gift_used')
          AND o.reverted_at IS NULL
          AND o.created_at >= c.created_at + interval '60 minutes'
          AND o.created_at <= c.created_at + interval '48 hours'
      )
    ),
    completed_gifts AS (
      SELECT count(DISTINCT c.id)::int AS total
      FROM completed c
      WHERE EXISTS (
        SELECT 1 FROM outcomes o
        WHERE o.customer_id = c.id
          AND o.kind = 'gift_used'
          AND o.reverted_at IS NULL
          AND o.created_at <= c.created_at + interval '48 hours'
      )
    ),
    open_visitors AS (
      SELECT count(*)::int AS total
      FROM customers c
      WHERE c.deleted_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM outcomes o
          WHERE o.customer_id = c.id AND o.kind IN ('returned','bought','lost')
            AND o.reverted_at IS NULL
        )
        AND EXISTS (
          SELECT 1 FROM vouchers v
          WHERE v.customer_id = c.id AND v.kind = 'visitor'
        )
    ),
    expiring AS (
      SELECT count(*)::int AS total
      FROM vouchers v
      JOIN customers c ON c.id = v.customer_id
      WHERE c.deleted_at IS NULL
        AND v.kind = 'visitor'
        AND v.used_at IS NULL
        AND v.expires_at > now()
        AND v.expires_at <= now() + interval '24 hours'
    ),
    gift_today AS (
      SELECT count(*)::int AS total
      FROM vouchers v
      WHERE v.kind = 'visitor'
        AND v.used_at IS NOT NULL
        AND v.used_at >= (SELECT day_start FROM bounds)
    ),
    returned_today AS (
      SELECT count(*)::int AS total
      FROM outcomes o
      WHERE o.kind IN ('returned','bought')
        AND o.reverted_at IS NULL
        AND o.created_at >= (SELECT day_start FROM bounds)
    )
    SELECT
      (SELECT total FROM captured) AS captured_today,
      (SELECT count(*)::int FROM completed) AS completed_30,
      (SELECT total FROM completed_returns) AS returned_30,
      (SELECT total FROM completed_gifts) AS gift_used_30,
      (SELECT total FROM open_visitors) AS open_visitors,
      (SELECT total FROM expiring) AS expiring_soon,
      (SELECT total FROM gift_today) AS gift_used_today,
      (SELECT total FROM returned_today) AS returned_today
  `);

  const stats = (statsResult.rows[0] ?? {}) as Record<string, number | string>;
  const completed30 = Number(stats.completed_30 ?? 0);
  const returned30 = Number(stats.returned_30 ?? 0);

  const rowsResult = await db.execute(sql`
    SELECT
      c.id AS customer_id,
      c.name,
      c.phone,
      c.public_token,
      c.stage,
      c.locale,
      c.whatsapp_opt_in,
      c.created_at,
      v.code AS voucher_code,
      v.title_ar AS voucher_title_ar,
      v.title_fr AS voucher_title_fr,
      v.expires_at,
      v.used_at,
      (v.used_at IS NULL AND v.expires_at > now() AND v.expires_at <= now() + interval '24 hours') AS urgent,
      (v.used_at IS NULL AND v.expires_at <= now()) AS expired,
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
      AND NOT EXISTS (
        SELECT 1 FROM outcomes o
        WHERE o.customer_id = c.id AND o.kind IN ('returned','bought','lost')
          AND o.reverted_at IS NULL
      )
      AND v.id IS NOT NULL
    ORDER BY
      CASE WHEN v.used_at IS NULL AND v.expires_at > now() THEN 0 ELSE 1 END,
      v.expires_at ASC NULLS LAST,
      c.created_at DESC
    LIMIT 100
  `);

  const rows = (rowsResult.rows as Array<Record<string, unknown>>).map((row) => ({
    customerId: String(row.customer_id),
    name: String(row.name),
    phone: String(row.phone),
    publicToken: String(row.public_token),
    stage: row.stage === "buyer" ? "buyer" : "visitor",
    locale: row.locale === "fr" ? "fr" : "ar",
    whatsappOptIn: Boolean(row.whatsapp_opt_in),
    createdAt: new Date(row.created_at as string).toISOString(),
    voucherCode: row.voucher_code ? String(row.voucher_code) : null,
    voucherTitleAr: row.voucher_title_ar ? String(row.voucher_title_ar) : null,
    voucherTitleFr: row.voucher_title_fr ? String(row.voucher_title_fr) : null,
    expiresAt: row.expires_at ? new Date(row.expires_at as string).toISOString() : null,
    usedAt: row.used_at ? new Date(row.used_at as string).toISOString() : null,
    urgent: Boolean(row.urgent),
    expired: Boolean(row.expired),
    lastOutcome: row.last_outcome ? String(row.last_outcome) : null,
    lastOutcomeAt: row.last_outcome_at
      ? new Date(row.last_outcome_at as string).toISOString()
      : null,
  })) satisfies TodayRow[];

  return {
    capturedToday: Number(stats.captured_today ?? 0),
    openVisitors: Number(stats.open_visitors ?? 0),
    expiringSoon: Number(stats.expiring_soon ?? 0),
    giftUsedToday: Number(stats.gift_used_today ?? 0),
    returnedToday: Number(stats.returned_today ?? 0),
    completed30,
    returned30,
    giftUsed30: Number(stats.gift_used_30 ?? 0),
    returnRate: completed30 > 0 ? Math.round((returned30 / completed30) * 100) : 0,
    rows,
  };
}

export async function getCustomerOutcomes(customerId: string) {
  const db = getReadDb();
  const rows = await db.execute(sql`
    SELECT kind, note, created_at
    FROM outcomes
    WHERE customer_id = ${customerId} AND reverted_at IS NULL
    ORDER BY created_at DESC
    LIMIT 20
  `);
  return rows.rows as Array<{ kind: string; note: string | null; created_at: string }>;
}

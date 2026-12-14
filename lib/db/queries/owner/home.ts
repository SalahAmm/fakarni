import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import {
  countSegmentFilters,
  peopleSegmentHref,
  seedSegment,
  type SegmentKey,
} from "@/lib/db/queries/segments";
import {
  computeReturnRate,
  rankHomeCandidates,
  HOME_RETURN_RATE_MIN_SAMPLE,
  type HomeCandidate,
  type HomeReason,
  type ReturnRate,
} from "@/lib/domain/owner-home";

/**
 * Owner Home read model (D2 §3).
 *
 * Every statement excludes `customers.is_test` and soft-deleted customers — a
 * test card or a deleted visitor never reaches the counters, the rate or the
 * next action. The ordering itself lives in `lib/domain/owner-home.ts` so the
 * priority contract is unit-tested.
 *
 * The three counters reuse E5's People segment contract, so the tile number and
 * the filtered People/Queue list can never disagree; the tile link is built by
 * `peopleSegmentHref` (no hand-built URL).
 */

export const HOME_CANDIDATE_LIMIT = 60;
export const HOME_ACTION_LIMIT = 10;

/** Home's three counters and the People segment each one opens. */
export const HOME_COUNTER_SEGMENTS = {
  expiringSoon: "expiring12",
  needsContact: "notContacted24",
  promisesToday: "promisesToday",
} as const satisfies Record<string, SegmentKey>;

export type ShopHomeGift = {
  expiresAt: string;
  usedAt: string | null;
  titleAr: string;
  titleFr: string;
};

export type ShopHomeAction = {
  customerId: string;
  name: string | null;
  phone: string;
  whatsappOptIn: boolean;
  stage: "visitor" | "buyer";
  reason: HomeReason;
  deadline: string | null;
  gift: ShopHomeGift | null;
  promiseSlotAt: string | null;
  giftActive: boolean;
};

export type ShopHomeCounts = {
  /** Active gift expiring inside 12 h («تنتهي قريباً»). */
  expiringSoon: number;
  /** Never contacted / not contacted in 24 h («خاصك تتواصل»). */
  needsContact: number;
  /** Scheduled promises whose slot falls today in Africa/Algiers. */
  promisesToday: number;
};

export type ShopHomeArrival = {
  customerId: string;
  publicToken: string;
  name: string | null;
  phone: string;
  kind: "returned" | "bought";
  createdAt: string;
};

export type ShopHomeHealth = {
  /** Last reminder delivery the provider/owner confirmed, never a claim. */
  lastRunAt: string | null;
  sentLast24h: number;
  pendingManual: number;
  cloudEnabled: boolean;
};

export type ShopHomeRate = ReturnRate & { giftUsed: number };

export type ShopHomeCounterLinks = {
  expiringSoon: string;
  needsContact: string;
  promisesToday: string;
};

export type ShopHome = {
  next: ShopHomeAction | null;
  /** Ranked alternates kept for the client-side 2 h snooze. */
  queue: ShopHomeAction[];
  counts: ShopHomeCounts;
  /** Real People filter links for the three tiles (never a dead tile). */
  links: ShopHomeCounterLinks;
  visitorsToday: number;
  /** Returned/bought outcomes recorded today (used by the rate companion line). */
  returnedToday: number;
  arrivals: ShopHomeArrival[];
  health: ShopHomeHealth;
  rate: ShopHomeRate;
};

function isoOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function numberOrZero(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

type CandidateRow = {
  customer_id: string;
  name: string | null;
  phone: string;
  whatsapp_opt_in: boolean;
  stage: string;
  is_test: boolean;
  deleted_at: string | null;
  created_at: string;
  last_contacted_at: string | null;
  gift_expires_at: string | null;
  gift_used_at: string | null;
  title_ar: string | null;
  title_fr: string | null;
  promise_slot_at: string | null;
  has_contacted_outcome: boolean;
};

function toCandidate(row: CandidateRow): HomeCandidate {
  return {
    customerId: String(row.customer_id),
    name: row.name === null ? null : String(row.name),
    phone: String(row.phone),
    whatsappOptIn: Boolean(row.whatsapp_opt_in),
    stage: row.stage === "buyer" ? "buyer" : "visitor",
    isTest: Boolean(row.is_test),
    deletedAt: isoOrNull(row.deleted_at),
    createdAt: new Date(row.created_at).toISOString(),
    lastContactedAt: isoOrNull(row.last_contacted_at),
    hasContactedOutcome: Boolean(row.has_contacted_outcome),
    gift: row.gift_expires_at
      ? {
          expiresAt: new Date(row.gift_expires_at).toISOString(),
          usedAt: isoOrNull(row.gift_used_at),
        }
      : null,
    promise: row.promise_slot_at
      ? { slotAt: new Date(row.promise_slot_at).toISOString(), status: "scheduled" }
      : null,
  };
}

/**
 * One read for the Home screen.
 *
 * `cloudEnabled` comes from the already-guarded settings read so this module
 * never touches secrets; it only decides which honest health line to render.
 */
export async function getShopHome(options: {
  cloudEnabled: boolean;
  now?: Date;
}): Promise<ShopHome> {
  const db = getReadDb();
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();

  const [candidateResult, countsResult, arrivalsResult, healthResult, rateResult] =
    await Promise.all([
      db.execute(sql`
        SELECT
          c.id AS customer_id,
          c.name,
          c.phone,
          c.whatsapp_opt_in,
          c.stage,
          c.is_test,
          c.deleted_at,
          c.created_at,
          c.last_contacted_at,
          v.expires_at AS gift_expires_at,
          v.used_at AS gift_used_at,
          v.title_ar,
          v.title_fr,
          p.slot_at AS promise_slot_at,
          EXISTS (
            SELECT 1 FROM outcomes o
            WHERE o.customer_id = c.id
              AND o.kind = 'contacted'
              AND o.reverted_at IS NULL
          ) AS has_contacted_outcome
        FROM customers c
        LEFT JOIN LATERAL (
          SELECT * FROM vouchers
          WHERE customer_id = c.id AND kind = 'visitor'
          ORDER BY issued_at DESC
          LIMIT 1
        ) v ON true
        LEFT JOIN LATERAL (
          SELECT slot_at FROM promises
          WHERE customer_id = c.id AND status = 'scheduled'
          ORDER BY slot_at ASC NULLS LAST
          LIMIT 1
        ) p ON true
        WHERE c.deleted_at IS NULL
          AND c.is_test = false
          AND (
            (v.id IS NOT NULL AND v.used_at IS NULL AND v.expires_at > ${nowIso}::timestamptz)
            OR p.slot_at IS NOT NULL
            OR c.stage = 'buyer'
            OR (
              c.created_at <= ${nowIso}::timestamptz - interval '24 hours'
              AND c.last_contacted_at IS NULL
              AND NOT EXISTS (
                SELECT 1 FROM outcomes o
                WHERE o.customer_id = c.id
                  AND o.kind = 'contacted'
                  AND o.reverted_at IS NULL
              )
              AND NOT EXISTS (
                SELECT 1 FROM outcomes o
                WHERE o.customer_id = c.id
                  AND o.kind IN ('returned','bought','lost')
                  AND o.reverted_at IS NULL
              )
            )
          )
        ORDER BY c.created_at DESC
        LIMIT ${HOME_CANDIDATE_LIMIT}
      `),
      db.execute(sql`
        WITH bounds AS (
          SELECT (date_trunc('day', now() AT TIME ZONE 'Africa/Algiers') AT TIME ZONE 'Africa/Algiers') AS day_start
        ),
        visitors_today AS (
          SELECT count(*)::int AS total
          FROM customers c
          CROSS JOIN bounds b
          WHERE c.deleted_at IS NULL
            AND c.is_test = false
            AND c.created_at >= b.day_start
        ),
        returned_today AS (
          SELECT count(*)::int AS total
          FROM outcomes o
          JOIN customers c ON c.id = o.customer_id
          CROSS JOIN bounds b
          WHERE c.deleted_at IS NULL
            AND c.is_test = false
            AND o.reverted_at IS NULL
            AND o.kind IN ('returned', 'bought')
            AND o.created_at >= b.day_start
        )
        SELECT
          (SELECT total FROM visitors_today) AS visitors_today,
          (SELECT total FROM returned_today) AS returned_today
      `),
      db.execute(sql`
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
        CROSS JOIN bounds b
        WHERE c.deleted_at IS NULL
          AND c.is_test = false
          AND o.reverted_at IS NULL
          AND o.kind IN ('returned', 'bought')
          AND o.created_at >= b.day_start
        ORDER BY o.created_at DESC
        LIMIT 6
      `),
      db.execute(sql`
        SELECT
          (
            SELECT max(sent_at) FROM reminder_deliveries
            WHERE status IN ('sent', 'delivered') AND sent_at IS NOT NULL
          ) AS last_run_at,
          (
            SELECT count(*)::int FROM reminder_deliveries
            WHERE status IN ('sent', 'delivered')
              AND created_at >= ${nowIso}::timestamptz - interval '24 hours'
          ) AS sent_24h,
          (
            SELECT count(*)::int FROM whatsapp_outbox
            WHERE mode = 'manual' AND status IN ('queued', 'claimed')
          ) AS pending_manual
      `),
      db.execute(sql`
        WITH completed AS (
          SELECT c.id, c.created_at
          FROM customers c
          WHERE c.deleted_at IS NULL
            AND c.is_test = false
            AND c.created_at <= ${nowIso}::timestamptz - interval '48 hours'
          ORDER BY c.created_at DESC
          LIMIT 30
        ),
        returned AS (
          SELECT count(DISTINCT c.id)::int AS total
          FROM completed c
          WHERE EXISTS (
            SELECT 1 FROM outcomes o
            WHERE o.customer_id = c.id
              AND o.kind IN ('returned', 'bought', 'gift_used')
              AND o.reverted_at IS NULL
              AND o.created_at >= c.created_at + interval '60 minutes'
              AND o.created_at <= c.created_at + interval '48 hours'
          )
        ),
        gift_used AS (
          SELECT count(DISTINCT c.id)::int AS total
          FROM completed c
          WHERE EXISTS (
            SELECT 1 FROM outcomes o
            WHERE o.customer_id = c.id
              AND o.kind = 'gift_used'
              AND o.reverted_at IS NULL
              AND o.created_at <= c.created_at + interval '48 hours'
          )
        )
        SELECT
          (SELECT count(*)::int FROM completed) AS completed,
          (SELECT total FROM returned) AS returned,
          (SELECT total FROM gift_used) AS gift_used
      `),
    ]);

  const candidateRows = candidateResult.rows as unknown as CandidateRow[];
  const candidates = candidateRows.map(toCandidate);
  // Gift titles are display data; read them from the candidate rows once so the
  // pure ranking never needs a locale.
  const giftTitles = new Map(
    candidateRows.map((row) => [
      String(row.customer_id),
      {
        ar: row.title_ar ? String(row.title_ar) : "",
        fr: row.title_fr ? String(row.title_fr) : "",
      },
    ]),
  );
  const ranked = rankHomeCandidates(candidates, now, HOME_ACTION_LIMIT).map(
    (row): ShopHomeAction => {
      const title = giftTitles.get(row.customerId);
      return {
        customerId: row.customerId,
        name: row.name,
        phone: row.phone,
        whatsappOptIn: row.whatsappOptIn,
        stage: row.stage,
        reason: row.reason,
        deadline: row.deadline,
        gift: row.gift
          ? {
              expiresAt: row.gift.expiresAt,
              usedAt: row.gift.usedAt,
              titleAr: title?.ar ?? "",
              titleFr: title?.fr ?? "",
            }
          : null,
        promiseSlotAt: row.promise?.slotAt ?? null,
        giftActive: Boolean(row.gift && !row.gift.usedAt),
      };
    },
  );

  const counts = (countsResult.rows[0] ?? {}) as Record<string, unknown>;
  const health = (healthResult.rows[0] ?? {}) as Record<string, unknown>;
  const rateRow = (rateResult.rows[0] ?? {}) as Record<string, unknown>;

  // The tiles and the People segment share one AST, so the number on Home and
  // the number after the tap are the same count.
  const counterEntries = (
    Object.entries(HOME_COUNTER_SEGMENTS) as Array<
      [keyof typeof HOME_COUNTER_SEGMENTS, SegmentKey]
    >
  ).map(([counter, key]) => {
    const seeded = seedSegment(key);
    if (!seeded) throw new Error(`missing seeded segment: ${key}`);
    return { key: counter, filter: seeded.filter };
  });
  const segmentCounts = await countSegmentFilters(counterEntries, { now });
  const rate = computeReturnRate(
    {
      completed: numberOrZero(rateRow.completed),
      returned: numberOrZero(rateRow.returned),
    },
    HOME_RETURN_RATE_MIN_SAMPLE,
  );

  return {
    next: ranked[0] ?? null,
    queue: ranked,
    counts: {
      expiringSoon: numberOrZero(segmentCounts.expiringSoon),
      needsContact: numberOrZero(segmentCounts.needsContact),
      promisesToday: numberOrZero(segmentCounts.promisesToday),
    },
    links: {
      expiringSoon: peopleSegmentHref(HOME_COUNTER_SEGMENTS.expiringSoon),
      needsContact: peopleSegmentHref(HOME_COUNTER_SEGMENTS.needsContact),
      promisesToday: peopleSegmentHref(HOME_COUNTER_SEGMENTS.promisesToday),
    },
    visitorsToday: numberOrZero(counts.visitors_today),
    returnedToday: numberOrZero(counts.returned_today),
    arrivals: (arrivalsResult.rows as unknown as Array<Record<string, unknown>>).map(
      (row): ShopHomeArrival => ({
        customerId: String(row.customer_id),
        publicToken: String(row.public_token),
        name: row.name === null ? null : String(row.name),
        phone: String(row.phone),
        kind: row.kind === "bought" ? "bought" : "returned",
        createdAt: new Date(row.created_at as string).toISOString(),
      }),
    ),
    health: {
      lastRunAt: isoOrNull(health.last_run_at),
      sentLast24h: numberOrZero(health.sent_24h),
      pendingManual: numberOrZero(health.pending_manual),
      cloudEnabled: options.cloudEnabled,
    },
    rate: { ...rate, giftUsed: numberOrZero(rateRow.gift_used) },
  };
}

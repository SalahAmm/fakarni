import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import {
  computeReturnRate,
  HOME_RETURN_RATE_MIN_SAMPLE,
  type ReturnRate,
} from "@/lib/domain/owner-home";
import {
  FUNNEL_EVENT_TYPES,
  FUNNEL_STAGE_EVENT_TYPES,
  buildFunnelSummary,
  type FunnelAttemptCounts,
  type FunnelEventCounts,
  type FunnelSummary,
} from "@/lib/funnel/math";

/**
 * Owner Insights read model (D2 §7).
 *
 * Only real rows are read: no revenue is inferred, campaign outcomes are shown
 * as an observation (not causation) and the funnel is the first-party `events`
 * table the customer app writes. Test customers and deleted customers are
 * excluded everywhere. The return-rate math is the shared pure helper.
 *
 * The funnel is not a group-by of raw event types (that is what produced the
 * impossible «234 opened · 0 started · 5 completed» screen). Every stage is a
 * distinct-attempt set built cumulatively (view ⊇ start ⊇ submit ⊇ success), so
 * a best-effort client beacon that never arrived can never make a real
 * completion disappear from the earlier stages. The union/clamp math lives in
 * `lib/funnel/math.ts` (unit-tested) and is applied again here on the SQL
 * counts as defense in depth.
 */

export const INSIGHTS_FUNNEL_DAYS = 7;
export const INSIGHTS_CAMPAIGN_DAYS = 30;
export const INSIGHTS_STAFF_DAYS = 7;

/** Postgres `IN (...)` list for the funnel stage sets (cumulative on purpose). */
function funnelTypeList(types: readonly string[]) {
  return sql.join(
    types.map((type) => sql`${type}`),
    sql`, `,
  );
}

export type FunnelStep = {
  /**
   * Distinct attempts that reached this stage. Cumulative by construction: a
   * later event proves the earlier stage, so this can exceed `events`.
   */
  attempts: number;
  /**
   * Literal row count of this stage's own event type(s). Kept for evidence/QA;
   * `claim_start`/`claim_submit` are best-effort client beacons and may be 0
   * while `attempts` correctly reports the attempts that went through them.
   */
  events: number;
};

export type InsightsFunnel = {
  windowDays: number;
  view: FunnelStep;
  start: FunnelStep;
  submit: FunnelStep;
  success: FunnelStep;
  error: FunnelStep;
  blocked: FunnelStep;
  /** success / view, whole percent, null while there is no view. */
  completionPercent: number | null;
  /**
   * True only once the view sample is large enough for the funnel to mean
   * something; below it the screen shows the «collecting» line instead of the
   * counts (the same n>=10 stance as the 48 h return rate).
   */
  hasData: boolean;
  /** Distinct view attempts required for `hasData` (D2 §7 sample gate). */
  minViewAttempts: number;
};

export type CampaignObservation = {
  id: string;
  titleAr: string;
  titleFr: string;
  status: string;
  createdAt: string;
  /** Legacy push ledger counters (campaigns.sent / failed). */
  legacySent: number;
  legacyFailed: number;
  /** v2.1 outbound queue states, only provider/owner-confirmed. */
  accepted: number;
  delivered: number;
  failed: number;
  /** Outcomes recorded with this campaign attribution (observation only). */
  attributedOutcomes: number;
};

export type StaffActivityRow = {
  staffId: string;
  name: string;
  role: "owner" | "manager" | "counter";
  outcomes: number;
  contacts: number;
  lastActiveAt: string | null;
};

export type InsightsGiftUsage = {
  issued: number;
  used: number;
  percent: number | null;
};

export type OwnerInsights = {
  generatedAt: string;
  windowDays: {
    funnel: number;
    campaigns: number;
    staff: number;
  };
  rate: ReturnRate & { giftUsed: number };
  funnel: InsightsFunnel;
  campaigns: CampaignObservation[];
  staff: StaffActivityRow[];
  gift: InsightsGiftUsage;
  /** Free-text guard so a future screen cannot present observations as revenue. */
  attributionNote: "observation_not_causation";
};

function numberOrZero(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isoOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

type FunnelCountKey = keyof FunnelAttemptCounts;

function funnelStep(summary: FunnelSummary, stage: FunnelCountKey): FunnelStep {
  return {
    attempts: summary.attempts[stage],
    events: summary.events[stage],
  };
}

function funnelAttemptsFromRow(row: Record<string, unknown>): FunnelAttemptCounts {
  return {
    view: numberOrZero(row.view_attempts),
    start: numberOrZero(row.start_attempts),
    submit: numberOrZero(row.submit_attempts),
    success: numberOrZero(row.success_attempts),
    error: numberOrZero(row.error_attempts),
    blocked: numberOrZero(row.blocked_attempts),
  };
}

function funnelEventsFromRow(row: Record<string, unknown>): FunnelEventCounts {
  return {
    view: numberOrZero(row.view_events),
    start: numberOrZero(row.start_events),
    submit: numberOrZero(row.submit_events),
    success: numberOrZero(row.success_events),
    error: numberOrZero(row.error_events),
    blocked: numberOrZero(row.blocked_events),
  };
}

export async function getOwnerInsights(options: { now?: Date } = {}): Promise<OwnerInsights> {
  const db = getReadDb();
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();

  const [rateResult, funnelResult, campaignResult, staffResult, giftResult] = await Promise.all([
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
    db.execute(sql`
      WITH scoped AS (
        SELECT
          e.type AS type,
          COALESCE(
            NULLIF(e.meta->>'attemptId', ''),
            CASE
              WHEN e.customer_id IS NOT NULL THEN 'customer:' || e.customer_id::text
              ELSE 'event:' || e.id::text
            END
          ) AS identity
        FROM events e
        LEFT JOIN customers c ON c.id = e.customer_id
        WHERE e.type IN (${funnelTypeList(FUNNEL_EVENT_TYPES)})
          AND e.created_at >= ${nowIso}::timestamptz - make_interval(days => ${INSIGHTS_FUNNEL_DAYS}::int)
          AND (e.customer_id IS NULL OR (c.deleted_at IS NULL AND c.is_test = false))
      )
      SELECT
        count(DISTINCT identity) FILTER (WHERE type IN (${funnelTypeList(FUNNEL_STAGE_EVENT_TYPES.view)}))::int AS view_attempts,
        count(DISTINCT identity) FILTER (WHERE type IN (${funnelTypeList(FUNNEL_STAGE_EVENT_TYPES.start)}))::int AS start_attempts,
        count(DISTINCT identity) FILTER (WHERE type IN (${funnelTypeList(FUNNEL_STAGE_EVENT_TYPES.submit)}))::int AS submit_attempts,
        count(DISTINCT identity) FILTER (WHERE type IN (${funnelTypeList(FUNNEL_STAGE_EVENT_TYPES.success)}))::int AS success_attempts,
        count(DISTINCT identity) FILTER (WHERE type = ${"claim_error"})::int AS error_attempts,
        count(DISTINCT identity) FILTER (WHERE type = ${"claim_blocked"})::int AS blocked_attempts,
        count(*) FILTER (WHERE type = 'claim_view')::int AS view_events,
        count(*) FILTER (WHERE type = 'claim_start')::int AS start_events,
        count(*) FILTER (WHERE type = 'claim_submit')::int AS submit_events,
        count(*) FILTER (WHERE type = 'claim_success')::int AS success_events,
        count(*) FILTER (WHERE type = 'claim_error')::int AS error_events,
        count(*) FILTER (WHERE type = 'claim_blocked')::int AS blocked_events
      FROM scoped
    `),
    db.execute(sql`
      SELECT
        camp.id,
        camp.title_ar,
        camp.title_fr,
        camp.status,
        camp.created_at,
        camp.sent AS legacy_sent,
        camp.failed AS legacy_failed,
        (
          SELECT count(*)::int
          FROM message_deliveries d
          JOIN customers c2 ON c2.id = d.customer_id
          WHERE d.campaign_id = camp.id
            AND d.status IN ('sent', 'delivered', 'read')
            AND c2.is_test = false
            AND c2.deleted_at IS NULL
        ) AS accepted,
        (
          SELECT count(*)::int
          FROM message_deliveries d
          JOIN customers c2 ON c2.id = d.customer_id
          WHERE d.campaign_id = camp.id
            AND d.status IN ('delivered', 'read')
            AND c2.is_test = false
            AND c2.deleted_at IS NULL
        ) AS delivered,
        (
          SELECT count(*)::int
          FROM message_deliveries d
          JOIN customers c2 ON c2.id = d.customer_id
          WHERE d.campaign_id = camp.id
            AND d.status = 'failed'
            AND c2.is_test = false
            AND c2.deleted_at IS NULL
        ) AS failed,
        (
          SELECT count(*)::int
          FROM outcomes o
          JOIN customers c3 ON c3.id = o.customer_id
          WHERE o.campaign_id = camp.id
            AND o.reverted_at IS NULL
            AND o.kind IN ('returned', 'bought', 'gift_used')
            AND c3.is_test = false
            AND c3.deleted_at IS NULL
        ) AS attributed_outcomes
      FROM campaigns camp
      WHERE camp.created_at >= ${nowIso}::timestamptz - make_interval(days => ${INSIGHTS_CAMPAIGN_DAYS}::int)
      ORDER BY camp.created_at DESC
      LIMIT 10
    `),
    db.execute(sql`
      SELECT
        s.id AS staff_id,
        s.name,
        s.role,
        GREATEST(
          COALESCE(s.last_login_at, 'epoch'::timestamptz),
          COALESCE(
            (SELECT max(a.created_at) FROM audit_log a WHERE a.actor_staff_id = s.id),
            'epoch'::timestamptz
          ),
          COALESCE(
            (SELECT max(o.created_at) FROM outcomes o WHERE o.staff_id = s.id),
            'epoch'::timestamptz
          )
        ) AS last_active_at,
        (
          SELECT count(*)::int FROM outcomes o
          WHERE o.staff_id = s.id
            AND o.reverted_at IS NULL
            AND o.created_at >= ${nowIso}::timestamptz - make_interval(days => ${INSIGHTS_STAFF_DAYS}::int)
        ) AS outcomes,
        (
          SELECT count(*)::int FROM outcomes o
          WHERE o.staff_id = s.id
            AND o.kind = 'contacted'
            AND o.reverted_at IS NULL
            AND o.created_at >= ${nowIso}::timestamptz - make_interval(days => ${INSIGHTS_STAFF_DAYS}::int)
        ) AS contacts
      FROM staff s
      WHERE s.deleted_at IS NULL AND s.active = true
      ORDER BY outcomes DESC, s.name ASC
      LIMIT 20
    `),
    db.execute(sql`
      WITH issued AS (
        SELECT count(*)::int AS total
        FROM vouchers v
        JOIN customers c ON c.id = v.customer_id
        WHERE v.kind = 'visitor'
          AND c.is_test = false
          AND c.deleted_at IS NULL
          AND v.issued_at >= ${nowIso}::timestamptz - make_interval(days => ${INSIGHTS_FUNNEL_DAYS}::int)
      ),
      used AS (
        SELECT count(*)::int AS total
        FROM vouchers v
        JOIN customers c ON c.id = v.customer_id
        WHERE v.kind = 'visitor'
          AND c.is_test = false
          AND c.deleted_at IS NULL
          AND v.used_at IS NOT NULL
          AND v.used_at >= ${nowIso}::timestamptz - make_interval(days => ${INSIGHTS_FUNNEL_DAYS}::int)
      )
      SELECT (SELECT total FROM issued) AS issued, (SELECT total FROM used) AS used
    `),
  ]);

  const rateRow = (rateResult.rows[0] ?? {}) as Record<string, unknown>;
  const rate = computeReturnRate(
    {
      completed: numberOrZero(rateRow.completed),
      returned: numberOrZero(rateRow.returned),
    },
    HOME_RETURN_RATE_MIN_SAMPLE,
  );

  const funnelRow = (funnelResult.rows[0] ?? {}) as Record<string, unknown>;
  const funnelSummary = buildFunnelSummary({
    attempts: funnelAttemptsFromRow(funnelRow),
    events: funnelEventsFromRow(funnelRow),
  });
  const funnel: InsightsFunnel = {
    windowDays: INSIGHTS_FUNNEL_DAYS,
    view: funnelStep(funnelSummary, "view"),
    start: funnelStep(funnelSummary, "start"),
    submit: funnelStep(funnelSummary, "submit"),
    success: funnelStep(funnelSummary, "success"),
    error: funnelStep(funnelSummary, "error"),
    blocked: funnelStep(funnelSummary, "blocked"),
    completionPercent: funnelSummary.completionPercent,
    hasData: funnelSummary.hasData,
    minViewAttempts: funnelSummary.minViewAttempts,
  };

  const giftRow = (giftResult.rows[0] ?? {}) as Record<string, unknown>;
  const giftIssued = numberOrZero(giftRow.issued);
  const giftUsed = numberOrZero(giftRow.used);

  return {
    generatedAt: now.toISOString(),
    windowDays: {
      funnel: INSIGHTS_FUNNEL_DAYS,
      campaigns: INSIGHTS_CAMPAIGN_DAYS,
      staff: INSIGHTS_STAFF_DAYS,
    },
    rate: { ...rate, giftUsed: numberOrZero(rateRow.gift_used) },
    funnel,
    campaigns: (campaignResult.rows as unknown as Array<Record<string, unknown>>).map(
      (row): CampaignObservation => ({
        id: String(row.id),
        titleAr: String(row.title_ar),
        titleFr: String(row.title_fr),
        status: String(row.status),
        createdAt: new Date(row.created_at as string).toISOString(),
        legacySent: numberOrZero(row.legacy_sent),
        legacyFailed: numberOrZero(row.legacy_failed),
        accepted: numberOrZero(row.accepted),
        delivered: numberOrZero(row.delivered),
        failed: numberOrZero(row.failed),
        attributedOutcomes: numberOrZero(row.attributed_outcomes),
      }),
    ),
    staff: (staffResult.rows as unknown as Array<Record<string, unknown>>).map(
      (row): StaffActivityRow => ({
        staffId: String(row.staff_id),
        name: String(row.name),
        role:
          row.role === "owner"
            ? "owner"
            : row.role === "manager"
              ? "manager"
              : "counter",
        outcomes: numberOrZero(row.outcomes),
        contacts: numberOrZero(row.contacts),
        // GREATEST(... COALESCE(...,'epoch')) yields 1970 when a staff member has
        // no activity yet; that is "never", not a date in 1970.
        lastActiveAt:
          isoOrNull(row.last_active_at) &&
          new Date(String(row.last_active_at)).getUTCFullYear() > 1970
            ? isoOrNull(row.last_active_at)
            : null,
      }),
    ),
    gift: {
      issued: giftIssued,
      used: giftUsed,
      percent: giftIssued > 0 ? Math.round((giftUsed / giftIssued) * 100) : null,
    },
    attributionNote: "observation_not_causation",
  };
}

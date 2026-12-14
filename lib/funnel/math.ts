/**
 * Pure funnel math for the first-party claim funnel (D1 §10, D2 §7).
 *
 * Why each stage is reconstructed instead of counted from its own event type:
 *
 * - `claim_view` is written by the claim RSC (`after()`), `claim_start` /
 *   `claim_submit` are optional client beacons (the island only fires them on
 *   the first field focus and on its own submit path), and
 *   `claim_success` / `claim_error` / `claim_blocked` are written by the Server
 *   Action. The three transports fail independently, so raw per-type counts are
 *   not a funnel: a lost start beacon or a non-hydrated page used to make the
 *   console show "0 started · 5 completed".
 *
 * - A later event is evidence of the earlier step for the same attempt: nobody
 *   can submit a form they never saw, and the action cannot run without a
 *   submit. Reading that evidence is not back-filling data; it is the only
 *   honest reconstruction when one of the writes is best-effort.
 *
 * - So the stage sets are cumulative on purpose (`view ⊇ start ⊇ submit ⊇
 *   success`), and every count is a count of *distinct attempts*, keyed by
 *   `meta.attemptId` when present, else the customer id, else the event id (the
 *   read model's SQL builds that identity; see `lib/db/queries/owner/insights.ts`).
 *
 * The read model computes the same sets in one SQL aggregate for performance,
 * then runs `buildFunnelSummary` → `normalizeFunnelAttempts` so an impossible
 * number can never reach the screen even if the query regresses. This module is
 * the executable specification and the unit-test seam for that math.
 */

export const FUNNEL_STAGE_ORDER = ["view", "start", "submit", "success"] as const;

export type FunnelStage = (typeof FUNNEL_STAGE_ORDER)[number];

/**
 * Raw event types that prove each stage. Each list is a superset of the next
 * one, which is what guarantees `view ≥ start ≥ submit ≥ success` on identity
 * sets (the same event row contributes its identity to every stage it proves).
 */
export const FUNNEL_STAGE_EVENT_TYPES: Readonly<Record<FunnelStage, readonly string[]>> = {
  view: [
    "claim_view",
    "claim_start",
    "claim_submit",
    "claim_success",
    "claim_error",
    "claim_blocked",
  ],
  start: [
    "claim_start",
    "claim_submit",
    "claim_success",
    "claim_error",
    "claim_blocked",
  ],
  submit: ["claim_submit", "claim_success", "claim_error", "claim_blocked"],
  success: ["claim_success"],
};

/** Every funnel event type (the `view` stage set). */
export const FUNNEL_EVENT_TYPES: readonly string[] = FUNNEL_STAGE_EVENT_TYPES.view;

/** Failure types kept as their own informational steps (not conversion stages). */
export const FUNNEL_FAILURE_EVENT_TYPES = ["claim_error", "claim_blocked"] as const;

/**
 * Distinct view attempts required before Insights shows the funnel. Below this
 * the screen shows the «collecting» line, exactly like the 48 h return-rate
 * gate (n >= 10): a rate from three page loads is noise, not a conversion.
 */
export const INSIGHTS_FUNNEL_MIN_VIEW_ATTEMPTS = 10;

const FUNNEL_EVENT_TYPE_SET: ReadonlySet<string> = new Set(FUNNEL_EVENT_TYPES);

export function isFunnelEventType(type: string): boolean {
  return FUNNEL_EVENT_TYPE_SET.has(type);
}

/**
 * Distinct counts per stage + the two failure states. `error` and `blocked` are
 * informational (a claim error does prove the earlier stages, but it is not a
 * funnel step of its own).
 */
export type FunnelAttemptCounts = {
  view: number;
  start: number;
  submit: number;
  success: number;
  error: number;
  blocked: number;
};

/** Raw event counts per type, kept for evidence/QA (the screen renders attempts). */
export type FunnelEventCounts = FunnelAttemptCounts;

export type FunnelSummary = {
  attempts: FunnelAttemptCounts;
  events: FunnelEventCounts;
  /** success / view as a whole percent, `null` while there is no view. */
  completionPercent: number | null;
  /** True only once the view sample is large enough to show the funnel. */
  hasData: boolean;
  minViewAttempts: number;
};

/** One `events` row reduced to what the closure needs. */
export type FunnelEventFact = {
  type: string;
  /** attemptId → customer id → event id, resolved by the reader. */
  identity: string;
};

function nonNegativeCount(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

function sanitizeAttemptCounts(input: FunnelAttemptCounts): FunnelAttemptCounts {
  return {
    view: nonNegativeCount(input.view),
    start: nonNegativeCount(input.start),
    submit: nonNegativeCount(input.submit),
    success: nonNegativeCount(input.success),
    error: nonNegativeCount(input.error),
    blocked: nonNegativeCount(input.blocked),
  };
}

function sanitizeEventCounts(input: FunnelEventCounts): FunnelEventCounts {
  return sanitizeAttemptCounts(input);
}

/**
 * Enforce the funnel contract on already-distinct counts: a later stage raises
 * the earlier one (union semantics), never the other way around.
 *
 * This is the defense-in-depth step for the read model: the SQL builds the
 * cumulative sets, and this clamp guarantees the owner can never see
 * `start > view` or `success > start` even if that query is edited badly later.
 */
export function normalizeFunnelAttempts(input: FunnelAttemptCounts): FunnelAttemptCounts {
  const counts = sanitizeAttemptCounts(input);
  const success = counts.success;
  const submit = Math.max(counts.submit, success);
  const start = Math.max(counts.start, submit);
  const view = Math.max(counts.view, start);
  return { ...counts, view, start, submit, success };
}

/** Distinct stage counts computed from raw (event type, identity) facts.
 *
 * The read model's SQL builds the same cumulative sets in one aggregate; this
 * implementation is the executable specification used by the unit tests. */
export function computeFunnelAttempts(facts: readonly FunnelEventFact[]): FunnelAttemptCounts {
  const stageSets: Record<FunnelStage, Set<string>> = {
    view: new Set<string>(),
    start: new Set<string>(),
    submit: new Set<string>(),
    success: new Set<string>(),
  };
  const error = new Set<string>();
  const blocked = new Set<string>();

  for (const fact of facts) {
    if (!isFunnelEventType(fact.type)) continue;
    for (const stage of FUNNEL_STAGE_ORDER) {
      if (FUNNEL_STAGE_EVENT_TYPES[stage].includes(fact.type)) {
        stageSets[stage].add(fact.identity);
      }
    }
    if (fact.type === "claim_error") error.add(fact.identity);
    if (fact.type === "claim_blocked") blocked.add(fact.identity);
  }

  return {
    view: stageSets.view.size,
    start: stageSets.start.size,
    submit: stageSets.submit.size,
    success: stageSets.success.size,
    error: error.size,
    blocked: blocked.size,
  };
}

/** success / view as a whole percent; `null` with no view to divide by. */
export function funnelCompletionPercent(view: number, success: number): number | null {
  const denominator = nonNegativeCount(view);
  if (denominator === 0) return null;
  const numerator = Math.min(nonNegativeCount(success), denominator);
  return Math.round((numerator / denominator) * 100);
}

/** Whether the window has enough distinct view attempts to show a rate. */
export function funnelHasEnoughData(
  viewAttempts: number,
  minViewAttempts = INSIGHTS_FUNNEL_MIN_VIEW_ATTEMPTS,
): boolean {
  const minimum = Math.max(1, Math.trunc(minViewAttempts));
  return nonNegativeCount(viewAttempts) >= minimum;
}

/**
 * Assemble the screen-facing summary from the read model's aggregated counts.
 * Counts are clamped monotone first, so `attempts.success <= attempts.start`
 * and `hasData` are true together by construction.
 */
export function buildFunnelSummary(
  input: { attempts: FunnelAttemptCounts; events: FunnelEventCounts },
  minViewAttempts = INSIGHTS_FUNNEL_MIN_VIEW_ATTEMPTS,
): FunnelSummary {
  const attempts = normalizeFunnelAttempts(input.attempts);
  const events = sanitizeEventCounts(input.events);
  const minimum = Math.max(1, Math.trunc(minViewAttempts));
  return {
    attempts,
    events,
    completionPercent: funnelCompletionPercent(attempts.view, attempts.success),
    hasData: funnelHasEnoughData(attempts.view, minimum),
    minViewAttempts: minimum,
  };
}

import { asDate } from "@/lib/domain/time";

/**
 * Pure owner Home logic: the single deterministic next action, the empty-state
 * decision and the 48-hour return-rate math.
 *
 * The SQL read models in `lib/db/queries/owner/*` only fetch rows; every ordering
 * rule the owner experiences lives here so it can be tested without a database
 * (test-row exclusion, priority order, tie-breaks, n>=10 gate).
 */

export type HomeReason = "promise" | "expiring" | "notContacted" | "buyer";

/** First priority bucket wins; the array order is the documented priority. */
export const HOME_REASON_PRIORITY: readonly HomeReason[] = [
  "promise",
  "expiring",
  "notContacted",
  "buyer",
];

/** Promise inside the next hour (including a missed slot) outranks everything. */
export const HOME_PROMISE_WINDOW_MINUTES = 60;
/** A gift expiring inside six hours is the second action. */
export const HOME_EXPIRY_WINDOW_HOURS = 6;
/** "Never contacted" only becomes overdue after a day. */
export const HOME_NOT_CONTACTED_MIN_HOURS = 24;
/** Return rate is only shown at this sample size (D2 §3/§7). */
export const HOME_RETURN_RATE_MIN_SAMPLE = 10;

export type HomeCandidateGift = {
  expiresAt: string;
  usedAt: string | null;
};

export type HomeCandidatePromise = {
  slotAt: string | null;
  status: string;
};

export type HomeCandidate = {
  customerId: string;
  name: string | null;
  phone: string;
  whatsappOptIn: boolean;
  stage: "visitor" | "buyer";
  isTest: boolean;
  deletedAt: string | null;
  createdAt: string;
  lastContactedAt: string | null;
  /** True when any non-reverted `contacted` outcome exists for this customer. */
  hasContactedOutcome: boolean;
  gift: HomeCandidateGift | null;
  promise: HomeCandidatePromise | null;
};

export type RankedHomeCandidate = HomeCandidate & {
  reason: HomeReason;
  /** The deadline behind the reason, ISO or null (buyer follow-up). */
  deadline: string | null;
  /** Lower is more urgent; equals the reason bucket index. */
  priority: number;
};

/** Rows that must never reach the owner: deleted or `is_test` fixtures. */
export function isEligibleHomeCandidate(candidate: HomeCandidate): boolean {
  return !candidate.isTest && candidate.deletedAt === null;
}

function milliseconds(value: string | Date): number {
  return asDate(value).getTime();
}

/**
 * Why this customer is the next action, or null when no documented bucket
 * matches (an active gift 20 hours away is not actionable today).
 */
export function rankHomeCandidate(
  candidate: HomeCandidate,
  now: Date,
): RankedHomeCandidate | null {
  if (!isEligibleHomeCandidate(candidate)) return null;

  const nowMs = now.getTime();
  const promiseAt = candidate.promise?.slotAt
    ? milliseconds(candidate.promise.slotAt)
    : null;
  if (promiseAt !== null && promiseAt <= nowMs + HOME_PROMISE_WINDOW_MINUTES * 60_000) {
    return {
      ...candidate,
      reason: "promise",
      deadline: candidate.promise?.slotAt ?? null,
      priority: 0,
    };
  }

  if (candidate.gift && !candidate.gift.usedAt) {
    const expiresAt = milliseconds(candidate.gift.expiresAt);
    if (
      expiresAt > nowMs &&
      expiresAt <= nowMs + HOME_EXPIRY_WINDOW_HOURS * 60 * 60_000
    ) {
      return {
        ...candidate,
        reason: "expiring",
        deadline: candidate.gift.expiresAt,
        priority: 1,
      };
    }
  }

  const neverContacted =
    candidate.lastContactedAt === null && !candidate.hasContactedOutcome;
  if (
    neverContacted &&
    nowMs - milliseconds(candidate.createdAt) >=
      HOME_NOT_CONTACTED_MIN_HOURS * 60 * 60_000
  ) {
    return {
      ...candidate,
      reason: "notContacted",
      deadline: candidate.createdAt,
      priority: 2,
    };
  }

  if (candidate.stage === "buyer") {
    return {
      ...candidate,
      reason: "buyer",
      deadline: null,
      priority: 3,
    };
  }

  return null;
}

function compareRanked(a: RankedHomeCandidate, b: RankedHomeCandidate): number {
  if (a.priority !== b.priority) return a.priority - b.priority;
  if (a.deadline !== b.deadline) {
    if (a.deadline === null) return 1;
    if (b.deadline === null) return -1;
    const delta = milliseconds(a.deadline) - milliseconds(b.deadline);
    if (delta !== 0) return delta;
  }
  const created = milliseconds(a.createdAt) - milliseconds(b.createdAt);
  if (created !== 0) return created;
  return a.customerId.localeCompare(b.customerId);
}

/**
 * Deterministic ordered action list: promise ≤60 min > gift expiry ≤6 h >
 * never contacted >24 h > buyer follow-up. Ties go to the earliest deadline,
 * then the oldest customer, then the customer id.
 */
export function rankHomeCandidates(
  candidates: readonly HomeCandidate[],
  now: Date,
  limit = 20,
): RankedHomeCandidate[] {
  return candidates
    .map((candidate) => rankHomeCandidate(candidate, now))
    .filter((candidate): candidate is RankedHomeCandidate => candidate !== null)
    .sort(compareRanked)
    .slice(0, Math.max(0, limit));
}

export type HomeMode = "action" | "allDone" | "empty";

/**
 * Home state contract (D2 §3):
 * - `action`: one next action exists.
 * - `allDone`: no action today but visitors were captured → «كلش متابع» + People.
 * - `empty`: nothing captured today → «امسح بطاقة» (scan) + poster.
 */
export function resolveHomeMode(input: {
  hasAction: boolean;
  visitorsToday: number;
}): HomeMode {
  if (input.hasAction) return "action";
  return input.visitorsToday > 0 ? "allDone" : "empty";
}

export type ReturnRate = {
  completed: number;
  returned: number;
  /** Whole percent, null while there is no completed sample. */
  percent: number | null;
  /** False until the n>=10 gate; the UI then shows the collecting line. */
  ready: boolean;
  minSample: number;
};

/** 48-hour return rate math shared by Home and Insights (no invented numbers). */
export function computeReturnRate(
  input: { completed: number; returned: number },
  minSample = HOME_RETURN_RATE_MIN_SAMPLE,
): ReturnRate {
  const completed = Number.isFinite(input.completed)
    ? Math.max(0, Math.trunc(input.completed))
    : 0;
  const returned = Number.isFinite(input.returned)
    ? Math.min(completed, Math.max(0, Math.trunc(input.returned)))
    : 0;
  return {
    completed,
    returned,
    percent: completed > 0 ? Math.round((returned / completed) * 100) : null,
    ready: completed >= Math.max(1, Math.trunc(minSample)),
    minSample: Math.max(1, Math.trunc(minSample)),
  };
}

/** Remaining sample needed before the rate is shown, never negative. */
export function remainingReturnSample(rate: ReturnRate): number {
  return Math.max(0, rate.minSample - rate.completed);
}

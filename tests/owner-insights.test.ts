import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * E26 funnel consistency (DESIGN-QA P1-9).
 *
 * Three layers, all against the same math:
 * 1. `lib/funnel/math.ts` — the closure that makes `view ⊇ start ⊇ submit ⊇
 *    success` hold by construction, and the sample gate that shows «collecting»
 *    instead of a meaningless percentage;
 * 2. the Insights read model, with a mocked executor: impossible raw SQL counts
 *    are clamped before they reach the screen (234 / 0 / 0 / 5 becomes
 *    234 / 5 / 5 / 5 and 2 %), and an empty window reports collecting;
 * 3. the write-path seam (`fillAttemptContext`) that gives the frozen variant A
 *    Server Action its `fakarni_att` attempt id, so success can join its view.
 *
 * The SQL itself is pinned at the source level (cumulative `FILTER` sets, the
 * attempId → customer → event identity fallback) because the read model needs a
 * live Postgres and the unit suite must stay DB-free.
 */

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  queue: [] as Array<{ rows: Array<Record<string, unknown>> }>,
}));

vi.mock("@/lib/db/read", () => ({
  getReadDb: () => ({ execute: mocks.execute }),
}));

import { getOwnerInsights } from "@/lib/db/queries/owner/insights";
import {
  AB_COOKIE,
  ATTEMPT_COOKIE,
  createAttemptId,
  fillAttemptContext,
} from "@/lib/funnel/experiment";
import {
  FUNNEL_EVENT_TYPES,
  FUNNEL_STAGE_EVENT_TYPES,
  FUNNEL_STAGE_ORDER,
  INSIGHTS_FUNNEL_MIN_VIEW_ATTEMPTS,
  buildFunnelSummary,
  computeFunnelAttempts,
  funnelCompletionPercent,
  funnelHasEnoughData,
  normalizeFunnelAttempts,
  type FunnelAttemptCounts,
} from "@/lib/funnel/math";

const root = path.resolve(__dirname, "..");

function read(relative: string): string {
  return readFileSync(path.join(root, relative), "utf8");
}

function emptyCounts(): FunnelAttemptCounts {
  return { view: 0, start: 0, submit: 0, success: 0, error: 0, blocked: 0 };
}

function zeroFunnelRow(): Record<string, unknown> {
  return {
    view_attempts: 0,
    start_attempts: 0,
    submit_attempts: 0,
    success_attempts: 0,
    error_attempts: 0,
    blocked_attempts: 0,
    view_events: 0,
    start_events: 0,
    submit_events: 0,
    success_events: 0,
    error_events: 0,
    blocked_events: 0,
  };
}

/** The five read-model statements, in `Promise.all` order. */
function queueInsightsRows(options: {
  rate?: Record<string, unknown>;
  funnel?: Record<string, unknown>;
  campaigns?: Array<Record<string, unknown>>;
  staff?: Array<Record<string, unknown>>;
  gift?: Record<string, unknown>;
} = {}): void {
  mocks.queue.push(
    { rows: [options.rate ?? {}] },
    { rows: [options.funnel ?? zeroFunnelRow()] },
    { rows: options.campaigns ?? [] },
    { rows: options.staff ?? [] },
    { rows: [options.gift ?? {}] },
  );
}

beforeEach(() => {
  mocks.queue.length = 0;
  mocks.execute.mockReset();
  mocks.execute.mockImplementation(async () => mocks.queue.shift() ?? { rows: [] });
});

describe("funnel stage closure (D1 §10)", () => {
  it("builds cumulative stage sets: every later stage proves the earlier ones", () => {
    expect(FUNNEL_STAGE_EVENT_TYPES.view).toEqual([...FUNNEL_EVENT_TYPES]);
    for (let index = 1; index < FUNNEL_STAGE_ORDER.length; index += 1) {
      const earlier = FUNNEL_STAGE_EVENT_TYPES[FUNNEL_STAGE_ORDER[index - 1] as keyof typeof FUNNEL_STAGE_EVENT_TYPES];
      const current = FUNNEL_STAGE_EVENT_TYPES[FUNNEL_STAGE_ORDER[index] as keyof typeof FUNNEL_STAGE_EVENT_TYPES];
      for (const type of current) expect(earlier, type).toContain(type);
    }
    expect(FUNNEL_STAGE_EVENT_TYPES.success).toEqual(["claim_success"]);
  });

  it("counts distinct attempts, not events", () => {
    const facts = [
      { type: "claim_view", identity: "attempt-1" },
      { type: "claim_view", identity: "attempt-1" }, // prefetch / back button
      { type: "claim_view", identity: "attempt-2" },
      { type: "claim_start", identity: "attempt-2" },
      { type: "claim_start", identity: "attempt-2" }, // double beacon
      { type: "claim_submit", identity: "attempt-2" },
      { type: "claim_success", identity: "attempt-2" },
    ];
    expect(computeFunnelAttempts(facts)).toEqual({
      view: 2,
      start: 1,
      submit: 1,
      success: 1,
      error: 0,
      blocked: 0,
    });
  });

  it("never lets a success exist without a start or submit (the measured bug)", () => {
    // What the QA database actually contained: 234 SSR `claim_view` rows, no
    // start/submit beacons (the island never hydrated), 5 action successes.
    const facts = [
      ...Array.from({ length: 234 }, (_, index) => ({
        type: "claim_view",
        identity: `view-${index}`,
      })),
      ...Array.from({ length: 5 }, (_, index) => ({
        type: "claim_success",
        identity: `success-${index}`,
      })),
    ];
    const counts = computeFunnelAttempts(facts);
    expect(counts.view).toBe(239); // a completion is also a reached view
    expect(counts.start).toBe(5);
    expect(counts.submit).toBe(5);
    expect(counts.success).toBe(5);
    const summary = buildFunnelSummary({ attempts: counts, events: counts });
    expect(summary.attempts.start).toBeLessThanOrEqual(summary.attempts.view);
    expect(summary.attempts.success).toBeLessThanOrEqual(summary.attempts.start);
    expect(summary.completionPercent).toBe(2);
    expect(summary.hasData).toBe(true);
  });

  it("treats claim_error/claim_blocked as proof of a start and a submit", () => {
    const counts = computeFunnelAttempts([
      { type: "claim_view", identity: "failed" },
      { type: "claim_error", identity: "failed" },
      { type: "claim_view", identity: "blocked" },
      { type: "claim_blocked", identity: "blocked" },
    ]);
    expect(counts).toEqual({
      view: 2,
      start: 2,
      submit: 2,
      success: 0,
      error: 1,
      blocked: 1,
    });
  });

  it("ignores event types outside the claim funnel", () => {
    const counts = computeFunnelAttempts([
      { type: "pass_view", identity: "pass-1" },
      { type: "install", identity: "install-1" },
      { type: "claim", identity: "legacy-1" },
    ]);
    expect(counts).toEqual(emptyCounts());
  });

  it("clamps impossible raw counts upward and is idempotent", () => {
    const measured = normalizeFunnelAttempts({
      view: 234,
      start: 0,
      submit: 0,
      success: 5,
      error: 0,
      blocked: 0,
    });
    expect(measured).toEqual({
      view: 234,
      start: 5,
      submit: 5,
      success: 5,
      error: 0,
      blocked: 0,
    });
    expect(normalizeFunnelAttempts(measured)).toEqual(measured);

    const noViews = normalizeFunnelAttempts({ view: 0, start: 0, submit: 0, success: 3, error: 0, blocked: 0 });
    expect(noViews).toEqual({ view: 3, start: 3, submit: 3, success: 3, error: 0, blocked: 0 });

    const aboveView = normalizeFunnelAttempts({ view: 2, start: 9, submit: 1, success: 0, error: 0, blocked: 0 });
    expect(aboveView.view).toBe(9);
    expect(aboveView.start).toBe(9);
  });

  it("sanitizes negative/NaN counts instead of rendering them", () => {
    expect(
      normalizeFunnelAttempts({
        view: -4,
        start: Number.NaN,
        submit: 2.9,
        success: -1,
        error: Number.POSITIVE_INFINITY,
        blocked: 1.2,
      }),
    ).toEqual({ view: 2, start: 2, submit: 2, success: 0, error: 0, blocked: 1 });
  });
});

describe("funnel rate and sample gate (D2 §7)", () => {
  it("has no completion rate without a view to divide by", () => {
    expect(funnelCompletionPercent(0, 0)).toBeNull();
    expect(funnelCompletionPercent(0, 5)).toBeNull();
    expect(funnelCompletionPercent(234, 5)).toBe(2);
    expect(funnelCompletionPercent(3, 1)).toBe(33);
    expect(funnelCompletionPercent(2, 9)).toBe(100);
  });

  it("keeps the screen in collecting state below the view sample gate", () => {
    expect(INSIGHTS_FUNNEL_MIN_VIEW_ATTEMPTS).toBe(10);
    expect(funnelHasEnoughData(0)).toBe(false);
    expect(funnelHasEnoughData(9)).toBe(false);
    expect(funnelHasEnoughData(10)).toBe(true);
    expect(funnelHasEnoughData(1, 1)).toBe(true);

    const collecting = buildFunnelSummary({
      attempts: { view: 3, start: 1, submit: 1, success: 1, error: 0, blocked: 0 },
      events: { view: 3, start: 1, submit: 1, success: 1, error: 0, blocked: 0 },
    });
    expect(collecting.hasData).toBe(false);
    expect(collecting.minViewAttempts).toBe(INSIGHTS_FUNNEL_MIN_VIEW_ATTEMPTS);
  });

  it("builds a consistent summary from already-consistent counts", () => {
    const summary = buildFunnelSummary({
      attempts: { view: 100, start: 20, submit: 10, success: 5, error: 2, blocked: 1 },
      events: { view: 140, start: 24, submit: 12, success: 5, error: 2, blocked: 1 },
    });
    expect(summary.attempts).toEqual({ view: 100, start: 20, submit: 10, success: 5, error: 2, blocked: 1 });
    expect(summary.events.view).toBe(140);
    expect(summary.completionPercent).toBe(5);
    expect(summary.hasData).toBe(true);
  });
});

describe("Insights read model funnel (mock executor)", () => {
  it("renders monotone counts even when the SQL returns 234/0/0/5", async () => {
    queueInsightsRows({
      funnel: {
        ...zeroFunnelRow(),
        view_attempts: 234,
        start_attempts: 0,
        submit_attempts: 0,
        success_attempts: 5,
        view_events: 234,
        success_events: 5,
      },
    });

    const data = await getOwnerInsights();

    expect(data.funnel.view.attempts).toBe(234);
    expect(data.funnel.start.attempts).toBe(5);
    expect(data.funnel.submit.attempts).toBe(5);
    expect(data.funnel.success.attempts).toBe(5);
    expect(data.funnel.completionPercent).toBe(2);
    expect(data.funnel.hasData).toBe(true);
    expect(data.funnel.minViewAttempts).toBe(INSIGHTS_FUNNEL_MIN_VIEW_ATTEMPTS);
    expect(data.funnel.view.events).toBe(234);
    expect(data.funnel.success.events).toBe(5);
  });

  it("shows collecting (no impossible zero-rate funnel) on a small or empty window", async () => {
    queueInsightsRows({
      funnel: {
        ...zeroFunnelRow(),
        view_attempts: 3,
        success_attempts: 1,
        view_events: 3,
        success_events: 1,
      },
    });
    const small = await getOwnerInsights();
    expect(small.funnel.hasData).toBe(false);
    expect(small.funnel.start.attempts).toBe(1);
    expect(small.funnel.success.attempts).toBe(1);

    mocks.queue.length = 0;
    queueInsightsRows();
    const empty = await getOwnerInsights();
    expect(empty.funnel.hasData).toBe(false);
    expect(empty.funnel.completionPercent).toBeNull();
    expect(empty.funnel.view.attempts).toBe(0);
    expect(empty.funnel.success.attempts).toBe(0);
  });

  it("keeps error/blocked as their own informational steps", async () => {
    queueInsightsRows({
      funnel: {
        ...zeroFunnelRow(),
        view_attempts: 30,
        start_attempts: 12,
        submit_attempts: 9,
        success_attempts: 6,
        error_attempts: 3,
        blocked_attempts: 1,
        error_events: 5,
        blocked_events: 1,
      },
    });
    const data = await getOwnerInsights();
    expect(data.funnel.error).toEqual({ attempts: 3, events: 5 });
    expect(data.funnel.blocked).toEqual({ attempts: 1, events: 1 });
    expect(data.funnel.success.attempts).toBeLessThanOrEqual(data.funnel.start.attempts);
  });

  it("pins the SQL to cumulative distinct-attempt sets and the identity fallback", () => {
    const source = read("lib/db/queries/owner/insights.ts");
    // Cumulative sets, applied per distinct identity.
    expect(source).toMatch(/count\(DISTINCT identity\) FILTER \(WHERE type IN/);
    for (const stage of FUNNEL_STAGE_ORDER) {
      expect(source).toContain(`FUNNEL_STAGE_EVENT_TYPES.${stage}`);
    }
    // attemptId first, then the customer, then the event row itself.
    expect(source).toMatch(/NULLIF\(e\.meta->>'attemptId', ''\)/);
    expect(source).toContain("'customer:' || e.customer_id::text");
    expect(source).toContain("'event:' || e.id::text");
    // Defense in depth: the pure clamp runs on the SQL result.
    expect(source).toContain("buildFunnelSummary(");
  });
});

describe("claim attempt context recovery (write path)", () => {
  it("fills a missing attemptId/variant from the request cookies", () => {
    const attemptId = createAttemptId();
    expect(
      fillAttemptContext({}, { attempt: attemptId, ab: "claim_v21.a" }),
    ).toEqual({ attemptId, variant: "a" });
    expect(ATTEMPT_COOKIE).toBe("fakarni_att");
    expect(AB_COOKIE).toBe("fakarni_ab");
  });

  it("keeps the values the Server Action already read from FormData", () => {
    const posted = createAttemptId();
    const cookieAttempt = createAttemptId();
    expect(
      fillAttemptContext(
        { attemptId: posted, variant: "b" },
        { attempt: cookieAttempt, ab: "claim_v21.a" },
      ),
    ).toEqual({ attemptId: posted, variant: "b" });
  });

  it("ignores malformed cookies and falls back to the documented defaults", () => {
    expect(fillAttemptContext({ attemptId: "nope" }, { attempt: "nope", ab: "claim_v21.c" })).toEqual({
      variant: "b",
    });
    const attemptId = createAttemptId();
    expect(fillAttemptContext({ attemptId: "" }, { attempt: attemptId })).toEqual({
      attemptId,
      variant: "b",
    });
  });

  it("pins the action events to the cookie backfill, never to the RSC path", () => {
    const source = read("lib/funnel/track.ts");
    expect(source).toContain("fillAttemptContext");
    expect(source).toContain("cookies()");
    for (const type of ["claim_error", "claim_success", "claim_blocked"]) {
      expect(source).toContain(`"${type}"`);
    }
    // The claim page must keep passing its own attemptId: request APIs are not
    // readable inside a Server Component's after() callback.
    const claimPage = read("app/(customer)/[locale]/(store)/claim/page.tsx");
    expect(claimPage).toMatch(/writeFunnelEvent\(\{[\s\S]{0,200}attemptId/);
  });
});

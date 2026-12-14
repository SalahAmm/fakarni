import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  computeReturnRate,
  HOME_NOT_CONTACTED_MIN_HOURS,
  HOME_RETURN_RATE_MIN_SAMPLE,
  isEligibleHomeCandidate,
  rankHomeCandidate,
  rankHomeCandidates,
  remainingReturnSample,
  resolveHomeMode,
  type HomeCandidate,
} from "@/lib/domain/owner-home";

const ROOT = path.resolve(__dirname, "..");
const HOME_PAGE = fs.readFileSync(
  path.join(ROOT, "app", "(shop)", "shop", "(protected)", "page.tsx"),
  "utf8",
);
const NEXT_ACTION = fs.readFileSync(
  path.join(ROOT, "components", "owner", "home-next-action.tsx"),
  "utf8",
);

// Monday 14 December 2026, 10:00 in Africa/Algiers (09:00Z).
const NOW = new Date("2026-12-14T10:00:00+01:00");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs).toISOString();

function candidate(overrides: Partial<HomeCandidate> = {}): HomeCandidate {
  return {
    customerId: "c-default",
    name: "أمينة",
    phone: "+213555123456",
    whatsappOptIn: true,
    stage: "visitor",
    isTest: false,
    deletedAt: null,
    // Old enough to be "never contacted >24h" unless a test overrides contact.
    createdAt: at(-2 * DAY),
    lastContactedAt: null,
    hasContactedOutcome: false,
    gift: null,
    promise: null,
    ...overrides,
  };
}

function promiseCandidate(overrides: Partial<HomeCandidate> = {}): HomeCandidate {
  return candidate({
    customerId: "c-promise",
    promise: { slotAt: at(30 * 60 * 1000), status: "scheduled" },
    lastContactedAt: at(-2 * HOUR),
    ...overrides,
  });
}

function expiringCandidate(overrides: Partial<HomeCandidate> = {}): HomeCandidate {
  return candidate({
    customerId: "c-expiring",
    gift: { expiresAt: at(5 * HOUR), usedAt: null },
    lastContactedAt: at(-2 * HOUR),
    ...overrides,
  });
}

describe("Home next action priority", () => {
  it("orders promise ≤60m > gift expiry ≤6h > never contacted >24h > buyer", () => {
    const ranked = rankHomeCandidates(
      [
        candidate({ customerId: "c-buyer", stage: "buyer", lastContactedAt: at(-2 * HOUR) }),
        candidate({ customerId: "c-never" }),
        expiringCandidate(),
        promiseCandidate(),
      ],
      NOW,
    );

    expect(ranked.map((row) => row.customerId)).toEqual([
      "c-promise",
      "c-expiring",
      "c-never",
      "c-buyer",
    ]);
    expect(ranked.map((row) => row.reason)).toEqual([
      "promise",
      "expiring",
      "notContacted",
      "buyer",
    ]);
  });

  it("does not use the promise bucket beyond 60 minutes", () => {
    const ranked = rankHomeCandidates(
      [
        candidate({
          customerId: "c-later-promise",
          promise: { slotAt: at(2 * HOUR), status: "scheduled" },
          gift: { expiresAt: at(5 * HOUR), usedAt: null },
          lastContactedAt: at(-HOUR),
        }),
      ],
      NOW,
    );
    expect(ranked.map((row) => row.reason)).toEqual(["expiring"]);
  });

  it("keeps a just-missed promise in the promise bucket", () => {
    const ranked = rankHomeCandidates(
      [promiseCandidate({ promise: { slotAt: at(-90 * 60 * 1000), status: "scheduled" } })],
      NOW,
    );
    expect(ranked[0]?.reason).toBe("promise");
  });

  it("ignores a gift expiring later than six hours", () => {
    const ranked = rankHomeCandidates(
      [
        candidate({
          gift: { expiresAt: at(7 * HOUR), usedAt: null },
          lastContactedAt: at(-HOUR),
        }),
      ],
      NOW,
    );
    expect(ranked).toEqual([]);
  });

  it("does not treat a fresh visitor as overdue 'never contacted'", () => {
    const fresh = candidate({ customerId: "c-fresh", createdAt: at(-2 * HOUR) });
    expect(rankHomeCandidate(fresh, NOW)).toBeNull();

    const overdue = candidate({ customerId: "c-overdue", createdAt: at(-25 * HOUR) });
    expect(rankHomeCandidate(overdue, NOW)?.reason).toBe("notContacted");
  });

  it("needs exactly the documented 24h for a never-contacted customer", () => {
    const boundary = candidate({
      customerId: "c-boundary",
      createdAt: at(-HOME_NOT_CONTACTED_MIN_HOURS * HOUR),
    });
    expect(rankHomeCandidate(boundary, NOW)?.reason).toBe("notContacted");
  });

  it("does not call a contacted customer 'not contacted'", () => {
    expect(
      rankHomeCandidate(
        candidate({ lastContactedAt: at(-30 * HOUR), hasContactedOutcome: false }),
        NOW,
      ),
    ).toBeNull();
    expect(
      rankHomeCandidate(
        candidate({ lastContactedAt: null, hasContactedOutcome: true }),
        NOW,
      ),
    ).toBeNull();
  });

  it("breaks ties by the earliest deadline, then id", () => {
    const sameSlot = at(20 * 60 * 1000);
    const ranked = rankHomeCandidates(
      [
        promiseCandidate({
          customerId: "c-b",
          promise: { slotAt: sameSlot, status: "scheduled" },
          createdAt: at(-3 * DAY),
        }),
        promiseCandidate({
          customerId: "c-a",
          promise: { slotAt: sameSlot, status: "scheduled" },
          createdAt: at(-3 * DAY),
        }),
        promiseCandidate({
          customerId: "c-sooner",
          promise: { slotAt: at(10 * 60 * 1000), status: "scheduled" },
          createdAt: at(-DAY),
        }),
      ],
      NOW,
    );
    expect(ranked.map((row) => row.customerId)).toEqual(["c-sooner", "c-a", "c-b"]);
  });

  it("respects the candidate limit", () => {
    const rows = Array.from({ length: 5 }, (_, index) =>
      candidate({ customerId: `c-${index}`, createdAt: at(-(25 + index) * HOUR) }),
    );
    expect(rankHomeCandidates(rows, NOW, 2)).toHaveLength(2);
  });
});

describe("test-row exclusion", () => {
  it("never ranks a test or deleted customer", () => {
    expect(isEligibleHomeCandidate(candidate({ isTest: true }))).toBe(false);
    expect(isEligibleHomeCandidate(candidate({ deletedAt: at(-HOUR) }))).toBe(false);
    expect(isEligibleHomeCandidate(candidate())).toBe(true);

    const ranked = rankHomeCandidates(
      [
        promiseCandidate({ customerId: "c-test", isTest: true }),
        promiseCandidate({ customerId: "c-deleted", deletedAt: at(-HOUR) }),
        expiringCandidate({ customerId: "c-real" }),
      ],
      NOW,
    );
    expect(ranked.map((row) => row.customerId)).toEqual(["c-real"]);
  });

  it("does not let a test row win even with the top priority", () => {
    const ranked = rankHomeCandidates(
      [
        promiseCandidate({ customerId: "c-test", isTest: true }),
        candidate({ customerId: "c-buyer", stage: "buyer", lastContactedAt: at(-HOUR) }),
      ],
      NOW,
    );
    expect(ranked.map((row) => row.customerId)).toEqual(["c-buyer"]);
  });
});

describe("Home empty state", () => {
  it("shows the next action when one exists", () => {
    expect(resolveHomeMode({ hasAction: true, visitorsToday: 0 })).toBe("action");
  });

  it("uses the calm all-done state when visitors exist but nothing is actionable", () => {
    expect(resolveHomeMode({ hasAction: false, visitorsToday: 12 })).toBe("allDone");
  });

  it("uses the scan/poster empty state when no visitor was captured today", () => {
    expect(resolveHomeMode({ hasAction: false, visitorsToday: 0 })).toBe("empty");
  });
});

describe("48-hour return rate math", () => {
  it("stays empty while there is no completed sample", () => {
    const rate = computeReturnRate({ completed: 0, returned: 0 });
    expect(rate).toMatchObject({
      completed: 0,
      returned: 0,
      percent: null,
      ready: false,
      minSample: HOME_RETURN_RATE_MIN_SAMPLE,
    });
    expect(remainingReturnSample(rate)).toBe(10);
  });

  it("withholds the rate below n=10 and shows it at n=10", () => {
    const below = computeReturnRate({ completed: 9, returned: 4 });
    expect(below.ready).toBe(false);
    expect(below.percent).toBe(44);
    expect(remainingReturnSample(below)).toBe(1);

    const ready = computeReturnRate({ completed: 10, returned: 4 });
    expect(ready.ready).toBe(true);
    expect(ready.percent).toBe(40);
    expect(remainingReturnSample(ready)).toBe(0);
  });

  it("rounds to whole percent like the owner reads it", () => {
    expect(computeReturnRate({ completed: 3, returned: 1 }).percent).toBe(33);
    expect(computeReturnRate({ completed: 3, returned: 2 }).percent).toBe(67);
    expect(computeReturnRate({ completed: 10, returned: 10 }).percent).toBe(100);
  });

  it("clamps bad input instead of inventing a percentage", () => {
    expect(computeReturnRate({ completed: 10, returned: 12 }).returned).toBe(10);
    expect(computeReturnRate({ completed: -5, returned: -2 })).toMatchObject({
      completed: 0,
      returned: 0,
      percent: null,
    });
  });
});

/**
 * DESIGN-QA P1-8 / P1-5 regression guards (source-level).
 *
 * The counts are already covered by the pure tests above; these pin the two
 * decisions the rendered screen must keep: the visitor line has its own label
 * (never the screen title), the arrival list has its own empty line (never the
 * visitors' one), and the primary CTA is not `truncate`d at 320 px.
 */
describe("Home surface contracts (DESIGN-QA P1-5/P1-8)", () => {
  it("labels the day's visitors separately from the outcome list", () => {
    expect(HOME_PAGE).toContain("copy.today.todayLabel");
    expect(HOME_PAGE).toContain("copy.today.latest");
    expect(HOME_PAGE).toContain("copy.today.emptyResults");
    // The subtitle must not reuse the screen title as the visitor label.
    expect(HOME_PAGE).not.toContain("{copy.today.title}: {formatVisitors");
  });

  it("never truncates the primary next-action CTA label", () => {
    expect(NEXT_ACTION).not.toMatch(/<span className="truncate">/);
    // The action row wraps the secondary action instead of clipping the CTA.
    expect(NEXT_ACTION).toContain("flex flex-wrap items-stretch gap-2");
    expect(NEXT_ACTION).toContain("grow shrink basis-40");
  });
});

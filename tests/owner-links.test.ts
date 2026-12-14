import { describe, expect, it, vi } from "vitest";

// The owner read models are server modules; only their pure exports are used
// here (no database call is made at import time).
vi.mock("server-only", () => ({}));

import { HOME_COUNTER_SEGMENTS } from "@/lib/db/queries/owner/home";
import {
  SEGMENT_KEYS,
  peopleSegmentHref,
  seedSegment,
  type SegmentKey,
} from "@/lib/db/queries/segments";

/**
 * Home's three tiles must be real People filter links (D2 §3 fixes the v2 dead
 * stat strip). They reuse E5's seeded segment contract, so the tile number and
 * the filtered list can never drift apart.
 */
describe("Home counter links", () => {
  it("maps every counter to a seeded People segment", () => {
    const keys = Object.values(HOME_COUNTER_SEGMENTS);
    expect(keys).toEqual(["expiring12", "notContacted24", "promisesToday"]);
    for (const key of keys) {
      expect(SEGMENT_KEYS).toContain(key);
      const seeded = seedSegment(key);
      expect(seeded, key).not.toBeNull();
      expect(seeded?.filter.rules.length, key).toBeGreaterThan(0);
    }
  });

  it("links to `/shop/people?segment=…` with no customer data in the URL", () => {
    for (const key of Object.values(HOME_COUNTER_SEGMENTS) as SegmentKey[]) {
      const href = peopleSegmentHref(key);
      expect(href).toBe(`/shop/people?segment=${key}`);
      expect(href).not.toMatch(/\+?\d{6,}/);
      expect(href).not.toMatch(/%D8|%D9/);
    }
  });
});

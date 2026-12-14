import { afterEach, describe, expect, it, vi } from "vitest";

import {
  AB_COOKIE,
  AB_COOKIE_MAX_AGE_SECONDS,
  ATTEMPT_COOKIE,
  ATTEMPT_MAX_AGE_SECONDS,
  CLAIM_EXPERIMENT,
  createAttemptId,
  forcedVariant,
  parseAttemptId,
  parseVariantCookie,
  resolveVariant,
} from "@/lib/funnel/experiment";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("claim attempt + A/B cookies (D1 §10)", () => {
  it("creates a 32-lowercase-hex attempt id", () => {
    const id = createAttemptId();
    expect(id).toMatch(/^[a-f0-9]{32}$/);
    expect(createAttemptId()).not.toBe(id);
  });

  it("parses only well-formed attempt ids", () => {
    const id = createAttemptId();
    expect(parseAttemptId(id)).toBe(id);
    expect(parseAttemptId(id.toUpperCase())).toBeNull();
    expect(parseAttemptId("abc")).toBeNull();
    expect(parseAttemptId(undefined)).toBeNull();
    expect(ATTEMPT_COOKIE).toBe("fakarni_att");
    expect(ATTEMPT_MAX_AGE_SECONDS).toBe(30 * 60);
  });

  it("assigns the sticky claim_v21.a|b arm", () => {
    expect(CLAIM_EXPERIMENT).toBe("claim_v21");
    expect(AB_COOKIE).toBe("fakarni_ab");
    expect(AB_COOKIE_MAX_AGE_SECONDS).toBe(90 * 24 * 60 * 60);
    expect(parseVariantCookie("claim_v21.a")).toBe("a");
    expect(parseVariantCookie("claim_v21.b")).toBe("b");
    expect(parseVariantCookie("claim_v21.c")).toBeNull();
    expect(parseVariantCookie("")).toBeNull();
  });

  it("resolves the arm from the cookie with B as the safe default", () => {
    vi.stubEnv("CLAIM_V21_VARIANT", "");
    expect(resolveVariant("claim_v21.a")).toBe("a");
    expect(resolveVariant("claim_v21.b")).toBe("b");
    expect(resolveVariant(undefined)).toBe("b");
    expect(resolveVariant("garbage")).toBe("b");
  });

  it("supports a no-deploy rollback to A through CLAIM_V21_VARIANT", () => {
    expect(forcedVariant(undefined)).toBeNull();
    expect(forcedVariant("a")).toBe("a");
    expect(forcedVariant("b")).toBe("b");
    expect(forcedVariant("c")).toBeNull();
    vi.stubEnv("CLAIM_V21_VARIANT", "a");
    expect(resolveVariant("claim_v21.b")).toBe("a");
  });
});

import { describe, expect, it } from "vitest";

import {
  MAX_MESSAGE_LENGTH,
  formatMetadata,
  normalizeErrorPath,
  sanitizeMetadata,
  scrubStack,
  scrubText,
  stableDigest,
} from "@/lib/observability/scrub";

describe("scrubText", () => {
  it("redacts every phone shape the shop sees", () => {
    const scrubbed = scrubText("call +213 555 12 34 56 / 05 55 12 34 56 / 0555123456 now");
    expect(scrubbed).not.toMatch(/\d/);
    expect(scrubbed.match(/\[phone\]/g)).toHaveLength(3);
  });

  it("redacts emails, tokens, secrets and names", () => {
    const scrubbed = scrubText(
      "name=Ahmed email=ahmed@example.com token=abc123secret authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJl",
    );
    expect(scrubbed).not.toContain("Ahmed");
    expect(scrubbed).not.toContain("ahmed@example.com");
    expect(scrubbed).not.toContain("abc123secret");
    expect(scrubbed).toContain("[email]");
    expect(scrubbed).toContain("[redacted]");
  });

  it("redacts Arabic-Indic phone digits and card-like tokens", () => {
    expect(scrubText("phone ٠٥٥٥١٢٣٤٥٦ end")).toContain("[id]");
    expect(scrubText("card 0123456789abcdef0123456789abcdef")).toContain("[token]");
  });

  it("collapses newlines and bounds the message", () => {
    const scrubbed = scrubText("boom\r\n  next\tline");
    expect(scrubbed).toBe("boom next line");

    // Unbroken 24+ char runs are treated as tokens, so use normal prose here.
    const long = scrubText("unexpected failure in handler ".repeat(200));
    expect(long.length).toBe(MAX_MESSAGE_LENGTH);
    expect(long.endsWith("…")).toBe(true);
  });
});

describe("scrubStack", () => {
  it("keeps newlines but scrubs phones and emails", () => {
    const stack = scrubStack(
      "Error: boom\n    at handler (/app/card/0555123456/page.js:1:1)\n    at mailto:dev@example.com",
    );
    expect(stack).toContain("\n");
    expect(stack).not.toContain("0555123456");
    expect(stack).toContain("[phone]");
    expect(stack).toContain("[email]");
  });

  it("returns null for empty stacks", () => {
    expect(scrubStack("   \n\t ")).toBeNull();
    expect(scrubStack(undefined)).toBeNull();
  });
});

describe("normalizeErrorPath", () => {
  it("strips origin, query and hash and replaces ids/tokens", () => {
    const normalized = normalizeErrorPath(
      "https://fakarni.example/ar/card/9f8c2b7e-1234-4abc-8def-0123456789ab?phone=0555123456#done",
    );
    expect(normalized).toBe("/ar/card/:id");
    expect(normalized).not.toContain("0555");

    expect(normalizeErrorPath("/shop/people/42/")).toBe("/shop/people/:id");
    expect(normalizeErrorPath("/ar/card/AbCdEfGhIjKlMnOpQrStUvWxYz12")).toBe("/ar/card/:token");
    expect(normalizeErrorPath("/api/health?token=secret")).toBe("/api/health");
    expect(normalizeErrorPath("/shop/(protected)/people/[id]")).toBe(
      "/shop/(protected)/people/[id]",
    );
  });

  it("falls back to /unknown for an absent path", () => {
    expect(normalizeErrorPath("")).toBe("/unknown");
    expect(normalizeErrorPath("   ")).toBe("/unknown");
    expect(normalizeErrorPath(null)).toBe("/unknown");
    expect(normalizeErrorPath(undefined)).toBe("/unknown");
  });
});

describe("stableDigest", () => {
  it("is stable across volatile ids but separates different failures", () => {
    const first = stableDigest([
      "/shop/people/:id",
      "Error",
      "voucher 1234 not found for customer 5678",
    ]);
    const second = stableDigest([
      "/shop/people/:id",
      "Error",
      "voucher 9999 not found for customer 1111",
    ]);
    expect(first).toBe(second);
    expect(first).toMatch(/^[0-9a-f]{32}$/);
    expect(stableDigest(["/claim", "TypeError", "boom"])).not.toBe(first);
  });
});

describe("sanitizeMetadata and formatMetadata", () => {
  it("keeps allowlisted structural facts and drops PII/unknown keys", () => {
    const metadata = sanitizeMetadata({
      method: "GET",
      status: 503,
      routeType: "route",
      name: "Ahmed",
      customerName: "Ahmed",
      phone: "0555123456",
      routePattern: "/shop/people/[id]?phone=0555123456",
      attempt: Number.POSITIVE_INFINITY,
    });

    expect(metadata).toEqual({
      method: "GET",
      routePattern: "/shop/people/[id]?phone=[phone]",
      routeType: "route",
      status: "503",
    });
    expect(Object.keys(metadata)).toEqual(["method", "routePattern", "routeType", "status"]);
    expect(formatMetadata(metadata)).toBe(
      " | meta: method=GET routePattern=/shop/people/[id]?phone=[phone] routeType=route status=503",
    );
  });

  it("is empty when there is nothing safe to store", () => {
    expect(sanitizeMetadata(null)).toEqual({});
    expect(sanitizeMetadata({ phone: "0555123456" })).toEqual({});
    expect(formatMetadata({})).toBe("");
  });
});

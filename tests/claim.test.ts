import { describe, expect, it } from "vitest";

import {
  CLAIM_IP_LIMIT,
  CLAIM_NAME_MAX_LENGTH,
  CLAIM_PHONE_LIMIT,
  claimPhoneFieldError,
  normalizeClaimName,
  resolveClaimOutcome,
  type ClaimCustomerLike,
  type ClaimOutcome,
  type ClaimVoucherLike,
} from "@/lib/domain/claim";
import { displayCustomerName } from "@/lib/domain/customer-name";
import { getCopy } from "@/lib/i18n/v2";

const NOW = new Date("2026-12-14T10:00:00Z");
const HOUR = 60 * 60 * 1000;

function voucher(overrides: Partial<ClaimVoucherLike> = {}): ClaimVoucherLike {
  return {
    issuedAt: new Date(NOW.getTime() - HOUR),
    expiresAt: new Date(NOW.getTime() + 47 * HOUR),
    usedAt: null,
    ...overrides,
  };
}

function customer(
  vouchers: ClaimVoucherLike[],
  deletedAt: string | Date | null = null,
): ClaimCustomerLike {
  return { deletedAt, vouchers };
}

function resolve(
  customerRow: ClaimCustomerLike | null,
  voucherHours = 48,
): ClaimOutcome {
  return resolveClaimOutcome({ now: NOW, voucherHours, customer: customerRow });
}

describe("resolveClaimOutcome (D1 §6)", () => {
  it("creates a customer and voucher for an unknown phone", () => {
    expect(resolve(null)).toEqual({ kind: "create", reissued: false });
  });

  it("opens the existing card for an active unused voucher", () => {
    expect(resolve(customer([voucher()]))).toEqual({
      kind: "open",
      reissued: false,
      voucher: "active",
    });
  });

  it("opens the same card for a second device with an active voucher", () => {
    const active = voucher({ issuedAt: new Date(NOW.getTime() - 2 * HOUR) });
    expect(resolve(customer([active]))).toEqual({
      kind: "open",
      reissued: false,
      voucher: "active",
    });
  });

  it("treats a double submit as the same claim (active voucher, same token)", () => {
    const claimedNow = voucher({
      issuedAt: NOW,
      expiresAt: new Date(NOW.getTime() + 48 * HOUR),
    });
    expect(resolve(customer([claimedNow]))).toMatchObject({
      kind: "open",
      reissued: false,
    });
  });

  it("re-issues an expired unused voucher outside the one-gift window", () => {
    const expired = voucher({
      issuedAt: new Date(NOW.getTime() - 72 * HOUR),
      expiresAt: new Date(NOW.getTime() - 24 * HOUR),
    });
    expect(resolve(customer([expired]))).toEqual({
      kind: "reissue",
      reissued: true,
      reason: "expired",
    });
  });

  it("treats expiry exactly at `now` as expired", () => {
    const expired = voucher({
      issuedAt: new Date(NOW.getTime() - 48 * HOUR),
      expiresAt: NOW,
    });
    expect(resolve(customer([expired]))).toEqual({
      kind: "reissue",
      reissued: true,
      reason: "expired",
    });
  });

  it("never issues a second gift after the voucher was used", () => {
    const used = voucher({ usedAt: new Date(NOW.getTime() - HOUR) });
    expect(resolve(customer([used]))).toEqual({
      kind: "gift_used",
      reissued: false,
    });
  });

  it("blocks a second gift when an older voucher was used", () => {
    const used = voucher({
      issuedAt: new Date(NOW.getTime() - 120 * HOUR),
      expiresAt: new Date(NOW.getTime() - 72 * HOUR),
      usedAt: new Date(NOW.getTime() - 100 * HOUR),
    });
    const expired = voucher({
      issuedAt: new Date(NOW.getTime() - 80 * HOUR),
      expiresAt: new Date(NOW.getTime() - 32 * HOUR),
    });
    expect(resolve(customer([expired, used]))).toEqual({
      kind: "gift_used",
      reissued: false,
    });
  });

  it("reactivates a soft-deleted customer", () => {
    expect(
      resolve(customer([voucher()], new Date(NOW.getTime() - 24 * HOUR))),
    ).toEqual({ kind: "reactivate", reissued: true, reason: "reactivated" });
  });

  it("reactivates a deleted customer even without voucher history", () => {
    expect(resolve(customer([], new Date(NOW.getTime() - 24 * HOUR)))).toEqual({
      kind: "reactivate",
      reissued: true,
      reason: "reactivated",
    });
  });

  it("window-guards an expired voucher issued inside the rolling window", () => {
    // Only reachable when settings.voucherHours grew after the voucher was
    // issued: expired but still inside the one-gift window.
    const expiredInsideWindow = voucher({
      issuedAt: new Date(NOW.getTime() - 30 * HOUR),
      expiresAt: new Date(NOW.getTime() - 6 * HOUR),
    });
    expect(resolve(customer([expiredInsideWindow]), 48)).toEqual({
      kind: "open",
      reissued: false,
      voucher: "window",
    });
  });

  it("re-issues once the rolling window has passed even if unused", () => {
    const expired = voucher({
      issuedAt: new Date(NOW.getTime() - 49 * HOUR),
      expiresAt: new Date(NOW.getTime() - HOUR),
    });
    expect(resolve(customer([expired]), 48)).toEqual({
      kind: "reissue",
      reissued: true,
      reason: "expired",
    });
  });
});

describe("claim field contract", () => {
  it("maps the phone field to empty/format/null", () => {
    expect(claimPhoneFieldError("")).toBe("empty");
    expect(claimPhoneFieldError("   ")).toBe("empty");
    expect(claimPhoneFieldError(null)).toBe("empty");
    expect(claimPhoneFieldError("0212345678")).toBe("format");
    expect(claimPhoneFieldError("12345")).toBe("format");
    for (const valid of [
      "0555123456",
      "05 55 12 34 56",
      "+213 555 12 34 56",
      "00213555123456",
      "٠٥٥٥١٢٣٤٥٦",
    ]) {
      expect(claimPhoneFieldError(valid), valid).toBeNull();
    }
  });

  it("keeps the name optional: empty and 1-char values become null", () => {
    expect(normalizeClaimName(null)).toBeNull();
    expect(normalizeClaimName("")).toBeNull();
    expect(normalizeClaimName("   ")).toBeNull();
    expect(normalizeClaimName("أ")).toBeNull();
    expect(normalizeClaimName("A")).toBeNull();
  });

  it("trims the name and truncates at 80 code points", () => {
    expect(normalizeClaimName("  أمينة  ")).toBe("أمينة");
    const long = "ل".repeat(120);
    expect(normalizeClaimName(long)).toHaveLength(CLAIM_NAME_MAX_LENGTH);
  });

  it("publishes the D1 §6 rate-limit budget", () => {
    expect(CLAIM_PHONE_LIMIT).toBe(3);
    expect(CLAIM_IP_LIMIT).toBe(600);
  });
});

describe("displayCustomerName", () => {
  it("falls back to common.unnamedVisitor for a missing name", () => {
    expect(displayCustomerName(null, "ar")).toBe(getCopy("ar").common.unnamedVisitor);
    expect(displayCustomerName("", "fr")).toBe(getCopy("fr").common.unnamedVisitor);
    expect(displayCustomerName("   ", "ar")).toBe("زائر");
    expect(displayCustomerName(undefined, "fr")).toBe("Client");
  });

  it("keeps a stored name untouched", () => {
    expect(displayCustomerName("أمينة بن علي", "ar")).toBe("أمينة بن علي");
    expect(displayCustomerName("Amina", "fr")).toBe("Amina");
  });

  it("never renders the string 'null'", () => {
    expect(displayCustomerName(null, "ar")).not.toContain("null");
    expect(displayCustomerName(null, "fr")).not.toContain("null");
  });
});

import { describe, expect, it } from "vitest";

import {
  archiveCutoff,
  isArchivable,
  resolveClaimLifecycle,
} from "@/lib/domain/lifecycle";

const NOW = new Date("2026-12-20T12:00:00.000Z");

describe("claim lifecycle resolution", () => {
  it("creates for a brand-new phone", () => {
    expect(resolveClaimLifecycle({ customer: null })).toBe("create");
  });

  it("revives a soft-deleted customer", () => {
    expect(
      resolveClaimLifecycle({
        customer: { deletedAt: NOW, archivedAt: null, latestVoucher: null },
      }),
    ).toBe("revive");
  });

  it("opens the same card while a voucher is active (no second gift)", () => {
    expect(
      resolveClaimLifecycle({
        customer: {
          deletedAt: null,
          archivedAt: null,
          latestVoucher: { state: "active", expiresAt: new Date("2026-12-21T12:00:00.000Z") },
        },
      }),
    ).toBe("open");
  });

  it("opens the used pass when the gift was already redeemed (never reissues)", () => {
    expect(
      resolveClaimLifecycle({
        customer: {
          deletedAt: null,
          archivedAt: null,
          latestVoucher: { state: "used", expiresAt: new Date("2026-12-21T12:00:00.000Z") },
        },
      }),
    ).toBe("open");
  });

  it("reissues a fresh voucher after expiry", () => {
    expect(
      resolveClaimLifecycle({
        customer: {
          deletedAt: null,
          archivedAt: null,
          latestVoucher: { state: "expired", expiresAt: new Date("2026-12-19T12:00:00.000Z") },
        },
      }),
    ).toBe("reissue");
  });

  it("reissues and un-archives a customer coming back from History", () => {
    expect(
      resolveClaimLifecycle({
        customer: {
          deletedAt: null,
          archivedAt: new Date("2026-12-10T12:00:00.000Z"),
          latestVoucher: { state: "expired", expiresAt: new Date("2026-12-01T12:00:00.000Z") },
        },
      }),
    ).toBe("reissue");
  });

  it("reissues for an existing row that never got a voucher", () => {
    expect(
      resolveClaimLifecycle({
        customer: { deletedAt: null, archivedAt: null, latestVoucher: null },
      }),
    ).toBe("reissue");
  });
});

describe("auto-archive eligibility (7 days after expiry)", () => {
  const base = {
    voucherExpiresAt: new Date("2026-12-12T12:00:00.000Z"), // 8 days before NOW
    voucherUsedAt: null as Date | null,
    hasTerminalOutcome: false,
    archivedAt: null as Date | null,
    deletedAt: null as Date | null,
  };

  it("archives an expired, unused, outcome-less customer after 7 days", () => {
    expect(isArchivable(base, NOW)).toBe(true);
  });

  it("keeps the customer visible inside the 7-day window", () => {
    expect(isArchivable({ ...base, voucherExpiresAt: new Date("2026-12-17T12:00:00.000Z") }, NOW)).toBe(false);
  });

  it("never archives used gifts, terminal outcomes, archived, or deleted rows", () => {
    expect(isArchivable({ ...base, voucherUsedAt: NOW }, NOW)).toBe(false);
    expect(isArchivable({ ...base, hasTerminalOutcome: true }, NOW)).toBe(false);
    expect(isArchivable({ ...base, archivedAt: NOW }, NOW)).toBe(false);
    expect(isArchivable({ ...base, deletedAt: NOW }, NOW)).toBe(false);
    expect(isArchivable({ ...base, voucherExpiresAt: null }, NOW)).toBe(false);
  });

  it("cutoff is exactly expiresAt + 7 days", () => {
    expect(archiveCutoff(new Date("2026-12-12T12:00:00.000Z")).toISOString()).toBe(
      "2026-12-19T12:00:00.000Z",
    );
  });
});

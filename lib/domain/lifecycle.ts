/**
 * Customer lifecycle (v4): claim resolution + auto-archive.
 *
 * - create:   unknown phone -> new customer + first voucher
 * - revive:   soft-deleted row -> fresh token + fresh voucher
 * - open:     active voucher -> same card; used gift -> same (used) card.
 *             Never a second gift while one is live or already redeemed.
 * - reissue:  latest voucher expired (or none, or archived) -> fresh
 *             voucher + plans, archive cleared. Coming back from History
 *             is a new visit, not a duplicate.
 */

export type ClaimLifecycleVoucherState = "active" | "used" | "expired";

export type ClaimLifecycleCustomer = {
  deletedAt: Date | string | null;
  archivedAt: Date | string | null;
  latestVoucher: {
    state: ClaimLifecycleVoucherState;
    expiresAt: Date | string;
  } | null;
};

export type ClaimLifecycleAction = "create" | "revive" | "open" | "reissue";

export function resolveClaimLifecycle(input: {
  customer: ClaimLifecycleCustomer | null;
}): ClaimLifecycleAction {
  const { customer } = input;
  if (!customer) return "create";
  if (customer.deletedAt) return "revive";
  if (customer.archivedAt) return "reissue";
  if (!customer.latestVoucher) return "reissue";
  if (customer.latestVoucher.state === "active") return "open";
  if (customer.latestVoucher.state === "used") return "open";
  return "reissue";
}

/** Days after voucher expiry before an unused customer auto-archives. */
export const ARCHIVE_AFTER_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export function archiveCutoff(expiresAt: Date | string, days: number = ARCHIVE_AFTER_DAYS): Date {
  const t = expiresAt instanceof Date ? expiresAt.getTime() : new Date(expiresAt).getTime();
  return new Date(t + days * DAY_MS);
}

export function isArchivable(
  input: {
    voucherExpiresAt: Date | string | null;
    voucherUsedAt: Date | string | null;
    hasTerminalOutcome: boolean;
    archivedAt: Date | string | null;
    deletedAt: Date | string | null;
  },
  now: Date = new Date(),
  days: number = ARCHIVE_AFTER_DAYS,
): boolean {
  if (input.deletedAt || input.archivedAt) return false;
  if (input.hasTerminalOutcome) return false;
  if (input.voucherUsedAt) return false;
  if (!input.voucherExpiresAt) return false;
  return now.getTime() > archiveCutoff(input.voucherExpiresAt, days).getTime();
}

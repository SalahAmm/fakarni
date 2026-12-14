import { normalizeAlgerianPhone } from "@/lib/domain/phone";

/**
 * Pure claim-resolution rules (D1 §6).
 *
 * The Server Action owns the database transaction, the advisory lock, sessions
 * and cookies; everything that decides *what a claim means* lives here so it
 * can be unit-tested without a database. Given the customer row for a
 * normalized phone (or `null`) and the shop's gift window, the outcome is one
 * of five shapes:
 *
 * - `create`      new phone → new customer, new voucher.
 * - `reactivate`  soft-deleted customer → clear `deletedAt`, new card token, new voucher.
 * - `open`        an active (or window-guarded) voucher already exists → open that card,
 *                 never overwrite the name or issue a second voucher.
 * - `gift_used`   the gift was already redeemed → never issue a second one.
 * - `reissue`     an expired, unused voucher outside the one-gift window →
 *                 new voucher + fresh reminder plans.
 *
 * The one-gift window (`settings.voucherHours`, rolling on `issuedAt`) is
 * checked after `active`/`used`, so a double submit returns the same token
 * instead of minting a second voucher, and a settings change that leaves an
 * "expired but inside the window" voucher can never mint a duplicate.
 */

export const CLAIM_NAME_MAX_LENGTH = 80;
const HOUR_MS = 60 * 60 * 1000;

/**
 * Claim rate-limit budget (D1 §6): 3 claims/hour per normalized phone, 600/h
 * per client IP. The actionable action imports these so the copy's retry
 * window and the guard cannot drift apart.
 */
export const CLAIM_PHONE_LIMIT = 3;
export const CLAIM_PHONE_WINDOW_SECONDS = 60 * 60;
export const CLAIM_PHONE_BLOCK_SECONDS = 30 * 60;
export const CLAIM_IP_LIMIT = 600;
export const CLAIM_IP_WINDOW_SECONDS = 60 * 60;
export const CLAIM_IP_BLOCK_SECONDS = 15 * 60;

export type ClaimVoucherLike = {
  issuedAt: Date | string;
  expiresAt: Date | string;
  usedAt: Date | string | null;
};

export type ClaimCustomerLike = {
  deletedAt: Date | string | null;
  /** Latest issued voucher first, as the claim query orders them. */
  vouchers: readonly ClaimVoucherLike[];
};

export type ClaimOutcome =
  | { kind: "create"; reissued: false }
  | { kind: "reactivate"; reissued: true; reason: "reactivated" }
  | {
      kind: "open";
      reissued: false;
      /** `active` = usable card; `window` = inside the one-gift window but not usable. */
      voucher: "active" | "window";
    }
  | { kind: "gift_used"; reissued: false }
  | { kind: "reissue"; reissued: true; reason: "expired" };

export type ResolveClaimInput = {
  now: Date;
  /** Rolling one-gift window in hours (`settings.voucherHours`). */
  voucherHours: number;
  customer: ClaimCustomerLike | null;
};

function time(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

function isUsed(voucher: ClaimVoucherLike, now: Date): boolean {
  return Boolean(voucher.usedAt) && time(voucher.usedAt as Date | string) <= now.getTime();
}

function isActive(voucher: ClaimVoucherLike, now: Date): boolean {
  return !voucher.usedAt && time(voucher.expiresAt) > now.getTime();
}

export function resolveClaimOutcome(input: ResolveClaimInput): ClaimOutcome {
  const { now, voucherHours, customer } = input;
  if (!customer) return { kind: "create", reissued: false };

  // A deleted customer keeps the same phone row; the claim reactivates it and
  // hands out a fresh card token so old links stop resolving.
  if (customer.deletedAt) {
    return { kind: "reactivate", reissued: true, reason: "reactivated" };
  }

  const nowMs = now.getTime();

  // Rule 2: an active unused voucher is opened, never replaced. This is also
  // the idempotent answer for a second device or a double submit.
  if (customer.vouchers.some((voucher) => isActive(voucher, now))) {
    return { kind: "open", reissued: false, voucher: "active" };
  }

  // Rule 4: a used gift is never re-issued, whatever else the row history says.
  if (customer.vouchers.some((voucher) => isUsed(voucher, now))) {
    return { kind: "gift_used", reissued: false };
  }

  // One-gift window: the newest voucher was issued inside `voucherHours`, so a
  // second voucher is refused even though the old one is no longer usable.
  const latest = customer.vouchers[0] ?? null;
  const windowMs = Math.max(0, Number.isFinite(voucherHours) ? voucherHours : 0) * HOUR_MS;
  if (latest && time(latest.issuedAt) + windowMs > nowMs) {
    return { kind: "open", reissued: false, voucher: "window" };
  }

  // Rule 3: expired, unused, outside the window → a fresh 48 h gift.
  return { kind: "reissue", reissued: true, reason: "expired" };
}

export type ClaimPhoneFieldError = "empty" | "format";

/**
 * Field-scoped phone error for the claim form island. `null` means the phone
 * normalized; the server still normalizes again and never trusts the client.
 */
export function claimPhoneFieldError(raw: string | null | undefined): ClaimPhoneFieldError | null {
  const value = (raw ?? "").trim();
  if (!value) return "empty";
  return normalizeAlgerianPhone(value) ? null : "format";
}

/**
 * The name is optional (D1 §4): trimmed, empty or shorter than two characters
 * becomes `null`; over 80 code points is truncated, never errored. The server
 * stores `null` and every surface asks `displayCustomerName` for a label.
 */
export function normalizeClaimName(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if ([...trimmed].length < 2) return null;
  return [...trimmed].slice(0, CLAIM_NAME_MAX_LENGTH).join("");
}

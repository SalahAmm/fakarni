import { asDate, hoursBetween } from "@/lib/domain/time";

export type VoucherState = "active" | "used" | "expired";

export type VoucherLike = {
  issuedAt: Date | string;
  expiresAt: Date | string;
  usedAt: Date | string | null;
};

export function voucherState(voucher: VoucherLike, now = new Date()): VoucherState {
  if (voucher.usedAt) return "used";
  if (asDate(voucher.expiresAt).getTime() <= now.getTime()) return "expired";
  return "active";
}

export function isNudgeDue(issuedAt: Date | string, now = new Date()): boolean {
  const elapsed = hoursBetween(issuedAt, now);
  return elapsed >= 3 && elapsed <= 24;
}

export function isExpiryReminderDue(
  expiresAt: Date | string,
  now = new Date(),
  windowHours = 24,
): boolean {
  const remaining = hoursBetween(now, expiresAt);
  return remaining > 0 && remaining <= windowHours;
}

export function voucherExpired(expiresAt: Date | string, now = new Date()): boolean {
  return asDate(expiresAt).getTime() <= now.getTime();
}

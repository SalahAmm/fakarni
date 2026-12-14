import type { StaffRole } from "@/lib/auth/roles";

/**
 * PIN policy — pure, unit-tested, shared by every flow that creates or changes a
 * PIN (owner setup, invite join, owner reset, own PIN change).
 *
 * Two different rules coexist deliberately (ADR 0010 / 06 §Edge cases):
 *
 * - **Verification** accepts the legacy 4–6 digit PIN so an existing owner can
 *   still open the shop and be moved onto the staff model.
 * - **Creation** always writes a 6-digit PIN and rejects the trivial ones. The
 *   pre-v2.1 audit found `pinWarning` was dead code and weak PINs were accepted;
 *   `validateNewPin` is the gate that fixes it.
 */

const LEGACY_PIN_FORMAT = /^\d{4,6}$/;const NEW_PIN_FORMAT = /^\d{6}$/;

const COMMON_PINS: ReadonlySet<string> = new Set([
  "000000",
  "111111",
  "222222",
  "333333",
  "444444",
  "555555",
  "666666",
  "777777",
  "888888",
  "999999",
  "123456",
  "654321",
  "121212",
  "112233",
  "123123",
  "0000",
  "1111",
  "2222",
  "3333",
  "4444",
  "5555",
  "6666",
  "7777",
  "8888",
  "9999",
  "1234",
  "12345",
]);

export type NewPinError = "pin_format" | "pin_weak";export type NewPinCheck = { ok: true; pin: string } | { ok: false; error: NewPinError };

/** Legacy verification format (4–6 digits). Never use this to *write* a PIN. */
export function isValidPinFormat(pin: string): boolean {
  return LEGACY_PIN_FORMAT.test(pin);
}

/** A new PIN is always exactly six digits before the weak check runs. */
export function isSixDigitPin(pin: string): boolean {
  return NEW_PIN_FORMAT.test(pin);
}

/**
 * Login verification format (design 06 §Edge cases): the legacy 4–6 digit form
 * is accepted only for the migrated owner. Managers/counter always set six
 * digits at invite/join, so a short attempt on their card is rejected before any
 * hash comparison.
 */
export function isLoginPinLengthAllowed(role: StaffRole, pin: string): boolean {
  if (!LEGACY_PIN_FORMAT.test(pin)) return false;
  return role === "owner" || NEW_PIN_FORMAT.test(pin);
}

/** True when the PIN is repeated (`111111`) or one of the well-known codes. */
export function isWeakPin(pin: string): boolean {
  if (!NEW_PIN_FORMAT.test(pin)) return false;
  if (/^(\d)\1{5}$/.test(pin)) return true;
  return COMMON_PINS.has(pin);
}

/**
 * Legacy warning helper kept for read-only callers; returns a copy error code
 * instead of user copy. `null` means acceptable for a *legacy* PIN.
 */
export function pinWarning(pin: string): string | null {
  if (!LEGACY_PIN_FORMAT.test(pin)) return "pin_format";
  if (pin.length < 6) return "pin_short";
  if (/^(\d)\1+$/.test(pin)) return "pin_repeated";
  if (COMMON_PINS.has(pin)) return "pin_common";
  return null;
}

/** The only accepted way to validate a PIN the app is about to store. */
export function validateNewPin(pin: string): NewPinCheck {
  if (!NEW_PIN_FORMAT.test(pin)) return { ok: false, error: "pin_format" };
  if (isWeakPin(pin)) return { ok: false, error: "pin_weak" };
  return { ok: true, pin };
}

export type NewPinConfirmation =
  | { ok: true; pin: string }
  | { ok: false; error: NewPinError | "pin_mismatch" };

/** Validate a new PIN plus its confirmation field in one shot. */
export function validateNewPinConfirmation(pin: string, confirmation: string): NewPinConfirmation {
  const check = validateNewPin(pin);
  if (!check.ok) return check;
  if (pin !== confirmation) return { ok: false, error: "pin_mismatch" };
  return check;
}

/** Stable scrypt salt segment for the `staff.pin_salt` column. */
export function pinSaltFromHash(pinHash: string): string {
  const parts = pinHash.split("$");
  return parts.length === 6 ? (parts[4] ?? "") : "";
}

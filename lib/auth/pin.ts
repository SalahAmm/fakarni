import "server-only";

import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

import {
  isSixDigitPin,
  isValidPinFormat,
  isWeakPin,
} from "@/lib/auth/pin-policy";

export {
  isLoginPinLengthAllowed,
  isSixDigitPin,
  isValidPinFormat,
  isWeakPin,
  pinSaltFromHash,
  pinWarning,
  validateNewPin,
  validateNewPinConfirmation,
} from "@/lib/auth/pin-policy";

export type { NewPinCheck, NewPinConfirmation, NewPinError } from "@/lib/auth/pin-policy";

/**
 * scrypt PIN hashing shared by every staff PIN write.
 *
 * Verification keeps accepting the legacy 4–6 digit form so a migrated owner is
 * never locked out; *writing* a PIN is stricter — exactly six digits, never one
 * of the trivial codes (see `pin-policy.ts`). Callers validate with
 * `validateNewPin` first; this helper refuses an unsafe PIN as the last line of
 * defence.
 */

const SCRYPT_N = 32768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 32;
const MAX_MEMORY = 64 * 1024 * 1024;

function derive(
  pin: string,
  salt: Buffer,
  keyLength: number,
  options: { N: number; r: number; p: number; maxmem: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(pin, salt, keyLength, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey as Buffer);
    });
  });
}

export async function hashPin(pin: string): Promise<string> {
  if (!isSixDigitPin(pin) || isWeakPin(pin)) {
    throw new Error("PIN must be six digits and not trivially weak");
  }
  const salt = randomBytes(16);
  const derived = await derive(pin, salt, KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: MAX_MEMORY,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("base64")}$${derived.toString("base64")}`;
}

/**
 * Verifies a legacy 4–6 digit PIN (migrated owners) and a modern 6-digit PIN.
 * The format check is intentionally the legacy one: the stored hash decides.
 */
export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  if (!isValidPinFormat(pin)) return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const n = Number.parseInt(parts[1] ?? "", 10);
  const r = Number.parseInt(parts[2] ?? "", 10);
  const p = Number.parseInt(parts[3] ?? "", 10);
  const salt = Buffer.from(parts[4] ?? "", "base64");
  const expected = Buffer.from(parts[5] ?? "", "base64");
  if (!n || !r || !p || salt.length === 0 || expected.length === 0) return false;
  try {
    const derived = await derive(pin, salt, expected.length, {
      N: n,
      r,
      p,
      maxmem: MAX_MEMORY,
    });
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

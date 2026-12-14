import { createHash, randomInt, timingSafeEqual } from "node:crypto";

/**
 * Staff invites — 24-hour, single-use, hashed at rest (ADR 0010).
 *
 * The schema stores only `code_hash`, so the hash must be deterministic to look
 * an invite up from `/shop/join?code=…`: an HMAC-style SHA-256 over the session
 * secret and the normalized six-digit code. Consumption is a single atomic
 * `UPDATE … WHERE used_at IS NULL AND expires_at > now() RETURNING`, so two
 * concurrent joins cannot both claim the same invite.
 *
 * E2 schema gap: `staff_invites` has no `used_by` column; the joined staff id and
 * role are recorded in `audit_log` instead (flagged in the task report).
 */

export const INVITE_CODE_LENGTH = 6;
export const INVITE_TTL_MS = 24 * 60 * 60 * 1000;
export const INVITE_TTL_HOURS = 24;

const INVITE_CODE_FORMAT = /^\d{6}$/;

/** Six numeric digits, zero-padded; crypto.randomInt is unbiased. */
export function generateInviteCode(): string {
  let code = "";
  for (let index = 0; index < INVITE_CODE_LENGTH; index += 1) {
    code += String(randomInt(0, 10));
  }
  return code;
}

/** Trim, strip spaces/dashes and accept only a six-digit invite code. */
export function normalizeInviteCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim().replace(/[\s-]/g, "");
  return INVITE_CODE_FORMAT.test(value) ? value : null;
}

/** Deterministic, secret-bound hash stored in `staff_invites.code_hash`. */
export function inviteCodeHash(code: string, secret: string): string {
  if (secret.length < 32) throw new Error("invite hash secret must be at least 32 characters");
  return createHash("sha256")
    .update(`${secret}:fakarni:staff-invite:v1:${code}`)
    .digest("hex");
}

export type InviteRecordLike = {
  usedAt: Date | null;
  expiresAt: Date;
};

export type InviteStatus = "usable" | "used" | "expired";

/**
 * Expiry is exclusive: an invite is closed at exactly `expires_at`. A used
 * invite is `used` even if it also expired, because replay is the more important
 * signal for the join screen.
 */
export function inviteStatus(invite: InviteRecordLike, now: Date = new Date()): InviteStatus {
  if (invite.usedAt) return "used";
  if (now.getTime() >= invite.expiresAt.getTime()) return "expired";
  return "usable";
}

export function inviteExpiryFrom(now: Date = new Date()): Date {
  return new Date(now.getTime() + INVITE_TTL_MS);
}

/** Shop-local share path; the Team page prefixes the origin. */
export function inviteSharePath(code: string): string {
  return `/shop/join?code=${encodeURIComponent(code)}`;
}

/** Constant-time comparison for two hex hashes (invite lookup is by index). */
export function equalInviteHashes(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

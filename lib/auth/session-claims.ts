import { SignJWT, jwtVerify } from "jose";

import { isStaffRole, type StaffRole } from "@/lib/auth/roles";

/**
 * JWT claims for the shop console — ADR 0010.
 *
 * `fakarni_shop` carries a staff identity:
 *   `{ sub: staffId, role, pv, sv, sid }` + standard `iss`/`aud`/`iat`/`exp`.
 *
 * `pv` is `staff.pin_version`, `sv` is `staff.session_version` and `sid` is the
 * `staff_devices.id`; a guard re-reads all three from the database on every
 * request, so bumping a version or revoking a device invalidates live sessions.
 *
 * This module has no `server-only`/`next/headers` import: the caller supplies the
 * secret, which keeps the claim contract unit-testable.
 */

export const SHOP_TOKEN_ISSUER = "fakarni";
export const SHOP_TOKEN_AUDIENCE = "fakarni-shop";
export const LEGACY_ADMIN_AUDIENCE = "fakarni-admin";

export const SHOP_SESSION_TTL_SECONDS = 60 * 60 * 12;
export const SHOP_REMEMBER_TTL_SECONDS = 60 * 60 * 24 * 7;

export type StaffSessionClaims = {
  staffId: string;
  role: StaffRole;
  pinVersion: number;
  sessionVersion: number;
  deviceId: string;
  remember: boolean;
};

/** The v2 single-owner cookie shape; read-only for one release. */
export type LegacySessionClaims = {
  pinVersion: number;
  sessionVersion: number;
  source: "admin" | "shop";
};

export type ShopTokenClaims =
  | { kind: "staff"; claims: StaffSessionClaims }
  | { kind: "legacy"; claims: LegacySessionClaims };

function secretKey(secret: string): Uint8Array {
  if (secret.length < 32) throw new Error("session secret must be at least 32 characters");
  return new TextEncoder().encode(secret);
}

function intClaim(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : 0;
}

function staffIdClaim(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export async function signStaffSessionToken(
  claims: StaffSessionClaims,
  secret: string,
  ttlSeconds: number,
): Promise<string> {
  return new SignJWT({
    role: claims.role,
    pv: claims.pinVersion,
    sv: claims.sessionVersion,
    sid: claims.deviceId,
    remember: claims.remember,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.staffId)
    .setIssuer(SHOP_TOKEN_ISSUER)
    .setAudience(SHOP_TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(secretKey(secret));
}

async function verify(
  token: string,
  secret: string,
  audience: string,
): Promise<Record<string, unknown> | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), {
      issuer: SHOP_TOKEN_ISSUER,
      audience,
    });
    return payload as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function verifyStaffSessionToken(
  token: string,
  secret: string,
): Promise<StaffSessionClaims | null> {
  const payload = await verify(token, secret, SHOP_TOKEN_AUDIENCE);
  if (!payload) return null;
  const staffId = staffIdClaim(payload.sub);
  const deviceId = typeof payload.sid === "string" ? payload.sid : null;
  const role = payload.role;
  if (!staffId || !deviceId || !isStaffRole(role)) return null;
  const pinVersion = intClaim(payload.pv);
  const sessionVersion = intClaim(payload.sv);
  if (pinVersion < 1 || sessionVersion < 1) return null;
  return {
    staffId,
    role,
    pinVersion,
    sessionVersion,
    deviceId,
    remember: payload.remember === true,
  };
}

/**
 * The pre-staff `fakarni_admin` cookie. Only accepted while the shop has not
 * been migrated yet; the guard upgrades the owner on first use.
 */
export async function verifyLegacyAdminToken(
  token: string,
  secret: string,
): Promise<LegacySessionClaims | null> {
  const payload = await verify(token, secret, LEGACY_ADMIN_AUDIENCE);
  if (!payload || payload.role !== "admin") return null;
  const pinVersion = intClaim(payload.pv);
  const sessionVersion = intClaim(payload.sv);
  if (pinVersion < 1 || sessionVersion < 1) return null;
  return { pinVersion, sessionVersion, source: "admin" };
}

/** The v2.1-pre-staff `fakarni_shop` cookie (`role: "owner"`, no `sid`). */
export async function verifyLegacyShopToken(
  token: string,
  secret: string,
): Promise<LegacySessionClaims | null> {
  const payload = await verify(token, secret, SHOP_TOKEN_AUDIENCE);
  if (!payload || payload.role !== "owner") return null;
  if (typeof payload.sub === "string" || typeof payload.sid === "string") return null;
  const pinVersion = intClaim(payload.pv);
  const sessionVersion = intClaim(payload.sv);
  if (pinVersion < 1 || sessionVersion < 1) return null;
  return { pinVersion, sessionVersion, source: "shop" };
}

/** Decode whichever shop token shape the browser presented. */
export async function readShopTokenClaims(
  token: string,
  secret: string,
): Promise<ShopTokenClaims | null> {
  const staff = await verifyStaffSessionToken(token, secret);
  if (staff) return { kind: "staff", claims: staff };
  const legacy = await verifyLegacyShopToken(token, secret);
  return legacy ? { kind: "legacy", claims: legacy } : null;
}

export function shopSessionMaxAge(remember: boolean): number {
  return remember ? SHOP_REMEMBER_TTL_SECONDS : SHOP_SESSION_TTL_SECONDS;
}

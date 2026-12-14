import "server-only";

import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

import {
  LEGACY_ADMIN_AUDIENCE,
  SHOP_TOKEN_AUDIENCE,
  SHOP_TOKEN_ISSUER,
  readShopTokenClaims,
  signStaffSessionToken,
  verifyLegacyAdminToken,
  verifyLegacyShopToken,
  type ShopTokenClaims,
  type StaffSessionClaims,
} from "@/lib/auth/session-claims";
import { getSessionSecret, getShopSessionSecret, isProduction } from "@/lib/env";

/**
 * Cookie model, v2.1 — ADR 0008 / ADR 0010 (slice E3).
 *
 * - `fakarni_customer` — the pass, path `/`, 180 d, Lax.
 * - `fakarni_shop` — the staff session, path `/shop`, 12 h (7 d remembered),
 *   Strict, audience `fakarni-shop`. Payload: `{ sub, role, pv, sv, sid }`.
 * - `fakarni_shop_device` — an opaque device id (not a credential), path
 *   `/shop`, 400 d. It lets a lock/unlock reuse the same `staff_devices` row
 *   instead of creating a new device every time the auto-lock fires; a revoked
 *   row is never reused.
 * - `fakarni_admin` — legacy v2 cookie. Read for one release so owners with an
 *   open console are not logged out by the cutover; the first successful staff
 *   login (or logout) clears it and it is never trusted after migration.
 *
 * `cookies().set/delete` only run from Server Actions / Route Handlers, so the
 * create/clear helpers below are never called during Server Component render.
 */

export const ADMIN_COOKIE = "fakarni_admin";
export const CUSTOMER_COOKIE = "fakarni_customer";
export const SHOP_COOKIE = "fakarni_shop";
export const SHOP_COOKIE_PATH = "/shop";
export const SHOP_DEVICE_COOKIE = "fakarni_shop_device";
export const SHOP_DEVICE_COOKIE_PATH = "/shop";

const ADMIN_AUDIENCE = LEGACY_ADMIN_AUDIENCE;
const CUSTOMER_AUDIENCE = "fakarni-customer";
const ADMIN_SHORT_MAX_AGE = 60 * 60 * 12;
const ADMIN_REMEMBER_MAX_AGE = 60 * 60 * 24 * 7;
const CUSTOMER_MAX_AGE = 60 * 60 * 24 * 180;
const DEVICE_MAX_AGE = 60 * 60 * 24 * 400;

function sessionKey(): Uint8Array {
  return new TextEncoder().encode(getSessionSecret());
}

export type AdminSession = {
  pinVersion: number;
  sessionVersion: number;
};

/** What the guard needs from a live staff cookie (no DB rows here). */
export type ShopSession = StaffSessionClaims;

export type CustomerSession = {
  customerId: string;
  cardToken: string;
};

/**
 * @deprecated Writes the legacy `fakarni_admin` cookie. New code must use
 * `createShopSession`; retained so an in-flight branch cannot silently break the
 * cutover.
 */
export async function createAdminSession(
  pinVersion: number,
  sessionVersion: number,
  remember = false,
): Promise<void> {
  const maxAge = remember ? ADMIN_REMEMBER_MAX_AGE : ADMIN_SHORT_MAX_AGE;
  const token = await new SignJWT({
    role: "admin",
    pv: pinVersion,
    sv: sessionVersion,
    remember,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(SHOP_TOKEN_ISSUER)
    .setAudience(ADMIN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(sessionKey());

  const store = await cookies();
  store.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export async function readAdminSession(): Promise<AdminSession | null> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  const claims = await verifyLegacyAdminToken(token, getSessionSecret());
  return claims ? { pinVersion: claims.pinVersion, sessionVersion: claims.sessionVersion } : null;
}

export async function clearAdminSession(): Promise<void> {
  const store = await cookies();
  store.delete({ name: ADMIN_COOKIE, path: "/" });
}

/**
 * Writes the `fakarni_shop` cookie for a staff member and drops the legacy
 * `fakarni_admin` cookie (one-time cutover).
 */
export async function createShopSession(
  staff: { id: string; role: StaffSessionClaims["role"]; pinVersion: number; sessionVersion: number },
  options: { deviceId: string; remember: boolean },
): Promise<void> {
  const maxAge = options.remember ? ADMIN_REMEMBER_MAX_AGE : ADMIN_SHORT_MAX_AGE;
  const token = await signStaffSessionToken(
    {
      staffId: staff.id,
      role: staff.role,
      pinVersion: staff.pinVersion,
      sessionVersion: staff.sessionVersion,
      deviceId: options.deviceId,
      remember: options.remember,
    },
    getShopSessionSecret(),
    maxAge,
  );

  const store = await cookies();
  store.set(SHOP_COOKIE, token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "strict",
    path: SHOP_COOKIE_PATH,
    maxAge,
  });
  // One-time cutover: drop the legacy cookie now that the shop cookie is set.
  store.delete({ name: ADMIN_COOKIE, path: "/" });
}

/**
 * Reads whichever shop token the browser presented, without touching the
 * database. The guard re-validates versions/device/staff state afterwards.
 *
 * A present-but-invalid `fakarni_shop` token returns `null`; it never falls back
 * to the legacy admin cookie (a broken shop token must not grant access).
 */
export async function readShopSessionClaims(): Promise<ShopTokenClaims | null> {
  const store = await cookies();
  const token = store.get(SHOP_COOKIE)?.value;
  if (token) {
    const staffClaims = await readShopTokenClaims(token, getShopSessionSecret());
    if (staffClaims) return staffClaims;
    // Legacy shop cookies were signed with SESSION_SECRET; with a dedicated
    // SHOP_SESSION_SECRET the new key will not open them, so try the old one.
    const legacyShop = await verifyLegacyShopToken(token, getSessionSecret());
    return legacyShop ? { kind: "legacy", claims: legacyShop } : null;
  }

  const adminToken = store.get(ADMIN_COOKIE)?.value;
  if (!adminToken) return null;
  const legacy = await verifyLegacyAdminToken(adminToken, getSessionSecret());
  return legacy ? { kind: "legacy", claims: legacy } : null;
}

/** Clears the shop session and the legacy admin cookie. */
export async function clearShopSession(): Promise<void> {
  const store = await cookies();
  store.delete({ name: SHOP_COOKIE, path: SHOP_COOKIE_PATH });
  store.delete({ name: ADMIN_COOKIE, path: "/" });
}

/** Auto-lock clears the session but keeps the device id for the next unlock. */
export async function clearShopSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete({ name: SHOP_COOKIE, path: SHOP_COOKIE_PATH });
  store.delete({ name: ADMIN_COOKIE, path: "/" });
}

export async function readShopDeviceCookie(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(SHOP_DEVICE_COOKIE)?.value ?? "";
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    ? value
    : null;
}

export async function writeShopDeviceCookie(deviceId: string): Promise<void> {
  const store = await cookies();
  store.set(SHOP_DEVICE_COOKIE, deviceId, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "strict",
    path: SHOP_DEVICE_COOKIE_PATH,
    maxAge: DEVICE_MAX_AGE,
  });
}

export async function clearShopDeviceCookie(): Promise<void> {
  const store = await cookies();
  store.delete({ name: SHOP_DEVICE_COOKIE, path: SHOP_DEVICE_COOKIE_PATH });
}

export async function createCustomerSession(
  customerId: string,
  cardToken: string,
): Promise<void> {
  const token = await new SignJWT({
    role: "customer",
    cid: customerId,
    ct: cardToken,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(SHOP_TOKEN_ISSUER)
    .setAudience(CUSTOMER_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${CUSTOMER_MAX_AGE}s`)
    .sign(sessionKey());

  const store = await cookies();
  store.set(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    maxAge: CUSTOMER_MAX_AGE,
  });
}

export async function readCustomerSession(): Promise<CustomerSession | null> {
  const store = await cookies();
  const token = store.get(CUSTOMER_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionKey(), {
      issuer: SHOP_TOKEN_ISSUER,
      audience: CUSTOMER_AUDIENCE,
    });
    if (payload.role !== "customer") return null;
    const customerId = typeof payload.cid === "string" ? payload.cid : null;
    const cardToken = typeof payload.ct === "string" ? payload.ct : null;
    return customerId && cardToken ? { customerId, cardToken } : null;
  } catch {
    return null;
  }
}

export async function clearCustomerSession(): Promise<void> {
  const store = await cookies();
  store.delete(CUSTOMER_COOKIE);
}

/**
 * @deprecated Use `readShopSessionClaims` (returns the raw staff/legacy claims)
 * and let the guard validate the database state. Kept for one release because
 * the customer promise detector still reads the legacy owner cookie.
 */
export function isLegacyShopSession(claims: ShopTokenClaims | null): boolean {
  return claims?.kind === "legacy";
}

export { SHOP_TOKEN_AUDIENCE, SHOP_TOKEN_ISSUER };

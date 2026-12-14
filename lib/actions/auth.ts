"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";

import { auditValues, writeAudit } from "@/lib/auth/audit";
import { requireStaff } from "@/lib/auth/guard";
import {
  hashPin,
  isLoginPinLengthAllowed,
  isValidPinFormat,
  pinSaltFromHash,
  validateNewPinConfirmation,
  verifyPin,
} from "@/lib/auth/pin";
import { safeShopNext } from "@/lib/auth/next";
import { normalizeInviteCode } from "@/lib/auth/invites";
import {
  clearShopDeviceCookie,
  clearShopSession,
  clearShopSessionCookie,
  createShopSession,
  readShopSessionClaims,
} from "@/lib/auth/session";
import {
  consumeInviteForStaff,
  hasStaffRows,
  migrateLegacyOwner,
  recordStaffLogin,
  resolveDeviceForLogin,
  verifyStaffPin,
} from "@/lib/auth/staff";
import { getSettingsRow } from "@/lib/db/queries/public";
import { getWriteDb } from "@/lib/db/write";
import { auditLog, staff, staffDevices } from "@/lib/db/schema";
import { getShopLocale } from "@/lib/shop/locale";
import {
  checkRateLimit,
  clientIpFromHeaders,
} from "@/lib/security/rate-limit";

export type LoginState = { error?: string };

export type JoinState = { error?: string };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function rateLimited(
  action: string,
  identity: string,
  overrides: { limit?: number; windowSeconds?: number } = {},
): Promise<boolean> {
  const requestHeaders = await headers();
  const rate = await checkRateLimit({
    action,
    identity: `${identity}:${clientIpFromHeaders(requestHeaders)}`,
    limit: overrides.limit ?? 5,
    windowSeconds: overrides.windowSeconds ?? 15 * 60,
    blockSeconds: 15 * 60,
  });
  return !rate.allowed;
}

async function rateLimitedGlobal(identity: string): Promise<boolean> {
  const rate = await checkRateLimit({
    action: "login-global",
    identity,
    limit: 30,
    windowSeconds: 15 * 60,
    blockSeconds: 15 * 60,
  });
  return !rate.allowed;
}

/**
 * Pre-staff cutover path: verify the single owner PIN on `settings`, create the
 * founding Owner lazily, bump the settings session version (invalidating every
 * legacy cookie) and open a staff session. The UI only offers this when no staff
 * row exists yet.
 */
async function legacyOwnerLogin(
  current: NonNullable<Awaited<ReturnType<typeof getSettingsRow>>>,
  pin: string,
  remember: boolean,
  next: string,
): Promise<LoginState> {
  if (await rateLimited("legacy-login", "owner")) return { error: "rate_limited" };
  if (await rateLimitedGlobal("shop")) return { error: "rate_limited" };
  if (!isValidPinFormat(pin)) return { error: "wrong_pin" };
  if (!(await verifyPin(pin, current.pinHash))) return { error: "wrong_pin" };

  let owner;
  try {
    owner = await migrateLegacyOwner(current);
  } catch (error) {
    console.error("legacy_owner_migration_failed", error);
    return { error: "login_failed" };
  }

  const locale = await getShopLocale();
  const deviceId = await resolveDeviceForLogin(owner.id, locale);
  await createShopSession(
    {
      id: owner.id,
      role: "owner",
      pinVersion: owner.pinVersion,
      sessionVersion: owner.sessionVersion,
    },
    { deviceId, remember },
  );
  await recordStaffLogin(owner.id);
  await writeAudit({
    action: "staff.login",
    entity: "staff",
    entityId: owner.id,
    actorStaffId: owner.id,
    meta: { source: "legacy_upgrade", deviceId },
  });
  redirect(next);
}

/**
 * Shop login (bare `/shop`, ADR 0008 + 0010).
 *
 * - With staff rows: the picker posts a `staffId` and the member's own PIN;
 *   success writes the `fakarni_shop` cookie (path `/shop`, Strict, audience
 *   `fakarni-shop`, `sub/pv/sv/sid`) and revokes the legacy cookie.
 * - Without staff rows: the legacy owner PIN creates the founding Owner.
 *
 * Rate limit: 5 failures / 15 min per staff+IP, plus a global shop circuit
 * breaker. Wrong PIN never reveals whether the account is suspended.
 */
export async function loginAction(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const current = await getSettingsRow();
  if (!current) redirect("/shop/setup");

  const pin = text(formData, "pin");
  const next = safeShopNext(text(formData, "next") || null);
  const remember = formData.get("remember") === "on";
  const configured = await hasStaffRows();
  const staffId = text(formData, "staffId");

  if (!staffId) {
    if (configured) return { error: "select_staff" };
    return legacyOwnerLogin(current, pin, remember, next);
  }

  if (!configured) return { error: "wrong_pin" };
  if (await rateLimited("staff-login", staffId)) return { error: "rate_limited" };
  if (await rateLimitedGlobal("shop")) return { error: "rate_limited" };
  if (!isValidPinFormat(pin)) return { error: "wrong_pin" };

  const result = await verifyStaffPin(staffId, pin);
  if (!result.ok) {
    return {
      error: result.reason === "inactive" || result.reason === "deleted" ? "deactivated" : "wrong_pin",
    };
  }
  // The legacy 4-digit form is only for the migrated owner; managers/counter
  // always set six digits (design 06 §Edge cases).
  if (!isLoginPinLengthAllowed(result.staff.role as "owner" | "manager" | "counter", pin)) {
    return { error: "wrong_pin" };
  }

  const role = result.staff.role === "owner" || result.staff.role === "manager" ? result.staff.role : "counter";
  const locale = await getShopLocale();
  const deviceId = await resolveDeviceForLogin(result.staff.id, locale);
  await createShopSession(
    {
      id: result.staff.id,
      role,
      pinVersion: result.staff.pinVersion,
      sessionVersion: result.staff.sessionVersion,
    },
    { deviceId, remember },
  );
  await recordStaffLogin(result.staff.id);
  await writeAudit({
    action: "staff.login",
    entity: "staff",
    entityId: result.staff.id,
    actorStaffId: result.staff.id,
    meta: { source: "pin", deviceId, remember },
  });
  redirect(next);
}

/**
 * Invite join: `/shop/join?code=…`. The invite is consumed atomically before the
 * member is created, then the new staff gets their own session and device row.
 */
export async function joinAction(
  _previousState: JoinState,
  formData: FormData,
): Promise<JoinState> {
  const current = await getSettingsRow();
  if (!current) redirect("/shop/setup");

  const code = normalizeInviteCode(text(formData, "code"));
  if (!code) return { error: "invalid" };
  if (await rateLimited("staff-join", code)) return { error: "rate_limited" };

  const name = text(formData, "name");
  if (name.length < 2 || name.length > 80) return { error: "name" };

  const pin = text(formData, "pin");
  const confirmation = text(formData, "pinConfirm");
  const check = validateNewPinConfirmation(pin, confirmation);
  if (!check.ok) {
    return {
      error:
        check.error === "pin_mismatch"
          ? "pin_mismatch"
          : check.error === "pin_weak"
            ? "pin_weak"
            : "pin_format",
    };
  }

  const pinHash = await hashPin(check.pin);
  const result = await consumeInviteForStaff({ code, name, pinHash });
  if (!result.ok) {
    return {
      error:
        result.reason === "expired"
          ? "expired"
          : result.reason === "used" || result.reason === "race"
            ? "used"
            : "invalid",
    };
  }

  const locale = await getShopLocale();
  const deviceId = await resolveDeviceForLogin(result.staff.id, locale);
  await createShopSession(
    {
      id: result.staff.id,
      role: result.staff.role === "manager" ? "manager" : "counter",
      pinVersion: result.staff.pinVersion,
      sessionVersion: result.staff.sessionVersion,
    },
    { deviceId, remember: false },
  );
  await recordStaffLogin(result.staff.id);
  redirect("/shop");
}

async function revokeCurrentDevice(): Promise<void> {
  const claims = await readShopSessionClaims();
  if (!claims || claims.kind !== "staff") return;
  try {
    await getWriteDb()
      .update(staffDevices)
      .set({ revokedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(staffDevices.id, claims.claims.deviceId),
          eq(staffDevices.staffId, claims.claims.staffId),
          isNull(staffDevices.revokedAt),
        ),
      );
    await writeAudit({
      action: "staff.logout",
      entity: "staff",
      entityId: claims.claims.staffId,
      actorStaffId: claims.claims.staffId,
      meta: { deviceId: claims.claims.deviceId },
    });
  } catch (error) {
    console.error("staff_logout_revoke_failed", error);
  }
}

export async function logoutAction(): Promise<void> {
  await revokeCurrentDevice();
  await clearShopSession();
  await clearShopDeviceCookie();
  redirect("/shop/login");
}

/**
 * Auto-lock / «قفل للعميل»: clears the session cookie but keeps the device
 * cookie so the unlock reuses the same `staff_devices` row instead of creating a
 * new device on every lock.
 */
export async function lockAdminAction(): Promise<void> {
  await clearShopSessionCookie();
  redirect("/shop/login?locked=1");
}

/**
 * Change your own PIN. Any role may change their own PIN, but the current PIN is
 * required; the owner changes a staff PIN only from Team (never the reverse).
 * Both versions bump so every other device is logged out.
 */
export async function changePinAction(
  _previousState: { error?: string; success?: boolean },
  formData: FormData,
): Promise<{ error?: string; success?: boolean }> {
  const context = await requireStaff();
  if (await rateLimited("change-pin", context.staff.id)) return { error: "rate_limited" };

  const currentPin = text(formData, "currentPin");
  const newPin = text(formData, "newPin");
  const confirmPin = text(formData, "confirmPin");

  if (!(await verifyPin(currentPin, context.staff.pinHash))) return { error: "wrong_pin" };
  const check = validateNewPinConfirmation(newPin, confirmPin);
  if (!check.ok) {
    return {
      error:
        check.error === "pin_mismatch"
          ? "pin_mismatch"
          : check.error === "pin_weak"
            ? "pin_format"
            : "pin_format",
    };
  }

  const pinHash = await hashPin(check.pin);
  const now = new Date();
  await getWriteDb().transaction(async (tx) => {
    await tx
      .update(staff)
      .set({
        pinHash,
        pinSalt: pinSaltFromHash(pinHash),
        pinVersion: context.staff.pinVersion + 1,
        sessionVersion: context.staff.sessionVersion + 1,
        updatedAt: now,
      })
      .where(eq(staff.id, context.staff.id));
    await tx.insert(auditLog).values(
      auditValues({
        action: "staff.pin.changed",
        entity: "staff",
        entityId: context.staff.id,
        actorStaffId: context.staff.id,
        meta: { source: "self", pinVersion: context.staff.pinVersion + 1 },
      }),
    );
  });

  await clearShopSession();
  await clearShopDeviceCookie();
  redirect("/shop/login?changed=1");
}

/** Kept for callers that still read the single-owner settings row (login page). */
export async function getLegacyOwnerSettings() {
  return getSettingsRow();
}

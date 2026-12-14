"use server";

import { refresh } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";

import { auditValues } from "@/lib/auth/audit";
import { isForbiddenError, requireStaff } from "@/lib/auth/guard";
import {
  generateInviteCode,
  inviteCodeHash,
  inviteExpiryFrom,
  inviteSharePath,
  INVITE_TTL_HOURS,
} from "@/lib/auth/invites";
import { hashPin, validateNewPin } from "@/lib/auth/pin";
import { isAssignableStaffRole, type StaffRole } from "@/lib/auth/roles";
import { getStaffById } from "@/lib/auth/staff";
import { getSessionSecret } from "@/lib/env";
import { getShopLocale } from "@/lib/shop/locale";
import { formatExpiry } from "@/lib/i18n/v2";
import { getWriteDb } from "@/lib/db/write";
import { auditLog, staff, staffDevices, staffInvites } from "@/lib/db/schema";
import {
  checkRateLimit,
  clientIpFromHeaders,
} from "@/lib/security/rate-limit";
import { headers } from "next/headers";

/**
 * Owner-only Team mutations (ADR 0010): invites, roles, suspension, PIN reset and
 * device revocation. Every action calls `requireStaff("owner")` server-side and
 * writes its audit row in the same transaction as the mutation; the UI is not a
 * security boundary.
 *
 * Safety rules encoded here:
 * - the owner's own role/active/PIN is never changed from Team;
 * - a staff PIN reset always bumps `pin_version` + `session_version` and revokes
 *   every device of that staff (they must sign in again);
 * - an invite code is shown once (only its hash is stored) and expires in 24 h.
 */

export type StaffActionState = {
  error?: string;
  success?: boolean;
};

export type InviteActionState = StaffActionState & {
  invite?: {
    code: string;
    role: StaffRole;
    expiresAt: string;
    expiresLabel: string;
    joinPath: string;
    ttlHours: number;
  };
};

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function actorError(): Promise<StaffActionState> {
  return { error: "forbidden" };
}

async function rateLimitOwnerAction(action: string, actorId: string, limit: number, windowSeconds: number) {
  const requestHeaders = await headers();
  const rate = await checkRateLimit({
    action,
    identity: `${actorId}:${clientIpFromHeaders(requestHeaders)}`,
    limit,
    windowSeconds,
    blockSeconds: windowSeconds,
  });
  return !rate.allowed;
}

async function loadTarget(staffId: string) {
  if (!staffId) return null;
  return getStaffById(staffId);
}

export async function createInviteAction(
  _previousState: InviteActionState,
  formData: FormData,
): Promise<InviteActionState> {
  let context;
  try {
    context = await requireStaff("owner");
  } catch (error) {
    if (isForbiddenError(error)) return actorError();
    throw error;
  }
  if (await rateLimitOwnerAction("staff-invite", context.staff.id, 10, 60 * 60)) {
    return { error: "rate_limited" };
  }

  const role = text(formData, "role");
  if (!isAssignableStaffRole(role)) return { error: "role" };

  const code = generateInviteCode();
  const codeHash = inviteCodeHash(code, getSessionSecret());
  const now = new Date();
  const expiresAt = inviteExpiryFrom(now);

  try {
    await getWriteDb().transaction(async (tx) => {
      const inserted = await tx
        .insert(staffInvites)
        .values({
          codeHash,
          role,
          createdById: context.staff.id,
          expiresAt,
        })
        .returning({ id: staffInvites.id });
      const invite = inserted[0];
      if (!invite) throw new Error("invite_not_created");
      await tx.insert(auditLog).values(
        auditValues({
          action: "staff.invite.created",
          entity: "staff_invite",
          entityId: invite.id,
          actorStaffId: context.staff.id,
          meta: { role, expiresAt: expiresAt.toISOString(), ttlHours: INVITE_TTL_HOURS },
        }),
      );
    });
  } catch (error) {
    console.error("staff_invite_create_failed", error);
    return { error: "failed" };
  }

  refresh();
  const locale = await getShopLocale();
  return {
    success: true,
    invite: {
      code,
      role,
      expiresAt: expiresAt.toISOString(),
      expiresLabel: formatExpiry(locale, expiresAt),
      joinPath: inviteSharePath(code),
      ttlHours: INVITE_TTL_HOURS,
    },
  };
}

export async function revokeInviteAction(
  _previousState: StaffActionState,
  formData: FormData,
): Promise<StaffActionState> {
  let context;
  try {
    context = await requireStaff("owner");
  } catch (error) {
    if (isForbiddenError(error)) return actorError();
    throw error;
  }
  const inviteId = text(formData, "inviteId");
  if (!inviteId) return { error: "invalid" };

  try {
    await getWriteDb().transaction(async (tx) => {
      const deleted = await tx
        .delete(staffInvites)
        .where(and(eq(staffInvites.id, inviteId), isNull(staffInvites.usedAt)))
        .returning({ id: staffInvites.id });
      if (!deleted[0]) throw new Error("invite_not_found");
      await tx.insert(auditLog).values(
        auditValues({
          action: "staff.invite.revoked",
          entity: "staff_invite",
          entityId: inviteId,
          actorStaffId: context.staff.id,
          meta: { source: "team" },
        }),
      );
    });
  } catch (error) {
    console.error("staff_invite_revoke_failed", error);
    return { error: "failed" };
  }
  refresh();
  return { success: true };
}

export async function setStaffRoleAction(
  _previousState: StaffActionState,
  formData: FormData,
): Promise<StaffActionState> {
  let context;
  try {
    context = await requireStaff("owner");
  } catch (error) {
    if (isForbiddenError(error)) return actorError();
    throw error;
  }

  const staffId = text(formData, "staffId");
  const role = text(formData, "role");
  if (!isAssignableStaffRole(role)) return { error: "role" };
  const target = await loadTarget(staffId);
  if (!target) return { error: "not_found" };
  if (target.id === context.staff.id || target.role === "owner") {
    return { error: "owner_protected" };
  }

  try {
    await getWriteDb().transaction(async (tx) => {
      const updated = await tx
        .update(staff)
        .set({
          role,
          sessionVersion: target.sessionVersion + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(staff.id, target.id), eq(staff.role, target.role)))
        .returning({ id: staff.id });
      if (!updated[0]) throw new Error("staff_changed_concurrently");
      await tx.insert(auditLog).values(
        auditValues({
          action: "staff.role.changed",
          entity: "staff",
          entityId: target.id,
          actorStaffId: context.staff.id,
          meta: { from: target.role, to: role },
        }),
      );
    });
  } catch (error) {
    console.error("staff_role_change_failed", error);
    return { error: "failed" };
  }
  refresh();
  return { success: true };
}

export async function setStaffActiveAction(
  _previousState: StaffActionState,
  formData: FormData,
): Promise<StaffActionState> {
  let context;
  try {
    context = await requireStaff("owner");
  } catch (error) {
    if (isForbiddenError(error)) return actorError();
    throw error;
  }

  const staffId = text(formData, "staffId");
  const active = text(formData, "active") === "true";
  const target = await loadTarget(staffId);
  if (!target) return { error: "not_found" };
  if (target.id === context.staff.id || target.role === "owner") {
    return { error: "owner_protected" };
  }

  try {
    await getWriteDb().transaction(async (tx) => {
      const updated = await tx
        .update(staff)
        .set({
          active,
          sessionVersion: target.sessionVersion + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(staff.id, target.id), eq(staff.active, target.active)))
        .returning({ id: staff.id });
      if (!updated[0]) throw new Error("staff_changed_concurrently");
      if (!active) {
        await tx
          .update(staffDevices)
          .set({ revokedAt: new Date(), updatedAt: new Date() })
          .where(and(eq(staffDevices.staffId, target.id), isNull(staffDevices.revokedAt)));
      }
      await tx.insert(auditLog).values(
        auditValues({
          action: active ? "staff.activated" : "staff.suspended",
          entity: "staff",
          entityId: target.id,
          actorStaffId: context.staff.id,
          meta: { source: "team" },
        }),
      );
    });
  } catch (error) {
    console.error("staff_active_change_failed", error);
    return { error: "failed" };
  }
  refresh();
  return { success: true };
}

export async function resetStaffPinAction(
  _previousState: StaffActionState,
  formData: FormData,
): Promise<StaffActionState> {
  let context;
  try {
    context = await requireStaff("owner");
  } catch (error) {
    if (isForbiddenError(error)) return actorError();
    throw error;
  }
  if (await rateLimitOwnerAction("staff-reset-pin", context.staff.id, 20, 60 * 60)) {
    return { error: "rate_limited" };
  }

  const staffId = text(formData, "staffId");
  const pin = text(formData, "pin");
  if (!staffId) return { error: "not_found" };
  const target = await loadTarget(staffId);
  if (!target) return { error: "not_found" };
  // ADR 0010: the owner resets staff PINs, never their own and never another
  // owner's — the owner changes their own PIN from Settings with the current PIN.
  if (target.id === context.staff.id || target.role === "owner") {
    return { error: "owner_protected" };
  }

  const check = validateNewPin(pin);
  if (!check.ok) return { error: check.error === "pin_weak" ? "pin_weak" : "pin_format" };

  let pinHash: string;
  try {
    pinHash = await hashPin(check.pin);
  } catch {
    return { error: "pin_format" };
  }

  try {
    await getWriteDb().transaction(async (tx) => {
      await tx
        .update(staff)
        .set({
          pinHash,
          pinSalt: pinHash.split("$")[4] ?? "",
          pinVersion: target.pinVersion + 1,
          sessionVersion: target.sessionVersion + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(staff.id, target.id), eq(staff.pinVersion, target.pinVersion)));
      await tx
        .update(staffDevices)
        .set({ revokedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(staffDevices.staffId, target.id), isNull(staffDevices.revokedAt)));
      await tx.insert(auditLog).values(
        auditValues({
          action: "staff.pin.reset",
          entity: "staff",
          entityId: target.id,
          actorStaffId: context.staff.id,
          meta: { source: "owner", pinVersion: target.pinVersion + 1 },
        }),
      );
    });
  } catch (error) {
    console.error("staff_pin_reset_failed", error);
    return { error: "failed" };
  }
  refresh();
  return { success: true };
}

export async function revokeStaffDeviceAction(
  _previousState: StaffActionState,
  formData: FormData,
): Promise<StaffActionState> {
  let context;
  try {
    // Any role may revoke their own device; only the owner may revoke someone
    // else's. The target check below enforces that distinction.
    context = await requireStaff();
  } catch (error) {
    if (isForbiddenError(error)) return actorError();
    throw error;
  }

  const deviceId = text(formData, "deviceId");
  if (!deviceId) return { error: "invalid" };

  const rows = await getWriteDb()
    .select({ id: staffDevices.id, staffId: staffDevices.staffId, revokedAt: staffDevices.revokedAt })
    .from(staffDevices)
    .where(eq(staffDevices.id, deviceId))
    .limit(1);
  const device = rows[0];
  if (!device) return { error: "not_found" };

  const isOwner = context.staff.role === "owner";
  if (!isOwner && device.staffId !== context.staff.id) return { error: "forbidden" };

  try {
    await getWriteDb().transaction(async (tx) => {
      await tx
        .update(staffDevices)
        .set({ revokedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(staffDevices.id, device.id), isNull(staffDevices.revokedAt)));
      await tx.insert(auditLog).values(
        auditValues({
          action: "staff.device.revoked",
          entity: "staff_device",
          entityId: device.id,
          actorStaffId: context.staff.id,
          meta: { staffId: device.staffId, source: isOwner ? "owner" : "self" },
        }),
      );
    });
  } catch (error) {
    console.error("staff_device_revoke_failed", error);
    return { error: "failed" };
  }
  refresh();
  return { success: true };
}

export async function revokeAllStaffDevicesAction(
  _previousState: StaffActionState,
  formData: FormData,
): Promise<StaffActionState> {
  let context;
  try {
    context = await requireStaff("owner");
  } catch (error) {
    if (isForbiddenError(error)) return actorError();
    throw error;
  }

  const staffId = text(formData, "staffId");
  const target = await loadTarget(staffId);
  if (!target) return { error: "not_found" };

  try {
    await getWriteDb().transaction(async (tx) => {
      const revoked = await tx
        .update(staffDevices)
        .set({ revokedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(staffDevices.staffId, target.id), isNull(staffDevices.revokedAt)))
        .returning({ id: staffDevices.id });
      await tx
        .update(staff)
        .set({ sessionVersion: target.sessionVersion + 1, updatedAt: new Date() })
        .where(eq(staff.id, target.id));
      await tx.insert(auditLog).values(
        auditValues({
          action: "staff.device.revoked_all",
          entity: "staff",
          entityId: target.id,
          actorStaffId: context.staff.id,
          meta: { devices: revoked.length, source: "team" },
        }),
      );
    });
  } catch (error) {
    console.error("staff_devices_revoke_all_failed", error);
    return { error: "failed" };
  }
  refresh();
  return { success: true };
}

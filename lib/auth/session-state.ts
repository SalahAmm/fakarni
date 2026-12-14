import { isStaffRole, type StaffRole } from "@/lib/auth/roles";

/**
 * Pure session validation — the rules the guard applies to a decoded cookie.
 *
 * The JWT is only a signed *claim*; the guard re-reads the staff row and the
 * device row and re-checks them here on every request. Keeping the decision pure
 * makes the "version bump / device revoke / role change" matrix unit-testable
 * without a database.
 */

export type StaffRowLike = {
  id: string;
  role: string;
  active: boolean;
  deletedAt: Date | null;
  pinVersion: number;
  sessionVersion: number;
};

export type DeviceRowLike = {
  id: string;
  staffId: string;
  revokedAt: Date | null;
};

export type StaffClaimsLike = {
  staffId: string;
  role: StaffRole;
  pinVersion: number;
  sessionVersion: number;
  deviceId: string;
};

export type StaffSessionInvalidReason =
  | "staff_missing"
  | "staff_mismatch"
  | "staff_inactive"
  | "staff_deleted"
  | "pin_version_mismatch"
  | "session_version_mismatch"
  | "role_changed"
  | "device_missing"
  | "device_revoked";

export type StaffSessionEvaluation =
  | { ok: true; role: StaffRole }
  | { ok: false; reason: StaffSessionInvalidReason };

/**
 * Order matters: an existing session is judged against the database, and any
 * mismatch invalidates it. Role is the last check because a role change usually
 * also bumps `session_version`; both paths force a re-login.
 */
export function evaluateStaffSession(input: {
  claims: StaffClaimsLike;
  staff: StaffRowLike | null;
  device: DeviceRowLike | null;
}): StaffSessionEvaluation {
  const { claims, staff, device } = input;

  if (!staff) return { ok: false, reason: "staff_missing" };
  if (staff.id !== claims.staffId) return { ok: false, reason: "staff_mismatch" };
  if (staff.deletedAt) return { ok: false, reason: "staff_deleted" };
  if (!staff.active) return { ok: false, reason: "staff_inactive" };
  if (staff.pinVersion !== claims.pinVersion) {
    return { ok: false, reason: "pin_version_mismatch" };
  }
  if (staff.sessionVersion !== claims.sessionVersion) {
    return { ok: false, reason: "session_version_mismatch" };
  }
  if (!isStaffRole(staff.role)) return { ok: false, reason: "role_changed" };
  if (staff.role !== claims.role) return { ok: false, reason: "role_changed" };

  if (!device) return { ok: false, reason: "device_missing" };
  if (device.staffId !== claims.staffId) return { ok: false, reason: "device_missing" };
  if (device.revokedAt) return { ok: false, reason: "device_revoked" };

  return { ok: true, role: staff.role };
}

export type LegacyRowLike = {
  pinVersion: number;
  sessionVersion: number;
};

export type LegacySessionEvaluation =
  | { ok: true }
  | { ok: false; reason: "already_migrated" | "versions_mismatch" };

/**
 * The legacy `fakarni_admin`/old `fakarni_shop` token is accepted only while the
 * shop has not been migrated to staff. Once a `staff` row exists it is never
 * trusted for role checks again (ADR 0010).
 */
export function evaluateLegacySession(input: {
  claims: LegacyRowLike;
  settings: LegacyRowLike;
  staffRowsExist: boolean;
}): LegacySessionEvaluation {
  if (input.staffRowsExist) return { ok: false, reason: "already_migrated" };
  if (input.claims.pinVersion !== input.settings.pinVersion) {
    return { ok: false, reason: "versions_mismatch" };
  }
  if (input.claims.sessionVersion !== input.settings.sessionVersion) {
    return { ok: false, reason: "versions_mismatch" };
  }
  return { ok: true };
}

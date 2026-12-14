import "server-only";

import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { headers } from "next/headers";

import { auditValues } from "@/lib/auth/audit";
import { deviceLabel } from "@/lib/auth/devices";
import { inviteCodeHash, inviteStatus, type InviteStatus } from "@/lib/auth/invites";
import {
  foundingOwnerValues,
  legacyMigrationVersions,
} from "@/lib/auth/legacy";
import { hashPin, verifyPin } from "@/lib/auth/pin";
import { isAssignableStaffRole, isStaffRole, type StaffRole } from "@/lib/auth/roles";
import {
  readShopDeviceCookie,
  writeShopDeviceCookie,
} from "@/lib/auth/session";
import { getSessionSecret } from "@/lib/env";
import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import {
  auditLog,
  settings,
  staff,
  staffDevices,
  staffInvites,
  type Settings,
  type Staff,
} from "@/lib/db/schema";
import type { Locale } from "@/lib/domain/locales";

/**
 * Staff directory, login verification and the legacy-owner migration — the
 * database side of ADR 0010. The guard owns session validation; this module owns
 * the writes that create/rotate identities.
 *
 * Schema gaps carried as flagged follow-ups (E2 did not add these columns):
 * - `staff_invites.used_by` — the joined staff id is recorded in `audit_log`.
 * - `staff.legacy_owner` marker — migration idempotency uses a transaction-scoped
 *   advisory lock plus a staff-row recheck.
 * - `settings.recovery_code_hash` — the printed recovery code is not persisted
 *   yet; operator recovery is the only shipped recovery path (scripts/staff-recover.ts).
 */

export type ActiveStaff = {
  id: string;
  name: string;
  role: StaffRole;
  active: boolean;
  lastLoginAt: Date | null;
};

function asRole(value: string): StaffRole | null {
  return isStaffRole(value) ? value : null;
}

export type InviteLookup =
  | { ok: true; role: StaffRole; status: InviteStatus; expiresAt: Date }
  | { ok: false; reason: "invalid" | "expired" | "used" | "role" };

/**
 * Public (pre-auth) invite lookup for `/shop/join?code=…`: only the role and the
 * usability status leave this function — never the code hash or the creator.
 */
export async function getInviteByCode(
  code: string,
  now: Date = new Date(),
): Promise<InviteLookup> {
  const codeHash = inviteCodeHash(code, getSessionSecret());
  const rows = await getReadDb()
    .select({
      role: staffInvites.role,
      expiresAt: staffInvites.expiresAt,
      usedAt: staffInvites.usedAt,
    })
    .from(staffInvites)
    .where(eq(staffInvites.codeHash, codeHash))
    .limit(1);
  const invite = rows[0];
  if (!invite) return { ok: false, reason: "invalid" };
  if (!isAssignableStaffRole(invite.role)) return { ok: false, reason: "role" };
  const status = inviteStatus({ usedAt: invite.usedAt, expiresAt: invite.expiresAt }, now);
  if (status !== "usable") return { ok: false, reason: status };
  return { ok: true, role: invite.role, status, expiresAt: invite.expiresAt };
}

/** The login picker: active, non-deleted staff only. Never returns a hash. */
export async function listActiveStaff(): Promise<ActiveStaff[]> {
  const rows = await getReadDb()
    .select({
      id: staff.id,
      name: staff.name,
      role: staff.role,
      active: staff.active,
      lastLoginAt: staff.lastLoginAt,
    })
    .from(staff)
    .where(and(eq(staff.active, true), isNull(staff.deletedAt)))
    .orderBy(desc(staff.role), asc(staff.name));

  return rows.flatMap((row) => {
    const role = asRole(row.role);
    return role ? [{ ...row, role }] : [];
  });
}

/** True once the shop has any staff row (the legacy fallback then stops). */
export async function hasStaffRows(): Promise<boolean> {
  const rows = await getReadDb().select({ id: staff.id }).from(staff).limit(1);
  return rows.length > 0;
}

export async function getStaffById(staffId: string): Promise<Staff | null> {
  if (!/^[0-9a-f-]{36}$/i.test(staffId)) return null;
  const rows = await getReadDb().select().from(staff).where(eq(staff.id, staffId)).limit(1);
  return rows[0] ?? null;
}

export type StaffPinVerification =
  | { ok: true; staff: Staff }
  | { ok: false; reason: "not_found" | "inactive" | "deleted" | "wrong_pin" };

/**
 * PIN check for a staff card. The PIN is verified before the active/deleted
 * state is revealed, so a wrong PIN never confirms whether an id is suspended.
 */
export async function verifyStaffPin(
  staffId: string,
  pin: string,
): Promise<StaffPinVerification> {
  const row = await getStaffById(staffId);
  if (!row) return { ok: false, reason: "not_found" };
  const valid = await verifyPin(pin, row.pinHash);
  if (!valid) return { ok: false, reason: "wrong_pin" };
  if (row.deletedAt) return { ok: false, reason: "deleted" };
  if (!row.active) return { ok: false, reason: "inactive" };
  const role = asRole(row.role);
  if (!role) return { ok: false, reason: "inactive" };
  return { ok: true, staff: row };
}

export async function recordStaffLogin(staffId: string): Promise<void> {
  const now = new Date();
  await getWriteDb()
    .update(staff)
    .set({ lastLoginAt: now, updatedAt: now })
    .where(eq(staff.id, staffId));
}

/**
 * Finds (or creates) the device row this browser will use. The device cookie is
 * not a credential: it only lets a lock → unlock reuse the same row; the PIN is
 * always required. A revoked row is never reused.
 */
export async function resolveDeviceForLogin(
  staffId: string,
  locale: Locale,
): Promise<string> {
  const db = getWriteDb();
  const now = new Date();
  const existingId = await readShopDeviceCookie();
  const requestHeaders = await headers();
  const userAgent = requestHeaders.get("user-agent")?.slice(0, 300) ?? null;

  if (existingId) {
    const rows = await db
      .select({ id: staffDevices.id })
      .from(staffDevices)
      .where(
        and(
          eq(staffDevices.id, existingId),
          eq(staffDevices.staffId, staffId),
          isNull(staffDevices.revokedAt),
        ),
      )
      .limit(1);
    const existing = rows[0];
    if (existing) {
      await db
        .update(staffDevices)
        .set({ lastSeenAt: now, updatedAt: now })
        .where(eq(staffDevices.id, existing.id));
      return existing.id;
    }
  }

  const inserted = await db
    .insert(staffDevices)
    .values({
      staffId,
      label: deviceLabel(userAgent, locale, now),
      userAgent,
      lastSeenAt: now,
    })
    .returning({ id: staffDevices.id });
  const device = inserted[0];
  if (!device) throw new Error("device_not_created");
  await writeShopDeviceCookie(device.id);
  return device.id;
}

/**
 * Lazily creates the founding Owner from `settings.pin_*` — idempotent.
 *
 * ADR 0010 wants an `ON CONFLICT` backfill, but E2's `staff` table has no
 * `legacy_owner` marker. A transaction-scoped advisory lock plus a re-check is
 * the equivalent guarantee: concurrent first requests serialise and only one
 * inserts the Owner.
 */
export async function ensureFoundingOwner(settingsRow: Settings): Promise<Staff> {
  const db = getWriteDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('fakarni.founding_owner'))`);
    const owners = await tx
      .select()
      .from(staff)
      .where(and(eq(staff.role, "owner"), eq(staff.active, true), isNull(staff.deletedAt)))
      .orderBy(asc(staff.createdAt))
      .limit(1);
    const existingOwner = owners[0];
    if (existingOwner) return existingOwner;

    const anyRows = await tx.select({ id: staff.id }).from(staff).limit(1);
    if (anyRows.length > 0) {
      // Staff exist but no usable Owner: operator recovery is required, never a
      // silent second Owner (ADR 0010 "no anonymous operator path").
      throw new Error("founding_owner_missing");
    }

    const values = foundingOwnerValues(settingsRow);
    const inserted = await tx.insert(staff).values(values).returning();
    const owner = inserted[0];
    if (!owner) throw new Error("founding_owner_not_created");
    await tx.insert(auditLog).values(
      auditValues({
        action: "staff.legacy_owner.created",
        entity: "staff",
        entityId: owner.id,
        actorStaffId: owner.id,
        meta: { source: "legacy_migration", pinVersion: owner.pinVersion },
      }),
    );
    return owner;
  });
}

/**
 * Sign-in with the legacy owner PIN while no staff row exists: creates the
 * founding Owner, bumps the settings session version (the one-time cutover
 * logout that invalidates every `fakarni_admin` token) and returns the Owner row
 * the caller will open a staff session for.
 *
 * The PIN is verified by the caller before this runs; if another request has
 * already migrated concurrently, the existing Owner is returned unchanged.
 */
export async function migrateLegacyOwner(settingsRow: Settings): Promise<Staff> {
  const db = getWriteDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('fakarni.founding_owner'))`);

    const owners = await tx
      .select()
      .from(staff)
      .where(and(eq(staff.role, "owner"), eq(staff.active, true), isNull(staff.deletedAt)))
      .orderBy(asc(staff.createdAt))
      .limit(1);
    const existingOwner = owners[0];
    if (existingOwner) return existingOwner;

    const anyRows = await tx.select({ id: staff.id }).from(staff).limit(1);
    if (anyRows.length > 0) throw new Error("founding_owner_missing");

    const versions = legacyMigrationVersions(settingsRow);
    const values = foundingOwnerValues(settingsRow);
    const inserted = await tx
      .insert(staff)
      .values({ ...values, sessionVersion: versions.ownerSessionVersion })
      .returning();
    const owner = inserted[0];
    if (!owner) throw new Error("founding_owner_not_created");

    await tx
      .update(settings)
      .set({ sessionVersion: versions.settingsSessionVersion, updatedAt: new Date() })
      .where(eq(settings.id, 1));
    await tx.insert(auditLog).values(
      auditValues({
        action: "staff.legacy_owner.migrated",
        entity: "staff",
        entityId: owner.id,
        actorStaffId: owner.id,
        meta: {
          source: "legacy_login",
          settingsSessionVersion: versions.settingsSessionVersion,
        },
      }),
    );
    return owner;
  });
}

export type InviteJoinInput = {
  code: string;
  name: string;
  pinHash: string;
};

export type InviteJoinResult =
  | { ok: true; staff: Staff; inviteId: string }
  | { ok: false; reason: "invalid" | "expired" | "used" | "race" | "role" };

/**
 * Atomically consumes a 24-hour single-use invite and creates the staff member.
 *
 * The `UPDATE … WHERE used_at IS NULL AND expires_at > now()` is the serialization
 * point: a replay or a second concurrent join gets `race`, never a second staff
 * row. `staff_invites.used_by` is missing from the E2 schema, so the new staff id
 * and the invite id are written to `audit_log` instead.
 */
export async function consumeInviteForStaff(
  input: InviteJoinInput,
): Promise<InviteJoinResult> {
  const db = getWriteDb();
  const codeHash = inviteCodeHash(input.code, getSessionSecret());
  const now = new Date();

  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(staffInvites)
      .where(eq(staffInvites.codeHash, codeHash))
      .limit(1);
    const invite = rows[0];
    if (!invite) return { ok: false, reason: "invalid" } as const;
    if (!isAssignableStaffRole(invite.role)) return { ok: false, reason: "role" } as const;

    const status: InviteStatus = inviteStatus(
      { usedAt: invite.usedAt, expiresAt: invite.expiresAt },
      now,
    );
    if (status === "used") return { ok: false, reason: "used" } as const;
    if (status === "expired") return { ok: false, reason: "expired" } as const;

    const consumed = await tx
      .update(staffInvites)
      .set({ usedAt: now, updatedAt: now })
      .where(
        and(
          eq(staffInvites.id, invite.id),
          isNull(staffInvites.usedAt),
          gt(staffInvites.expiresAt, now),
        ),
      )
      .returning({ id: staffInvites.id });
    if (!consumed[0]) return { ok: false, reason: "race" } as const;

    const pinSalt = input.pinHash.split("$")[4] ?? "";
    const inserted = await tx
      .insert(staff)
      .values({
        name: input.name,
        role: invite.role,
        pinHash: input.pinHash,
        pinSalt,
        active: true,
        pinVersion: 1,
        sessionVersion: 1,
      })
      .returning();
    const created = inserted[0];
    if (!created) throw new Error("staff_not_created");

    await tx.insert(auditLog).values(
      auditValues({
        action: "staff.invite.joined",
        entity: "staff",
        entityId: created.id,
        actorStaffId: created.id,
        meta: { inviteId: invite.id, role: invite.role, source: "invite" },
      }),
    );
    return { ok: true, staff: created, inviteId: invite.id } as const;
  });
}

export type TeamDevice = {
  id: string;
  staffId: string;
  label: string;
  lastSeenAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
};

export type TeamInvite = {
  id: string;
  role: StaffRole;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  status: InviteStatus;
};

export type TeamStaffMember = {
  id: string;
  name: string;
  role: StaffRole;
  active: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  devices: TeamDevice[];
};

export type TeamSnapshot = {
  members: TeamStaffMember[];
  invites: TeamInvite[];
};

/**
 * One read for the Team page: members (with their non-revoked devices), plus the
 * last invites with their display status. Never includes PIN hashes or secrets.
 */
export async function getTeamSnapshot(now: Date = new Date()): Promise<TeamSnapshot> {
  const db = getReadDb();
  const [memberRows, deviceRows, inviteRows] = await Promise.all([
    db
      .select({
        id: staff.id,
        name: staff.name,
        role: staff.role,
        active: staff.active,
        lastLoginAt: staff.lastLoginAt,
        createdAt: staff.createdAt,
      })
      .from(staff)
      .where(isNull(staff.deletedAt))
      .orderBy(desc(staff.role), asc(staff.name)),
    db
      .select({
        id: staffDevices.id,
        staffId: staffDevices.staffId,
        label: staffDevices.label,
        lastSeenAt: staffDevices.lastSeenAt,
        revokedAt: staffDevices.revokedAt,
        createdAt: staffDevices.createdAt,
      })
      .from(staffDevices)
      .where(isNull(staffDevices.revokedAt))
      .orderBy(desc(staffDevices.lastSeenAt)),
    db
      .select({
        id: staffInvites.id,
        role: staffInvites.role,
        createdAt: staffInvites.createdAt,
        expiresAt: staffInvites.expiresAt,
        usedAt: staffInvites.usedAt,
      })
      .from(staffInvites)
      .orderBy(desc(staffInvites.createdAt))
      .limit(24),
  ]);

  const devicesByStaff = new Map<string, TeamDevice[]>();
  for (const device of deviceRows) {
    const list = devicesByStaff.get(device.staffId) ?? [];
    list.push(device);
    devicesByStaff.set(device.staffId, list);
  }

  const members = memberRows.flatMap((row) => {
    const role = asRole(row.role);
    if (!role) return [];
    return [
      {
        ...row,
        role,
        devices: devicesByStaff.get(row.id) ?? [],
      },
    ];
  });

  const invites = inviteRows.flatMap((row) => {
    const role = asRole(row.role);
    if (!role) return [];
    return [
      {
        ...row,
        role,
        status: inviteStatus({ usedAt: row.usedAt, expiresAt: row.expiresAt }, now),
      },
    ];
  });

  return { members, invites };
}

export { hashPin };

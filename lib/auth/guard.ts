import "server-only";

import { and, eq, isNull, lt, or } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { readShopSessionClaims } from "@/lib/auth/session";
import {
  evaluateLegacySession,
  evaluateStaffSession,
} from "@/lib/auth/session-state";
import { ensureFoundingOwner } from "@/lib/auth/staff";
import { SHOP_PATH_HEADER, shopLoginHref } from "@/lib/auth/next";
import {
  authorizeStaffRole,
  isStaffRole,
  normalizeRequiredRole,
  roleAtLeast,
  type StaffRole,
} from "@/lib/auth/roles";
import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import { getSettingsRow } from "@/lib/db/queries/public";
import { staff, staffDevices, type Settings, type Staff } from "@/lib/db/schema";

export const SHOP_HOME = "/shop";
export const SHOP_LOGIN = "/shop/login";
export const SHOP_SETUP = "/shop/setup";

const DEVICE_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Thrown when an authenticated staff member is below the required role. Server
 * actions that need a typed error catch this; pages use `requireStaffPage` so a
 * counter who opens an owner URL lands on Home instead of an error boundary.
 */
export class ForbiddenError extends Error {
  readonly code = "forbidden";
  readonly requiredRole: StaffRole;
  readonly actualRole: StaffRole;

  constructor(requiredRole: StaffRole, actualRole: StaffRole) {
    super(`forbidden: requires ${requiredRole}`);
    this.name = "ForbiddenError";
    this.requiredRole = requiredRole;
    this.actualRole = actualRole;
  }
}

export function isForbiddenError(error: unknown): error is ForbiddenError {
  return error instanceof ForbiddenError;
}

export type ShopContext = {
  /** The database row; `role` is re-validated before it is trusted. */
  staff: Staff;
  settings: Settings;
  /** `legacy` means the owner is using the pre-staff cookie during cutover. */
  session: { kind: "staff"; deviceId: string } | { kind: "legacy" };
};

async function touchDevice(deviceId: string): Promise<void> {
  const now = new Date();
  const staleBefore = new Date(now.getTime() - DEVICE_TOUCH_INTERVAL_MS);
  try {
    await getWriteDb()
      .update(staffDevices)
      .set({ lastSeenAt: now, updatedAt: now })
      .where(
        and(
          eq(staffDevices.id, deviceId),
          or(isNull(staffDevices.lastSeenAt), lt(staffDevices.lastSeenAt, staleBefore)),
        ),
      );
  } catch (error) {
    // A failed last-seen update never blocks the console read.
    console.error("staff_device_touch_failed", error);
  }
}

/**
 * Resolves the current shop session to a staff row, or `null`.
 *
 * Every request re-checks: staff active/not deleted, `pin_version`,
 * `session_version`, JWT role === database role, and device not revoked (ADR
 * 0010). A legacy `fakarni_admin`/old `fakarni_shop` cookie is only accepted
 * while the shop has no staff rows; the founding Owner is created lazily and the
 * next request forces the staff login ("one forced logout at cutover").
 */
export async function getShopContext(): Promise<ShopContext | null> {
  const settingsRow = await getSettingsRow();
  if (!settingsRow) return null;

  const claims = await readShopSessionClaims();
  if (!claims) return null;

  if (claims.kind === "staff") {
    const db = getReadDb();
    const [staffRows, deviceRows] = await Promise.all([
      db.select().from(staff).where(eq(staff.id, claims.claims.staffId)).limit(1),
      db
        .select({
          id: staffDevices.id,
          staffId: staffDevices.staffId,
          revokedAt: staffDevices.revokedAt,
        })
        .from(staffDevices)
        .where(eq(staffDevices.id, claims.claims.deviceId))
        .limit(1),
    ]);
    const staffRow = staffRows[0] ?? null;
    const evaluation = evaluateStaffSession({
      claims: claims.claims,
      staff: staffRow,
      device: deviceRows[0] ?? null,
    });
    if (!evaluation.ok || !staffRow) return null;
    await touchDevice(claims.claims.deviceId);
    return {
      staff: staffRow,
      settings: settingsRow,
      session: { kind: "staff", deviceId: claims.claims.deviceId },
    };
  }

  // Legacy cookie: only valid before migration, and only while its pin/session
  // versions still match the single-owner settings row.
  const db = getReadDb();
  const staffRows = await db.select({ id: staff.id }).from(staff).limit(1);
  const evaluation = evaluateLegacySession({
    claims: claims.claims,
    settings: settingsRow,
    staffRowsExist: staffRows.length > 0,
  });
  if (!evaluation.ok) return null;

  try {
    const owner = await ensureFoundingOwner(settingsRow);
    return { staff: owner, settings: settingsRow, session: { kind: "legacy" } };
  } catch (error) {
    console.error("founding_owner_migration_failed", error);
    return null;
  }
}

/**
 * Where to send a request that has no valid shop session. `proxy.ts` stamps the
 * requested `/shop` path on the request, so a deep link keeps its target through
 * the PIN wall instead of dropping to the bare Home URL (QA-RUN-2 follow-up).
 */
async function loginRedirectUrl(): Promise<string> {
  try {
    const requestHeaders = await headers();
    return shopLoginHref(requestHeaders.get(SHOP_PATH_HEADER));
  } catch {
    // No request scope (e.g. a unit test) — the bare gate still works.
    return SHOP_LOGIN;
  }
}

/**
 * `owner >= manager >= counter`. Server actions call this before any read/write;
 * a missing session redirects to the PIN wall, an insufficient role throws
 * `ForbiddenError` (403 semantics) so no mutation can run.
 *
 * The UI may hide unauthorized controls, but this guard is authoritative.
 */
export async function requireStaff(
  required: StaffRole | readonly StaffRole[] = "counter",
): Promise<ShopContext> {
  const context = await getShopContext();
  if (!context) redirect(await loginRedirectUrl());

  const requiredRole = normalizeRequiredRole(required);
  const actual: StaffRole = isStaffRole(context.staff.role) ? context.staff.role : "counter";
  const authorization = authorizeStaffRole(actual, requiredRole);
  if (!authorization.ok) throw new ForbiddenError(requiredRole, actual);
  return context;
}

/** Page variant: an insufficient role lands on Home instead of an error page. */
export async function requireStaffPage(
  required: StaffRole | readonly StaffRole[] = "counter",
): Promise<ShopContext> {
  try {
    return await requireStaff(required);
  } catch (error) {
    if (isForbiddenError(error)) redirect(SHOP_HOME);
    throw error;
  }
}

/**
 * Owner-level alias kept for existing call sites (E4/E5/E7 during integration).
 * It returns the settings row exactly like the pre-staff guard did.
 */
export async function requireAdmin(): Promise<Settings> {
  const context = await requireStaff("owner");
  return context.settings;
}

/**
 * Route-handler variant (CSV export): returns settings only for a live owner
 * session, `null` otherwise so the handler can answer 401/403 without redirect.
 */
export async function getValidAdminSettings(): Promise<Settings | null> {
  const context = await getShopContext();
  if (!context) return null;
  const role: StaffRole = isStaffRole(context.staff.role) ? context.staff.role : "counter";
  return roleAtLeast(role, "owner") ? context.settings : null;
}

/**
 * Staff roles and the permission matrix — ADR 0010, `docs/design/v2-1/06-staff-auth.md`.
 *
 * This module is deliberately dependency-free (no `server-only`, no database) so
 * the matrix is unit-testable and can be imported by server actions, guards and
 * read-only UI alike. It is the single source of truth for "is this role allowed
 * to do X": the UI may hide a control, but the server guard is authoritative.
 */

export const staffRoles = ["counter", "manager", "owner"] as const;

export type StaffRole = (typeof staffRoles)[number];

/** Higher rank includes every capability of the ranks below it. */
export const STAFF_ROLE_RANK: Record<StaffRole, number> = {
  counter: 1,
  manager: 2,
  owner: 3,
};

export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === "string" && (staffRoles as readonly string[]).includes(value);
}

/**
 * `owner >= manager >= counter`. A role can always do what its own rank allows;
 * a higher rank inherits the lower ones.
 */
export function roleAtLeast(actual: StaffRole, required: StaffRole): boolean {
  return STAFF_ROLE_RANK[actual] >= STAFF_ROLE_RANK[required];
}

/**
 * Capabilities from the ADR 0010 matrix. Names are stable identifiers, not copy.
 *
 * - Counter: Home/Today, Scan, outcomes and customer reads, manual WhatsApp and
 *   queue confirmation, add visitor/promise.
 * - Manager: everything Counter has, plus filters/segments/bulk messaging,
 *   campaigns/automations/templates, New/Poster, visitor export, Insights.
 * - Owner: everything Manager has, plus shop/gift/messages settings, Team,
 *   invites, devices, staff PIN reset, data deletion, Cloud/spend cap/kill switch.
 *
 * The matrix in the design doc lists "Poster/new/export" under Manager while
 * "Data delete/CSV export" sits under Owner. The split kept here is: a manager
 * may export the filtered list they can already read; the owner-only data
 * capability is the full data delete (and any future bulk customer-data export).
 */
export type StaffCapability =
  | "today.read"
  | "scan.use"
  | "visitors.read"
  | "visitors.create"
  | "outcomes.write"
  | "promises.write"
  | "queue.contact"
  | "filters.use"
  | "segments.manage"
  | "bulk.send"
  | "campaigns.manage"
  | "automations.manage"
  | "templates.manage"
  | "poster.print"
  | "visitors.export"
  | "insights.read"
  | "settings.shop"
  | "settings.messaging"
  | "team.manage"
  | "devices.manage"
  | "staff.resetPin"
  | "data.delete"
  | "data.export"
  | "cloud.manage"
  | "killSwitch.toggle";

/** Minimum role required for a capability. Anything not listed is owner-only. */
export const CAPABILITY_MIN_ROLE: Record<StaffCapability, StaffRole> = {
  "today.read": "counter",
  "scan.use": "counter",
  "visitors.read": "counter",
  "visitors.create": "counter",
  "outcomes.write": "counter",
  "promises.write": "counter",
  "queue.contact": "counter",
  "filters.use": "manager",
  "segments.manage": "manager",
  "bulk.send": "manager",
  "campaigns.manage": "manager",
  "automations.manage": "manager",
  "templates.manage": "manager",
  "poster.print": "manager",
  "visitors.export": "manager",
  "insights.read": "manager",
  "settings.shop": "owner",
  "settings.messaging": "owner",
  "team.manage": "owner",
  "devices.manage": "owner",
  "staff.resetPin": "owner",
  "data.delete": "owner",
  "data.export": "owner",
  "cloud.manage": "owner",
  "killSwitch.toggle": "owner",
};

export function can(role: StaffRole, capability: StaffCapability): boolean {
  return roleAtLeast(role, CAPABILITY_MIN_ROLE[capability]);
}

/** The capabilities a role holds, for read-only UI such as the Team page. */
export function capabilitiesOf(role: StaffRole): StaffCapability[] {
  return (Object.keys(CAPABILITY_MIN_ROLE) as StaffCapability[]).filter((capability) =>
    can(role, capability),
  );
}

export type RoleAuthorization =
  | { ok: true; role: StaffRole }
  | { ok: false; reason: "forbidden"; required: StaffRole; actual: StaffRole };

/**
 * Pure guard decision used by `requireStaff`/`requireStaffAction`. Keeping the
 * decision here (instead of inside the server-only guard) makes the role matrix
 * and the "no privilege escalation" rule testable without a database.
 */
export function authorizeStaffRole(
  actual: StaffRole,
  required: StaffRole,
): RoleAuthorization {
  return roleAtLeast(actual, required)
    ? { ok: true, role: actual }
    : { ok: false, reason: "forbidden", required, actual };
}

/**
 * Normalizes `requireStaff(role)` arguments.
 *
 * The ADR signature is one minimum role (`owner >= manager >= counter`). Some
 * integration call sites naturally list the allowed roles
 * (`requireStaff(["owner", "manager"])`); because the hierarchy is total, "any
 * of these roles" is equivalent to "at least the lowest-ranked one". An empty
 * list fails closed at `owner` (nobody below owner passes), and unknown strings
 * are ignored.
 */
export function normalizeRequiredRole(
  required: StaffRole | readonly StaffRole[],
): StaffRole {
  if (typeof required === "string") return required;
  const roles = (required as readonly unknown[]).filter((role): role is StaffRole =>
    isStaffRole(role),
  );
  if (roles.length === 0) return "owner";
  return roles.reduce((lowest, role) =>
    STAFF_ROLE_RANK[role] < STAFF_ROLE_RANK[lowest] ? role : lowest,
  );
}

/** Roles the Team page can assign to an existing member or a new invite. */
export const ASSIGNABLE_STAFF_ROLES = ["counter", "manager"] as const;

export type AssignableStaffRole = (typeof ASSIGNABLE_STAFF_ROLES)[number];

export function isAssignableStaffRole(value: unknown): value is AssignableStaffRole {
  return (
    typeof value === "string" &&
    (ASSIGNABLE_STAFF_ROLES as readonly string[]).includes(value)
  );
}

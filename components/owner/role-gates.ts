/**
 * Read-only UI gates for the shop RBAC surfaces (ADR 0010, `06-staff-auth.md`).
 *
 * The server guards stay authoritative: every Server Action re-derives the real
 * actor through `requireStaff(...)` and the People/segments data layer re-applies
 * `bulkPolicyForRole`. This module only decides what a role may *see*, so a
 * counter never gets a control the server would refuse and a manager never gets
 * an owner-only action.
 *
 * It is deliberately dependency-free (no `server-only`, no database, `roles.ts`
 * only) so the server pages and the client islands can share one mapping, and
 * the pure table is unit-tested here.
 */

import { can, roleAtLeast, type StaffRole } from "@/lib/auth/roles";

/** What each role sees on `/shop/people`. Mirrors `bulkPolicyForRole` (E5). */
export type PeopleGates = {
  /** Filter builder, rule removal and the filter sheet (`filters.use`). */
  filter: boolean;
  /** Selection mode / BulkBar at all — any bulk capability enables it. */
  select: boolean;
  tag: boolean;
  /** CSV export of the selection (`visitors.export`, manager+). */
  export: boolean;
  /** Bulk customer soft delete (`data.delete`, owner only). */
  remove: boolean;
  /** People → Messages audience handoff (`bulk.send`, manager+). */
  message: boolean;
  /** Saved-segment chips (`segments.manage`, manager+). */
  segments: boolean;
};

export function peopleGates(role: StaffRole): PeopleGates {
  const filter = can(role, "filters.use");
  const tag = can(role, "segments.manage");
  const exportCsv = can(role, "visitors.export");
  const remove = can(role, "data.delete");
  const message = can(role, "bulk.send");
  return {
    filter,
    // Filtering without a bulk action has no selection bar; the matrix gives
    // manager+ both, so this is a data-driven guard rather than a role check.
    select: tag || exportCsv || remove || message,
    tag,
    export: exportCsv,
    remove,
    message,
    segments: tag,
  };
}

/** What each role sees on `/shop/visitors`. */
export type VisitorGates = {
  /** The `/shop/new` screen is manager+ (D2 §1/§9); a counter adds via Scan. */
  create: boolean;
  /** The contacts CSV route is manager+ (`visitors.export`). */
  export: boolean;
  /** Visitor soft delete is owner only (`data.delete`). */
  delete: boolean;
};

export function visitorGates(role: StaffRole): VisitorGates {
  return {
    create: roleAtLeast(role, "manager"),
    export: can(role, "visitors.export"),
    delete: can(role, "data.delete"),
  };
}

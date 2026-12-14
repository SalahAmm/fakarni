import "server-only";

import { getWriteDb } from "@/lib/db/write";
import { auditLog } from "@/lib/db/schema";

/**
 * Audit rows (ADR 0010: "every staff mutation writes `audit_log` with the
 * actor"). `actor_staff_id` is nullable only for legacy rows and operator
 * recovery, where the actor is recorded as the operator in `meta.source`.
 *
 * The `auditValues` builder is used inside the same transaction as the mutation
 * so a failed audit write rolls the mutation back — the caller surfaces an error
 * and the action can be retried instead of silently missing audit history.
 */

export type AuditEntry = {
  action: string;
  entity: string;
  entityId?: string | null;
  actorStaffId?: string | null;
  meta?: Record<string, unknown>;
};

export type AuditInsert = typeof auditLog.$inferInsert;

export function auditValues(entry: AuditEntry): AuditInsert {
  return {
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId ?? null,
    actorStaffId: entry.actorStaffId ?? null,
    meta: entry.meta ?? null,
  };
}

/**
 * Best-effort audit for flows that must not fail on a logging hiccup (login),
 * and for operator recovery where there is no staff session. Transactional
 * mutations use `auditValues` inside their transaction instead.
 */
export async function writeAudit(entry: AuditEntry): Promise<boolean> {
  try {
    await getWriteDb().insert(auditLog).values(auditValues(entry));
    return true;
  } catch (error) {
    console.error("audit_write_failed", entry.action, error);
    return false;
  }
}

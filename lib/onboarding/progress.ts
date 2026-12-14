import "server-only";

import { and, desc, eq, inArray, isNull } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { auditLog, customers, outcomes, staff, staffInvites, vouchers } from "@/lib/db/schema";
import {
  EMPTY_ONBOARDING_FACTS,
  ONBOARDING_AUDIT_ACTIONS,
  computeOnboardingProgress,
  type OnboardingFacts,
  type OnboardingProgress,
} from "@/lib/onboarding/state";

/**
 * Real-row onboarding progress (D2 §8 / D5 §8).
 *
 * Nothing here is local-only: every step is read back from the rows it wrote.
 * The demo pass is the single `customers.is_test` row, so a test card can never
 * leak into the live queues or metrics (D5 §15); its creation audit row is what
 * keeps step 2 done after `cleanupTestRowsAction` soft-deletes the row.
 */

export type OnboardingDemoPass = {
  customerId: string;
  publicToken: string;
  /** `onboarding.testBadge` is display copy; this is the stored row name. */
  name: string;
  phone: string;
  /** Expiry of the newest demo voucher, ISO, when one exists. */
  expiresAt: string | null;
  /** True while the newest demo voucher is still live (safe to open/scan). */
  cardActive: boolean;
};

export type OnboardingView = {
  progress: OnboardingProgress;
  demo: OnboardingDemoPass | null;
  /** Raw facts, kept for tests/diagnostics; never rendered. */
  facts: OnboardingFacts;
};

type MarkerRow = { action: string; createdAt: Date };

/** Newest timestamp per action, because `audit_log` keeps every write. */
function latestByAction(rows: MarkerRow[]): Map<string, Date> {
  const latest = new Map<string, Date>();
  for (const row of rows) {
    if (!latest.has(row.action)) latest.set(row.action, row.createdAt);
  }
  return latest;
}

function latestTimestamp(rows: Array<{ createdAt: Date }>): Date | null {
  return rows[0]?.createdAt ?? null;
}

/**
 * Progress for one staff member. The demo/outcome rows are shop-wide (there is
 * one demo pass per shop), the lock proof is per staff because step 6 is «this
 * phone locked and this phone got back in».
 */
export async function getOnboardingProgress(staffId: string): Promise<OnboardingView> {
  const db = getReadDb();

  const [demoRows, markerRows, lockRows, loginRows, outcomeRows, staffRows, inviteRows] =
    await Promise.all([
      db
        .select({
          id: customers.id,
          publicToken: customers.publicToken,
          name: customers.name,
          phone: customers.phone,
          createdAt: customers.createdAt,
        })
        .from(customers)
        .where(and(eq(customers.isTest, true), isNull(customers.deletedAt)))
        .orderBy(desc(customers.createdAt))
        .limit(1),
      db
        .select({ action: auditLog.action, createdAt: auditLog.createdAt })
        .from(auditLog)
        .where(
          inArray(auditLog.action, [
            ONBOARDING_AUDIT_ACTIONS.posterPrinted,
            ONBOARDING_AUDIT_ACTIONS.demoCreated,
            ONBOARDING_AUDIT_ACTIONS.whatsappTested,
          ]),
        )
        .orderBy(desc(auditLog.createdAt))
        .limit(60),
      // Step 6 needs the *latest* lock and the *latest* login separately: a
      // single page of mixed rows could drop the lock after many logins and
      // wrongly regress a completed step.
      db
        .select({ createdAt: auditLog.createdAt })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.action, ONBOARDING_AUDIT_ACTIONS.locked),
            eq(auditLog.actorStaffId, staffId),
          ),
        )
        .orderBy(desc(auditLog.createdAt))
        .limit(1),
      db
        .select({ createdAt: auditLog.createdAt })
        .from(auditLog)
        .where(and(eq(auditLog.action, "staff.login"), eq(auditLog.actorStaffId, staffId)))
        .orderBy(desc(auditLog.createdAt))
        .limit(1),
      db
        .select({ createdAt: outcomes.createdAt })
        .from(outcomes)
        .innerJoin(customers, eq(customers.id, outcomes.customerId))
        .where(and(eq(customers.isTest, true), isNull(outcomes.revertedAt)))
        .orderBy(desc(outcomes.createdAt))
        .limit(1),
      db
        .select({ createdAt: staff.createdAt })
        .from(staff)
        .where(isNull(staff.deletedAt))
        .orderBy(desc(staff.createdAt))
        .limit(2),
      db
        .select({ createdAt: staffInvites.createdAt })
        .from(staffInvites)
        .orderBy(desc(staffInvites.createdAt))
        .limit(1),
    ]);

  const demoRow = demoRows[0] ?? null;
  const markers = latestByAction(markerRows);
  const lockAt = latestTimestamp(lockRows);
  // Any login after the lock proves the unlock; once true it cannot regress
  // because newer logins only move `unlockAt` further past `lockAt`.
  const unlockAt = latestTimestamp(loginRows);

  // A second member is the invite succeeding; an invite row alone also counts
  // because the invitee may join on another device after the owner finishes.
  const staffInvitedAt =
    staffRows.length > 1 ? (staffRows[0]?.createdAt ?? null) : (inviteRows[0]?.createdAt ?? null);

  let demoExpiresAt: Date | null = null;
  if (demoRow) {
    const voucherRows = await db
      .select({ expiresAt: vouchers.expiresAt })
      .from(vouchers)
      .where(eq(vouchers.customerId, demoRow.id))
      .orderBy(desc(vouchers.issuedAt))
      .limit(1);
    demoExpiresAt = voucherRows[0]?.expiresAt ?? null;
  }
  const demoCardActive = demoExpiresAt !== null && demoExpiresAt.getTime() > Date.now();

  const facts: OnboardingFacts = {
    ...EMPTY_ONBOARDING_FACTS,
    posterPrintedAt: markers.get(ONBOARDING_AUDIT_ACTIONS.posterPrinted) ?? null,
    // The audit row outlives the demo customer on purpose (cleanup keeps 2/6);
    // the live row's creation time is a fallback for rows created elsewhere.
    demoPassCreatedAt:
      markers.get(ONBOARDING_AUDIT_ACTIONS.demoCreated) ?? demoRow?.createdAt ?? null,
    outcomeRecordedAt: outcomeRows[0]?.createdAt ?? null,
    whatsappTestedAt: markers.get(ONBOARDING_AUDIT_ACTIONS.whatsappTested) ?? null,
    staffInvitedAt,
    lockAt,
    unlockAt,
  };

  return {
    progress: computeOnboardingProgress(facts),
    demo: demoRow
      ? {
          customerId: demoRow.id,
          publicToken: demoRow.publicToken,
          name: demoRow.name ?? "",
          phone: demoRow.phone,
          expiresAt: demoExpiresAt ? demoExpiresAt.toISOString() : null,
          cardActive: demoCardActive,
        }
      : null,
    facts,
  };
}

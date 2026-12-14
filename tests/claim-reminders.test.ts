import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * E6 invariants that are cheaper and safer to assert at the source level than
 * against a live database:
 *
 * 1. Re-issuing a voucher never deletes the superseded voucher's plans (they
 *    stay as history); the cron is responsible for never sending them.
 * 2. The reminder cron cancels the plans of a used/expired voucher **before**
 *    it claims due plans, and the claim query itself refuses expired plans.
 * 3. The claim path serializes on the normalized phone (advisory lock) so two
 *    devices can never mint two vouchers.
 *
 * The SQL is parameterized through Drizzle; these checks only pin the guard
 * clauses and the call order, not a rendered query.
 */

const root = path.resolve(__dirname, "..");

function read(relative: string): string {
  return readFileSync(path.join(root, relative), "utf8");
}

describe("reminder plans vs superseded vouchers (E6)", () => {
  const claimAction = read("lib/actions/claim.ts");
  const reminders = read("lib/notifications/reminders.ts");

  it("never deletes or cancels reminder plans when a claim re-issues", () => {
    expect(claimAction).not.toMatch(/delete\(\s*reminderPlans/);
    expect(claimAction).not.toMatch(/cancelVoucherReminderPlans/);
    expect(claimAction).not.toMatch(/cancelCustomerReminderWork/);
  });

  it("writes the new voucher and its plans in the same transaction", () => {
    expect(claimAction).toMatch(/pg_advisory_xact_lock\(hashtext/);
    expect(claimAction).toMatch(/getWriteDb\(\)\.transaction\(/);
    const createVoucher = claimAction.indexOf("const createVoucher");
    const insertPlans = claimAction.indexOf("insertVoucherReminderPlans(tx");
    expect(createVoucher).toBeGreaterThan(0);
    expect(insertPlans).toBeGreaterThan(createVoucher);
  });

  it("cancels the plans of used/expired vouchers before claiming due plans", () => {
    const runBody = reminders.slice(reminders.indexOf("export async function runReminders"));
    const sweepAt = runBody.indexOf("await sweepPlanState");
    const claimAt = runBody.indexOf("await claimDuePlans");
    expect(sweepAt).toBeGreaterThan(0);
    expect(claimAt).toBeGreaterThan(sweepAt);

    // The sweep cancels voucher plans only when the voucher is used or expired.
    expect(reminders).toMatch(
      /cancelled_reason = 'voucher_closed'[\s\S]{0,300}\(v\.used_at IS NOT NULL OR v\.expires_at <= now\(\)\)/,
    );
    // The dispatch claim itself never picks a plan past its expiry.
    expect(reminders).toMatch(/AND expires_at > now\(\)/);
  });
});

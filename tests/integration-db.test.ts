import { describe, expect, it } from "vitest";

import {
  databaseNameOf,
  INTEGRATION_DATABASE_GUIDE,
  isCiRun,
  resolveIntegrationDatabase,
} from "./support/integration-db";

/**
 * Release-gate contract for the integration test database (E22).
 *
 * The role/action, filter/segment, staff-identity and automation suites are only
 * real evidence when they actually run. In CI this file fails (not skips) when
 * `E2E_DATABASE_URL` is missing, comes from a non-secret fallback, points at the
 * shared local `fakarni_test` database, or the database is not migrated/seeded.
 *
 * Local runs skip: `pnpm test` stays green on a machine without the harness, and
 * the suites themselves skip (§ contract in tests/support/integration-db.ts).
 */

const REQUIRED_TABLES = [
  "settings",
  "customers",
  "vouchers",
  "staff",
  "staff_invites",
  "staff_devices",
  "saved_segments",
  "customer_tags",
  "campaigns",
  "message_deliveries",
  "automations",
  "automation_runs",
  "audit_log",
] as const;

const BRANCH_DATABASE_NAME = /(^|[_\-.])(e2e|ci)([_\-.]|$)/i;

const suite = isCiRun() ? describe : describe.skip;

suite("integration test database contract (CI release gate)", { timeout: 30_000 }, () => {
  it("CI uses the explicit isolated branch database, not a local/shared fallback", () => {
    const database = resolveIntegrationDatabase();
    expect(database, INTEGRATION_DATABASE_GUIDE).not.toBeNull();
    expect(database?.source, "CI must use the E2E_DATABASE_URL repository secret").toBe(
      "E2E_DATABASE_URL",
    );
    const name = databaseNameOf(database?.url ?? "");
    expect(name, `database "${name ?? "(unparseable)"}" must carry an e2e/ci token`).toMatch(
      BRANCH_DATABASE_NAME,
    );
  });

  it("CI database is reachable, migrated to the v2.1 schema and seeded", async () => {
    const database = resolveIntegrationDatabase();
    if (!database) {
      throw new Error(
        `[integration] no isolated test database is configured. ${INTEGRATION_DATABASE_GUIDE}`,
      );
    }

    const { Client } = await import("pg");
    const client = new Client({ connectionString: database.url, statement_timeout: 10_000 });
    try {
      await client.connect();
      const tables = await client.query<Record<string, boolean>>(
        `SELECT
           to_regclass('public.settings') IS NOT NULL AS settings,
           to_regclass('public.customers') IS NOT NULL AS customers,
           to_regclass('public.vouchers') IS NOT NULL AS vouchers,
           to_regclass('public.staff') IS NOT NULL AS staff,
           to_regclass('public.staff_invites') IS NOT NULL AS staff_invites,
           to_regclass('public.staff_devices') IS NOT NULL AS staff_devices,
           to_regclass('public.saved_segments') IS NOT NULL AS saved_segments,
           to_regclass('public.customer_tags') IS NOT NULL AS customer_tags,
           to_regclass('public.campaigns') IS NOT NULL AS campaigns,
           to_regclass('public.message_deliveries') IS NOT NULL AS message_deliveries,
           to_regclass('public.automations') IS NOT NULL AS automations,
           to_regclass('public.automation_runs') IS NOT NULL AS automation_runs,
           to_regclass('public.audit_log') IS NOT NULL AS audit_log`,
      );
      const row = tables.rows[0] ?? {};
      const missing = REQUIRED_TABLES.filter((table) => row[table] !== true);
      expect(
        missing,
        "run `pnpm exec tsx scripts/test-db.ts prepare` against the isolated test database",
      ).toEqual([]);

      const settings = await client.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM settings",
      );
      expect(
        Number(settings.rows[0]?.count ?? "0"),
        "the demo seed must create the settings row",
      ).toBeGreaterThan(0);
    } finally {
      await client.end().catch(() => undefined);
    }
  });
});

/**
 * Isolated test-database CLI for the E2E harness.
 *
 *   pnpm exec tsx scripts/test-db.ts guard    # validate env only, no network
 *   pnpm exec tsx scripts/test-db.ts check    # connectivity + schema + settings row
 *   pnpm exec tsx scripts/test-db.ts migrate  # apply drizzle/ migrations
 *   pnpm exec tsx scripts/test-db.ts seed     # TRUNCATE + demo seed
 *   pnpm exec tsx scripts/test-db.ts prepare  # migrate + seed (global setup does this)
 *
 * Never point this at production: `guard` refuses any database whose name does
 * not contain `test`/`e2e`/`ci`, and refuses a URL that matches `.env.production*`
 * or `.env.local`. In CI (or with `E2E_REQUIRE_DB=1`) a test database is
 * mandatory, it must come from the explicit `E2E_DATABASE_URL` secret and its
 * name must carry an `e2e`/`ci` token — the dedicated Neon branch, never the
 * shared local `fakarni_test`. Contract: `tests/e2e/README.md`; release setup:
 * `docs/audit/V2-1/RELEASE.md`.
 *
 * The test database is resolved from E2E_DATABASE_URL, TEST_DATABASE_URL,
 * DATABASE_URL, or `.env.test` (in that order), and only when its name is
 * test-shaped.
 */

import { describeTestDatabase, e2eEnv } from "../tests/e2e/support/env";
import {
  checkTestDatabase,
  formatCheck,
  migrateTestDatabase,
  prepareTestDatabase,
  requireTestDatabase,
  seedTestDatabase,
} from "../tests/e2e/support/test-db";

const USAGE = `
Fakarni E2E test database helper

Usage:
  pnpm exec tsx scripts/test-db.ts guard     validate the target without touching it
  pnpm exec tsx scripts/test-db.ts check     read-only connectivity + schema + settings check
  pnpm exec tsx scripts/test-db.ts migrate   apply drizzle/ migrations to the test DB
  pnpm exec tsx scripts/test-db.ts seed      TRUNCATE + seed demo settings/catalog/two cards
  pnpm exec tsx scripts/test-db.ts prepare   migrate + seed (idempotent; used by global setup)

Environment:
  E2E_DATABASE_URL (preferred), TEST_DATABASE_URL, DATABASE_URL, or .env.test
  The database name must contain test, e2e or ci. In CI a database is mandatory
  and must come from the explicit E2E_DATABASE_URL secret with an e2e/ci token
  (dedicated Neon branch database, never the shared local fakarni_test).
  See tests/e2e/README.md and docs/audit/V2-1/RELEASE.md.
`.trim();

function printTarget(): void {
  console.log(`[e2e] mode:   ${e2eEnv.databaseMode}`);
  console.log(`[e2e] target: ${describeTestDatabase(e2eEnv.database)}`);
  if (!e2eEnv.database) {
    console.log(
      "[e2e] no test database configured: set E2E_DATABASE_URL (or `.env.test`) " +
        "to an isolated database whose name contains test/e2e/ci",
    );
  }
}

async function main(): Promise<void> {
  const command = (process.argv[2] ?? "check").toLowerCase();
  if (command === "help" || command === "-h" || command === "--help") {
    console.log(USAGE);
    return;
  }

  printTarget();

  switch (command) {
    case "guard": {
      const database = requireTestDatabase();
      console.log(
        `[e2e] guard passed: ${database.host}/${database.database} is an isolated test target`,
      );
      return;
    }
    case "check": {
      const check = await checkTestDatabase();
      console.log(formatCheck(check));
      if (!check.ok) process.exitCode = 1;
      return;
    }
    case "migrate": {
      migrateTestDatabase();
      return;
    }
    case "seed": {
      seedTestDatabase();
      return;
    }
    case "prepare": {
      prepareTestDatabase();
      return;
    }
    default: {
      console.error(`[e2e] unknown command "${command}"`);
      console.log(USAGE);
      process.exitCode = 1;
    }
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

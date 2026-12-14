import { spawnSync } from "node:child_process";

import { describeTestDatabase, e2eEnv, repoRoot, type TestDatabase } from "./env";

/**
 * Test-database fixtures for the E2E harness.
 *
 * Everything here only ever touches the isolated test database resolved by
 * `env.ts` (name contains `test`/`e2e`/`ci`, and never a deployment URL). The
 * commands are intentionally explicit so a human can read the target before
 * anything is truncated:
 *
 *   pnpm exec tsx scripts/test-db.ts check     # connectivity + schema + settings row
 *   pnpm exec tsx scripts/test-db.ts migrate   # drizzle-kit migrate against the test DB
 *   pnpm exec tsx scripts/test-db.ts seed      # TRUNCATE + demo seed (settings/catalog/2 cards)
 *   pnpm exec tsx scripts/test-db.ts prepare   # migrate + seed (used by the global setup)
 */

export type TestDatabaseCheck = Readonly<{
  ok: boolean;
  host: string;
  database: string;
  tables: Readonly<Record<string, boolean>>;
  settingsRows: number | null;
  error: string | null;
}>;

/** Routes Drizzle Kit at the test database, including the unpooled variable. */
function databaseEnv(database: TestDatabase): NodeJS.ProcessEnv {
  return {
    ...process.env,
    // Drizzle Kit prefers the unpooled URL; both are pinned to the test DB so a
    // shell/.env value can never leak in.
    DATABASE_URL: database.url,
    DATABASE_URL_UNPOOLED: database.url,
    TEST_DATABASE_URL: database.url,
  };
}

function run(command: string, database: TestDatabase): void {
  const result = spawnSync(command, {
    cwd: repoRoot,
    env: databaseEnv(database),
    stdio: "inherit",
    shell: true,
  });
  if (result.error) {
    throw new Error(`[e2e] could not run \`${command}\`: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(
      `[e2e] \`${command}\` failed with exit code ${String(result.status)} ` +
        `(${describeTestDatabase(database)})`,
    );
  }
}

export function requireTestDatabase(): TestDatabase {
  if (!e2eEnv.database) {
    throw new Error(
      "[e2e] no isolated test database is configured. Set E2E_DATABASE_URL (or, locally, " +
        "TEST_DATABASE_URL/.env.test) to a database whose name contains test/e2e/ci. " +
        "In CI the E2E_DATABASE_URL repository secret is required and must point at the " +
        "dedicated Neon branch database. See tests/e2e/README.md and docs/audit/V2-1/RELEASE.md.",
    );
  }
  return e2eEnv.database;
}

export function migrateTestDatabase(database: TestDatabase = requireTestDatabase()): void {
  console.log(`[e2e] migrating ${describeTestDatabase(database)}`);
  run("pnpm exec drizzle-kit migrate", database);
}

export function seedTestDatabase(database: TestDatabase = requireTestDatabase()): void {
  console.log(`[e2e] seeding ${describeTestDatabase(database)}`);
  // TRUNCATE + starter settings/catalog + two demo cards, so the claim page
  // renders (it 307s to /setup while the settings row is missing).
  run("pnpm exec tsx scripts/seed-demo.ts", database);
}

export function prepareTestDatabase(): void {
  const database = requireTestDatabase();
  migrateTestDatabase(database);
  seedTestDatabase(database);
  console.log(
    `[e2e] test database ready: ${database.host}/${database.database} (PIN 123456, demo cards seeded)`,
  );
}

/**
 * Read-only check used by the CLI and by the global setup when seeding is
 * skipped. Mirrors the tables `/api/health` requires plus the settings row.
 */
export async function checkTestDatabase(
  database: TestDatabase = requireTestDatabase(),
): Promise<TestDatabaseCheck> {
  const { Client } = await import("pg");
  const client = new Client({
    connectionString: database.url,
    statement_timeout: 8_000,
  });
  try {
    await client.connect();
    const tables = await client.query<{
      settings: boolean;
      customers: boolean;
      vouchers: boolean;
      outcomes: boolean;
      promises: boolean;
      reminder_plans: boolean;
      whatsapp_outbox: boolean;
    }>(
      `select
         to_regclass('public.settings') is not null as settings,
         to_regclass('public.customers') is not null as customers,
         to_regclass('public.vouchers') is not null as vouchers,
         to_regclass('public.outcomes') is not null as outcomes,
         to_regclass('public.promises') is not null as promises,
         to_regclass('public.reminder_plans') is not null as reminder_plans,
         to_regclass('public.whatsapp_outbox') is not null as whatsapp_outbox`,
    );
    const tableState = tables.rows[0];
    const tableRecord: Record<string, boolean> = {
      settings: tableState?.settings === true,
      customers: tableState?.customers === true,
      vouchers: tableState?.vouchers === true,
      outcomes: tableState?.outcomes === true,
      promises: tableState?.promises === true,
      reminder_plans: tableState?.reminder_plans === true,
      whatsapp_outbox: tableState?.whatsapp_outbox === true,
    };
    let settingsRows: number | null = null;
    if (tableRecord.settings) {
      const rows = await client.query<{ n: number }>("select count(*)::int as n from settings");
      settingsRows = rows.rows[0]?.n ?? null;
    }
    const ok = Object.values(tableRecord).every(Boolean) && (settingsRows ?? 0) > 0;
    return {
      ok,
      host: database.host,
      database: database.database,
      tables: tableRecord,
      settingsRows,
      error: null,
    };
  } catch (error) {
    return {
      ok: false,
      host: database.host,
      database: database.database,
      tables: {},
      settingsRows: null,
      error: error instanceof Error ? error.message.slice(0, 200) : String(error),
    };
  } finally {
    try {
      await client.end();
    } catch {
      // The connection is already gone; nothing to clean up.
    }
  }
}

export function formatCheck(check: TestDatabaseCheck): string {
  const missing = Object.entries(check.tables)
    .filter(([, present]) => !present)
    .map(([name]) => name);
  return [
    `target:   postgres://${check.host}/${check.database}`,
    `reachable: ${check.error ? `no (${check.error})` : "yes"}`,
    `tables:   ${missing.length > 0 ? `missing ${missing.join(", ")}` : "ok"}`,
    `settings: ${check.settingsRows === null ? "unknown" : `${check.settingsRows} row(s)`}`,
    `verdict:  ${check.ok ? "ready" : "NOT READY — run: pnpm exec tsx scripts/test-db.ts prepare"}`,
  ].join("\n");
}

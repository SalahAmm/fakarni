import { existsSync, readFileSync } from "node:fs";

/**
 * Shared contract for the Vitest integration suites that need a real database
 * (`tests/staff-db.test.ts`, `tests/segments-db.test.ts`, `tests/rbac-actions.test.ts`,
 * `tests/automations.test.ts`).
 *
 * Local runs may skip cleanly when no isolated test database is configured
 * (that is how `pnpm test` stays green on a machine without the harness).
 *
 * **CI may not skip.** CI is the release gate (ADR 0011, MP review S-P1-1), so
 * when `CI` is set:
 * - the database must be configured from the explicit `E2E_DATABASE_URL`
 *   repository secret (never a `.env.test`/shell fallback);
 * - its name must carry an `e2e`/`ci` token: the dedicated Neon branch target,
 *   not the shared local `fakarni_test` database on the development endpoint;
 * - the v2.1 schema must be present (the CI job runs
 *   `pnpm exec tsx scripts/test-db.ts prepare` first).
 *
 * The contract itself is asserted by `tests/integration-db.test.ts`; the
 * per-suite guard below means a missing database turns the affected suite into a
 * failure with the same actionable message instead of a silent skip.
 */

export const INTEGRATION_DATABASE_GUIDE =
  "CI must provide the isolated test database: set the E2E_DATABASE_URL repository secret to the " +
  "dedicated Neon branch database (name must contain `e2e` or `ci`, e.g. fakarni_e2e — never the " +
  "shared local fakarni_test) and run `pnpm exec tsx scripts/test-db.ts prepare` before `pnpm test`. " +
  "Setup: docs/audit/V2-1/RELEASE.md; contract: tests/e2e/README.md.";

const BRANCH_DATABASE_NAME = /(^|[_\-.])(e2e|ci)([_\-.]|$)/i;
const TEST_DATABASE_NAME = /(^|[_\-.])(test|e2e|ci)([_\-.]|$)/i;

export type IntegrationDatabaseSource = "E2E_DATABASE_URL" | "TEST_DATABASE_URL" | ".env.test";

export type IntegrationDatabase = Readonly<{
  url: string;
  source: IntegrationDatabaseSource;
}>;

export function isCiRun(): boolean {
  const value = process.env.CI?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}

export function databaseNameOf(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") return null;
  try {
    return decodeURIComponent(parsed.pathname.replace(/^\/+/, "")).toLowerCase();
  } catch {
    return parsed.pathname.replace(/^\/+/, "").toLowerCase();
  }
}

function readDotEnvTest(): Map<string, string> {
  const values = new Map<string, string>();
  if (!existsSync(".env.test")) return values;
  for (const line of readFileSync(".env.test", "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match?.[1]) continue;
    const value = (match[2] ?? "").trim().replace(/^["']|["']$/g, "");
    if (value) values.set(match[1], value);
  }
  return values;
}

/**
 * Resolves the integration database exactly like the suites did before this
 * helper existed: `E2E_DATABASE_URL`, `TEST_DATABASE_URL`, then `.env.test`
 * (local only). Only test-shaped targets are accepted, so a stray
 * `DATABASE_URL` can never point a suite at production.
 */
export function resolveIntegrationDatabase(): IntegrationDatabase | null {
  const candidates: Array<{ url: string | undefined; source: IntegrationDatabaseSource }> = [
    { url: process.env.E2E_DATABASE_URL, source: "E2E_DATABASE_URL" },
    { url: process.env.TEST_DATABASE_URL, source: "TEST_DATABASE_URL" },
  ];

  if (!isCiRun()) {
    const fileEnv = readDotEnvTest();
    candidates.push({ url: fileEnv.get("E2E_DATABASE_URL"), source: ".env.test" });
    candidates.push({ url: fileEnv.get("TEST_DATABASE_URL"), source: ".env.test" });
  }

  const found = candidates.find((candidate) => candidate.url && candidate.url.trim().length > 0);
  if (!found?.url) return null;

  const url = found.url.trim();
  const databaseName = databaseNameOf(url);
  if (!databaseName || !TEST_DATABASE_NAME.test(databaseName)) return null;

  if (isCiRun()) {
    if (found.source !== "E2E_DATABASE_URL") {
      throw new Error(
        `[integration] CI resolved the test database from ${found.source}; only the explicit ` +
          `E2E_DATABASE_URL repository secret is accepted. ${INTEGRATION_DATABASE_GUIDE}`,
      );
    }
    if (!BRANCH_DATABASE_NAME.test(databaseName)) {
      throw new Error(
        `[integration] CI test database "${databaseName}" is not a dedicated branch database ` +
          `(an \`e2e\` or \`ci\` token is required; the shared \`fakarni_test\` is rejected). ` +
          INTEGRATION_DATABASE_GUIDE,
      );
    }
  }

  return { url, source: found.source };
}

/**
 * Local: a suite without its database skips (unchanged behavior).
 * CI: the same condition throws, so the suite fails with an actionable message
 * instead of silently reducing the release gate.
 */
export function assertIntegrationDatabaseAvailable(label: string, available: boolean): void {
  if (available || !isCiRun()) return;
  throw new Error(
    `[integration] ${label}: the isolated test database is missing or not migrated. ` +
      INTEGRATION_DATABASE_GUIDE,
  );
}

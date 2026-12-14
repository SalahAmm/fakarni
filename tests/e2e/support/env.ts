import fs from "node:fs";
import path from "node:path";

import { config as loadDotenv } from "dotenv";

/**
 * Single source of truth for the E2E environment.
 *
 * Read by `playwright.config.ts`, `tests/e2e/global-setup.ts`, the test fixtures
 * and `scripts/test-db.ts` so all four agree on the port, base URL, web-server
 * mode and — most importantly — which database (if any) the suite may touch.
 *
 * Contract (see `tests/e2e/README.md` and `docs/audit/V2-1/RELEASE.md`):
 * - A test database comes from `E2E_DATABASE_URL`, `TEST_DATABASE_URL` or, last,
 *   `DATABASE_URL`. Its database name MUST contain `test`, `e2e` or `ci`.
 * - `.env.test` is loaded when present. It is the local-only file and is
 *   gitignored; CI supplies `E2E_DATABASE_URL` from a repository secret.
 * - **CI is a release gate, never a skip.** When `CI` is set, a test database is
 *   mandatory, it must come from `E2E_DATABASE_URL` (no `.env.test`/shell
 *   fallback) and its name must carry an `e2e`/`ci` token — the dedicated Neon
 *   branch database, not the shared local `fakarni_test`. `E2E_REQUIRE_DB=1`
 *   opts a local run into the same presence requirement.
 * - Without a test database (local only) the suite runs in **DB-less mode**: the
 *   web server is started with `DATABASE_URL=""` (and `E2E_WEB_SERVER` must be
 *   local) so no `.env*` file can silently attach a development or production
 *   database.
 */

export const repoRoot = path.resolve(__dirname, "../../..");

const LOCAL_ENV_FILE = path.join(repoRoot, ".env.test");
const DEFAULT_PORT = 3100;
const MAX_PORT = 65535;

/** Env files that describe a real deployment; matching one is always refused. */
const DEPLOYMENT_ENV_FILES = [".env.production.local", ".env.production", ".env.local"] as const;
const DEPLOYMENT_ENV_KEYS = [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "POSTGRES_URL",
  "POSTGRES_URL_NON_POOLING",
] as const;

/** Preference order. `DATABASE_URL` is last because a shell may export it. */
const DATABASE_SOURCES = ["E2E_DATABASE_URL", "TEST_DATABASE_URL", "DATABASE_URL"] as const;

/** A test database name must carry an explicit test token. */
const TEST_DATABASE_NAME = /(^|[_\-.])(test|e2e|ci)([_\-.]|$)/i;

/**
 * In CI the database must be the dedicated branch target, not the shared local
 * `fakarni_test` database (which lives on the development endpoint). An
 * `e2e`/`ci` token is therefore mandatory in CI.
 */
const CI_DATABASE_NAME = /(^|[_\-.])(e2e|ci)([_\-.]|$)/i;

const CI_DATABASE_GUIDE =
  "CI cannot skip the test database: set the repository secret E2E_DATABASE_URL to the " +
  "dedicated Neon branch database (name must contain `e2e` or `ci`, e.g. fakarni_e2e — not the " +
  "shared local fakarni_test) and run `pnpm exec tsx scripts/test-db.ts prepare`. " +
  "Setup: docs/audit/V2-1/RELEASE.md, contract: tests/e2e/README.md.";

export function isCi(): boolean {
  const value = process.env.CI?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}

function databaseNameOf(url: string): string | null {
  return parsePostgresUrl(url)?.database ?? null;
}

/** Names that must never receive an E2E seed/migrate, whatever the source. */
const FORBIDDEN_DATABASE_NAMES = new Set([
  "fakarni",
  "fakarni_dev",
  "fakarni_prod",
  "neondb",
  "neon",
  "postgres",
  "prod",
  "production",
  "template0",
  "template1",
]);

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "0.0.0.0"]);

export type TestDatabase = Readonly<{
  /** The full connection string. Never log this value. */
  url: string;
  /** Environment variable the URL came from. */
  source: (typeof DATABASE_SOURCES)[number];
  host: string;
  database: string;
}>;

export type E2EWebServer = "dev" | "start" | "external";

export type E2EEnvironment = Readonly<{
  port: number;
  baseURL: string;
  externalBaseURL: string | null;
  /** True when tests drive a server started by Playwright on this machine. */
  local: boolean;
  webServer: E2EWebServer;
  database: TestDatabase | null;
  databaseMode: "test-db" | "no-db";
  /** Migrate + seed before the run (local test DB only, never a remote target). */
  prepareDatabase: boolean;
  /** A configured test database must answer `/api/health` with 200. */
  requireDatabase: boolean;
}>;

type DatabaseCandidate = {
  url: string;
  source: (typeof DATABASE_SOURCES)[number];
};

function readEnvFileValue(fileName: string, keys: readonly string[]): string | null {
  const filePath = path.join(repoRoot, fileName);
  let contents: string;
  try {
    contents = fs.readFileSync(filePath, "utf8");
  } catch {
    return null;
  }
  for (const line of contents.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    const key = match[1];
    if (!key || !keys.includes(key)) continue;
    let value = (match[2] ?? "").trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (value) return value;
  }
  return null;
}

function loadLocalTestEnv(): void {
  if (!fs.existsSync(LOCAL_ENV_FILE)) return;
  // `override: false`: a shell/CI value always wins over the local file.
  loadDotenv({ path: LOCAL_ENV_FILE, quiet: true, override: false });
}

function findTestDatabaseCandidate(): DatabaseCandidate | null {
  for (const source of DATABASE_SOURCES) {
    const value = process.env[source]?.trim();
    if (value) return { url: value, source };
  }
  return null;
}

export function parsePostgresUrl(value: string): { host: string; database: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    return null;
  }
  let database: string;
  try {
    database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  } catch {
    database = parsed.pathname.replace(/^\/+/, "");
  }
  const host = parsed.hostname.toLowerCase();
  database = database.toLowerCase();
  if (!host || !database) return null;
  return { host, database };
}

/**
 * Refuses any database that is not provably an isolated test target.
 *
 * This is the "never point at production" gate: it runs on every entry point
 * (config load, global setup, CLI) before a single row is written.
 */
export function assertSafeTestDatabase(candidate: DatabaseCandidate): TestDatabase {
  const nodeEnv = process.env.NODE_ENV;
  const vercelEnv = process.env.VERCEL_ENV;
  if (nodeEnv === "production" || vercelEnv === "production") {
    throw new Error(
      `[e2e] refusing to run: NODE_ENV=${nodeEnv ?? "(unset)"} VERCEL_ENV=${vercelEnv ?? "(unset)"}. ` +
        "E2E never runs against a production environment.",
    );
  }

  const target = parsePostgresUrl(candidate.url);
  if (!target) {
    throw new Error(
      `[e2e] ${candidate.source} is not a postgres:// connection string. ` +
        "Point it at the isolated test database (see tests/e2e/README.md).",
    );
  }

  if (FORBIDDEN_DATABASE_NAMES.has(target.database)) {
    throw new Error(
      `[e2e] ${candidate.source} targets database "${target.database}", which is reserved. ` +
        "Create/use an isolated database named e.g. fakarni_test or fakarni_e2e.",
    );
  }

  if (!TEST_DATABASE_NAME.test(target.database)) {
    throw new Error(
      `[e2e] ${candidate.source} targets database "${target.database}", which does not look like a test database. ` +
        "The database name must contain `test`, `e2e` or `ci` (contract in tests/e2e/README.md).",
    );
  }

  for (const fileName of DEPLOYMENT_ENV_FILES) {
    const deploymentUrl = readEnvFileValue(fileName, DEPLOYMENT_ENV_KEYS);
    if (!deploymentUrl) continue;
    const deployment = parsePostgresUrl(deploymentUrl);
    if (deployment && deployment.host === target.host && deployment.database === target.database) {
      throw new Error(
        `[e2e] ${candidate.source} targets the same database as ${fileName} ` +
          `(${target.host}/${target.database}). Refusing to seed or test a deployment database.`,
      );
    }
  }

  return {
    url: candidate.url,
    source: candidate.source,
    host: target.host,
    database: target.database,
  };
}

export function describeTestDatabase(database: TestDatabase | null): string {
  if (!database) return "none (DB-less mode)";
  return `postgres://${database.host}/${database.database} via ${database.source}`;
}

export function isLoopbackHost(hostname: string): boolean {
  return LOOPBACK_HOSTS.has(hostname.toLowerCase());
}

function isLoopbackURL(value: string): boolean {
  try {
    return isLoopbackHost(new URL(value).hostname);
  } catch {
    return false;
  }
}

function normaliseBaseURL(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      `[e2e] PLAYWRIGHT_BASE_URL/E2E_BASE_URL is not a valid absolute URL: ${trimmed}`,
    );
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`[e2e] base URL must be http(s), got ${parsed.protocol}`);
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, "");
}

function readPort(): number {
  const raw = process.env.E2E_PORT?.trim();
  if (!raw) return DEFAULT_PORT;
  const port = Number.parseInt(raw, 10);
  if (!Number.isInteger(port) || port < 1 || port > MAX_PORT) {
    throw new Error(`[e2e] E2E_PORT must be a TCP port, got ${raw}`);
  }
  return port;
}

export function resolveE2EEnvironment(): E2EEnvironment {
  loadLocalTestEnv();

  const port = readPort();
  const externalBaseURL = normaliseBaseURL(
    process.env.PLAYWRIGHT_BASE_URL ?? process.env.E2E_BASE_URL,
  );
  const baseURL = externalBaseURL ?? `http://127.0.0.1:${port}`;
  const local = isLoopbackURL(baseURL);

  const rawWebServer = process.env.E2E_WEB_SERVER?.trim().toLowerCase();
  let webServer: E2EWebServer;
  if (externalBaseURL) {
    webServer = "external";
  } else if (rawWebServer === "dev" || rawWebServer === "start") {
    webServer = rawWebServer;
  } else if (rawWebServer) {
    throw new Error(`[e2e] E2E_WEB_SERVER must be "dev" or "start", got "${rawWebServer}"`);
  } else {
    // CI always tests a production build (`pnpm build && pnpm start`).
    webServer = process.env.CI ? "start" : "dev";
  }

  const external = webServer === "external";
  // A remote target owns its own database: tests read it, never seed it.
  const database = external ? null : resolveDatabase();
  const prepareDatabase = database !== null && local && process.env.E2E_DB_PREPARE !== "0";
  const requireDatabase = database !== null && process.env.E2E_REQUIRE_DB !== "0";

  return {
    port,
    baseURL,
    externalBaseURL,
    local,
    webServer,
    database,
    databaseMode: database ? "test-db" : "no-db",
    prepareDatabase,
    requireDatabase,
  };
}

function resolveDatabase(): TestDatabase | null {
  const ci = isCi();
  const requireDatabase = ci || process.env.E2E_REQUIRE_DB?.trim() === "1";
  const mode = process.env.E2E_DB_MODE?.trim().toLowerCase();
  if (mode === "off") {
    if (requireDatabase) {
      throw new Error(
        "[e2e] E2E_DB_MODE=off disables the test database, but CI (or E2E_REQUIRE_DB=1) " +
          `requires it. ${CI_DATABASE_GUIDE}`,
      );
    }
    return null;
  }
  const candidate = findTestDatabaseCandidate();
  if (!candidate) {
    if (requireDatabase) {
      throw new Error(
        "[e2e] no isolated test database is configured, so every DB-backed spec would skip. " +
          CI_DATABASE_GUIDE,
      );
    }
    return null;
  }
  if (ci) {
    // CI must use the explicit branch secret: never a shell/.env.test fallback
    // that could silently be the development or shared `fakarni_test` target.
    if (candidate.source !== "E2E_DATABASE_URL") {
      throw new Error(
        `[e2e] CI resolved the test database from ${candidate.source}; only the explicit ` +
          `E2E_DATABASE_URL repository secret is accepted in CI. ${CI_DATABASE_GUIDE}`,
      );
    }
    const databaseName = databaseNameOf(candidate.url);
    if (!databaseName || !CI_DATABASE_NAME.test(databaseName)) {
      throw new Error(
        `[e2e] CI test database "${databaseName ?? "(unparseable)"}" is not a dedicated branch ` +
          `database (an \`e2e\` or \`ci\` token is required; the shared \`fakarni_test\` is rejected). ` +
          CI_DATABASE_GUIDE,
      );
    }
  }
  return assertSafeTestDatabase(candidate);
}

/** Guards pointing the suite at an already-running (remote) server. */
export function assertRemoteRunAllowed(environment: E2EEnvironment): void {
  if (
    !environment.local &&
    environment.webServer === "external" &&
    process.env.E2E_ALLOW_REMOTE !== "1"
  ) {
    throw new Error(
      `[e2e] refusing to drive a remote server (${environment.baseURL}) without E2E_ALLOW_REMOTE=1. ` +
        "Remote runs are read-only smoke runs: no database fixture is prepared.",
    );
  }
}

/**
 * Web-server environment. Explicit values win over `.env*`, and every send path
 * is switched off with an empty string (Next treats an explicitly empty variable
 * as unset and does not re-read it from `.env*`).
 */
export function webServerEnvironment(environment: E2EEnvironment): Record<string, string> {
  return {
    PORT: String(environment.port),
    // DB-less mode pins an empty value so a local `.env.local`/`.env` cannot
    // attach the development database behind our back.
    DATABASE_URL: environment.database?.url ?? "",
    NEXT_PUBLIC_APP_URL: environment.baseURL,
    SESSION_SECRET: "e2e-session-secret-32-characters-minimum",
    SETUP_KEY: "e2e-setup-key-16-chars",
    // Empty = cron disabled (the route fails closed with 503).
    CRON_SECRET: "",
    NEXT_TELEMETRY_DISABLED: "1",
    SHOP_TIMEZONE: "Africa/Algiers",
    // No real WhatsApp Cloud, webhook or push provider may ever be reachable.
    WHATSAPP_CLOUD_TOKEN: "",
    WHATSAPP_PHONE_NUMBER_ID: "",
    WHATSAPP_WABA_ID: "",
    WHATSAPP_APP_SECRET: "",
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: "",
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: "",
    VAPID_PRIVATE_KEY: "",
    VAPID_SUBJECT: "",
  };
}

export const e2eEnv: E2EEnvironment = resolveE2EEnvironment();

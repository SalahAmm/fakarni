import type { FullConfig } from "@playwright/test";

import {
  assertRemoteRunAllowed,
  describeTestDatabase,
  e2eEnv,
  type E2EEnvironment,
} from "./support/env";
import { prepareTestDatabase } from "./support/test-db";

/**
 * Pre-flight for the whole run.
 *
 * Playwright starts `webServer` before this hook, so the job here is to prove
 * the target is safe and ready before a single assertion runs:
 * 1. remote targets require an explicit opt-in (read-only smoke run),
 * 2. the isolated test database is migrated + seeded (local test DB only),
 * 3. `/api/health` agrees with the configured mode: 200 + db + schema when a
 *    test database is configured, 503 in DB-less mode.
 */

type HealthBody = {
  ok?: boolean;
  service?: string;
  db?: boolean;
  schema?: boolean;
};

type HealthProbe = {
  status: number;
  body: HealthBody;
  error: string | null;
};

const HEALTH_ATTEMPT_TIMEOUT_MS = 15_000;
const HEALTH_DEADLINE_MS = 120_000;
const RETRY_DELAY_MS = 1_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function probeHealth(baseURL: string): Promise<HealthProbe> {
  try {
    const response = await fetch(`${baseURL}/api/health`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(HEALTH_ATTEMPT_TIMEOUT_MS),
    });
    let body: HealthBody = {};
    try {
      body = (await response.json()) as HealthBody;
    } catch {
      body = {};
    }
    return { status: response.status, body, error: null };
  } catch (error) {
    return {
      status: 0,
      body: {},
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function waitForHealth(baseURL: string): Promise<HealthProbe> {
  const deadline = Date.now() + HEALTH_DEADLINE_MS;
  let last: HealthProbe = { status: 0, body: {}, error: "not attempted" };
  while (Date.now() < deadline) {
    last = await probeHealth(baseURL);
    if (last.status > 0) return last;
    await sleep(RETRY_DELAY_MS);
  }
  return last;
}

function logRunSummary(baseURL: string, environment: E2EEnvironment): void {
  const lines = [
    "[e2e] run configuration",
    `  baseURL:        ${baseURL}`,
    `  web server:     ${environment.webServer}`,
    `  database mode:  ${environment.databaseMode}`,
    `  database:       ${describeTestDatabase(environment.database)}`,
    `  prepare DB:     ${environment.prepareDatabase ? "migrate + seed" : "no"}`,
    "  sends:          disabled (no WhatsApp Cloud, webhook or push provider env)",
  ];
  console.log(lines.join("\n"));
}

export default async function globalSetup(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use?.baseURL;
  if (typeof baseURL !== "string" || baseURL.length === 0) {
    throw new Error("[e2e] playwright.config.ts must expose use.baseURL");
  }

  assertRemoteRunAllowed(e2eEnv);
  logRunSummary(baseURL, e2eEnv);

  if (e2eEnv.prepareDatabase) {
    prepareTestDatabase();
  }

  const probe = await waitForHealth(baseURL);
  if (probe.status === 0) {
    throw new Error(
      `[e2e] /api/health never answered at ${baseURL}/api/health: ${probe.error ?? "unknown error"}`,
    );
  }

  if (e2eEnv.database) {
    const ready = probe.status === 200 && probe.body.db === true && probe.body.schema === true;
    if (!ready) {
      throw new Error(
        `[e2e] /api/health is not ready for the configured test database: ` +
          `status=${probe.status} body=${JSON.stringify(probe.body)}. ` +
          "Run `pnpm exec tsx scripts/test-db.ts check`, then `... prepare`. Nothing was written.",
      );
    }
    console.log("[e2e] /api/health is ready (db + schema)");
    return;
  }

  if (e2eEnv.webServer !== "external") {
    if (probe.status === 200 && probe.body.db === true) {
      throw new Error(
        "[e2e] DB-less mode expected /api/health to answer 503, but the server reported a ready database. " +
          "Refusing to run: a missing E2E_DATABASE_URL must never fall back to a .env* database.",
      );
    }
    if (probe.status !== 503) {
      throw new Error(
        `[e2e] DB-less mode expected /api/health to answer 503, got ${probe.status}. ` +
          `body=${JSON.stringify(probe.body)}`,
      );
    }
    console.log(
      "[e2e] DB-less mode confirmed: /api/health answered 503. DB-backed specs will skip; " +
        "no database was read or written.",
    );
    return;
  }

  if (probe.status !== 200) {
    console.warn(
      `[e2e] remote target ${baseURL} reports /api/health ${probe.status}. ` +
        "DB-backed specs will skip; this run is read-only.",
    );
  }
}

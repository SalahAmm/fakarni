#!/usr/bin/env node
/**
 * Safe local `next start` for a production build (E22).
 *
 * THE TRAP THIS PREVENTS (PERF.md §9.7, QA-RUN-2):
 * `next start` sets NODE_ENV=production and therefore loads
 * `.env.production.local` FIRST. On a machine that has pulled the Vercel
 * environment, that file points `DATABASE_URL` at the production database, so a
 * plain `pnpm start` while measuring performance or checking a build silently
 * reads live data. Next never overrides an environment variable that is already
 * set, so this wrapper pins `DATABASE_URL`/`DATABASE_URL_UNPOOLED` from
 * `.env.local` (the development database) before spawning `next start`.
 *
 * Safety rails (local/CI helper only — production behavior is untouched):
 * - refuses when `VERCEL`/`VERCEL_ENV` is present (this must not run on Vercel);
 * - refuses when the pinned development database is the same host+database as
 *   `.env.production.local` / `.env.production` (would be a production read);
 * - refuses production-looking database names (`neondb`, `fakarni_prod`, ...);
 * - refuses when `.env.local` has no database (never falls back to the
 *   production file).
 *
 * Usage (production build required: `pnpm build` first):
 *   pnpm start:dev                 # http://127.0.0.1:3000
 *   pnpm start:dev -- --port 4555  # explicit port; use E2E_PORT/PLAYWRIGHT_BASE_URL
 *                                  # consistently when measuring the E2E harness
 *
 * CI jobs must NOT use this script: they inject `DATABASE_URL` from the isolated
 * test-database secret directly (`docs/audit/V2-1/RELEASE.md` §4).
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const LOCAL_ENV_FILE = ".env.local";
const DEPLOYMENT_ENV_FILES = [".env.production.local", ".env.production"];
const PRODUCTION_LIKE_DATABASES = new Set([
  "fakarni",
  "fakarni_prod",
  "neondb",
  "neon",
  "postgres",
  "prod",
  "production",
]);

function parseEnvFile(relativePath) {
  const absolute = path.join(REPO_ROOT, relativePath);
  if (!fs.existsSync(absolute)) return null;
  const values = new Map();
  for (const line of fs.readFileSync(absolute, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    const key = match[1];
    let value = (match[2] ?? "").trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && value) values.set(key, value);
  }
  return values;
}

function parsePostgresTarget(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") return null;
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, "")).toLowerCase();
  if (!parsed.hostname || !database) return null;
  return { host: parsed.hostname.toLowerCase(), database };
}

function fail(message) {
  console.error(`[start:dev] refusing to start: ${message}`);
  process.exit(1);
}

function readPort(argv) {
  const explicitIndex = argv.findIndex((arg) => arg === "--port" || arg === "-p");
  const explicit = explicitIndex >= 0 ? argv[explicitIndex + 1] : undefined;
  const raw = explicit ?? process.env.PORT ?? process.env.E2E_PORT ?? "3000";
  const port = Number.parseInt(String(raw), 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    fail(`invalid port "${raw}"`);
  }
  return port;
}

function main() {
  if (process.env.VERCEL || process.env.VERCEL_ENV) {
    fail(
      "VERCEL/VERCEL_ENV is set; this helper is for local production builds only. " +
        "Vercel starts the app with its own environment.",
    );
  }

  const local = parseEnvFile(LOCAL_ENV_FILE);
  if (!local) {
    fail(
      `${LOCAL_ENV_FILE} is missing. Run \`node scripts/bootstrap-env.mjs\` (or copy ` +
        ".env.example` and fill the development database) — this helper never falls back to " +
        ".env.production.local.",
    );
  }

  const databaseUrl = local.get("DATABASE_URL");
  if (!databaseUrl) {
    fail(`${LOCAL_ENV_FILE} has no DATABASE_URL; refusing to fall back to a deployment env file.`);
  }

  const target = parsePostgresTarget(databaseUrl);
  if (!target) {
    fail(`${LOCAL_ENV_FILE} DATABASE_URL is not a postgres:// connection string.`);
  }
  if (PRODUCTION_LIKE_DATABASES.has(target.database)) {
    fail(
      `${LOCAL_ENV_FILE} points at "${target.database}", which is a production-looking database. ` +
        "Point it at the development database (e.g. fakarni_dev).",
    );
  }

  for (const fileName of DEPLOYMENT_ENV_FILES) {
    const deployment = parseEnvFile(fileName);
    if (!deployment) continue;
    for (const key of ["DATABASE_URL", "DATABASE_URL_UNPOOLED"]) {
      const url = deployment.get(key);
      if (!url) continue;
      const deploymentTarget = parsePostgresTarget(url);
      if (
        deploymentTarget &&
        deploymentTarget.host === target.host &&
        deploymentTarget.database === target.database
      ) {
        fail(
          `${LOCAL_ENV_FILE} targets the same database as ${fileName} ` +
            `(${target.host}/${target.database}). Refusing to serve a production build ` +
            "against a deployment database.",
        );
      }
    }
  }

  const port = readPort(process.argv.slice(2));
  const serverEnv = {
    ...process.env,
    // Next does not override existing variables, so these win over
    // `.env.production.local` for both the server and any runtime read.
    DATABASE_URL: databaseUrl,
    DATABASE_URL_UNPOOLED: local.get("DATABASE_URL_UNPOOLED") ?? databaseUrl,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? `http://127.0.0.1:${port}`,
    NEXT_TELEMETRY_DISABLED: "1",
  };

  console.log(
    `[start:dev] production build against ${target.host}/${target.database} ` +
      `(from ${LOCAL_ENV_FILE}; deployment env files are ignored for the database)`,
  );
  console.log(`[start:dev] http://127.0.0.1:${port}`);

  const nextBin = path.join(REPO_ROOT, "node_modules", "next", "dist", "bin", "next");
  if (!fs.existsSync(nextBin)) {
    fail(`Next.js CLI not found at ${nextBin}; run \`pnpm install\` first.`);
  }

  const child = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
    cwd: REPO_ROOT,
    env: serverEnv,
    stdio: "inherit",
  });
  child.on("error", (error) => {
    console.error(`[start:dev] could not spawn next start: ${error.message}`);
    process.exitCode = 1;
  });
  child.on("exit", (code, signal) => {
    if (signal) {
      console.error(`[start:dev] next start terminated by ${signal}`);
      process.exitCode = 1;
      return;
    }
    process.exitCode = code ?? 1;
  });
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

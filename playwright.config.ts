import { defineConfig, devices } from "@playwright/test";

import { e2eEnv, webServerEnvironment } from "./tests/e2e/support/env";

/**
 * Playwright configuration for the Fakarni v2.1 release harness.
 *
 * Two browsers (Chromium + WebKit) × the two mobile viewports that gate the
 * customer loop (390 and 320 CSS px). The suite is semantic-only: no class or
 * DOM-shape assertions, so the `/shop` split and the checkout rework do not
 * break it.
 *
 * Environment (details and the test-database contract: `tests/e2e/README.md`):
 * - `E2E_PORT`              web-server port (default 3100)
 * - `PLAYWRIGHT_BASE_URL`   external target; skips the local web server
 * - `E2E_WEB_SERVER`        `dev` (default locally) or `start` (default with CI=1)
 * - `E2E_DATABASE_URL`      isolated test database (fallbacks: TEST_DATABASE_URL,
 *                           DATABASE_URL, then `.env.test`). DB-less otherwise.
 * - `E2E_DB_PREPARE=0`      skip the migrate + seed pre-flight
 * - `E2E_REUSE_SERVER=1`    attach to an existing local server instead of starting one
 * - `E2E_ALLOW_REMOTE=1`    allow a read-only run against a non-local base URL
 */

const WEB_SERVER_TIMEOUT_MS = 180_000;
const TEST_TIMEOUT_MS = 60_000;

const viewport390 = { width: 390, height: 844 };
const viewport320 = { width: 320, height: 568 };

const webServer =
  e2eEnv.webServer === "external"
    ? undefined
    : {
        command: e2eEnv.webServer === "start" ? "pnpm start" : "pnpm dev",
        // `/robots.txt` is a static metadata route: it answers 200 even with no
        // database, so it is a truthful "server is listening" probe. The DB
        // readiness probe runs in the global setup instead.
        url: `${e2eEnv.baseURL}/robots.txt`,
        env: webServerEnvironment(e2eEnv),
        reuseExistingServer: process.env.E2E_REUSE_SERVER === "1" && !process.env.CI,
        timeout: WEB_SERVER_TIMEOUT_MS,
        stdout: "pipe" as const,
        stderr: "pipe" as const,
      };

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: TEST_TIMEOUT_MS,
  expect: { timeout: 10_000 },
  outputDir: "test-results",
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  globalSetup: "./tests/e2e/global-setup.ts",
  metadata: {
    databaseMode: e2eEnv.databaseMode,
    webServer: e2eEnv.webServer,
    viewports: "390, 320",
  },
  use: {
    baseURL: e2eEnv.baseURL,
    locale: "ar-DZ",
    timezoneId: "Africa/Algiers",
    colorScheme: "light",
    reducedMotion: "reduce",
    // The pass page registers a service worker; blocking it keeps every test
    // deterministic and prevents stale offline caches from leaking between runs.
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: "chromium-390",
      use: { ...devices["Pixel 5"], viewport: viewport390 },
    },
    {
      name: "chromium-320",
      use: { ...devices["Pixel 5"], viewport: viewport320 },
    },
    {
      name: "webkit-390",
      use: { ...devices["iPhone 12"], viewport: viewport390 },
    },
    {
      name: "webkit-320",
      use: { ...devices["iPhone SE"], viewport: viewport320 },
    },
  ],
  webServer,
});

import { test as base, expect, type APIRequestContext, type Page } from "@playwright/test";

import { e2eEnv, isLoopbackHost } from "./env";

/**
 * Shared E2E fixtures.
 *
 * - `database` probes `/api/health` once per test. When a test database is
 *   configured (`E2E_DATABASE_URL`/`TEST_DATABASE_URL`/`.env.test`) the probe
 *   must succeed — a missing database is a failure, not a silent skip. Tests
 *   that need seeded rows call `test.skip(!database.ready, ...)` only when the
 *   suite runs in DB-less mode.
 * - The built-in `page` is wrapped so that any request leaving the local
 *   origin fails the test. The app budget is zero third-party requests and the
 *   smoke suite must never send a real WhatsApp/push/tracking request.
 */

export type HealthBody = Readonly<{
  ok?: boolean;
  service?: string;
  db?: boolean;
  schema?: boolean;
}>;

export type DatabaseProbe = Readonly<{
  /** The server answers 200 with both the DB and its schema ready. */
  ready: boolean;
  status: number;
  body: HealthBody;
}>;

function describeProbe(probe: DatabaseProbe): string {
  return `status=${probe.status} body=${JSON.stringify(probe.body)}`;
}

async function probeDatabase(request: APIRequestContext): Promise<DatabaseProbe> {
  const response = await request.get("/api/health", {
    failOnStatusCode: false,
  });
  let body: HealthBody = {};
  try {
    body = (await response.json()) as HealthBody;
  } catch {
    body = {};
  }
  const ready = response.status() === 200 && body.db === true && body.schema === true;

  if (!ready && e2eEnv.requireDatabase) {
    throw new Error(
      "[e2e] a test database is configured but /api/health is not ready: " +
        `${describeProbe({ ready, status: response.status(), body })}. ` +
        "Run `pnpm exec tsx scripts/test-db.ts check` (then `... prepare`) against the isolated test database. " +
        "Nothing was written. Do not point the suite at a live database.",
    );
  }

  if (ready && e2eEnv.databaseMode === "no-db" && e2eEnv.webServer !== "external") {
    throw new Error(
      "[e2e] DB-less mode expected /api/health to answer 503, but the server has a database connected. " +
        "Refusing to continue: an unset E2E_DATABASE_URL must never fall back to a .env* database.",
    );
  }

  return { ready, status: response.status(), body };
}

type Fixtures = {
  database: DatabaseProbe;
};

export const test = base.extend<Fixtures>({
  // Playwright calls fixtures with a `use` callback; it is named `provide` here
  // so `react-hooks/rules-of-hooks` does not mistake it for a React hook.
  database: async ({ request }, provide) => {
    await provide(await probeDatabase(request));
  },

  page: async ({ page, baseURL }, provide) => {
    const allowedHosts = new Set<string>();
    if (baseURL) {
      try {
        const parsed = new URL(baseURL);
        allowedHosts.add(parsed.hostname.toLowerCase());
      } catch {
        // baseURL is validated by the config; nothing to add here.
      }
    }
    allowedHosts.add("localhost");
    allowedHosts.add("127.0.0.1");
    allowedHosts.add("[::1]");
    allowedHosts.add("::1");

    const blocked: string[] = [];
    await page.route("**/*", async (route) => {
      const requestUrl = route.request().url();
      let hostname: string;
      try {
        hostname = new URL(requestUrl).hostname.toLowerCase();
      } catch {
        await route.continue();
        return;
      }
      if (allowedHosts.has(hostname) || isLoopbackHost(hostname)) {
        await route.continue();
        return;
      }
      // No third-party requests, no external send: abort and surface it.
      blocked.push(requestUrl);
      await route.abort("blockedbyclient");
    });

    await provide(page);

    if (blocked.length > 0) {
      throw new Error(
        `[e2e] the page attempted external network request(s): ${blocked.join(", ")}. ` +
          "The app budget is zero third-party requests and E2E must never send a real WhatsApp/push request.",
      );
    }
  },
});

/** Convenience re-export so specs import a single module. */
export { expect };

/** Shared page-level assertion: the server rendered a real page, not an error shell. */
export async function expectValidLocaleDocument(page: Page, locale: "ar" | "fr"): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
}

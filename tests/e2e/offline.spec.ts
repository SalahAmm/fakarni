import type { Page } from "@playwright/test";

import { expect, test } from "./support/fixtures";

/**
 * Offline / PWA identity / two-service-worker boundary suite (E9).
 *
 * Complements `tests/smoke.spec.ts`: that spec keeps `serviceWorkers: "block"`
 * for determinism, this one runs with workers allowed and asserts the ADR 0008
 * contract directly in a browser:
 * - both manifests, icon sets and `Service-Worker-Allowed` headers;
 * - the customer worker never caches or serves `/shop*`;
 * - the shop worker never purges the customer pass cache (shared origin-wide
 *   Cache Storage) and has its own shop-branded offline shell;
 * - offline customer navigation falls back to `/offline.html`.
 *
 * Chromium only: cache-storage/scope assertions are engine behaviour, WebKit
 * layout is covered by the smoke suite, and iOS installed-PWA behaviour is a
 * manual release gate (docs/audit/V2-1/QA.md §6).
 */

test.use({ serviceWorkers: "allow" });

// Service-worker registrations/caches are shared by contexts of one browser
// instance, so these assertions must not race each other across workers.
test.describe.configure({ mode: "serial" });

const CHROMIUM_ONLY = "SW cache/scope assertions run on Chromium; installed iOS is a manual gate.";

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "chromium-390", CHROMIUM_ONLY);
});

async function registerWorker(page: Page, src: string, scope: string): Promise<string> {
  // Wait for *this registration* to have an active worker. `navigator
  // .serviceWorker.ready` resolves for the registration matching the current
  // document (here the customer worker), not for a newly registered shop
  // worker whose scope does not cover the page.
  return page.evaluate(
    async ({ src: workerSrc, scope: workerScope }) => {
      const registration = await navigator.serviceWorker.register(workerSrc, {
        scope: workerScope,
      });
      const deadline = Date.now() + 15_000;
      while (!registration.active) {
        if (Date.now() > deadline) {
          throw new Error(`service worker ${workerSrc} did not activate`);
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return registration.scope;
    },
    { src, scope },
  );
}

async function waitForController(page: Page): Promise<void> {
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, {
    timeout: 15_000,
  });
}

async function cacheSnapshot(page: Page): Promise<Record<string, string[]>> {
  return page.evaluate(async () => {
    const names = await caches.keys();
    const entries: Record<string, string[]> = {};
    for (const name of names) {
      const cache = await caches.open(name);
      entries[name] = (await cache.keys()).map((request) => {
        const url = new URL(request.url);
        return `${url.pathname}${url.search}`;
      });
    }
    return entries;
  });
}

function cachePaths(snapshot: Record<string, string[]>): string[] {
  return Object.values(snapshot).flat();
}

test.describe("PWA identity and worker headers", () => {
  test("customer and shop manifests expose the right identity, scope and icons", async ({
    request,
  }) => {
    const customerResponse = await request.get("/manifest.webmanifest");
    expect(customerResponse.status()).toBe(200);
    expect(customerResponse.headers()["content-type"] ?? "").toContain("manifest+json");
    expect(customerResponse.headers()["cache-control"] ?? "").toContain("max-age=3600");
    const customer = (await customerResponse.json()) as {
      id?: string;
      start_url?: string;
      scope?: string;
      name?: string;
      display?: string;
      icons?: Array<{ src: string; sizes: string; purpose?: string }>;
    };
    expect(customer.id).toBe("/");
    expect(customer.start_url).toBe("/start");
    expect(customer.scope).toBe("/");
    expect(customer.name).toContain("MyLife VIP");
    expect(customer.display).toBe("standalone");
    const customerIcons = customer.icons ?? [];
    expect(customerIcons.length).toBeGreaterThanOrEqual(3);
    for (const icon of customerIcons) {
      expect(icon.src.startsWith("/icons/")).toBe(true);
      const response = await request.get(icon.src);
      expect(response.status(), `customer icon ${icon.src}`).toBe(200);
      expect(response.headers()["content-type"]).toContain("image/png");
    }
    expect(customerIcons.some((icon) => icon.purpose === "maskable")).toBe(true);

    const shopResponse = await request.get("/shop.webmanifest");
    expect(shopResponse.status()).toBe(200);
    const shop = (await shopResponse.json()) as {
      id?: string;
      start_url?: string;
      scope?: string;
      name?: string;
      icons?: Array<{ src: string; sizes: string; purpose?: string }>;
    };
    expect(shop.id).toBe("/shop");
    expect(shop.start_url).toBe("/shop");
    expect(shop.scope).toBe("/shop");
    expect(shop.name).toContain("المحل");
    const shopIcons = shop.icons ?? [];
    expect(shopIcons.length).toBeGreaterThanOrEqual(3);
    for (const icon of shopIcons) {
      expect(icon.src.startsWith("/shop/icons/")).toBe(true);
      const response = await request.get(icon.src);
      expect(response.status(), `shop icon ${icon.src}`).toBe(200);
      expect(response.headers()["content-type"]).toContain("image/png");
    }
    expect(shopIcons.some((icon) => icon.purpose === "maskable")).toBe(true);

    // The two installs must be distinguishable by explicit start/scope/name.
    expect(shop.start_url).not.toBe(customer.start_url);
    expect(shop.name).not.toBe(customer.name);
  });

  test("service workers are served with the correct allowed scope and no-store", async ({
    request,
  }) => {
    const customer = await request.get("/sw.js");
    expect(customer.status()).toBe(200);
    expect(customer.headers()["service-worker-allowed"]).toBe("/");
    expect(customer.headers()["cache-control"] ?? "").toMatch(/no-store|no-cache/);

    const shop = await request.get("/shop/sw.js");
    expect(shop.status()).toBe(200);
    // Scope must equal the manifest scope and must not end in `/`: a `/shop/`
    // scope cannot control `/shop`, the installed start_url.
    expect(shop.headers()["service-worker-allowed"]).toBe("/shop");
    // QA-RUN-1 B5: the worker rule must win over the generic `/shop/:path*`
    // no-store rule (last-match-wins), so the intended no-cache header ships.
    expect(shop.headers()["cache-control"]).toBe("no-cache, no-store, must-revalidate");

    // Immutable icon assets must not be shadowed by the /shop no-store rule.
    const shopIcon = await request.get("/shop/icons/icon-192.png");
    expect(shopIcon.status()).toBe(200);
    expect(shopIcon.headers()["cache-control"] ?? "").toContain("immutable");

    // Shop screens are private; the offline shells are customer/shop branded.
    const shopPage = await request.get("/shop/login");
    expect(shopPage.headers()["cache-control"] ?? "").toContain("no-store");
    expect(shopPage.headers()["x-robots-tag"] ?? "").toContain("noindex");
  });

  test("offline shells are standalone and brand-isolated", async ({ request }) => {
    const customer = await request.get("/offline.html");
    expect(customer.status()).toBe(200);
    const customerHtml = await customer.text();
    expect(customerHtml).toContain('href="/ar/claim"');
    expect(customerHtml).not.toContain("/shop");
    expect(customerHtml).not.toMatch(/<script/i);

    const shop = await request.get("/shop/offline.html");
    expect(shop.status()).toBe(200);
    const shopHtml = await shop.text();
    expect(shopHtml).toContain("المحل — ماي لايف");
    expect(shopHtml).toContain('href="/shop"');
    expect(shopHtml).not.toContain("/ar/claim");
    expect(shopHtml).not.toContain("MyLife VIP");
  });
});

test.describe("two worker scopes and offline behaviour", () => {
  test("customer worker never caches /shop and serves the offline pass", async ({
    context,
    page,
  }) => {
    await page.goto("/offline.html");
    expect(await registerWorker(page, "/sw.js", "/")).toMatch(/\/$/);
    await waitForController(page);

    await page.goto("/ar/claim");
    // Navigating into /shop legitimately boots the shop app's own worker; what
    // matters is that the *customer* worker never stores a shop response.
    await page.goto("/shop/login");
    await page.goto("/offline.html");

    const snapshot = await cacheSnapshot(page);
    const customerNames = Object.keys(snapshot).filter((name) =>
      name.startsWith("fakarni-customer-"),
    );
    expect(customerNames).toContain("fakarni-customer-v6-static");
    const customerPaths = customerNames.flatMap((name) => snapshot[name] ?? []);
    expect(customerPaths).toContain("/ar/claim");
    expect(
      customerPaths.some((path) => path === "/shop" || path.startsWith("/shop/")),
      "customer caches must never contain a shop response",
    ).toBe(false);

    await context.setOffline(true);
    try {
      const offline = await page.goto("/ar/offline-probe");
      expect(offline?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: "بلا شبكة" })).toBeVisible();
      await expect(page.getByRole("link", { name: "البطاقة" })).toHaveAttribute(
        "href",
        "/ar/claim",
      );

      // The customer worker must not fabricate a shop response when offline.
      await expect(page.goto("/shop/login")).rejects.toThrow();
    } finally {
      await context.setOffline(false);
    }
  });

  test("shop worker keeps the /shop scope, has a shop offline shell and preserves the customer cache", async ({
    context,
    page,
  }) => {
    // Seed the customer pass cache first, then activate the shop worker on the
    // same origin: the second activation must not purge the first app's caches.
    await page.goto("/offline.html");
    await registerWorker(page, "/sw.js", "/");
    await page.goto("/ar/claim");

    const shopScope = await registerWorker(page, "/shop/sw.js", "/shop");
    expect(new URL(shopScope).pathname).toBe("/shop");

    const snapshot = await cacheSnapshot(page);
    const names = Object.keys(snapshot);
    expect(names).toContain("fakarni-customer-v6-static");
    expect(names).toContain("fakarni-shop-v6-static");
    expect(cachePaths(snapshot)).toContain("/ar/claim");

    await context.setOffline(true);
    try {
      const shopOffline = await page.goto("/shop");
      expect(shopOffline?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: "ما كانش الشبكة" })).toBeVisible();
      await expect(page.getByRole("link", { name: "افتح المحل" })).toHaveAttribute(
        "href",
        "/shop",
      );

      // Both apps keep their own offline surface at the same time.
      const customerOffline = await page.goto("/ar/claim");
      expect(customerOffline?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.locator("body")).not.toContainText("ما كانش الشبكة");
    } finally {
      await context.setOffline(false);
    }
  });

  test("legacy owner URLs stay inside /shop and never reach the customer app", async ({
    request,
  }) => {
    for (const legacy of ["/admin", "/ar/admin", "/fr/admin/queue"] as const) {
      const response = await request.get(legacy, { maxRedirects: 0 });
      expect([307, 308]).toContain(response.status());
      const location = response.headers()["location"] ?? "";
      expect(location).toMatch(/^\/shop(\/|$)/);
    }

    const start = await request.get("/start", { maxRedirects: 0 });
    expect([307, 308]).toContain(start.status());
    expect(start.headers()["location"] ?? "").toMatch(/^\/(ar|fr)\/start$/);
  });
});

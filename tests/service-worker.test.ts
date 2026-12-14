import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

import { describe, expect, it, vi } from "vitest";

/**
 * Service-worker routing/cache contract tests (E9).
 *
 * `public/sw.js` and `public/shop/sw.js` are plain scripts that run inside a
 * worker, so they cannot be imported. Each test evaluates the real file in a
 * `node:vm` context with a fake `self`, `caches` and `fetch`, then dispatches
 * real lifecycle/fetch/message/push events and asserts what the worker caches,
 * intercepts, purges or opens.
 *
 * The two properties these tests protect are the two-app boundary (ADR 0008):
 * - the customer worker never intercepts or serves `/shop*`, `/api/shop*`,
 *   `/api/staff*` or legacy `/{locale}/admin*`;
 * - Cache Storage is origin-wide, so neither worker may purge the other's
 *   caches on activate (the v6 cutover regression this suite pins down).
 */

const ROOT = path.resolve(__dirname, "..");
const ORIGIN = "https://fakarni.test";

const CUSTOMER_SW = fs.readFileSync(path.join(ROOT, "public", "sw.js"), "utf8");
const SHOP_SW = fs.readFileSync(path.join(ROOT, "public", "shop", "sw.js"), "utf8");
const CUSTOMER_OFFLINE = fs.readFileSync(path.join(ROOT, "public", "offline.html"), "utf8");
const SHOP_OFFLINE = fs.readFileSync(path.join(ROOT, "public", "shop", "offline.html"), "utf8");

const CUSTOMER_VERSION = "fakarni-customer-v6";
const CUSTOMER_STATIC = `${CUSTOMER_VERSION}-static`;
const CUSTOMER_CARDS = `${CUSTOMER_VERSION}-cards`;
const SHOP_VERSION = "fakarni-shop-v6";
const SHOP_STATIC = `${SHOP_VERSION}-static`;
const SHOP_PAGES = `${SHOP_VERSION}-pages`;

const CUSTOMER_OFFLINE_MARKER = 'href="/ar/claim"';
const SHOP_OFFLINE_MARKER = "آخر نسخة من المحل";

type FakeRequest = {
  url: string;
  method?: string;
  mode?: string;
};

type WorkerListener = (event: Record<string, unknown>) => void;

type FetchMode =
  | { kind: "ok"; body?: string; contentType?: string }
  | { kind: "fail" }
  | { kind: "status"; status: number };

function urlKey(request: string | FakeRequest): string {
  const raw = typeof request === "string" ? request : request.url;
  return new URL(raw, ORIGIN).href;
}

class FakeCache {
  readonly entries = new Map<string, Response>();

  constructor(private readonly network: FakeFetch) {}

  async addAll(requests: string[]): Promise<void> {
    for (const request of requests) {
      const response = await this.network.fetch(urlKey(request));
      if (!response.ok) throw new Error(`addAll failed for ${request}`);
      this.entries.set(urlKey(request), response);
    }
  }

  async put(request: string | FakeRequest, response: Response): Promise<void> {
    this.entries.set(urlKey(request), response);
  }

  async match(request: string | FakeRequest): Promise<Response | undefined> {
    return this.entries.get(urlKey(request));
  }

  async delete(request: string | FakeRequest): Promise<boolean> {
    return this.entries.delete(urlKey(request));
  }

  async keys(): Promise<Array<{ url: string }>> {
    return [...this.entries.keys()].map((url) => ({ url }));
  }
}

class FakeCaches {
  constructor(private readonly network: FakeFetch) {}

  readonly stores = new Map<string, FakeCache>();

  async open(name: string): Promise<FakeCache> {
    let cache = this.stores.get(name);
    if (!cache) {
      cache = new FakeCache(this.network);
      this.stores.set(name, cache);
    }
    return cache;
  }

  async keys(): Promise<string[]> {
    return [...this.stores.keys()];
  }

  async delete(name: string): Promise<boolean> {
    return this.stores.delete(name);
  }

  async match(request: string | FakeRequest): Promise<Response | undefined> {
    for (const cache of this.stores.values()) {
      const hit = await cache.match(request);
      if (hit) return hit;
    }
    return undefined;
  }
}

class FakeFetch {
  readonly calls: string[] = [];
  private readonly responses = new Map<string, FetchMode>();
  private defaultMode: FetchMode = { kind: "ok" };

  set(url: string, mode: FetchMode): void {
    this.responses.set(urlKey(url), mode);
  }

  failAll(): void {
    this.defaultMode = { kind: "fail" };
  }

  resetCalls(): void {
    this.calls.length = 0;
  }

  count(url?: string): number {
    return url ? this.calls.filter((call) => call === urlKey(url)).length : this.calls.length;
  }

  fetch = async (input: string): Promise<Response> => {
    const key = urlKey(input);
    this.calls.push(key);
    const mode = this.responses.get(key) ?? this.defaultMode;
    if (mode.kind === "fail") throw new TypeError("Failed to fetch");
    if (mode.kind === "status") {
      return new Response("error", { status: mode.status });
    }
    if (key.endsWith("/shop/offline.html")) {
      return new Response(SHOP_OFFLINE, {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
    if (key.endsWith("/offline.html")) {
      return new Response(CUSTOMER_OFFLINE, {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
    return new Response(mode.body ?? `<html lang="ar" dir="rtl">${key}</html>`, {
      headers: { "content-type": mode.contentType ?? "text/html; charset=utf-8" },
    });
  };
}

type LoadedWorker = {
  name: string;
  listeners: Map<string, WorkerListener[]>;
  caches: FakeCaches;
  network: FakeFetch;
  self: {
    skipWaiting: ReturnType<typeof vi.fn>;
    clients: {
      claim: ReturnType<typeof vi.fn>;
      matchAll: ReturnType<typeof vi.fn>;
      openWindow: ReturnType<typeof vi.fn>;
    };
    registration: { showNotification: ReturnType<typeof vi.fn> };
  };
};

function loadWorker(name: "customer" | "shop"): LoadedWorker {
  const network = new FakeFetch();
  const listeners = new Map<string, WorkerListener[]>();
  const cacheStorage = new FakeCaches(network);

  const self = {
    location: { origin: ORIGIN },
    addEventListener(type: string, listener: WorkerListener) {
      const existing = listeners.get(type) ?? [];
      existing.push(listener);
      listeners.set(type, existing);
    },
    skipWaiting: vi.fn(() => Promise.resolve()),
    clients: {
      claim: vi.fn(() => Promise.resolve()),
      matchAll: vi.fn(() => Promise.resolve([])),
      openWindow: vi.fn(() => Promise.resolve(null)),
    },
    registration: { showNotification: vi.fn(() => Promise.resolve()) },
  };

  const sandbox = {
    self,
    caches: cacheStorage,
    fetch: network.fetch,
    URL,
    Headers,
    Response,
    console,
  };
  vm.runInNewContext(name === "customer" ? CUSTOMER_SW : SHOP_SW, sandbox, {
    filename: name === "customer" ? "public/sw.js" : "public/shop/sw.js",
  });

  return { name, listeners, caches: cacheStorage, network, self };
}

async function fireLifecycle(worker: LoadedWorker, type: string): Promise<void> {
  const pending: Array<Promise<unknown>> = [];
  const event = {
    waitUntil: (promise: Promise<unknown>) => pending.push(promise),
  };
  for (const listener of worker.listeners.get(type) ?? []) listener(event);
  await Promise.allSettled(pending);
}

type FetchResult = { intercepted: boolean; response?: Response; error?: unknown };

async function fireFetch(worker: LoadedWorker, request: FakeRequest): Promise<FetchResult> {
  let responsePromise: Promise<Response> | null = null;
  const event = {
    request: { method: "GET", mode: "no-cors", ...request },
    respondWith: (promise: Promise<Response>) => {
      responsePromise = promise;
    },
    waitUntil: () => undefined,
  };
  for (const listener of worker.listeners.get("fetch") ?? []) listener(event);
  if (!responsePromise) return { intercepted: false };
  try {
    return { intercepted: true, response: await responsePromise };
  } catch (error) {
    return { intercepted: true, error };
  }
}

async function fireMessage(worker: LoadedWorker, data: unknown): Promise<void> {
  const pending: Array<Promise<unknown>> = [];
  const event = {
    data,
    waitUntil: (promise: Promise<unknown>) => pending.push(promise),
  };
  for (const listener of worker.listeners.get("message") ?? []) listener(event);
  await Promise.allSettled(pending);
}

async function firePush(
  worker: LoadedWorker,
  data: string | null,
): Promise<{ title: string; options: Record<string, unknown> }> {
  const pending: Array<Promise<unknown>> = [];
  const event = {
    data: data === null ? null : { json: () => JSON.parse(data), text: () => data },
    waitUntil: (promise: Promise<unknown>) => pending.push(promise),
  };
  for (const listener of worker.listeners.get("push") ?? []) listener(event);
  await Promise.allSettled(pending);
  const call = worker.self.registration.showNotification.mock.calls.at(-1);
  expect(call).toBeDefined();
  return { title: call?.[0] as string, options: (call?.[1] ?? {}) as Record<string, unknown> };
}

async function fireNotificationClick(
  worker: LoadedWorker,
  url: string,
): Promise<{ opened: unknown; focusCalls: number }> {
  const pending: Array<Promise<unknown>> = [];
  const event = {
    notification: { close: () => undefined, data: { url } },
    waitUntil: (promise: Promise<unknown>) => pending.push(promise),
  };
  for (const listener of worker.listeners.get("notificationclick") ?? []) listener(event);
  await Promise.allSettled(pending);
  return {
    opened: worker.self.clients.openWindow.mock.calls.at(-1)?.[0] ?? null,
    focusCalls: worker.self.clients.matchAll.mock.calls.length,
  };
}

async function openCache(worker: LoadedWorker, name: string): Promise<FakeCache> {
  return worker.caches.open(name);
}

async function cacheKeys(worker: LoadedWorker): Promise<string[]> {
  return (await worker.caches.keys()).sort();
}

function expectShopBranded(response: Response | undefined): void {
  expect(response).toBeDefined();
  expect(response?.status).toBe(200);
}

describe("customer service worker (public/sw.js)", () => {
  it("uses the spec cache names and never the old shared `fakarni-v*` family", () => {
    expect(CUSTOMER_SW).toContain(`const VERSION = "${CUSTOMER_VERSION}"`);
    expect(CUSTOMER_SW).toContain("fakarni-customer-v6");
    expect(CUSTOMER_SW).not.toContain('const VERSION = "fakarni-v6"');
    expect(CUSTOMER_SW).not.toContain('const VERSION = "fakarni-v5"');
  });

  it("does not intercept shop, shop-API, staff-API or legacy admin URLs", async () => {
    const worker = loadWorker("customer");
    const paths = [
      "/shop",
      "/shop/login",
      "/shop/people?filter=tag",
      "/shop/sw.js",
      "/shop/icons/icon-192.png",
      "/shop.webmanifest",
      "/shop/offline.html",
      "/api/shop/campaigns",
      "/api/staff/session",
      "/admin",
      "/ar/admin/queue",
      "/fr/admin/settings",
    ];
    for (const pathname of paths) {
      const result = await fireFetch(worker, { url: `${ORIGIN}${pathname}`, mode: "navigate" });
      expect(result.intercepted, `customer SW must ignore ${pathname}`).toBe(false);
    }
    expect(worker.network.count()).toBe(0);
  });

  it("ignores cross-origin, non-GET, API and setup requests", async () => {
    const worker = loadWorker("customer");
    const ignored: FakeRequest[] = [
      { url: "https://shop.example.com/shop", method: "GET", mode: "navigate" },
      { url: `${ORIGIN}/ar/claim`, method: "POST", mode: "navigate" },
      { url: `${ORIGIN}/api/push/subscribe`, method: "GET" },
      { url: `${ORIGIN}/ar/setup`, method: "GET", mode: "navigate" },
      { url: `${ORIGIN}/fr/setup?key=abc`, method: "GET", mode: "navigate" },
    ];
    for (const request of ignored) {
      const result = await fireFetch(worker, request);
      expect(result.intercepted, `customer SW must ignore ${request.url}`).toBe(false);
    }
  });

  it("serves static assets cache-first from its own cache only", async () => {
    const worker = loadWorker("customer");
    const first = await fireFetch(worker, {
      url: `${ORIGIN}/_next/static/chunks/app.js`,
      mode: "no-cors",
    });
    expect(first.intercepted).toBe(true);
    expect(await first.response?.text()).toContain("_next/static/chunks/app.js");
    expect(worker.network.count(`${ORIGIN}/_next/static/chunks/app.js`)).toBe(1);

    const second = await fireFetch(worker, {
      url: `${ORIGIN}/_next/static/chunks/app.js`,
      mode: "no-cors",
    });
    expect(second.intercepted).toBe(true);
    expect(worker.network.count(`${ORIGIN}/_next/static/chunks/app.js`)).toBe(1);
    expect((await openCache(worker, CUSTOMER_STATIC)).entries.size).toBeGreaterThan(0);
  });

  it("caches claim navigations network-first and serves them when offline", async () => {
    const worker = loadWorker("customer");
    const online = await fireFetch(worker, { url: `${ORIGIN}/ar/claim`, mode: "navigate" });
    expect(online.intercepted).toBe(true);
    expect(online.response?.status).toBe(200);
    const claimCache = await openCache(worker, CUSTOMER_STATIC);
    expect(claimCache.entries.has(`${ORIGIN}/ar/claim`)).toBe(true);

    worker.network.failAll();
    const offline = await fireFetch(worker, { url: `${ORIGIN}/ar/claim`, mode: "navigate" });
    expect(offline.intercepted).toBe(true);
    expect(offline.response?.status).toBe(200);
    expect(await offline.response?.text()).toContain("<html");
  });

  it("keeps the pass in its own cache and against its own scope", async () => {
    const worker = loadWorker("customer");
    await fireLifecycle(worker, "install");
    const cardPath = `${ORIGIN}/ar/card/ABCDEFGHIJKLMNOP`;
    await fireFetch(worker, { url: cardPath, mode: "navigate" });
    expect((await openCache(worker, CUSTOMER_CARDS)).entries.has(cardPath)).toBe(true);

    // A stale shop snapshot must never satisfy a customer navigation.
    const shopCache = await openCache(worker, "fakarni-shop-v6-pages");
    await shopCache.put(cardPath, new Response("SHOP-SNAPSHOT"));
    const shopOnly = await openCache(worker, CUSTOMER_CARDS);
    shopOnly.entries.delete(cardPath);
    worker.network.failAll();
    const offline = await fireFetch(worker, { url: cardPath, mode: "navigate" });
    const html = await offline.response?.text();
    expect(offline.intercepted).toBe(true);
    expect(html).not.toContain("SHOP-SNAPSHOT");
    expect(html).toContain(CUSTOMER_OFFLINE_MARKER);
  });

  it("falls back to /offline.html for an unknown navigation when offline", async () => {
    const worker = loadWorker("customer");
    await fireLifecycle(worker, "install");
    worker.network.failAll();
    const result = await fireFetch(worker, {
      url: `${ORIGIN}/ar/not-a-route`,
      mode: "navigate",
    });
    expect(result.intercepted).toBe(true);
    expect(result.response?.status).toBe(200);
    expect(await result.response?.text()).toContain(CUSTOMER_OFFLINE_MARKER);
  });

  it("purges only its own legacy caches on activate (never the shop snapshot)", async () => {
    const worker = loadWorker("customer");
    const seeded = [
      "fakarni-v5-static",
      "fakarni-v5-cards",
      "fakarni-v5-admin",
      "fakarni-v6-static", // E1 pre-rename staging cache, still legacy
      "fakarni-v1-cards",
      CUSTOMER_STATIC,
      CUSTOMER_CARDS,
      "fakarni-shop-v6-static",
      "fakarni-shop-v6-pages",
      "fakarni-shop-v5-pages",
      "some-unrelated-cache",
    ];
    for (const name of seeded) await openCache(worker, name);

    await fireLifecycle(worker, "activate");

    expect(await cacheKeys(worker)).toEqual(
      [
        CUSTOMER_CARDS,
        CUSTOMER_STATIC,
        "fakarni-shop-v5-pages",
        "fakarni-shop-v6-pages",
        "fakarni-shop-v6-static",
        "some-unrelated-cache",
      ].sort(),
    );
  });

  it("CLEAR_ADMIN deletes legacy admin caches only", async () => {
    const worker = loadWorker("customer");
    for (const name of ["fakarni-v5-admin", "fakarni-v5-static", CUSTOMER_STATIC, SHOP_PAGES]) {
      await openCache(worker, name);
    }
    await fireMessage(worker, "CLEAR_ADMIN");
    expect(await cacheKeys(worker)).toEqual(
      [CUSTOMER_STATIC, SHOP_PAGES, "fakarni-v5-static"].sort(),
    );
  });

  it("customer pushes default to the customer identity and never open /shop", async () => {
    const worker = loadWorker("customer");
    const { title, options } = await firePush(worker, null);
    expect(title).toBe("MyLife VIP");
    expect(options.dir).toBe("rtl");
    expect(options.icon).toBe("/icons/icon-192.png");

    const crossApp = await fireNotificationClick(worker, `${ORIGIN}/shop/people`);
    expect(crossApp.opened).toBe("/ar/claim");

    const crossOrigin = await fireNotificationClick(worker, "https://evil.example/shop");
    expect(crossOrigin.opened).toBe("/ar/claim");

    const cardTarget = await fireNotificationClick(worker, `${ORIGIN}/ar/card/ABCDEFGHIJKLMNOP`);
    expect(cardTarget.opened).toBe("/ar/card/ABCDEFGHIJKLMNOP");
  });
});

describe("shop service worker (public/shop/sw.js)", () => {
  it("uses the spec cache version and the shop offline shell", () => {
    expect(SHOP_SW).toContain(`const VERSION = "${SHOP_VERSION}"`);
    expect(SHOP_SW).toContain('const OFFLINE_URL = "/shop/offline.html"');
    expect(SHOP_SW).not.toContain('const OFFLINE_URL = "/offline.html"');
    expect(SHOP_SW).toContain("SNAPSHOT_TTL_MS = 24 * 60 * 60 * 1000");
  });

  it("only intercepts owned /shop paths and skips auth/keyed screens", async () => {
    const worker = loadWorker("shop");
    const ignored = [
      `${ORIGIN}/`,
      `${ORIGIN}/ar/claim`,
      `${ORIGIN}/shop/login`,
      `${ORIGIN}/shop/setup?key=abc`,
      `${ORIGIN}/shop/join?code=123456`,
      `${ORIGIN}/shop/recover`,
      `${ORIGIN}/shop/export/contacts`,
      `${ORIGIN}/shop/sw.js`,
      `${ORIGIN}/shop/offline.html`,
      `${ORIGIN}/api/push/subscribe`,
    ];
    for (const url of ignored) {
      const result = await fireFetch(worker, { url, mode: "navigate" });
      expect(result.intercepted, `shop SW must ignore ${url}`).toBe(false);
    }
    expect(worker.network.count()).toBe(0);
  });

  it("caches shop navigations as a stamped snapshot and serves it fresh offline", async () => {
    const worker = loadWorker("shop");
    const online = await fireFetch(worker, { url: `${ORIGIN}/shop/people`, mode: "navigate" });
    expect(online.intercepted).toBe(true);
    expect(online.response?.status).toBe(200);

    const pages = await openCache(worker, SHOP_PAGES);
    const cached = pages.entries.get(`${ORIGIN}/shop/people`);
    expect(cached).toBeDefined();
    const stampedAt = Number(cached?.headers.get("x-fakarni-cached-at"));
    expect(Math.abs(Date.now() - stampedAt)).toBeLessThan(60_000);

    worker.network.failAll();
    const offline = await fireFetch(worker, { url: `${ORIGIN}/shop/people`, mode: "navigate" });
    expect(offline.response?.status).toBe(200);
    expect(await offline.response?.text()).toContain("/shop/people");
  });

  it("drops a snapshot older than 24 h and serves the shop offline page instead", async () => {
    const worker = loadWorker("shop");
    await fireLifecycle(worker, "install");
    await fireFetch(worker, { url: `${ORIGIN}/shop/people`, mode: "navigate" });

    const pages = await openCache(worker, SHOP_PAGES);
    const cached = pages.entries.get(`${ORIGIN}/shop/people`);
    const body = await cached?.text();
    pages.entries.set(
      `${ORIGIN}/shop/people`,
      new Response(body, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "x-fakarni-cached-at": String(Date.now() - 25 * 60 * 60 * 1000),
        },
      }),
    );

    worker.network.failAll();
    const offline = await fireFetch(worker, { url: `${ORIGIN}/shop/people`, mode: "navigate" });
    const html = await offline.response?.text();
    expect(html).toContain(SHOP_OFFLINE_MARKER);
    expect(html).not.toContain("STALE-SHOP-DATA");
    expect(pages.entries.has(`${ORIGIN}/shop/people`)).toBe(false);
  });

  it("offline fallback is shop-branded and never the customer offline page", async () => {
    const worker = loadWorker("shop");
    await fireLifecycle(worker, "install");
    worker.network.failAll();
    const result = await fireFetch(worker, { url: `${ORIGIN}/shop`, mode: "navigate" });
    expectShopBranded(result.response);
    const html = await result.response?.text();
    expect(html).toContain(SHOP_OFFLINE_MARKER);
    expect(html).not.toContain("MyLife VIP");
    expect(html).not.toContain("/ar/claim");
  });

  it("purges only stale shop caches on activate (never the customer pass)", async () => {
    const worker = loadWorker("shop");
    const seeded = [
      "fakarni-shop-v5-static",
      "fakarni-shop-v5-pages",
      SHOP_STATIC,
      SHOP_PAGES,
      CUSTOMER_STATIC,
      CUSTOMER_CARDS,
      "some-unrelated-cache",
    ];
    for (const name of seeded) await openCache(worker, name);

    await fireLifecycle(worker, "activate");

    expect(await cacheKeys(worker)).toEqual(
      [
        CUSTOMER_CARDS,
        CUSTOMER_STATIC,
        SHOP_PAGES,
        SHOP_STATIC,
        "some-unrelated-cache",
      ].sort(),
    );
  });

  it("staff pushes carry no names and only open shop surfaces", async () => {
    const worker = loadWorker("shop");
    const { title, options } = await firePush(worker, null);
    expect(title).toBe("المحل — ماي لايف");
    expect(options.icon).toBe("/shop/icons/icon-192.png");
    expect(options.badge).toBe("/shop/icons/badge-72.png");
    expect(String(options.body)).not.toMatch(/[A-Za-z]{2,}/);

    const payload = await firePush(
      worker,
      JSON.stringify({ title: "المحل", body: "عندك مهمة", url: "/ar/claim" }),
    );
    expect(payload.title).toBe("المحل");

    const crossApp = await fireNotificationClick(worker, `${ORIGIN}/ar/claim`);
    expect(crossApp.opened).toBe("/shop");
    const crossOrigin = await fireNotificationClick(worker, "https://evil.example/shop");
    expect(crossOrigin.opened).toBe("/shop");
    const shopTarget = await fireNotificationClick(worker, `${ORIGIN}/shop/people`);
    expect(shopTarget.opened).toBe("/shop/people");
  });
});

describe("offline documents", () => {
  it("customer offline.html is customer-only Arabic and self-contained", () => {
    expect(CUSTOMER_OFFLINE).toContain('lang="ar"');
    expect(CUSTOMER_OFFLINE).toContain('dir="rtl"');
    expect(CUSTOMER_OFFLINE).toContain('href="/ar/claim"');
    expect(CUSTOMER_OFFLINE).not.toContain("/shop");
    expect(CUSTOMER_OFFLINE).not.toMatch(/https?:\/\//);
    expect(CUSTOMER_OFFLINE).not.toMatch(/<script/i);
    expect(CUSTOMER_OFFLINE).not.toMatch(/pin_hash|SESSION_SECRET|fakarni_shop/);
  });

  it("shop offline.html is shop-branded, self-contained and leaks nothing", () => {
    expect(SHOP_OFFLINE).toContain("المحل — ماي لايف");
    expect(SHOP_OFFLINE).toContain('lang="ar"');
    expect(SHOP_OFFLINE).toContain('dir="rtl"');
    expect(SHOP_OFFLINE).toContain('href="/shop"');
    expect(SHOP_OFFLINE).toContain('name="robots"');
    expect(SHOP_OFFLINE).not.toContain("/ar/claim");
    expect(SHOP_OFFLINE).not.toContain("MyLife VIP");
    expect(SHOP_OFFLINE).not.toMatch(/https?:\/\//);
    expect(SHOP_OFFLINE).not.toMatch(/<script/i);
    expect(SHOP_OFFLINE).not.toMatch(/pin_hash|SESSION_SECRET|fakarni_shop/i);
  });

  it("both workers keep third-party origins, secrets and staff names out", () => {
    for (const source of [CUSTOMER_SW, SHOP_SW]) {
      expect(source).not.toMatch(/https?:\/\/(?!fakarni)/);
      expect(source).not.toMatch(/pin_hash|SESSION_SECRET|WHATSAPP_/);
    }
    expect(SHOP_SW).not.toContain("MyLife VIP");
  });
});

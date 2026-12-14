/* Fakarni customer service worker — MyLife VIP (ADR 0008, v6).
 *
 * Scope: `/` (served with `Service-Worker-Allowed: /`). The shop app owns
 * `/shop/*` with its own worker (`public/shop/sw.js`); this worker returns
 * early for every shop, legacy-admin and API URL so a customer install can
 * never cache or serve an owner screen, an owner API response or an owner
 * manifest.
 *
 * Cache Storage is origin-wide, not per worker scope: the shop and customer
 * workers share one namespace. Therefore every cache name is app-prefixed and
 * this worker only ever deletes its own legacy caches (`fakarni-v5-*`, older
 * `fakarni-v*` and `*-admin`). It must never touch `fakarni-shop-*`: that is
 * the owner's offline snapshot.
 *
 * Offline contract: the pass (card HTML + gilt warranty page) is readable
 * offline; claim/privacy/recover fall back to the cached page, then to
 * `/offline.html`. Nothing secret and no owner data is cached here.
 */

const VERSION = "fakarni-customer-v6";
const STATIC_CACHE = `${VERSION}-static`;
const CARD_CACHE = `${VERSION}-cards`;
const OFFLINE_URL = "/offline.html";
const SHOP_CACHE_PREFIX = "fakarni-shop-";
/* Pre-v6 names: `fakarni-v5-static`, `fakarni-v1-cards`, and the legacy shared
 * owner snapshot `fakarni-v5-admin`. Only the customer worker is allowed to
 * delete these. */
const LEGACY_CACHE_PATTERN = /^fakarni-v\d+(?:-|$)/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        cache.addAll([
          "/icons/icon-192.png",
          "/icons/icon-512.png",
          "/icons/apple-touch-icon.png",
          "/brand/plaque.webp",
          "/brand/storefront-strip.webp",
          OFFLINE_URL,
        ]),
      )
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter(isStaleCustomerCache).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

/**
 * True for a cache owned by a previous customer worker (v1..v5, old `*-admin`).
 * The shop caches are preserved: the owner worker owns its own snapshot and the
 * customer worker must not purge it.
 */
function isStaleCustomerCache(key) {
  if (key.startsWith(`${VERSION}-`)) return false;
  if (key.startsWith(SHOP_CACHE_PREFIX)) return false;
  return LEGACY_CACHE_PATTERN.test(key) || key.includes("-admin");
}

/** `/shop*`, `/api/shop*`, `/api/staff*`: owned by the shop app, never ours. */
function isShopPath(pathname) {
  return (
    pathname === "/shop" ||
    pathname.startsWith("/shop/") ||
    pathname === "/shop.webmanifest" ||
    pathname === "/api/shop" ||
    pathname.startsWith("/api/shop/") ||
    pathname === "/api/staff" ||
    pathname.startsWith("/api/staff/")
  );
}

/** Pre-v6 owner URLs: 307 to `/shop`; never intercepted or cached here. */
function isLegacyOwnerPath(pathname) {
  return /^\/(?:(?:ar|fr)\/)?admin(?:\/|$)/.test(pathname);
}

function isCardPath(pathname) {
  return /\/(ar|fr)\/card\/[A-Z0-9]{16}$/i.test(pathname);
}

function isClaimPath(pathname) {
  return /\/(ar|fr)\/(claim|privacy|recover)(\/|$)/.test(pathname);
}

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/brand/") ||
    /\.(?:css|js|woff2?|png|jpg|jpeg|webp|svg|ico)$/.test(pathname)
  );
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    cache.put(request, response.clone()).catch(() => undefined);
  }
  return response;
}

async function offlineFallback() {
  const cache = await caches.open(STATIC_CACHE);
  const fallback = await cache.match(OFFLINE_URL);
  if (fallback) return fallback;
  throw new Error("offline");
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone()).catch(() => undefined);
    }
    return response;
  } catch {
    // Only this app's cache is consulted: a stale copy in the shop worker's
    // cache can never be served for a customer navigation.
    const cached = await cache.match(request);
    if (cached) return cached;
    return offlineFallback();
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const pathname = url.pathname;

  // The shop app is its own application: never cache or serve it from here.
  if (isShopPath(pathname) || isLegacyOwnerPath(pathname)) return;

  // APIs, setup and the install report are write/private surfaces.
  if (pathname.startsWith("/api/") || /^\/(?:ar|fr)\/setup(?:\/|$)/.test(pathname)) {
    return;
  }

  if (isStaticAsset(pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.mode === "navigate") {
    if (pathname === OFFLINE_URL) {
      event.respondWith(cacheFirst(request));
      return;
    }
    if (isCardPath(pathname)) {
      event.respondWith(networkFirst(request, CARD_CACHE));
      return;
    }
    if (isClaimPath(pathname)) {
      event.respondWith(networkFirst(request, STATIC_CACHE));
      return;
    }
    event.respondWith(networkFirst(request, STATIC_CACHE));
  }
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
  if (event.data === "CLEAR_ADMIN") {
    // Legacy escape hatch: only the pre-v6 `*-admin` cache is deleted. The
    // shop worker's snapshot belongs to the shop app and is left alone.
    event.waitUntil(
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((key) => key.includes("-admin") && !key.startsWith(SHOP_CACHE_PREFIX))
              .map((key) => caches.delete(key)),
          ),
        ),
    );
  }
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "MyLife VIP",
    body: "عندك جديد في بطاقتك.",
    url: "/ar/claim",
    tag: "fakarni",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-72.png",
  };
  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      payload.body = event.data.text();
    }
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      data: { url: payload.url },
      tag: payload.tag,
      icon: payload.icon,
      badge: payload.badge,
      dir: payload.dir || "rtl",
      lang: payload.lang || "ar",
      renotify: false,
    }),
  );
});

/** Customer notifications may only open customer surfaces (never `/shop`). */
function notificationTarget(raw) {
  let target = typeof raw === "string" && raw ? raw : "/ar/claim";
  try {
    const url = new URL(target, self.location.origin);
    if (url.origin !== self.location.origin) return "/ar/claim";
    target = `${url.pathname}${url.search}${url.hash}`;
    if (isShopPath(url.pathname) || isLegacyOwnerPath(url.pathname)) return "/ar/claim";
    return target;
  } catch {
    return "/ar/claim";
  }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = notificationTarget(event.notification.data?.url);
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if (client.url.includes(target) && "focus" in client) return client.focus();
        }
        if (self.clients.openWindow) return self.clients.openWindow(target);
      }),
  );
});

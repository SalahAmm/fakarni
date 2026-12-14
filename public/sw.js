/* Fakarni service worker: offline pass, owner snapshot cache and Web Push. */
const VERSION = "fakarni-v5";
const STATIC_CACHE = `${VERSION}-static`;
const CARD_CACHE = `${VERSION}-cards`;
const ADMIN_CACHE = `${VERSION}-admin`;
const ADMIN_TTL_MS = 24 * 60 * 60 * 1000;
const OFFLINE_URL = "/offline.html";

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
        Promise.all(
          keys
            .filter((key) => !key.startsWith(VERSION))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isCardPath(pathname) {
  return /\/(ar|fr)\/card\/[A-Z0-9]{16}$/i.test(pathname);
}

function isAdminPath(pathname) {
  return /\/(ar|fr)\/admin(\/|$)/.test(pathname);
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
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    const cache = await caches.open(STATIC_CACHE);
    cache.put(request, response.clone()).catch(() => undefined);
  }
  return response;
}

async function networkFirst(request, cacheName, fallbackPath = OFFLINE_URL) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone()).catch(() => undefined);
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    const fallbackCache = await caches.open(STATIC_CACHE);
    const fallback = await fallbackCache.match(fallbackPath);
    if (fallback) return fallback;
    throw new Error("offline");
  }
}

async function networkFirstAdmin(request) {
  const cache = await caches.open(ADMIN_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const body = await response.clone().blob();
      const headers = new Headers(response.headers);
      headers.set("x-fakarni-cached-at", String(Date.now()));
      cache
        .put(request, new Response(body, { status: response.status, headers }))
        .catch(() => undefined);
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) {
      const cachedAt = Number(cached.headers.get("x-fakarni-cached-at") ?? 0);
      if (Date.now() - cachedAt <= ADMIN_TTL_MS) return cached;
    }
    const fallbackCache = await caches.open(STATIC_CACHE);
    const fallback = await fallbackCache.match(OFFLINE_URL);
    if (fallback) return fallback;
    throw new Error("offline");
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) cache.put(request, response.clone()).catch(() => undefined);
      return response;
    })
    .catch(() => null);
  if (cached) return cached;
  const response = await network;
  if (response) return response;
  const fallback = await cache.match(OFFLINE_URL);
  if (fallback) return fallback;
  throw new Error("offline");
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const pathname = url.pathname;

  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/ar/setup") ||
    pathname.startsWith("/fr/setup")
  ) {
    return;
  }

  if (isStaticAsset(pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.mode === "navigate") {
    if (pathname === OFFLINE_URL || pathname === "/ar/offline" || pathname === "/fr/offline") {
      event.respondWith(cacheFirst(request));
      return;
    }
    if (isAdminPath(pathname)) {
      event.respondWith(networkFirstAdmin(request));
      return;
    }
    if (isCardPath(pathname)) {
      event.respondWith(networkFirst(request, CARD_CACHE));
      return;
    }
    if (isClaimPath(pathname)) {
      event.respondWith(staleWhileRevalidate(request));
      return;
    }
    event.respondWith(networkFirst(request, STATIC_CACHE));
  }
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
  if (event.data === "CLEAR_ADMIN") {
    event.waitUntil(caches.delete(ADMIN_CACHE));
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

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/ar/claim";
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

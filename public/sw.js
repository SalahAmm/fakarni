/* Fakarni service worker: offline card + Web Push. */
const VERSION = "fakarni-v3";
const STATIC_CACHE = `${VERSION}-static`;
const CARD_CACHE = `${VERSION}-cards`;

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
          "/offline.html",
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

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/api/images/") ||
    /\.(?:css|js|woff2?|png|jpg|jpeg|webp|svg|ico)$/.test(pathname)
  );
}

async function networkFirst(request, cacheName, fallbackPath) {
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
    if (fallbackPath) {
      for (const name of [cacheName, STATIC_CACHE]) {
        const fallbackCache = await caches.open(name);
        const fallback = await fallbackCache.match(fallbackPath);
        if (fallback) return fallback;
      }
    }
    throw new Error("offline");
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const pathname = url.pathname;

  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/ar/admin") ||
    pathname.startsWith("/fr/admin") ||
    pathname.startsWith("/ar/setup") ||
    pathname.startsWith("/fr/setup")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    const locale = pathname.startsWith("/fr") ? "fr" : "ar";
    if (pathname === `/${locale}/offline`) {
      event.respondWith(
        caches.match(request).then((cached) => cached || fetch(request)),
      );
      return;
    }
    if (isCardPath(pathname)) {
      event.respondWith(
        networkFirst(request, CARD_CACHE, "/offline.html"),
      );
      return;
    }
    event.respondWith(networkFirst(request, STATIC_CACHE, "/offline.html"));
    return;
  }

  if (isStaticAsset(pathname)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches
                .open(STATIC_CACHE)
                .then((cache) => cache.put(request, copy))
                .catch(() => undefined);
            }
            return response;
          }),
      ),
    );
  }
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "MyLife VIP",
    body: "عندك جديد في بطاقتك.",
    url: "/ar",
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
      dir: "rtl",
      lang: "ar",
      renotify: false,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/ar";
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

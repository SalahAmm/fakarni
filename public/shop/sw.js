/* Fakarni shop service worker — المحل — ماي لايف (ADR 0008, v6).
 *
 * Served from `/shop/sw.js` with `Service-Worker-Allowed: /shop`, registered at
 * scope `/shop` so it controls `/shop` itself (the installed start_url) and
 * every `/shop/*` URL. It keeps the owner's last snapshot (navigations only,
 * 24 h TTL) for offline reading and never caches API responses, auth screens
 * or secrets.
 *
 * Cache Storage is origin-wide, not per scope: the customer worker's pass
 * caches live in the same namespace. This worker therefore only deletes
 * `fakarni-shop-*` caches that are not its own version, and never touches
 * `fakarni-customer-*`.
 *
 * Identity: the fallback page is shop-branded (`/shop/offline.html`), never
 * the customer `offline.html`; push defaults carry no staff or customer names.
 */

const VERSION = "fakarni-shop-v6";
const CACHE_PREFIX = "fakarni-shop-";
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const OFFLINE_URL = "/shop/offline.html";
const SNAPSHOT_TTL_MS = 24 * 60 * 60 * 1000;
const OFFLINE_FALLBACK_HTML =
  '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  "<title>بلا شبكة — المحل</title>" +
  '<body style="margin:0;min-height:100vh;display:grid;place-items:center;' +
  'font-family:system-ui,Tahoma,sans-serif;background:#f3f3f1;color:#14151a">' +
  '<main style="text-align:center;padding:24px"><h1 style="font-size:22px">ما كانش الشبكة</h1>' +
  '<p style="color:#5d5f67;line-height:1.7">عاود كي ترجع الشبكة.</p>' +
  '<button type="button" onclick="location.reload()" style="margin-top:16px;padding:14px 22px;' +
  'border:0;border-radius:14px;background:#1b3acf;color:#fff;font:inherit;font-weight:600">' +
  "عاود</button></main></body></html>";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        cache.addAll([
          "/shop/icons/icon-192.png",
          "/shop/icons/icon-512.png",
          "/shop/icons/apple-touch-icon.png",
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
            .filter(
              (key) =>
                // Only the shop app's own caches are ever purged here.
                key.startsWith(CACHE_PREFIX) && !key.startsWith(`${VERSION}-`),
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/shop/icons/") ||
    pathname.startsWith("/brand/") ||
    /\.(?:css|js|woff2?|png|jpg|jpeg|webp|svg|ico)$/.test(pathname)
  );
}

/** Authenticated or secret-bearing shop screens: never snapshot them. */
function isPrivateShopSurface(pathname) {
  return (
    pathname === "/shop/sw.js" ||
    pathname === "/shop/offline.html" ||
    pathname === "/shop/login" ||
    pathname.startsWith("/shop/login/") ||
    pathname === "/shop/setup" ||
    pathname.startsWith("/shop/setup/") ||
    pathname === "/shop/join" ||
    pathname.startsWith("/shop/join/") ||
    // Customer PII CSV download: never cache a `content-disposition: attachment`
    // response in the offline page snapshot.
    pathname === "/shop/export" ||
    pathname.startsWith("/shop/export/") ||
    pathname === "/shop/recover" ||
    pathname.startsWith("/shop/recover/")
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

/** Store the snapshot with an explicit age stamp (the server sends no-store). */
async function putSnapshot(cache, request, response) {
  const headers = new Headers(response.headers);
  headers.set("x-fakarni-cached-at", String(Date.now()));
  const body = await response.clone().blob();
  cache
    .put(
      request,
      new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      }),
    )
    .catch(() => undefined);
}

async function offlineFallback() {
  const statics = await caches.open(STATIC_CACHE);
  const fallback = await statics.match(OFFLINE_URL);
  if (fallback) return fallback;
  return new Response(OFFLINE_FALLBACK_HTML, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

async function snapshotFirst(request) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) await putSnapshot(cache, request, response);
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) {
      const cachedAt = Number(cached.headers.get("x-fakarni-cached-at") ?? 0);
      if (cachedAt > 0 && Date.now() - cachedAt <= SNAPSHOT_TTL_MS) return cached;
      // Expired snapshot: do not show day-old shop data as current.
      await cache.delete(request);
    }
    return offlineFallback();
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const pathname = url.pathname;

  // Only owned shop paths (defence in depth; scope already enforces this).
  if (pathname !== "/shop" && !pathname.startsWith("/shop/")) return;
  // Never intercept the worker itself, APIs or auth/keyed screens.
  if (pathname.startsWith("/api/") || isPrivateShopSurface(pathname)) return;

  if (isStaticAsset(pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(snapshotFirst(request));
  }
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("push", (event) => {
  // No staff or customer names on the lock screen: the generic payload is the
  // contract, and the server may only override it with confirmation-backed
  // copy (ADR 0009/0011).
  let payload = {
    title: "المحل — ماي لايف",
    body: "عندك جديد في المحل.",
    url: "/shop",
    tag: "fakarni-shop",
    icon: "/shop/icons/icon-192.png",
    badge: "/shop/icons/badge-72.png",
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

/** Staff notifications may only open shop surfaces. */
function notificationTarget(raw) {
  let target = typeof raw === "string" && raw ? raw : "/shop";
  try {
    const url = new URL(target, self.location.origin);
    if (url.origin !== self.location.origin) return "/shop";
    target = `${url.pathname}${url.search}${url.hash}`;
    if (url.pathname !== "/shop" && !url.pathname.startsWith("/shop/")) return "/shop";
    return target;
  } catch {
    return "/shop";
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
          try {
            const clientUrl = new URL(client.url);
            if (
              clientUrl.origin === self.location.origin &&
              (clientUrl.pathname === "/shop" || clientUrl.pathname.startsWith("/shop/")) &&
              "focus" in client
            ) {
              return client.focus();
            }
          } catch {
            // Ignore an unparsable client URL and try the next window.
          }
        }
        if (self.clients.openWindow) return self.clients.openWindow(target);
      }),
  );
});

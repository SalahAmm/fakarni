import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "connect-src 'self'",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
    ].join("; "),
  },
];

const noStore = [{ key: "Cache-Control", value: "no-store, max-age=0" }];
const noIndex = { key: "X-Robots-Tag", value: "noindex, nofollow" };
const swNoCache = [
  { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["web-push"],
  experimental: {
    serverActions: {
      bodySizeLimit: "3mb",
    },
    globalNotFound: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      // Customer root stays localized.
      { source: "/", destination: "/ar/claim", permanent: false },
      { source: "/ar", destination: "/ar/claim", permanent: false },
      { source: "/fr", destination: "/fr/claim", permanent: false },
      // One-time owner URL migration (ADR 0008): old locale admin -> bare /shop.
      { source: "/admin", destination: "/shop", permanent: false },
      {
        source: "/:locale(ar|fr)/admin",
        destination: "/shop",
        permanent: false,
      },
      {
        source: "/:locale(ar|fr)/admin/:path*",
        destination: "/shop/:path*",
        permanent: false,
      },
      // Setup moved into the shop; `?key=` is forwarded by Next.
      { source: "/setup", destination: "/shop/setup", permanent: false },
      {
        source: "/:locale(ar|fr)/setup",
        destination: "/shop/setup",
        permanent: false,
      },
      // Customer compatibility URLs.
      { source: "/card", destination: "/ar/recover", permanent: false },
      { source: "/ar/card", destination: "/ar/recover", permanent: false },
      { source: "/fr/card", destination: "/fr/recover", permanent: false },
      { source: "/install", destination: "/ar/claim", permanent: false },
      { source: "/ar/install", destination: "/ar/claim", permanent: false },
      { source: "/fr/install", destination: "/fr/claim", permanent: false },
      { source: "/offline", destination: "/ar/claim", permanent: false },
      { source: "/ar/offline", destination: "/ar/claim", permanent: false },
      { source: "/fr/offline", destination: "/fr/claim", permanent: false },
    ];
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      {
        source: "/brand/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/icons/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/screenshots/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      // Customer manifest.
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600" }],
      },
      // Shop manifest.
      {
        source: "/shop.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600" }],
      },
      // Customer service worker: scope `/`.
      {
        source: "/sw.js",
        headers: [...swNoCache, { key: "Service-Worker-Allowed", value: "/" }],
      },
      // Every shop screen is private.
      {
        source: "/shop/:path*",
        headers: [...noStore, noIndex],
      },
      {
        source: "/shop",
        headers: [...noStore, noIndex],
      },
      // Shop service worker: scope `/shop` (ADR 0008).
      //
      // D5 §6 wrote scope `/shop/`, but a registration whose scope path ends
      // in `/` cannot control `/shop` itself — so the installed shop app's
      // start_url (Home, the last snapshot) would be uncontrolled and offline
      // Home would fall through to the browser error page (E9 e2e reproduced
      // `net::ERR_INTERNET_DISCONNECTED at /shop`). Scope `/shop` controls
      // `/shop` and every `/shop/*` URL; the boundary is unchanged because the
      // customer worker early-returns for `/shop*`. ADR 0008/D5 §6 need the
      // same correction.
      //
      // This rule MUST come after `/shop/:path*`: header keys are
      // last-match-wins, and the generic shop no-store rule otherwise
      // overrides the worker's no-cache rule (QA-RUN-1 B5).
      {
        source: "/shop/sw.js",
        headers: [
          ...swNoCache,
          { key: "Service-Worker-Allowed", value: "/shop" },
        ],
      },
      // Must come *after* `/shop/:path*` and `/shop`: header keys are
      // last-match-wins, so these immutable assets win over the no-store rule.
      {
        source: "/shop/icons/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      // The shop SW's offline shell must be revalidated, never stale.
      {
        source: "/shop/offline.html",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
      {
        source: "/shop.webmanifest",
        headers: [noIndex],
      },
      {
        source: "/:locale(ar|fr)/card/:path*",
        headers: [...noStore, noIndex],
      },
      {
        source: "/:locale(ar|fr)/recover",
        headers: [...noStore, noIndex],
      },
      {
        source: "/start",
        headers: [...noStore, noIndex],
      },
      {
        source: "/:locale(ar|fr)/start",
        headers: [...noStore, noIndex],
      },
      {
        source: "/offline.html",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
      {
        source: "/:locale(ar|fr)/claim",
        headers: noStore,
      },
    ];
  },
};

export default nextConfig;

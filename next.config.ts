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
      { source: "/", destination: "/ar/claim", permanent: false },
      { source: "/ar", destination: "/ar/claim", permanent: false },
      { source: "/fr", destination: "/fr/claim", permanent: false },
      { source: "/admin", destination: "/ar/admin", permanent: false },
      { source: "/setup", destination: "/ar/setup", permanent: false },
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
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600" }],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/:locale(ar|fr)/admin/:path*",
        headers: [...noStore, { key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/:locale(ar|fr)/setup",
        headers: [...noStore, { key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/:locale(ar|fr)/card/:path*",
        headers: [...noStore, { key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/:locale(ar|fr)/recover",
        headers: [...noStore, { key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/start",
        headers: [...noStore, { key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/offline.html",
        headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }],
      },
      {
        source: "/:locale(ar|fr)/claim",
        headers: noStore,
      },
    ];
  },
};

export default nextConfig;

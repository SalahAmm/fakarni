import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import nextConfig from "../next.config";
import { CUSTOMER_MANIFEST, SHOP_MANIFEST } from "@/lib/pwa/manifests";

/**
 * PWA config contract (E9): manifests, icon files and `next.config.ts` headers.
 *
 * The headers assertions read `next.config.ts` directly because headers are
 * baked into the build's routes manifest: a running `next start` from an older
 * build cannot prove a header change. This test pins the last-match-wins order
 * that makes `/shop/icons/*` immutable instead of inheriting `/shop/:path*`
 * `no-store`, and keeps the service-worker scopes (`Service-Worker-Allowed`)
 * declared next to the workers they authorise.
 */

const ROOT = path.resolve(__dirname, "..");

type HeaderRule = { source: string; headers: Array<{ key: string; value: string }> };

/** Minimal path-to-regexp matcher for the route patterns this config uses. */
function sourceToRegExp(source: string): RegExp {
  if (source === "/(.*)") return /^\/.*$/;
  const parts: string[] = [];
  let rest = source;
  while (rest.length > 0) {
    const token = /^:([A-Za-z0-9_]+)(?:\(([^)]*)\))?(\*)?/.exec(rest);
    if (token) {
      const [, name, group, wildcard] = token;
      if (name === "path" && wildcard) {
        // `/shop/:path*` matches `/shop` and `/shop/anything`.
        parts.pop();
        parts.push("(?:/.*)?");
      } else if (group) {
        parts.push(`(?:${group})`);
      } else {
        parts.push("[^/]+");
      }
      rest = rest.slice(token[0].length);
      continue;
    }
    const char = rest[0] as string;
    parts.push(char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    rest = rest.slice(1);
  }
  return new RegExp(`^${parts.join("")}$`);
}

function matches(source: string, pathname: string): boolean {
  return sourceToRegExp(source).test(pathname);
}

async function headerRules(): Promise<HeaderRule[]> {
  expect(nextConfig.headers, "next.config.ts must declare headers()").toBeTypeOf("function");
  return (await nextConfig.headers!()) as HeaderRule[];
}

async function lastHeader(pathname: string, key: string): Promise<string | null> {
  const wanted = key.toLowerCase();
  let value: string | null = null;
  for (const rule of await headerRules()) {
    if (!matches(rule.source, pathname)) continue;
    for (const header of rule.headers) {
      if (header.key.toLowerCase() === wanted) value = header.value;
    }
  }
  return value;
}

function pngSize(relativePath: string): { width: number; height: number } {
  const buffer = fs.readFileSync(path.join(ROOT, relativePath));
  expect(buffer.subarray(0, 8).toString("hex"), `${relativePath} is a PNG`).toBe(
    "89504e470d0a1a0a",
  );
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

describe("manifests", () => {
  it("customer manifest is MyLife VIP at / with a /start entry and customer icons", () => {
    expect(CUSTOMER_MANIFEST.id).toBe("/");
    expect(CUSTOMER_MANIFEST.start_url).toBe("/start");
    expect(CUSTOMER_MANIFEST.scope).toBe("/");
    expect(CUSTOMER_MANIFEST.name).toContain("MyLife VIP");
    expect(CUSTOMER_MANIFEST.display).toBe("standalone");
    expect(CUSTOMER_MANIFEST.dir).toBe("rtl");
    expect(CUSTOMER_MANIFEST.lang).toBe("ar");
    expect(CUSTOMER_MANIFEST.shortcuts ?? []).toHaveLength(0);

    const icons = CUSTOMER_MANIFEST.icons ?? [];
    expect(icons.map((icon) => icon.src).sort()).toEqual(
      ["/icons/icon-192.png", "/icons/icon-512.png", "/icons/maskable-512.png"].sort(),
    );
    for (const icon of icons) {
      const size = pngSize(`public${icon.src}`);
      expect(`${size.width}x${size.height}`).toBe(icon.sizes);
    }
    expect(pngSize("public/icons/apple-touch-icon.png")).toEqual({ width: 180, height: 180 });
  });

  it("shop manifest is the separate /shop install with shop-only icons", () => {
    expect(SHOP_MANIFEST.id).toBe("/shop");
    expect(SHOP_MANIFEST.start_url).toBe("/shop");
    expect(SHOP_MANIFEST.scope).toBe("/shop");
    expect(SHOP_MANIFEST.name).toContain("المحل");
    expect(SHOP_MANIFEST.name).not.toBe(CUSTOMER_MANIFEST.name);
    expect(SHOP_MANIFEST.display).toBe("standalone");
    expect(SHOP_MANIFEST.dir).toBe("rtl");

    const icons = SHOP_MANIFEST.icons ?? [];
    expect(icons.map((icon) => icon.src).sort()).toEqual(
      [
        "/shop/icons/icon-192.png",
        "/shop/icons/icon-512.png",
        "/shop/icons/maskable-512.png",
      ].sort(),
    );
    for (const icon of icons) {
      expect(icon.src.startsWith("/shop/icons/")).toBe(true);
      const size = pngSize(`public${icon.src}`);
      expect(`${size.width}x${size.height}`).toBe(icon.sizes);
    }
    expect(pngSize("public/shop/icons/apple-touch-icon.png")).toEqual({
      width: 180,
      height: 180,
    });
    expect(pngSize("public/shop/icons/badge-72.png")).toEqual({ width: 72, height: 72 });

    // Shop shortcuts must stay inside the shop app.
    for (const shortcut of SHOP_MANIFEST.shortcuts ?? []) {
      expect(shortcut.url?.startsWith("/shop")).toBe(true);
    }
    // No customer shortcut may leak into the shop install.
    expect(JSON.stringify(SHOP_MANIFEST)).not.toContain("/ar/claim");
    expect(JSON.stringify(CUSTOMER_MANIFEST)).not.toContain("/shop");
  });
});

describe("next.config.ts headers", () => {
  it("keeps /shop screens private", async () => {
    for (const pathname of ["/shop", "/shop/login", "/shop/people", "/shop/settings"]) {
      expect(await lastHeader(pathname, "cache-control")).toBe("no-store, max-age=0");
      expect(await lastHeader(pathname, "x-robots-tag")).toBe("noindex, nofollow");
    }
  });

  it("serves shop icons and screenshots as immutable after the shop no-store rules", async () => {
    // Regression: `/shop/:path*` comes first, so an earlier `/shop/icons/*`
    // rule would be overridden (headers are last-match-wins).
    expect(await lastHeader("/shop/icons/icon-192.png", "cache-control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(await lastHeader("/shop/icons/maskable-512.png", "cache-control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(await lastHeader("/screenshots/install-claim-390.png", "cache-control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(await lastHeader("/icons/icon-192.png", "cache-control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(await lastHeader("/brand/plaque.webp", "cache-control")).toBe(
      "public, max-age=31536000, immutable",
    );
  });

  it("does not let the shop no-store rule shadow manifests or offline shells", async () => {
    expect(await lastHeader("/manifest.webmanifest", "cache-control")).toBe("public, max-age=3600");
    expect(await lastHeader("/shop.webmanifest", "cache-control")).toBe("public, max-age=3600");
    expect(await lastHeader("/offline.html", "cache-control")).toBe(
      "public, max-age=0, must-revalidate",
    );
    expect(await lastHeader("/shop/offline.html", "cache-control")).toBe(
      "public, max-age=0, must-revalidate",
    );
  });

  it("authorises exactly the two worker scopes and never caches the workers", async () => {
    expect(await lastHeader("/sw.js", "service-worker-allowed")).toBe("/");
    // The authorised scope must equal the manifest scope, and the shop scope
    // must not end in `/` or it cannot control `/shop` (the start_url).
    const shopScope = await lastHeader("/shop/sw.js", "service-worker-allowed");
    expect(shopScope).toBe("/shop");
    expect(shopScope).toBe(SHOP_MANIFEST.scope);
    expect(await lastHeader("/sw.js", "cache-control")).toBe(
      "no-cache, no-store, must-revalidate",
    );
    // QA-RUN-1 B5: the worker-specific cache rule must be the last match, not
    // the generic `/shop/:path*` no-store rule.
    expect(await lastHeader("/shop/sw.js", "cache-control")).toBe(
      "no-cache, no-store, must-revalidate",
    );
  });

  it("keeps the security headers on every route, including shop", async () => {
    const csp = await lastHeader("/shop/people", "content-security-policy");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("worker-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(await lastHeader("/ar/claim", "strict-transport-security")).toContain("max-age=");
    expect(await lastHeader("/shop", "x-frame-options")).toBe("DENY");
  });
});

describe("next.config.ts redirects", () => {
  type RedirectRule = {
    source: string;
    destination: string;
    permanent: boolean;
  };

  async function redirectRules(): Promise<RedirectRule[]> {
    expect(nextConfig.redirects, "next.config.ts must declare redirects()").toBeTypeOf("function");
    return (await nextConfig.redirects!()) as RedirectRule[];
  }

  it("moves legacy admin URLs to /shop with temporary 307s", async () => {
    const rules = await redirectRules();
    const adminRules = rules.filter((rule) =>
      /^(?:\/admin|\/:locale\(ar\|fr\)\/admin)/.test(rule.source),
    );
    expect(adminRules.length).toBeGreaterThanOrEqual(3);
    for (const rule of adminRules) {
      expect(rule.destination.startsWith("/shop")).toBe(true);
      expect(rule.permanent).toBe(false);
    }
  });

  it("never redirects /start or a customer route into the shop app", async () => {
    const rules = await redirectRules();
    for (const rule of rules) {
      if (
        rule.source === "/start" ||
        rule.source === "/:locale(ar|fr)/start" ||
        rule.source.includes("/claim") ||
        rule.source.includes("/card")
      ) {
        expect(rule.destination.startsWith("/shop")).toBe(false);
      }
    }
  });
});

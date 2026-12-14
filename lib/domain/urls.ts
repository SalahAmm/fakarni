import "server-only";

import { absoluteUrl } from "@/lib/env";

/** Customer app paths (locale-prefixed) — unchanged by ADR 0008. */
export function storePath(locale: string, path = ""): string {
  const clean = path.replace(/^\/+/, "");
  return clean ? `/${locale}/${clean}` : `/${locale}`;
}

export function productUrl(locale: string, publicId: string): string {
  return absoluteUrl(storePath(locale, `p/${encodeURIComponent(publicId)}`));
}

export function cardUrl(locale: string, token: string): string {
  return absoluteUrl(storePath(locale, `card/${encodeURIComponent(token)}`));
}

export function claimUrl(locale: string, source?: string): string {
  const suffix = source ? `?src=${encodeURIComponent(source)}` : "";
  return absoluteUrl(`${storePath(locale, "claim")}${suffix}`);
}

/**
 * Shop app paths (bare `/shop`, no locale) — ADR 0008.
 *
 * Every owner URL in server-generated output (manifests, notifications, QR
 * targets, absolute links) must go through these helpers. `SHOP_HOST` is the
 * subdomain seam: setting it later moves the shop to `shop.<domain>` without a
 * second route migration; the router still serves `/shop` on the main host.
 */
export function shopPath(path = ""): string {
  const clean = path.replace(/^\/+/, "");
  return clean ? `/shop/${clean}` : "/shop";
}

export function shopUrl(path = ""): string {
  const host = process.env.SHOP_HOST?.trim();
  const pathname = shopPath(path);
  if (host) {
    return `https://${host.replace(/\/+$/, "")}${pathname}`;
  }
  return absoluteUrl(pathname);
}

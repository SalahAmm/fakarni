export const SHOP_HOME = "/shop";

/** Sentinel origin used only to parse/ normalize a shop-relative `next` path. */
const SHOP_ORIGIN = "https://shop.invalid";

/**
 * Request header set by `proxy.ts` for every `/shop` request. Server Components
 * cannot otherwise read the current pathname, so without it an unauthenticated
 * deep link (`/shop/messages`) lost its target and landed on the bare PIN wall.
 * The value is a same-origin shop path + query; `safeShopNext` re-sanitizes it at
 * both ends, so the header can never introduce an open redirect.
 */
export const SHOP_PATH_HEADER = "x-fakarni-shop-path";

/**
 * Only same-shop absolute paths survive a `next=` round-trip (ADR 0008).
 *
 * Old links and bookmarks may still carry `/{locale}/admin/...`; those are
 * rejected here and the 307 rules in `next.config.ts` handle the migration, so
 * the PIN wall can never be used as an open redirect.
 */
export function safeShopNext(raw: string | null | undefined): string {
  if (!raw) return SHOP_HOME;
  if (raw.startsWith("//") || raw.includes("://") || raw.includes("\\")) {
    return SHOP_HOME;
  }
  if (/[\u0000-\u001f\u007f]/.test(raw)) return SHOP_HOME;
  if (
    raw !== SHOP_HOME &&
    !raw.startsWith(`${SHOP_HOME}/`) &&
    !raw.startsWith(`${SHOP_HOME}?`)
  ) {
    return SHOP_HOME;
  }
  try {
    // Normalize with the URL parser so dot segments and percent-encoded
    // traversal (`/shop/../api/...`, `/shop/%2e%2e/api`) cannot escape the shop
    // prefix. The result is rebuilt from the parsed parts, not trusted verbatim.
    const url = new URL(raw, SHOP_ORIGIN);
    if (url.origin !== SHOP_ORIGIN) return SHOP_HOME;
    if (url.pathname !== SHOP_HOME && !url.pathname.startsWith(`${SHOP_HOME}/`)) {
      return SHOP_HOME;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return SHOP_HOME;
  }
}

/** @deprecated Use `safeShopNext`; kept for one release of old imports. */
export const safeAdminNext = safeShopNext;

/**
 * The PIN-wall URL for an unauthenticated shop request. A real shop URL becomes
 * `/shop/login?next=…` so the staff member lands where they were heading; the
 * bare `/shop/login` is used when there is no usable target. Never returns an
 * open redirect because the target goes through `safeShopNext` again.
 */
export function shopLoginHref(raw: string | null | undefined): string {
  const safe = safeShopNext(raw);
  return safe === SHOP_HOME
    ? "/shop/login"
    : `/shop/login?next=${encodeURIComponent(safe)}`;
}

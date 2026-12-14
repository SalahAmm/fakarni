export const SHOP_HOME = "/shop";

/**
 * Only same-shop absolute paths survive a `next=` round-trip (ADR 0008).
 *
 * Old links and bookmarks may still carry `/{locale}/admin/...`; those are
 * rejected here and the 307 rules in `next.config.ts` handle the migration, so
 * the PIN wall can never be used as an open redirect.
 */
export function safeShopNext(raw: string | null | undefined): string {
  if (!raw) return SHOP_HOME;
  if (raw !== SHOP_HOME && !raw.startsWith(`${SHOP_HOME}/`)) return SHOP_HOME;
  if (raw.startsWith("//") || raw.includes("://") || raw.includes("\\")) {
    return SHOP_HOME;
  }
  return raw;
}

/** @deprecated Use `safeShopNext`; kept for one release of old imports. */
export const safeAdminNext = safeShopNext;

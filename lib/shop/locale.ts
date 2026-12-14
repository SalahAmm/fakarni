import "server-only";

import { cookies } from "next/headers";

import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";

/**
 * Owner language is a shop preference, not a URL (ADR 0008).
 *
 * The shop app is served on bare `/shop` URLs; the language lives in a
 * path-scoped, same-site cookie (`fakarni_shop_lang`) so every owner screen —
 * including error/not-found boundaries that read it — resolves the same copy
 * without duplicating routes per locale. Arabic is the default and the product
 * language; French is opt-in per device.
 */
export const SHOP_LOCALE_COOKIE = "fakarni_shop_lang";
export const SHOP_LOCALE_PATH = "/shop";
export const SHOP_LOCALE_MAX_AGE = 60 * 60 * 24 * 365;

export async function getShopLocale(): Promise<Locale> {
  const store = await cookies();
  const raw = store.get(SHOP_LOCALE_COOKIE)?.value ?? "";
  return isLocale(raw) ? raw : defaultLocale;
}

import "server-only";

import { absoluteUrl } from "@/lib/env";
import type { Locale } from "@/lib/domain/locales";

export function storePath(locale: Locale, path = ""): string {
  const clean = path.replace(/^\/+/, "");
  return clean ? `/${locale}/${clean}` : `/${locale}`;
}

export function productUrl(locale: Locale, publicId: string): string {
  return absoluteUrl(storePath(locale, `p/${encodeURIComponent(publicId)}`));
}

export function cardUrl(locale: Locale, token: string): string {
  return absoluteUrl(storePath(locale, `card/${encodeURIComponent(token)}`));
}

export function claimUrl(locale: Locale, source?: string): string {
  const suffix = source ? `?src=${encodeURIComponent(source)}` : "";
  return absoluteUrl(`${storePath(locale, "claim")}${suffix}`);
}

export function shopUrl(locale: Locale): string {
  return absoluteUrl(storePath(locale));
}

export function adminUrl(locale: Locale, path = ""): string {
  const clean = path.replace(/^\/+/, "");
  return absoluteUrl(clean ? `/${locale}/admin/${clean}` : `/${locale}/admin`);
}

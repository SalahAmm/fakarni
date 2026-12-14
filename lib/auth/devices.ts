import type { StaffRole } from "@/lib/auth/roles";
import type { Locale } from "@/lib/domain/locales";
import { localDateKey } from "@/lib/domain/time";

/**
 * Human label for a staff device row (Team → Devices). Pure so the label scheme
 * is testable and stable across renders.
 *
 * ADR 0010 / design 05 §9: the default label is «هاتف» + date; the owner may
 * rename it later. The user agent is only used to pick phone vs desktop — it is
 * never rendered and never compared for authorization.
 */
export function deviceKind(userAgent: string | null | undefined): "phone" | "desktop" {
  const ua = (userAgent ?? "").toLowerCase();
  if (!ua) return "phone";
  if (/iphone|ipad|ipod|android|mobile|windows phone/.test(ua)) return "phone";
  return "desktop";
}

export function deviceLabel(
  userAgent: string | null | undefined,
  locale: Locale,
  now: Date = new Date(),
): string {
  const date = localDateKey(now);
  const kind = deviceKind(userAgent);
  if (locale === "fr") return kind === "desktop" ? `Ordinateur ${date}` : `Téléphone ${date}`;
  return kind === "desktop" ? `حاسوب ${date}` : `هاتف ${date}`;
}

/** Compact role label for audit metadata (copy lives in `lib/i18n/v2`). */
export function roleLabelKey(role: StaffRole): string {
  return `shop.role.${role}`;
}

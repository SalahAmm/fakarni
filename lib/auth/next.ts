import type { Locale } from "@/lib/domain/locales";

export function safeAdminNext(
  raw: string | null | undefined,
  locale: Locale,
): string {
  if (!raw) return `/${locale}/admin`;
  if (!raw.startsWith(`/${locale}/admin`)) return `/${locale}/admin`;
  if (raw.startsWith("//") || raw.includes("://") || raw.includes("\\")) {
    return `/${locale}/admin`;
  }
  return raw;
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { otherLocale, switchLocalePath, type Locale } from "@/lib/domain/locales";

export function LocaleSwitcher({
  locale,
  labels,
}: {
  locale: Locale;
  labels: Record<Locale, string>;
}) {
  const pathname = usePathname() || `/${locale}`;
  const next = otherLocale(locale);
  return (
    <Link
      href={switchLocalePath(pathname, next)}
      hrefLang={next}
      aria-label={labels[next]}
      className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-2.5 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent"
    >
      {labels[next]}
    </Link>
  );
}

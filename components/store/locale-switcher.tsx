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
      prefetch={false}
      aria-label={labels[next]}
      className="inline-flex h-11 items-center rounded-none border border-border bg-card px-2.5 text-[12px] font-semibold text-foreground/80 active:bg-muted"
    >
      {labels[next]}
    </Link>
  );
}

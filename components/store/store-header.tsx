import Link from "next/link";

import { LocaleSwitcher } from "@/components/store/locale-switcher";
import { ShopLogo } from "@/components/store/shop-logo";
import type { PublicSettings } from "@/lib/db/queries/public";
import type { Locale } from "@/lib/domain/locales";
import type { Dictionary } from "@/lib/i18n";
import { whatsappHref } from "@/lib/domain/whatsapp";

export function StoreHeader({
  settings,
  locale,
  dict,
}: {
  settings: PublicSettings;
  locale: Locale;
  dict: Dictionary;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/92 backdrop-blur-[2px]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        {dict.common.home}
      </a>
      <div className="container-page flex h-16 items-center justify-between gap-3">
        <Link
          href={`/${locale}`}
          className="flex min-w-0 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={settings.shopName[locale]}
        >
          <ShopLogo />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold leading-tight text-foreground sm:text-lg">
              {settings.shopName[locale]}
            </span>
            <span className="hidden truncate text-[11px] font-medium tracking-wide text-muted-foreground sm:block">
              {dict.brand.name} · {settings.wilaya}
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label={dict.common.home}>
          <Link
            href={`/${locale}/catalog`}
            className="rounded-lg px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
          >
            {dict.nav.catalog}
          </Link>
          <Link
            href={`/${locale}/card`}
            className="rounded-lg px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
          >
            {dict.nav.myCard}
          </Link>
          <a
            href={whatsappHref(settings.whatsappE164, dict.common.whatsapp)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
          >
            {dict.common.whatsapp}
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <LocaleSwitcher locale={locale} labels={{ ar: dict.common.arabic, fr: dict.common.french }} />
          <Link
            href={`/${locale}/claim`}
            className="hidden rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-brand-foreground shadow-xs transition-colors hover:bg-brand/90 sm:inline-flex"
          >
            {dict.common.claimVip}
          </Link>
          <Link
            href={`/${locale}/card`}
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium text-foreground md:hidden"
          >
            {dict.nav.myCard}
          </Link>
        </div>
      </div>
    </header>
  );
}

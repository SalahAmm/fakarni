import { KeyRound } from "lucide-react";
import Link from "next/link";

import { LocaleSwitcher } from "@/components/store/locale-switcher";
import { InstallTopBarButton } from "@/components/pwa/install-card";
import type { PublicSettings } from "@/lib/db/queries/public";
import type { Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

export function AppTopBar({
  settings,
  locale,
  labels,
}: {
  settings: PublicSettings;
  locale: Locale;
  labels: { arabic: string; french: string };
}) {
  const copy = getOwnerCopy(locale);
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background [padding-top:env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 w-full max-w-[480px] items-center justify-between gap-1 px-4">
        <Link
          href={`/${locale}/claim`}
          className="min-w-0 rounded-[2px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="block truncate text-sm font-semibold leading-tight text-foreground">
            {settings.shopName[locale]}
          </span>
          <span className="block truncate text-[11px] leading-4 text-muted-foreground">
            {copy.brandSubline}
          </span>
        </Link>
        <div className="flex items-center gap-0.5">
          <InstallTopBarButton />
          <LocaleSwitcher locale={locale} labels={{ ar: labels.arabic, fr: labels.french }} />
          <Link
            href={`/${locale}/admin`}
            prefetch={false}
            aria-label={copy.teamAccess}
            title={copy.teamAccess}
            className="inline-flex size-11 items-center justify-center rounded-[2px] text-foreground/70 transition-colors active:bg-muted"
          >
            <KeyRound className="size-5" aria-hidden="true" strokeWidth={1.7} />
          </Link>
        </div>
      </div>
    </header>
  );
}

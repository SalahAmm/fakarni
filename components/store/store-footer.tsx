import Link from "next/link";

import type { PublicSettings } from "@/lib/db/queries/public";
import type { Locale } from "@/lib/domain/locales";
import type { Dictionary } from "@/lib/i18n";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";

export function StoreFooter({
  settings,
  locale,
  dict,
}: {
  settings: PublicSettings;
  locale: Locale;
  dict: Dictionary;
}) {
  return (
    <footer className="mt-20 border-t border-border bg-card/60">
      <div className="container-page grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2">
          <p className="text-lg font-bold text-foreground">{settings.shopName[locale]}</p>
          <p className="text-sm leading-6 text-muted-foreground">{settings.address[locale]}</p>
          <p className="text-sm text-muted-foreground">{settings.wilaya}</p>
        </div>
        <div className="space-y-2 text-sm">
          <a
            href={whatsappHref(settings.whatsappE164, dict.common.whatsapp)}
            target="_blank"
            rel="noopener noreferrer"
            className="block font-medium text-foreground hover:underline"
          >
            {dict.common.whatsapp}
          </a>
          <a
            href={`tel:${settings.phoneE164}`}
            className="block text-muted-foreground hover:text-foreground"
            dir="ltr"
          >
            {formatAlgerianPhoneLocal(settings.phoneE164)}
          </a>
          {settings.mapUrl ? (
            <a
              href={settings.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block text-muted-foreground hover:text-foreground"
            >
              {dict.home.mapCta}
            </a>
          ) : null}
        </div>
        <div className="space-y-2 text-sm">
          <Link href={`/${locale}/catalog`} className="block text-muted-foreground hover:text-foreground">
            {dict.nav.catalog}
          </Link>
          <Link href={`/${locale}/card`} className="block text-muted-foreground hover:text-foreground">
            {dict.nav.myCard}
          </Link>
          <Link href={`/${locale}/claim`} className="block text-muted-foreground hover:text-foreground">
            {dict.common.claimVip}
          </Link>
          <Link href={`/${locale}/privacy`} className="block text-muted-foreground hover:text-foreground">
            {dict.footer.privacy}
          </Link>
        </div>
        <div className="space-y-2 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">{dict.brand.name}</p>
          <p>{dict.brand.poweredBy}</p>
          <Link href={`/${locale}/admin/login`} className="block hover:text-foreground">
            {dict.footer.admin}
          </Link>
        </div>
      </div>
      <div className="border-t border-border/70">
        <div className="container-page flex flex-wrap items-center justify-between gap-2 py-4 text-xs text-muted-foreground">
          <span>
            © {new Date().getFullYear()} {settings.shopName[locale]} — {dict.footer.rights}
          </span>
          <span>{dict.footer.builtWith}</span>
        </div>
      </div>
    </footer>
  );
}

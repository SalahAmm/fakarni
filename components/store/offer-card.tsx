import Link from "next/link";
import { Check, Clock3, Gift, Sparkles } from "lucide-react";

import type { PublicSettings } from "@/lib/db/queries/public";
import { formatDzd } from "@/lib/domain/money";
import type { Locale } from "@/lib/domain/locales";
import type { Dictionary } from "@/lib/i18n";
import { whatsappHref } from "@/lib/domain/whatsapp";

export function OfferCard({
  settings,
  locale,
  dict,
  compact = false,
}: {
  settings: PublicSettings;
  locale: Locale;
  dict: Dictionary;
  compact?: boolean;
}) {
  return (
    <div className="relative overflow-hidden rounded-[1.75rem] border border-primary/15 bg-card p-5 shadow-sm sm:p-7">
      <div className="pointer-events-none absolute -end-16 -top-20 size-56 rounded-full bg-gold/12 blur-2xl" />
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground">
            <Sparkles className="size-3.5" aria-hidden="true" />
            {dict.home.offerLabel}
          </p>
          <h2 className="text-balance text-2xl font-bold leading-tight text-foreground sm:text-3xl">
            {settings.offerTitle[locale]}
          </h2>
          <p className="mt-2 text-pretty text-sm leading-6 text-muted-foreground sm:text-base">
            {settings.offerSubtitle[locale]}
          </p>
        </div>
        <div className="relative flex size-16 shrink-0 flex-col items-center justify-center rounded-2xl border border-gold/40 bg-[#fff8eb] text-primary sm:size-20">
          <span className="text-2xl font-bold leading-none tabular sm:text-3xl">
            {settings.voucherHours}
          </span>
          <span className="mt-0.5 text-[10px] font-semibold text-muted-foreground">
            {locale === "ar" ? "ساعة" : "heures"}
          </span>
        </div>
      </div>

      <ul className="relative mt-5 space-y-2.5">
        {settings.offerBullets.map((bullet) => (
          <li key={bullet.ar + bullet.fr} className="flex gap-2.5 text-sm leading-6 text-foreground/85">
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Check className="size-3.5" aria-hidden="true" />
            </span>
            <span>{bullet[locale]}</span>
          </li>
        ))}
        {settings.giftValueDa ? (
          <li className="flex gap-2.5 text-sm leading-6 text-foreground/85">
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-gold/18 text-gold">
              <Gift className="size-3.5" aria-hidden="true" />
            </span>
            <span>
              {settings.giftName[locale]} — {formatDzd(settings.giftValueDa, locale)}
            </span>
          </li>
        ) : null}
      </ul>

      <div className="relative mt-6 flex flex-col gap-2.5 sm:flex-row">
        <Link
          href={`/${locale}/claim`}
          className="inline-flex h-12 items-center justify-center rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground shadow-xs transition-colors hover:bg-brand/90"
        >
          {dict.home.offerCta}
        </Link>
        <a
          href={whatsappHref(settings.whatsappE164, dict.common.whatsapp)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
        >
          {dict.common.whatsapp}
        </a>
      </div>

      <div className="relative mt-4 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
        <Clock3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <p>
          {settings.offerTerms[locale]}
          {!compact ? (
            <>
              {" "}
              <Link href={`/${locale}/privacy`} className="underline underline-offset-2 hover:text-foreground">
                {dict.footer.privacy}
              </Link>
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}

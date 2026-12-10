import Link from "next/link";
import { MapPin, MessageCircle, ShieldCheck, Sparkles } from "lucide-react";

import type { PublicSettings } from "@/lib/db/queries/public";
import type { Locale } from "@/lib/domain/locales";
import type { Dictionary } from "@/lib/i18n";

export function TrustStrip({
  settings,
  locale,
  dict,
}: {
  settings: PublicSettings;
  locale: Locale;
  dict: Dictionary;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card/70 px-3.5 py-3">
        <Sparkles className="size-4 shrink-0 text-brand" aria-hidden="true" />
        <span className="text-xs font-medium leading-5 text-foreground/80">
          {settings.proofConfirmed && settings.proofRating && settings.proofCustomers
            ? `${settings.proofRating} ★ · ${settings.proofCustomers}+ ${dict.home.proofCustomers}`
            : dict.home.trustMade}
        </span>
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card/70 px-3.5 py-3">
        <MessageCircle className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="text-xs font-medium leading-5 text-foreground/80">
          {dict.home.trustWhatsapp}
        </span>
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card/70 px-3.5 py-3">
        <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="text-xs font-medium leading-5 text-foreground/80">
          {dict.home.trustTry}
        </span>
      </div>
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  href,
  linkLabel,
}: {
  eyebrow?: string;
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow ? (
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-brand">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h2>
      </div>
      {href && linkLabel ? (
        <Link
          href={href}
          className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
        >
          {linkLabel}
        </Link>
      ) : null}
    </div>
  );
}

export function VisitBlock({
  settings,
  locale,
  dict,
}: {
  settings: PublicSettings;
  locale: Locale;
  dict: Dictionary;
}) {
  return (
    <div className="grid gap-5 rounded-[1.75rem] border border-border bg-primary p-6 text-primary-foreground sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#e9cfa9]">
          {dict.home.visitTitle}
        </p>
        <h2 className="text-balance text-2xl font-bold sm:text-3xl">
          {settings.address[locale]}
        </h2>
        <p className="max-w-2xl text-pretty text-sm leading-6 text-primary-foreground/80 sm:text-base">
          {dict.home.visitBody}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {settings.mapUrl ? (
          <a
            href={settings.mapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:bg-cream"
          >
            <MapPin className="size-4" aria-hidden="true" />
            {dict.home.mapCta}
          </a>
        ) : null}
        <Link
          href={`/${locale}/catalog`}
          className="inline-flex h-11 items-center rounded-xl border border-primary-foreground/25 px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-foreground/10"
        >
          {dict.common.viewAll}
        </Link>
      </div>
    </div>
  );
}

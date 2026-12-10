import type { Metadata } from "next";
import Link from "next/link";

import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getDictionary } from "@/lib/i18n";
import { whatsappHref } from "@/lib/domain/whatsapp";

export const metadata: Metadata = {
  title: "Confidentialité",
};

export default async function PrivacyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  const settings = await getPublicSettings();
  if (!settings) return null;

  return (
    <div className="container-page py-10 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">
          {dict.brand.name}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {dict.privacy.title}
        </h1>
        <p className="mt-4 text-pretty text-sm leading-7 text-muted-foreground">
          {dict.privacy.intro}
        </p>

        <div className="mt-8 space-y-6">
          <section>
            <h2 className="text-lg font-bold text-foreground">{dict.privacy.dataTitle}</h2>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-muted-foreground">
              {dict.privacy.data.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{dict.privacy.useTitle}</h2>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-muted-foreground">
              {dict.privacy.use.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{dict.privacy.rightsTitle}</h2>
            <p className="mt-2 text-sm leading-7 text-muted-foreground">{dict.privacy.rights}</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">{dict.privacy.contactTitle}</h2>
            <p className="mt-2 text-sm leading-7 text-muted-foreground">{dict.privacy.contact}</p>
            <a
              href={whatsappHref(settings.whatsappE164, dict.common.whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              {dict.common.whatsapp}
            </a>
          </section>
          <p className="rounded-xl border border-border bg-card px-4 py-3 text-xs leading-6 text-muted-foreground">
            {dict.privacy.noTrackers}
          </p>
        </div>
        <p className="mt-8 text-sm">
          <Link href={`/${locale}`} className="font-semibold text-brand hover:underline">
            {dict.card.backHome}
          </Link>
        </p>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "الخصوصية · Confidentialité",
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
    <div className="mx-auto max-w-[480px]">
      <p className="text-[11px] font-semibold leading-4 text-muted-foreground">{dict.brand.name}</p>
      <h1 className="mt-1 text-[22px] font-semibold leading-[30px] text-foreground">{dict.privacy.title}</h1>
      <p className="mt-3 text-[13px] leading-5 text-muted-foreground">{dict.privacy.intro}</p>

      <div className="mt-6 space-y-6">
        <section>
          <h2 className="text-[16px] font-semibold leading-6 text-foreground">{dict.privacy.dataTitle}</h2>
          <ul className="mt-2 space-y-2 text-[13px] leading-5 text-muted-foreground">
            {dict.privacy.data.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 bg-thread" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-[16px] font-semibold leading-6 text-foreground">{dict.privacy.useTitle}</h2>
          <ul className="mt-2 space-y-2 text-[13px] leading-5 text-muted-foreground">
            {dict.privacy.use.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 bg-tape" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-[16px] font-semibold leading-6 text-foreground">{dict.privacy.rightsTitle}</h2>
          <p className="mt-2 text-[13px] leading-5 text-muted-foreground">{dict.privacy.rights}</p>
        </section>
        <section>
          <h2 className="text-[16px] font-semibold leading-6 text-foreground">{dict.privacy.contactTitle}</h2>
          <p className="mt-2 text-[13px] leading-5 text-muted-foreground">{dict.privacy.contact}</p>
          <a
            href={whatsappHref(settings.whatsappE164, dict.common.whatsapp)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex h-12 items-center rounded-none bg-tape px-4 text-[13px] font-semibold text-primary-foreground"
          >
            {dict.common.whatsapp}
          </a>
        </section>
        <p className="border-s-2 border-thread px-3 text-[12px] leading-5 text-muted-foreground">
          {dict.privacy.noTrackers}
        </p>
      </div>
      <p className="mt-8 text-[13px]">
        <Link href={`/${locale}/claim`} className="font-semibold text-tape">
          {dict.card.backHome}
        </Link>
      </p>
    </div>
  );
}

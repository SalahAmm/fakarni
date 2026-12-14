import type { Metadata } from "next";
import { NavBar } from "@/components/system/nav-bar";
import { RecoverForm } from "@/components/customer/recover-form";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return {
    title: getCopy(locale).recover.title,
    robots: { index: false, follow: false },
  };
}

export default async function RecoverPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const settings = await getPublicSettings();
  const copy = getCopy(locale);

  return (
    <div className="min-h-dvh bg-background">
      <NavBar
        title={settings ? settings.shopName[locale] : copy.recover.title}
        backHref={`/${locale}/claim`}
        backLabel={copy.common.back}
      />
      <main className="screen">
        <h1 className="text-title-1 font-semibold text-foreground text-balance">
          {copy.recover.title}
        </h1>
        <p className="mt-1 text-callout text-muted-foreground text-pretty">
          {copy.recover.sub}
        </p>
        <div className="mt-5">
          <RecoverForm
            locale={locale}
            labels={{
              phone: copy.recover.phone,
              placeholder: copy.claim.phonePlaceholder,
              cta: copy.recover.cta,
              pending: copy.recover.pending,
              notFound: copy.recover.notFound,
              rate: copy.recover.rate,
              errPhone: copy.recover.errPhone,
              note: copy.recover.note,
              newCard: copy.recover.newCard,
              newCardHref: `/${locale}/claim`,
            }}
          />
        </div>
      </main>
    </div>
  );
}

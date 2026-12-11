import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppClaimForm } from "@/components/app/app-claim-form";
import { readCustomerSession } from "@/lib/auth/session";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

export const metadata: Metadata = {
  title: "Carte VIP",
  robots: { index: false, follow: false },
};

export default async function ClaimPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ src?: string; error?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const { src, error } = await searchParams;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  const settings = await getPublicSettings();
  if (!settings) redirect(`/${locale}/setup`);

  const session = await readCustomerSession();
  if (session) redirect(`/${locale}/card/${session.cardToken}`);

  return (
    <div className="-mx-4 -mt-5 space-y-4">
      <section className="relative overflow-hidden bg-night text-primary-foreground">
        <div className="relative h-[258px] w-full overflow-hidden">
          <img
            src="/brand/storefront-strip.webp"
            width={680}
            height={272}
            alt={locale === "ar" ? "واجهة متجر ماي لايف ماتريس في الشراقة" : "Façade du magasin MyLifeMattress à Chéraga"}
            className="size-full object-cover"
            fetchPriority="high"
            decoding="async"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-night via-night/65 to-night/10" />
          <div className="absolute inset-x-0 bottom-0 p-5">
            <p className="text-[11px] font-semibold leading-4 text-primary-foreground/70">
              {settings.shopName[locale]}
            </p>
            <h1 className="mt-1 max-w-[320px] text-[32px] font-semibold leading-[40px] text-primary-foreground">
              {settings.offerTitle[locale]}
            </h1>
            <p className="mt-2 max-w-[300px] text-[13px] leading-5 text-primary-foreground/80">
              {settings.offerSubtitle[locale]}
            </p>
            <div className="mt-4 flex items-center gap-2">
              <span className="border border-thread px-2.5 py-1 text-[11px] font-semibold leading-4 text-thread">
                {settings.voucherHours} {locale === "ar" ? "ساعة" : "h"}
              </span>
              <span className="text-[12px] font-medium text-primary-foreground/80">
                {settings.giftName[locale]}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="border-x border-b border-border bg-card px-5 pb-6 pt-5">
        <h2 className="text-[24px] font-semibold leading-[32px] text-foreground">
          {copy.claim.title}
        </h2>
        <p className="mt-1 text-[13px] leading-5 text-muted-foreground">{copy.claim.subtitle}</p>
        <div className="mt-5">
          <AppClaimForm
            locale={locale}
            termsHref={`/${locale}/claim#terms`}
            privacyHref={`/${locale}/privacy`}
            recoverHref={`/${locale}/card`}
            source={src === "poster" || src === "counter" ? src : "qr"}
            errorCode={error}
          />
        </div>
        <p className="mt-4 border-t border-border pt-3 text-[11px] leading-5 text-muted-foreground">
          {locale === "ar" ? "بلا بطاقة بنكية. الاسم ورقم الهاتف فقط." : "Sans carte bancaire. Nom et téléphone."}
        </p>
      </section>

      <section id="terms" className="scroll-mt-20 px-1 text-[12px] leading-5 text-muted-foreground">
        {settings.offerTerms[locale]}
      </section>
    </div>
  );
}

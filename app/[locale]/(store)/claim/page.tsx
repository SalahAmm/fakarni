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
    <div className="space-y-4 pb-2">
      {/* Sign plate: shop + gift, one deep-brand surface. */}
      <section className="overflow-hidden rounded-[26px] bg-night text-white sheet-shadow">
        <img
          src="/brand/storefront-strip.webp"
          width={680}
          height={272}
          alt={locale === "ar" ? "واجهة متجر ماي لايف ماتريس في الشراقة" : "Façade du magasin MyLifeMattress à Chéraga"}
          className="h-24 w-full object-cover"
          fetchPriority="high"
          decoding="async"
        />
        <div className="p-4">
          <p className="text-[12px] font-medium leading-5 text-white/70">
            {settings.shopName[locale]} · {settings.address[locale]}
          </p>
          <h1 className="mt-1.5 text-[28px] font-semibold leading-9 text-white text-balance">
            {settings.offerTitle[locale]}
          </h1>
          <p className="mt-1.5 max-w-[320px] text-[13px] leading-6 text-white/80 text-pretty">
            {settings.offerSubtitle[locale]}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white/12 px-3 py-1.5 text-[12px] font-semibold leading-4 text-white">
              {settings.giftName[locale]}
            </span>
            <span className="rounded-full border border-white/35 px-3 py-1.5 text-[12px] font-semibold leading-4 text-white tabular">
              {settings.voucherHours} {locale === "ar" ? "ساعة" : "h"}
            </span>
          </div>
        </div>
      </section>

      <section className="rounded-[20px] border border-border bg-card p-5 sheet-shadow">
        <h2 className="text-[22px] font-semibold leading-7 text-foreground text-balance">
          {copy.claim.title}
        </h2>
        <p className="mt-1 text-[13px] leading-6 text-muted-foreground text-pretty">{copy.claim.subtitle}</p>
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
        <p className="mt-4 border-t border-border pt-3 text-[12px] leading-5 text-muted-foreground">
          {locale === "ar" ? "بلا بطاقة بنكية. الاسم ورقم الهاتف فقط." : "Sans carte bancaire. Nom et téléphone."}
        </p>
      </section>

      <section id="terms" className="scroll-mt-20 px-1 text-[12px] leading-6 text-muted-foreground">
        {settings.offerTerms[locale]}
      </section>
    </div>
  );
}

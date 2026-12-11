import { AppClaimForm } from "@/components/app/app-claim-form";
import { readCustomerSession } from "@/lib/auth/session";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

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
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[4px] border border-border bg-card">
        <div className="relative h-[132px] w-full overflow-hidden bg-night">
          <img
            src="/brand/storefront-strip.webp"
            width={680}
            height={272}
            alt={locale === "ar" ? "واجهة متجر ماي لايف ماتريس في الشراقة" : "Façade du magasin MyLifeMattress à Chéraga"}
            className="size-full object-cover"
            fetchPriority="high"
            decoding="async"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-night/90 via-night/35 to-night/10" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 text-primary-foreground">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold leading-4 text-primary-foreground/75">
                {settings.shopName[locale]}
              </p>
              <h1 className="mt-0.5 text-[22px] font-semibold leading-[30px]">
                {settings.offerTitle[locale]}
              </h1>
            </div>
            <span className="-rotate-[4deg] whitespace-nowrap border-[1.5px] border-[#ffd9d0] px-2.5 py-1 text-[13px] font-semibold leading-[18px] text-[#ffd9d0]">
              {settings.voucherHours} {locale === "ar" ? "ساعة" : "h"}
            </span>
          </div>
        </div>
        <div className="relative border-b border-dashed border-foreground/30 px-5 pb-4 pt-4">
          <div className="pointer-events-none absolute inset-x-3 top-0 flex justify-between">
            {Array.from({ length: 10 }).map((_, index) => (
              <span key={index} className="-mt-1 size-2 rounded-full bg-card" />
            ))}
          </div>
          <p className="text-[13px] leading-5 text-muted-foreground">{settings.offerSubtitle[locale]}</p>
          <div className="mt-2 flex items-center gap-2 text-[12px] leading-5 text-muted-foreground">
            <span className="inline-block size-1.5 bg-thread" aria-hidden="true" />
            {settings.giftName[locale]}
          </div>
        </div>

        <div className="px-5 pb-5 pt-5">
          <h2 className="text-[20px] font-semibold leading-[30px] text-foreground">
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
        </div>

        <div className="flex items-center justify-between border-t border-dashed border-foreground/30 px-5 py-3 text-[11px] leading-5 text-muted-foreground">
          <span>{locale === "ar" ? "بلا بطاقة بنكية. الاسم ورقم الهاتف فقط." : "Sans carte bancaire. Nom et téléphone."}</span>
          <span className="font-semibold text-stamp">48h</span>
        </div>
      </section>

      <section id="terms" className="scroll-mt-20 px-1 text-[12px] leading-5 text-muted-foreground">
        {settings.offerTerms[locale]}
      </section>
    </div>
  );
}

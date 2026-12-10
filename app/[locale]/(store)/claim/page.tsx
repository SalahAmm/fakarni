import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock3, Gift, ShieldCheck } from "lucide-react";

import { ClaimForm } from "@/components/store/claim-form";
import { readCustomerSession } from "@/lib/auth/session";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Carte VIP",
  robots: { index: false, follow: false },
};

export default async function ClaimPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ p?: string; src?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  const settings = await getPublicSettings();
  if (!settings) redirect(`/${locale}/setup`);

  const session = await readCustomerSession();
  if (session) {
    redirect(`/${locale}/card/${session.cardToken}`);
  }

  const { p, src } = await searchParams;
  const source = p ?? src ?? undefined;
  const copy = {
    name: dict.claim.name,
    namePlaceholder: dict.claim.namePlaceholder,
    phone: dict.claim.phone,
    phonePlaceholder: dict.claim.phonePlaceholder,
    phoneHelp: dict.claim.phoneHelp,
    birthday: dict.claim.birthday,
    birthdayHelp: dict.claim.birthdayHelp,
    referral: dict.claim.referral,
    referralHelp: dict.claim.referralHelp,
    consent: dict.claim.consent,
    submit: dict.claim.submit,
    submitting: dict.claim.submitting,
    alreadyMember: dict.claim.alreadyMember,
    recoverLink: dict.claim.recoverLink,
    termsPrefix: dict.claim.termsPrefix,
    terms: dict.claim.terms,
    privacy: dict.claim.privacy,
    optional: dict.common.optional,
    errors: dict.errors,
  };

  return (
    <div className="container-page py-8 sm:py-12">
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
        <div className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">
              {dict.brand.name}
            </p>
            <h1 className="mt-2 text-balance text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              {dict.claim.title}
            </h1>
            <p className="mt-2 text-pretty text-sm leading-6 text-muted-foreground">
              {dict.claim.subtitle}
            </p>
          </div>

          <div className="rounded-2xl border border-gold/30 bg-[#fff8eb] p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Gift className="size-4 text-brand" aria-hidden="true" />
              {settings.offerTitle[locale]}
            </p>
            <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
              {settings.offerSubtitle[locale]}
            </p>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-foreground/80">
              {settings.offerBullets.map((bullet) => (
                <li key={bullet.ar + bullet.fr} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
                  <span>{bullet[locale]}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Clock3 className="size-3.5" aria-hidden="true" />
              {settings.voucherHours} {locale === "ar" ? "ساعة" : "heures"} ·{" "}
              {settings.giftName[locale]}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 text-sm leading-6 text-muted-foreground">
            <p className="flex items-center gap-2 font-semibold text-foreground">
              <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
              {dict.product.claimPrefix}
            </p>
            <p className="mt-1.5">{dict.product.claimBody}</p>
          </div>

          <div id="terms" className="scroll-mt-24 rounded-2xl border border-border bg-muted/40 p-5">
            <h2 className="text-sm font-semibold text-foreground">{dict.claim.terms}</h2>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              {settings.offerTerms[locale]}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-7">
          <ClaimForm
            locale={locale}
            source={source}
            copy={copy}
            termsHref={`/${locale}/claim#terms`}
            privacyHref={`/${locale}/privacy`}
            recoverHref={`/${locale}/card`}
          />
          <p className="mt-5 text-center text-xs text-muted-foreground">
            <Link href={`/${locale}`} className="underline underline-offset-2 hover:text-foreground">
              {dict.card.backHome}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

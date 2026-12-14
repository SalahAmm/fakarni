import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ClaimForm } from "@/components/customer/claim-form";
import { NavBar } from "@/components/system/nav-bar";
import { readCustomerSession } from "@/lib/auth/session";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return {
    title: getCopy(locale).claim.title,
    robots: { index: false, follow: false },
  };
}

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
  const settings = await getPublicSettings();
  if (!settings) redirect(`/${locale}/setup`);

  const session = await readCustomerSession();
  if (session) redirect(`/${locale}/card/${session.cardToken}`);

  const copy = getCopy(locale);
  const shopName = settings.shopName[locale];
  const source = src === "poster" || src === "counter" ? src : "qr";

  return (
    <div className="min-h-dvh bg-background">
      <NavBar title={shopName} />
      <main className="screen">
        <p className="text-footnote font-semibold text-muted-foreground">
          {settings.address[locale]}
        </p>
        <h1 className="mt-2 text-display font-semibold text-foreground text-balance">
          {copy.claim.h1}
        </h1>
        <p className="mt-2 text-body text-muted-foreground text-pretty">
          {copy.claim.sub}
        </p>

        <div className="mt-5">
          <ClaimForm
            locale={locale}
            source={source}
            error={error}
            labels={{
              name: copy.claim.name,
              phone: copy.claim.phone,
              phonePlaceholder: copy.claim.phonePlaceholder,
              phoneHelp: copy.claim.phoneHelp,
              consent: copy.claim.consent,
              cta: copy.claim.cta,
              pending: copy.claim.pending,
              errName: copy.claim.errName,
              errPhone: copy.claim.errPhone,
              errFailed: copy.claim.errFailed,
              errRate: copy.claim.errRate,
              errOffline: copy.claim.errOffline,
              rateMinutes: 15,
            }}
          />
        </div>

        <p className="mt-4 px-1 text-footnote text-muted-foreground">
          {copy.claim.micro}
        </p>

        <details className="mt-4 rounded-[20px] bg-card px-4 py-3">
          <summary className="cursor-pointer text-body font-semibold text-foreground">
            {copy.claim.whatYouGet}
          </summary>
          <ul className="mt-2 list-disc space-y-1.5 ps-5 text-callout text-muted-foreground">
            <li>{copy.claim.bullet1}</li>
            <li>{copy.claim.bullet2}</li>
            <li>{copy.claim.bullet3}</li>
          </ul>
          <p className="mt-3 text-footnote leading-5 text-muted-foreground">
            {copy.claim.conditions}
          </p>
        </details>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1 text-footnote text-muted-foreground">
          <span className="flex gap-3">
            <Link href="#terms" prefetch={false} className="underline underline-offset-2">
              {copy.claim.termsLink}
            </Link>
            <Link
              href={`/${locale}/privacy`}
              prefetch={false}
              className="underline underline-offset-2"
            >
              {copy.claim.privacyLink}
            </Link>
          </span>
          <span>
            {copy.claim.haveCard}{" "}
            <Link
              href={`/${locale}/recover`}
              prefetch={false}
              className="font-semibold text-brand"
            >
              {copy.claim.recover}
            </Link>
          </span>
        </div>

        <section id="terms" className="mt-6 scroll-mt-20 px-1 text-caption leading-5 text-muted-foreground">
          <p className="mb-1 text-footnote font-semibold text-foreground">
            {copy.claim.termsLink}
          </p>
          {copy.claim.conditions}
        </section>
      </main>
    </div>
  );
}

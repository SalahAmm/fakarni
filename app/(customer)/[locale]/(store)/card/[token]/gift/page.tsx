import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { NavBar } from "@/components/system/nav-bar";
import { buttonVariants } from "@/components/system/button";
import { getCustomerByToken } from "@/lib/db/queries/customers";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { formatExpiry, getCopy } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return {
    title: getCopy(locale).gift.navTitle,
    robots: { index: false, follow: false },
  };
}

export default async function GiftPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale: rawLocale, token } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const settings = await getPublicSettings();
  const customer = await getCustomerByToken(token);
  if (!settings || !customer) notFound();

  const copy = getCopy(locale);
  const shopName = settings.shopName[locale];
  const giftName = settings.giftName[locale];
  const voucher = customer.vouchers[0] ?? null;
  const what = voucher?.state === "used" ? copy.gift.used : voucher?.state === "expired" ? copy.gift.expired : null;
  const whatsappLink = whatsappHref(
    settings.whatsappE164,
    copy.pass.whatsappText.replace("{shop}", shopName),
  );

  return (
    <div className="min-h-dvh bg-background">
      <NavBar
        title={copy.gift.navTitle}
        backHref={`/${locale}/card/${customer.publicToken}`}
        backLabel={copy.common.back}
      />
      <main className="screen space-y-3">
        <div>
          <h1 className="text-title-1 font-semibold text-foreground text-balance">
            {giftName}
          </h1>
          {voucher ? (
            <p className="mt-1 text-callout text-muted-foreground">
              {copy.gift.expiry.replace(
                "{expiry}",
                formatExpiry(locale, voucher.expiresAt),
              )}
            </p>
          ) : null}
          {what ? (
            <p className="mt-2 inline-flex rounded-full bg-warning-soft px-3 py-1 text-footnote font-semibold text-warning">
              {what}
            </p>
          ) : null}
        </div>

        <section className="rounded-[20px] bg-card p-4">
          <h2 className="text-headline font-semibold text-foreground">
            {copy.gift.included}
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 ps-5 text-callout text-muted-foreground">
            <li>{copy.gift.bullet1}</li>
            <li>{copy.gift.bullet2}</li>
            <li>{copy.gift.bullet3}</li>
          </ul>
        </section>

        <section className="rounded-[20px] bg-card p-4">
          <h2 className="text-headline font-semibold text-foreground">
            {copy.gift.howToUse}
          </h2>
          <ol className="mt-2 space-y-2">
            {[copy.gift.step1, copy.gift.step2, copy.gift.step3].map(
              (step, index) => (
                <li key={step} className="flex items-center gap-3 text-callout text-foreground">
                  <span className="num flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-footnote font-semibold text-brand-soft-foreground">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ),
            )}
          </ol>
        </section>

        <section className="rounded-[20px] bg-card p-4">
          <h2 className="text-headline font-semibold text-foreground">
            {copy.gift.conditionsTitle}
          </h2>
          <p className="mt-1 text-footnote leading-6 text-muted-foreground">
            {copy.gift.conditions}
          </p>
        </section>

        <a
          href={whatsappLink}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ size: "lg" }), "w-full")}
        >
          {copy.gift.primary}
        </a>

        <p className="px-1 pb-4 text-center text-caption text-muted-foreground">
          <Link
            href={`/${locale}/card/${customer.publicToken}`}
            className="font-semibold text-brand"
          >
            {copy.pass.navTitle}
          </Link>
        </p>
      </main>
    </div>
  );
}

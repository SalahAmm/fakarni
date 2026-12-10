import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Star } from "lucide-react";

import { OfferCard } from "@/components/store/offer-card";
import { ProductCard } from "@/components/store/product-card";
import { SectionHeading, TrustStrip, VisitBlock } from "@/components/store/trust";
import { getCatalog, getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getDictionary } from "@/lib/i18n";
import { whatsappHref } from "@/lib/domain/whatsapp";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  return {
    title: dict.home.title,
    description: dict.home.subtitle,
    alternates: { canonical: `/${locale}` },
  };
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  const [settings, catalog] = await Promise.all([getPublicSettings(), getCatalog()]);
  if (!settings) return null;

  const featured = catalog.products.filter(
    (product) => product.featured && product.family !== "accessoire",
  );
  const fallback = catalog.products.filter((product) => product.family !== "accessoire");
  const products = (featured.length >= 3 ? featured : fallback).slice(0, 6);
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight;

  return (
    <div className="pb-8">
      <section className="relative overflow-hidden border-b border-border/70">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_10%,rgba(185,137,74,0.16),transparent_55%),radial-gradient(ellipse_at_10%_90%,rgba(47,64,54,0.08),transparent_50%)]" />
        <div className="container-page relative grid gap-10 py-10 sm:py-14 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-foreground/75">
              <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
              {dict.home.eyebrow}
            </p>
            <h1 className="mt-5 max-w-2xl text-balance text-4xl font-bold leading-[1.08] tracking-[-0.02em] text-foreground sm:text-5xl lg:text-6xl">
              {dict.home.title}
            </h1>
            <p className="mt-5 max-w-xl text-pretty text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
              {dict.home.subtitle}
            </p>
            <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
              <Link
                href={`/${locale}/claim`}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground shadow-xs transition-colors hover:bg-brand/90"
              >
                {dict.home.ctaClaim}
                <Arrow className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href={`/${locale}/catalog`}
                className="inline-flex h-12 items-center justify-center rounded-xl border border-border bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
              >
                {dict.home.ctaBrowse}
              </Link>
            </div>
            <div className="mt-8">
              <TrustStrip settings={settings} locale={locale} dict={dict} />
            </div>
          </div>

          <div className="relative lg:justify-self-end lg:pl-6">
            <div className="absolute -start-4 -top-4 hidden h-24 w-24 rounded-full border border-gold/30 sm:block" aria-hidden="true" />
            <OfferCard settings={settings} locale={locale} dict={dict} />
          </div>
        </div>
      </section>

      <section className="container-page py-12 sm:py-16">
        <SectionHeading
          eyebrow={dict.home.categoriesTitle}
          title={dict.home.featuredTitle}
          href={`/${locale}/catalog`}
          linkLabel={dict.common.viewAll}
        />
        {products.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} locale={locale} dict={dict} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
            <p className="text-sm text-muted-foreground">{dict.catalog.empty}</p>
            <a
              href={whatsappHref(settings.whatsappE164, dict.common.whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex text-sm font-semibold text-brand hover:underline"
            >
              {dict.common.whatsapp}
            </a>
          </div>
        )}
      </section>

      <section className="container-page py-6 sm:py-10">
        <SectionHeading title={dict.home.howTitle} />
        <div className="grid gap-3 sm:grid-cols-3">
          {dict.home.steps.map((step, index) => (
            <div key={step.title} className="rounded-2xl border border-border bg-card p-5">
              <span className="flex size-9 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                {index + 1}
              </span>
              <h3 className="mt-3 text-base font-bold text-foreground">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-page py-6 sm:py-10">
        <SectionHeading title={dict.home.categoriesTitle} />
        <div className="grid gap-3 sm:grid-cols-3">
          {catalog.categories.map((category) => {
            const count = catalog.products.filter(
              (product) => product.categoryId === category.id,
            ).length;
            return (
              <Link
                key={category.id}
                href={`/${locale}/catalog?category=${encodeURIComponent(category.slug)}`}
                className="group flex items-center justify-between rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/30 hover:bg-accent/40"
              >
                <div>
                  <p className="text-lg font-bold text-foreground">{category.name[locale]}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {count} {locale === "ar" ? "منتج" : "produits"}
                  </p>
                </div>
                <Arrow className="size-4 text-muted-foreground transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
              </Link>
            );
          })}
        </div>
      </section>

      {settings.proofConfirmed && (settings.proofRating || settings.proofCustomers) ? (
        <section className="container-page py-6 sm:py-10">
          <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-gold/30 bg-[#fff8eb] p-6 sm:flex-row sm:items-center">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Star className="size-4 fill-gold text-gold" aria-hidden="true" />
                {dict.home.proofTitle}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {settings.proofRating ? `${settings.proofRating} / 5` : ""}
                {settings.proofCustomers
                  ? ` · ${settings.proofCustomers}+ ${dict.home.proofCustomers}`
                  : ""}
              </p>
            </div>
            {settings.mapUrl ? (
              <a
                href={settings.mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold text-brand hover:underline"
              >
                {dict.home.proofLink}
              </a>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="container-page py-6 sm:py-10">
        <VisitBlock settings={settings} locale={locale} dict={dict} />
      </section>

      <section className="container-page py-10 sm:py-14">
        <div className="grid gap-6 rounded-[1.75rem] border border-border bg-card p-6 sm:p-10 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <h2 className="text-balance text-2xl font-bold text-foreground sm:text-3xl">
              {dict.home.finalTitle}
            </h2>
            <p className="mt-2 max-w-2xl text-pretty text-sm leading-6 text-muted-foreground sm:text-base">
              {dict.home.finalBody}
            </p>
          </div>
          <Link
            href={`/${locale}/claim`}
            className="inline-flex h-12 items-center justify-center rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground transition-colors hover:bg-brand/90"
          >
            {dict.home.finalCta}
          </Link>
        </div>
      </section>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, MessageCircle } from "lucide-react";

import { EventTracker } from "@/components/store/event-tracker";
import { ProductActions } from "@/components/store/product-actions";
import { ProductArt } from "@/components/store/product-art";
import { ProductCard } from "@/components/store/product-card";
import {
  getArchivedProduct,
  getCatalog,
  getProductByPublicId,
  getPublicSettings,
  type PublicProduct,
} from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatDzd } from "@/lib/domain/money";
import { getDictionary } from "@/lib/i18n";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; publicId: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, publicId } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const product = await getProductByPublicId(publicId);
  if (!product) return { title: getDictionary(locale).common.notFound };
  return {
    title: product.name[locale],
    description: product.short[locale] || product.description[locale],
    alternates: { canonical: `/${locale}/p/${publicId}` },
    openGraph: {
      title: product.name[locale],
      description: product.short[locale] || product.description[locale],
    },
  };
}

function priceLabel(product: PublicProduct, locale: Locale, dict: ReturnType<typeof getDictionary>) {
  const prices = product.variants
    .map((variant) => variant.priceDa)
    .filter((price): price is number => typeof price === "number" && price > 0);
  return prices.length > 0 ? formatDzd(Math.min(...prices), locale) : dict.common.askPrice;
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ locale: string; publicId: string }>;
}) {
  const { locale: rawLocale, publicId } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  const product = await getProductByPublicId(publicId);

  if (!product) {
    const archived = await getArchivedProduct(publicId);
    if (!archived) notFound();
    return (
      <div className="container-page py-16">
        <div className="mx-auto max-w-xl rounded-2xl border border-border bg-card p-8 text-center">
          <h1 className="text-2xl font-bold text-foreground">{dict.product.unavailableTitle}</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {dict.product.unavailableBody}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              href={`/${locale}/catalog`}
              className="inline-flex h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              {dict.nav.catalog}
            </Link>
            <Link
              href={`/${locale}/claim`}
              className="inline-flex h-11 items-center rounded-xl border border-border bg-background px-4 text-sm font-semibold text-foreground"
            >
              {dict.common.claimVip}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const [settings, catalog] = await Promise.all([getPublicSettings(), getCatalog()]);
  if (!settings) return null;

  const category = catalog.categories.find((item) => item.id === product.categoryId);
  const related = catalog.products
    .filter((item) => item.id !== product.id && item.categoryId === product.categoryId)
    .slice(0, 3);
  const Arrow = locale === "ar" ? ChevronLeft : ChevronRight;
  const variants = product.variants.map((variant) => ({
    id: variant.id,
    label: variant.label[locale],
    priceDa: variant.priceDa,
  }));
  const rawInquiry = `${product.name[locale]} · ${priceLabel(product, locale, dict)}`;

  return (
    <div className="pb-24 md:pb-8">
      <EventTracker type="product_view" productId={product.id} />
      <div className="container-page py-5">
        <nav className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground" aria-label="Breadcrumb">
          <Link href={`/${locale}`} className="hover:text-foreground">
            {dict.common.home}
          </Link>
          <Arrow className="size-3.5" aria-hidden="true" />
          <Link href={`/${locale}/catalog`} className="hover:text-foreground">
            {dict.nav.catalog}
          </Link>
          {category ? (
            <>
              <Arrow className="size-3.5" aria-hidden="true" />
              <Link
                href={`/${locale}/catalog?category=${encodeURIComponent(category.slug)}`}
                className="hover:text-foreground"
              >
                {category.name[locale]}
              </Link>
            </>
          ) : null}
          <Arrow className="size-3.5" aria-hidden="true" />
          <span className="text-foreground">{product.name[locale]}</span>
        </nav>
      </div>

      <div className="container-page grid gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
        <div className="overflow-hidden rounded-[1.75rem] border border-border bg-card shadow-xs">
          <div className="relative aspect-[4/3] bg-muted">
            {product.imageId ? (
              <img
                src={`/api/images/${product.imageId}/full.webp${product.imageUpdatedAt ? `?v=${encodeURIComponent(product.imageUpdatedAt)}` : ""}`}
                alt={product.name[locale]}
                className="size-full object-cover"
                fetchPriority="high"
                decoding="async"
                width={1200}
                height={900}
              />
            ) : (
              <ProductArt family={product.family} name={product.name[locale]} className="size-full" />
            )}
          </div>
        </div>

        <div className="space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {product.madeToOrder ? (
                <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                  {dict.product.madeToOrder}
                </span>
              ) : null}
              {category ? (
                <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                  {category.name[locale]}
                </span>
              ) : null}
            </div>
            <h1 className="mt-3 text-balance text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              {product.name[locale]}
            </h1>
            <p className="mt-2 text-pretty text-sm leading-6 text-muted-foreground sm:text-base">
              {product.short[locale]}
            </p>
            {product.description[locale] ? (
              <p className="mt-3 whitespace-pre-line text-sm leading-7 text-foreground/75">
                {product.description[locale]}
              </p>
            ) : null}
          </div>

          <ProductActions
            locale={locale}
            publicId={product.publicId}
            productName={product.name[locale]}
            shopName={settings.shopName[locale]}
            shopPhone={settings.whatsappE164}
            variants={variants}
            dict={{
              chooseSize: dict.product.chooseSize,
              customSize: dict.product.customSize,
              customSizeCta: dict.product.customSizeCta,
              askWhatsapp: dict.product.askWhatsapp,
              claimVip: dict.common.claimVip,
              claimBody: dict.product.claimBody,
              priceOnRequest: dict.common.askPrice,
              whatsapp: dict.common.whatsapp,
            }}
          />

          {settings.proofConfirmed ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {settings.deliveryNote ? (
                <div className="rounded-xl border border-border bg-muted/40 px-4 py-3">
                  <p className="text-xs font-semibold text-foreground">{dict.product.delivery}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {settings.deliveryNote[locale]}
                  </p>
                </div>
              ) : null}
              {settings.depositNote ? (
                <div className="rounded-xl border border-border bg-muted/40 px-4 py-3">
                  <p className="text-xs font-semibold text-foreground">{dict.product.deposit}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {settings.depositNote[locale]}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="rounded-xl border border-border bg-card px-4 py-3 text-xs leading-5 text-muted-foreground">
            {rawInquiry}
          </div>
        </div>
      </div>

      {related.length > 0 ? (
        <div className="container-page mt-12">
          <h2 className="text-2xl font-bold text-foreground">{dict.product.related}</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} locale={locale} dict={dict} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

import { ProductCard } from "@/components/store/product-card";
import { getCatalog } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getDictionary } from "@/lib/i18n";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  return { title: dict.catalog.title, description: dict.catalog.subtitle };
}

export default async function CatalogPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  const catalog = await getCatalog();
  const { category: categorySlug } = await searchParams;
  const category = categorySlug
    ? catalog.categories.find((item) => item.slug === categorySlug)
    : null;
  const products = category
    ? catalog.products.filter((product) => product.categoryId === category.id)
    : catalog.products;

  return (
    <div className="container-page py-8 sm:py-12">
      <div className="max-w-3xl">
        <h1 className="text-balance text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {dict.catalog.title}
        </h1>
        <p className="mt-2 text-pretty text-sm leading-6 text-muted-foreground sm:text-base">
          {dict.catalog.subtitle}
        </p>
      </div>

      <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-1">
        <Link
          href={`/${locale}/catalog`}
          className={`inline-flex h-10 shrink-0 items-center rounded-xl border px-3.5 text-sm font-semibold transition-colors ${
            !category
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-foreground hover:bg-accent"
          }`}
        >
          {dict.catalog.all}
        </Link>
        {catalog.categories.map((item) => (
          <Link
            key={item.id}
            href={`/${locale}/catalog?category=${encodeURIComponent(item.slug)}`}
            className={`inline-flex h-10 shrink-0 items-center rounded-xl border px-3.5 text-sm font-semibold transition-colors ${
              category?.id === item.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:bg-accent"
            }`}
          >
            {item.name[locale]}
          </Link>
        ))}
      </div>

      {products.length > 0 ? (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} locale={locale} dict={dict} />
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
          <p className="text-sm text-muted-foreground">{dict.catalog.empty}</p>
          <p className="mt-1 text-xs text-muted-foreground">{dict.catalog.emptyHint}</p>
        </div>
      )}
    </div>
  );
}

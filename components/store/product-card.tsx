import Link from "next/link";

import type { PublicProduct } from "@/lib/db/queries/public";
import { formatDzd } from "@/lib/domain/money";
import type { Locale } from "@/lib/domain/locales";
import type { Dictionary } from "@/lib/i18n";
import { ProductArt } from "@/components/store/product-art";

function minPrice(product: PublicProduct): number | null {
  const prices = product.variants
    .map((variant) => variant.priceDa)
    .filter((price): price is number => typeof price === "number" && price > 0);
  return prices.length > 0 ? Math.min(...prices) : null;
}

export function ProductCard({
  product,
  locale,
  dict,
}: {
  product: PublicProduct;
  locale: Locale;
  dict: Dictionary;
}) {
  const price = minPrice(product);
  const href = `/${locale}/p/${product.publicId}`;
  return (
    <Link
      href={href}
      className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-sm"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        {product.imageId ? (
          <img
            src={`/api/images/${product.imageId}/thumb.webp${product.imageUpdatedAt ? `?v=${encodeURIComponent(product.imageUpdatedAt)}` : ""}`}
            alt={product.name[locale]}
            className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            loading="lazy"
            decoding="async"
            width={640}
            height={480}
          />
        ) : (
          <ProductArt
            family={product.family}
            name={product.name[locale]}
            className="size-full"
          />
        )}
        {product.madeToOrder ? (
          <span className="absolute start-3 top-3 rounded-md bg-background/92 px-2 py-1 text-[11px] font-semibold text-foreground shadow-xs">
            {dict.common.madeToOrder}
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 text-base font-bold leading-snug text-foreground">
            {product.name[locale]}
          </h3>
          <span className="shrink-0 text-lg font-bold tabular text-primary">
            {price ? formatDzd(price, locale) : dict.common.askPrice}
          </span>
        </div>
        <p className="line-clamp-2 min-h-10 text-sm leading-5 text-muted-foreground">
          {product.short[locale]}
        </p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <span className="text-xs font-medium text-muted-foreground" dir="ltr">
            {product.variants.length > 0
              ? product.variants.map((variant) => variant.label[locale]).join(" · ")
              : dict.common.unavailable}
          </span>
          <span className="text-xs font-semibold text-brand">
            {price ? `${dict.common.from} ${formatDzd(price, locale)}` : dict.common.askPrice}
          </span>
        </div>
      </div>
    </Link>
  );
}

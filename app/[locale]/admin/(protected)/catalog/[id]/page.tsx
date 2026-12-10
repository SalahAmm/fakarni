import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ProductForm, type EditableProduct, type EditableVariant } from "@/components/admin/product-form";
import { requireAdmin } from "@/lib/auth/guard";
import { getCategoriesAdmin, getProductForAdmin } from "@/lib/db/queries/catalog-admin";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";

export const metadata: Metadata = { title: "Produit", robots: { index: false } };

export default async function CatalogProductPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale: rawLocale, id } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  await requireAdmin(locale);
  const categories = await getCategoriesAdmin();
  if (categories.length === 0) notFound();

  const isNew = id === "new";
  const existing = isNew ? null : await getProductForAdmin(id);
  if (!isNew && !existing) notFound();

  const initial: EditableProduct = existing
    ? {
        id: existing.product.id,
        categoryId: existing.product.categoryId,
        nameAr: existing.product.nameAr,
        nameFr: existing.product.nameFr,
        shortAr: existing.product.shortAr,
        shortFr: existing.product.shortFr,
        descriptionAr: existing.product.descriptionAr,
        descriptionFr: existing.product.descriptionFr,
        family: existing.product.family as "matelas" | "lit" | "accessoire",
        madeToOrder: existing.product.madeToOrder,
        active: existing.product.active,
        featured: existing.product.featured,
        sort: String(existing.product.sort),
      }
    : {
        id: "",
        categoryId: categories[0]?.id ?? "",
        nameAr: "",
        nameFr: "",
        shortAr: "",
        shortFr: "",
        descriptionAr: "",
        descriptionFr: "",
        family: "matelas",
        madeToOrder: false,
        active: true,
        featured: false,
        sort: "0",
      };

  const variants: EditableVariant[] = existing
    ? existing.variants.map((variant) => ({
        id: variant.id,
        labelAr: variant.labelAr,
        labelFr: variant.labelFr,
        size: variant.size,
        price: variant.priceDa ? String(variant.priceDa) : "",
        available: variant.available,
      }))
    : [
        {
          labelAr: "",
          labelFr: "",
          size: "",
          price: "",
          available: true,
        },
      ];

  return (
    <ProductForm
      locale={locale}
      productId={existing?.product.id ?? null}
      initial={initial}
      variants={variants}
      categories={categories.map((category) => ({
        id: category.id,
        nameAr: category.nameAr,
        nameFr: category.nameFr,
      }))}
      image={
        existing?.image
          ? { id: existing.image.id, updatedAt: existing.image.updatedAt.toISOString() }
          : null
      }
    />
  );
}

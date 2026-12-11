import "server-only";

import { cache } from "react";
import { and, asc, eq, isNull } from "drizzle-orm";
import { unstable_cache } from "next/cache";

import { getReadDb } from "@/lib/db/read";
import {
  categories,
  productImages,
  products,
  productVariants,
  settings,
  type Bilingual,
  type Settings,
} from "@/lib/db/schema";
import type { Locale } from "@/lib/domain/locales";
import type { TemplateKey, TemplateText } from "@/lib/domain/templates";

export type PublicSettings = {
  shopName: LocalizedText;
  address: LocalizedText;
  wilaya: string;
  phoneE164: string;
  whatsappE164: string;
  mapUrl: string | null;
  proofRating: string | null;
  proofCustomers: number | null;
  proofConfirmed: boolean;
  deliveryNote: LocalizedText | null;
  depositNote: LocalizedText | null;
  offerTitle: LocalizedText;
  offerSubtitle: LocalizedText;
  offerTerms: LocalizedText;
  offerBullets: LocalizedText[];
  giftName: LocalizedText;
  giftValueDa: number | null;
  voucherHours: number;
  pointsPer100Da: number;
  referralPoints: number;
  birthdayOffer: LocalizedText;
  birthdayVoucherDays: number;
  quietStart: number;
  quietEnd: number;
  templates: Partial<Record<TemplateKey, TemplateText>>;
};

export type LocalizedText = Bilingual;

export type PublicVariant = {
  id: string;
  label: LocalizedText;
  size: string;
  priceDa: number | null;
  available: boolean;
  sort: number;
};

export type PublicProduct = {
  id: string;
  publicId: string;
  slug: string;
  categoryId: string;
  name: LocalizedText;
  short: LocalizedText;
  description: LocalizedText;
  family: string;
  madeToOrder: boolean;
  featured: boolean;
  sort: number;
  imageId: string | null;
  imageUpdatedAt: string | null;
  variants: PublicVariant[];
};

export type PublicCatalog = {
  categories: Array<{ id: string; slug: string; name: LocalizedText; sort: number }>;
  products: PublicProduct[];
};

export type ArchivedProduct = {
  publicId: string;
  name: LocalizedText;
  active: boolean;
  archivedAt: string | null;
};

function toLocalized(ar: string, fr: string): LocalizedText {
  return { ar, fr };
}

function toPublicSettings(row: Settings): PublicSettings {
  return {
    shopName: toLocalized(row.shopNameAr, row.shopNameFr),
    address: toLocalized(row.addressAr, row.addressFr),
    wilaya: row.wilaya,
    phoneE164: row.phoneE164,
    whatsappE164: row.whatsappE164,
    mapUrl: row.mapUrl,
    proofRating: row.proofRating,
    proofCustomers: row.proofCustomers,
    proofConfirmed: row.proofConfirmed,
    deliveryNote:
      row.deliveryNoteAr && row.deliveryNoteFr
        ? toLocalized(row.deliveryNoteAr, row.deliveryNoteFr)
        : null,
    depositNote:
      row.depositNoteAr && row.depositNoteFr
        ? toLocalized(row.depositNoteAr, row.depositNoteFr)
        : null,
    offerTitle: toLocalized(row.offerTitleAr, row.offerTitleFr),
    offerSubtitle: toLocalized(row.offerSubtitleAr, row.offerSubtitleFr),
    offerTerms: toLocalized(row.offerTermsAr, row.offerTermsFr),
    offerBullets: row.offerBullets,
    giftName: toLocalized(row.giftNameAr, row.giftNameFr),
    giftValueDa: row.giftValueDa,
    voucherHours: row.voucherHours,
    pointsPer100Da: row.pointsPer100Da,
    referralPoints: row.referralPoints,
    birthdayOffer: toLocalized(row.birthdayOfferAr, row.birthdayOfferFr),
    birthdayVoucherDays: row.birthdayVoucherDays,
    quietStart: row.quietStart,
    quietEnd: row.quietEnd,
    templates: row.templates as Partial<Record<TemplateKey, TemplateText>>,
  };
}

async function readSettingsRow(): Promise<Settings | null> {
  const db = getReadDb();
  const rows = await db.select().from(settings).limit(1);
  return rows[0] ?? null;
}

export const getSettingsRow = cache(async (): Promise<Settings | null> => {
  return readSettingsRow();
});

const getCachedPublicSettings = unstable_cache(
  async (): Promise<PublicSettings | null> => {
    const row = await readSettingsRow();
    return row ? toPublicSettings(row) : null;
  },
  ["public-settings"],
  { tags: ["settings"], revalidate: 300 },
);

export async function getPublicSettings(): Promise<PublicSettings | null> {
  return getCachedPublicSettings();
}

async function readCatalog(): Promise<PublicCatalog> {
  const db = getReadDb();
  const [categoryRows, productRows, variantRows] = await Promise.all([
    db
      .select({
        id: categories.id,
        slug: categories.slug,
        nameAr: categories.nameAr,
        nameFr: categories.nameFr,
        sort: categories.sort,
      })
      .from(categories)
      .where(eq(categories.active, true))
      .orderBy(asc(categories.sort), asc(categories.nameFr)),
    db
      .select({
        id: products.id,
        publicId: products.publicId,
        slug: products.slug,
        categoryId: products.categoryId,
        nameAr: products.nameAr,
        nameFr: products.nameFr,
        shortAr: products.shortAr,
        shortFr: products.shortFr,
        descriptionAr: products.descriptionAr,
        descriptionFr: products.descriptionFr,
        family: products.family,
        madeToOrder: products.madeToOrder,
        featured: products.featured,
        sort: products.sort,
        imageId: productImages.id,
        imageUpdatedAt: productImages.updatedAt,
      })
      .from(products)
      .leftJoin(productImages, eq(productImages.productId, products.id))
      .where(and(eq(products.active, true), isNull(products.archivedAt)))
      .orderBy(asc(products.sort), asc(products.nameFr)),
    db
      .select({
        id: productVariants.id,
        productId: productVariants.productId,
        labelAr: productVariants.labelAr,
        labelFr: productVariants.labelFr,
        size: productVariants.size,
        priceDa: productVariants.priceDa,
        available: productVariants.available,
        sort: productVariants.sort,
      })
      .from(productVariants)
      .orderBy(asc(productVariants.sort)),
  ]);

  const variantsByProduct = new Map<string, PublicVariant[]>();
  for (const variant of variantRows) {
    const list = variantsByProduct.get(variant.productId) ?? [];
    if (variant.available) {
      list.push({
        id: variant.id,
        label: toLocalized(variant.labelAr, variant.labelFr),
        size: variant.size,
        priceDa: variant.priceDa,
        available: variant.available,
        sort: variant.sort,
      });
    }
    variantsByProduct.set(variant.productId, list);
  }

  return {
    categories: categoryRows.map((category) => ({
      id: category.id,
      slug: category.slug,
      name: toLocalized(category.nameAr, category.nameFr),
      sort: category.sort,
    })),
    products: productRows.map((product) => ({
      id: product.id,
      publicId: product.publicId,
      slug: product.slug,
      categoryId: product.categoryId,
      name: toLocalized(product.nameAr, product.nameFr),
      short: toLocalized(product.shortAr, product.shortFr),
      description: toLocalized(product.descriptionAr, product.descriptionFr),
      family: product.family,
      madeToOrder: product.madeToOrder,
      featured: product.featured,
      sort: product.sort,
      imageId: product.imageId,
      imageUpdatedAt: product.imageUpdatedAt?.toISOString() ?? null,
      variants: (variantsByProduct.get(product.id) ?? []).sort(
        (a, b) => a.sort - b.sort,
      ),
    })),
  };
}

const getCachedCatalog = unstable_cache(readCatalog, ["public-catalog"], {
  tags: ["catalog"],
  revalidate: 300,
});

export async function getCatalog(): Promise<PublicCatalog> {
  return getCachedCatalog();
}

export async function getProductByPublicId(
  publicId: string,
): Promise<PublicProduct | null> {
  const catalog = await getCatalog();
  return catalog.products.find((product) => product.publicId === publicId) ?? null;
}

export async function getArchivedProduct(
  publicId: string,
): Promise<ArchivedProduct | null> {
  const db = getReadDb();
  const rows = await db
    .select({
      publicId: products.publicId,
      nameAr: products.nameAr,
      nameFr: products.nameFr,
      active: products.active,
      archivedAt: products.archivedAt,
    })
    .from(products)
    .where(eq(products.publicId, publicId))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    publicId: row.publicId,
    name: toLocalized(row.nameAr, row.nameFr),
    active: row.active,
    archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}

export function displayProductName(product: PublicProduct, locale: Locale): string {
  return product.name[locale];
}

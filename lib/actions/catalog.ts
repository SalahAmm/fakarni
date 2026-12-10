"use server";

import { refresh, updateTag } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import { getWriteDb } from "@/lib/db/write";
import {
  auditLog,
  categories,
  productImages,
  products,
  productVariants,
} from "@/lib/db/schema";
import { createProductPublicId } from "@/lib/domain/codes";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { parseAmountDa } from "@/lib/domain/money";

export type ProductState = {
  error?: string;
  success?: boolean;
  fieldErrors?: Record<string, string>;
};

const variantSchema = z.object({
  labelAr: z.string().trim().max(40).optional().default(""),
  labelFr: z.string().trim().max(40).optional().default(""),
  size: z.string().trim().max(40).optional().default(""),
  price: z.string().trim().optional().default(""),
  available: z.boolean().optional().default(true),
});

const productSchema = z.object({
  id: z.string().optional().default(""),
  categoryId: z.string().uuid(),
  nameAr: z.string().trim().min(2).max(100),
  nameFr: z.string().trim().min(2).max(100),
  shortAr: z.string().trim().max(200).optional().default(""),
  shortFr: z.string().trim().max(200).optional().default(""),
  descriptionAr: z.string().trim().max(2000).optional().default(""),
  descriptionFr: z.string().trim().max(2000).optional().default(""),
  family: z.enum(["matelas", "lit", "accessoire"]),
  madeToOrder: z.boolean(),
  active: z.boolean(),
  featured: z.boolean(),
  sort: z.coerce.number().int().min(0).max(10000).optional().default(0),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function localeFrom(formData: FormData): Locale {
  const value = text(formData, "locale");
  return isLocale(value) ? value : defaultLocale;
}

export async function saveProductAction(
  _previousState: ProductState,
  formData: FormData,
): Promise<ProductState> {
  const locale = localeFrom(formData);
  await requireAdmin(locale);
  const parsed = productSchema.safeParse({
    id: text(formData, "id"),
    categoryId: text(formData, "categoryId"),
    nameAr: text(formData, "nameAr"),
    nameFr: text(formData, "nameFr"),
    shortAr: text(formData, "shortAr"),
    shortFr: text(formData, "shortFr"),
    descriptionAr: text(formData, "descriptionAr"),
    descriptionFr: text(formData, "descriptionFr"),
    family: text(formData, "family"),
    madeToOrder: formData.get("madeToOrder") === "on",
    active: formData.get("active") === "on",
    featured: formData.get("featured") === "on",
    sort: text(formData, "sort") || 0,
  });
  if (!parsed.success) {
    return { error: "invalid_product" };
  }
  const data = parsed.data;

  let variantsRaw: unknown;
  try {
    variantsRaw = JSON.parse(text(formData, "variants") || "[]");
  } catch {
    return { error: "invalid_product" };
  }
  const variantsParsed = z.array(variantSchema).min(1).max(30).safeParse(variantsRaw);
  if (!variantsParsed.success) return { error: "invalid_product" };

  const variants: Array<{
    labelAr: string;
    labelFr: string;
    size: string;
    priceDa: number | null;
    available: boolean;
    sort: number;
  }> = [];
  for (const [index, variant] of variantsParsed.data.entries()) {
    const priceDa = variant.price ? parseAmountDa(variant.price) : null;
    if (variant.price && priceDa === null) {
      return { error: "invalid_amount" };
    }
    variants.push({
      labelAr: variant.labelAr || variant.size || "قطعة",
      labelFr: variant.labelFr || variant.size || "Pièce",
      size: variant.size,
      priceDa,
      available: variant.available ?? true,
      sort: index,
    });
  }

  const db = getWriteDb();
  try {
    await db.transaction(async (tx) => {
      const categoryRows = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.id, data.categoryId))
        .limit(1);
      if (!categoryRows[0]) throw new Error("invalid_category");

      let productId = data.id;
      if (data.id) {
        const existing = await tx
          .select({ id: products.id })
          .from(products)
          .where(eq(products.id, data.id))
          .limit(1);
        if (!existing[0]) throw new Error("not_found");
        await tx
          .update(products)
          .set({
            categoryId: data.categoryId,
            nameAr: data.nameAr,
            nameFr: data.nameFr,
            shortAr: data.shortAr,
            shortFr: data.shortFr,
            descriptionAr: data.descriptionAr,
            descriptionFr: data.descriptionFr,
            family: data.family,
            madeToOrder: data.madeToOrder,
            active: data.active,
            featured: data.featured,
            sort: data.sort,
            updatedAt: new Date(),
          })
          .where(eq(products.id, data.id));
        await tx.delete(productVariants).where(eq(productVariants.productId, data.id));
      } else {
        const publicId = createProductPublicId();
        let slug = slugify(data.nameFr) || publicId.toLowerCase();
        const conflict = await tx
          .select({ id: products.id })
          .from(products)
          .where(eq(products.slug, slug))
          .limit(1);
        if (conflict[0]) slug = `${slug}-${publicId.toLowerCase()}`;
        const inserted = await tx
          .insert(products)
          .values({
            publicId,
            slug,
            categoryId: data.categoryId,
            nameAr: data.nameAr,
            nameFr: data.nameFr,
            shortAr: data.shortAr,
            shortFr: data.shortFr,
            descriptionAr: data.descriptionAr,
            descriptionFr: data.descriptionFr,
            family: data.family,
            madeToOrder: data.madeToOrder,
            active: data.active,
            featured: data.featured,
            sort: data.sort,
          })
          .returning({ id: products.id });
        productId = inserted[0]?.id ?? "";
        if (!productId) throw new Error("product_failed");
      }

      await tx.insert(productVariants).values(
        variants.map((variant) => ({
          productId,
          labelAr: variant.labelAr,
          labelFr: variant.labelFr,
          size: variant.size,
          priceDa: variant.priceDa,
          available: variant.available,
          sort: variant.sort,
        })),
      );

      await tx.insert(auditLog).values({
        action: data.id ? "product.update" : "product.create",
        entity: "product",
        entityId: productId,
        meta: { nameAr: data.nameAr, nameFr: data.nameFr },
      });
    });
    updateTag("catalog");
    refresh();
    return { success: true };
  } catch (error) {
    console.error("save product failed", error);
    return { error: "save_failed" };
  }
}

export async function archiveProductAction(formData: FormData): Promise<void> {
  const locale = localeFrom(formData);
  await requireAdmin(locale);
  const id = text(formData, "id");
  if (!id) return;
  const db = getWriteDb();
  await db
    .update(products)
    .set({ active: false, archivedAt: new Date(), updatedAt: new Date() })
    .where(eq(products.id, id));
  updateTag("catalog");
  refresh();
}

export async function saveCategoryAction(formData: FormData): Promise<void> {
  const locale = localeFrom(formData);
  await requireAdmin(locale);
  const nameAr = text(formData, "nameAr");
  const nameFr = text(formData, "nameFr");
  if (!nameAr || !nameFr) return;
  const baseSlug = slugify(nameFr) || createProductPublicId().toLowerCase();
  const db = getWriteDb();
  const existing = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.slug, baseSlug))
    .limit(1);
  let slug = baseSlug;
  if (existing[0]) slug = `${baseSlug}-${createProductPublicId().toLowerCase()}`;
  await db.insert(categories).values({
    slug,
    nameAr,
    nameFr,
    sort: Number.parseInt(text(formData, "sort") || "0", 10) || 0,
    active: true,
  });
  updateTag("catalog");
  refresh();
}

export async function uploadProductImageAction(formData: FormData): Promise<void> {
  const locale = localeFrom(formData);
  await requireAdmin(locale);
  const productId = text(formData, "productId");
  const thumb = text(formData, "thumb");
  const full = text(formData, "full");
  const mime = text(formData, "mime") || "image/webp";
  const width = Number.parseInt(text(formData, "width") || "0", 10);
  const height = Number.parseInt(text(formData, "height") || "0", 10);
  const bytes = Number.parseInt(text(formData, "bytes") || "0", 10);
  if (!productId || !thumb || !full) return;
  if (mime !== "image/webp" && mime !== "image/jpeg") return;
  if (!/^[A-Za-z0-9+/=]+$/.test(thumb) || thumb.length > 800_000) return;
  if (!/^[A-Za-z0-9+/=]+$/.test(full) || full.length > 2_000_000) return;
  if (width < 1 || height < 1 || bytes < 1) return;

  const db = getWriteDb();
  const existing = await db
    .select({ id: productImages.id })
    .from(productImages)
    .where(eq(productImages.productId, productId))
    .limit(1);
  if (existing[0]) {
    await db
      .update(productImages)
      .set({ thumbData: thumb, fullData: full, mime, width, height, bytes, updatedAt: new Date() })
      .where(eq(productImages.id, existing[0].id));
  } else {
    await db.insert(productImages).values({
      productId,
      thumbData: thumb,
      fullData: full,
      mime,
      width,
      height,
      bytes,
    });
  }
  updateTag("catalog");
  refresh();
}

export async function deleteProductImageAction(formData: FormData): Promise<void> {
  const locale = localeFrom(formData);
  await requireAdmin(locale);
  const productId = text(formData, "productId");
  if (!productId) return;
  await getWriteDb().delete(productImages).where(eq(productImages.productId, productId));
  updateTag("catalog");
  refresh();
}

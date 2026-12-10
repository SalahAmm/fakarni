import "server-only";

import { asc, eq } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import {
  categories,
  productImages,
  products,
  productVariants,
} from "@/lib/db/schema";

export async function getProductsAdmin() {
  const db = getReadDb();
  const rows = await db
    .select({
      id: products.id,
      publicId: products.publicId,
      slug: products.slug,
      nameAr: products.nameAr,
      nameFr: products.nameFr,
      family: products.family,
      active: products.active,
      featured: products.featured,
      sort: products.sort,
      archivedAt: products.archivedAt,
      categoryId: products.categoryId,
      categoryNameAr: categories.nameAr,
      categoryNameFr: categories.nameFr,
      imageId: productImages.id,
      imageUpdatedAt: productImages.updatedAt,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(productImages, eq(productImages.productId, products.id))
    .orderBy(asc(products.sort), asc(products.nameFr));
  return rows;
}

export async function getCategoriesAdmin() {
  const db = getReadDb();
  return db.select().from(categories).orderBy(asc(categories.sort), asc(categories.nameFr));
}

export async function getProductForAdmin(id: string) {
  const db = getReadDb();
  const rows = await db.select().from(products).where(eq(products.id, id)).limit(1);
  const product = rows[0];
  if (!product) return null;
  const variants = await db
    .select()
    .from(productVariants)
    .where(eq(productVariants.productId, id))
    .orderBy(asc(productVariants.sort));
  const imageRows = await db
    .select()
    .from(productImages)
    .where(eq(productImages.productId, id))
    .limit(1);
  return { product, variants, image: imageRows[0] ?? null };
}

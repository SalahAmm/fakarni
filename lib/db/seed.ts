import type { getWriteDb } from "@/lib/db/write";
import {
  categories,
  products,
  productVariants,
} from "@/lib/db/schema";
import { createProductPublicId } from "@/lib/domain/codes";
import { STARTER_CATALOG } from "@/config/starter-catalog";

type WriteDb = ReturnType<typeof getWriteDb>;
export type SeedTx = Parameters<Parameters<WriteDb["transaction"]>[0]>[0];

export async function insertStarterCatalog(tx: SeedTx): Promise<{
  categories: number;
  products: number;
}> {
  let categoryCount = 0;
  let productCount = 0;

  for (const [categoryIndex, category] of STARTER_CATALOG.entries()) {
    const categoryId = crypto.randomUUID();
    await tx.insert(categories).values({
      id: categoryId,
      slug: category.slug,
      nameAr: category.nameAr,
      nameFr: category.nameFr,
      sort: categoryIndex,
      active: true,
    });
    categoryCount += 1;

    for (const [productIndex, product] of category.products.entries()) {
      const productId = crypto.randomUUID();
      await tx.insert(products).values({
        id: productId,
        publicId: createProductPublicId(),
        slug: product.slug,
        categoryId,
        nameAr: product.nameAr,
        nameFr: product.nameFr,
        shortAr: product.shortAr,
        shortFr: product.shortFr,
        descriptionAr: product.descriptionAr,
        descriptionFr: product.descriptionFr,
        family: product.family,
        madeToOrder: product.madeToOrder,
        active: true,
        featured: product.featured ?? false,
        sort: productIndex,
      });
      productCount += 1;

      await tx.insert(productVariants).values(
        product.variants.map((variant, variantIndex) => ({
          id: crypto.randomUUID(),
          productId,
          labelAr: variant.labelAr ?? variant.size,
          labelFr: variant.labelFr ?? variant.size,
          size: variant.size,
          priceDa: variant.priceDa,
          available: true,
          sort: variantIndex,
        })),
      );
    }
  }

  return { categories: categoryCount, products: productCount };
}

import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";

import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { archiveProductAction, saveCategoryAction } from "@/lib/actions/catalog";
import { requireAdmin } from "@/lib/auth/guard";
import { getCategoriesAdmin, getProductsAdmin } from "@/lib/db/queries/catalog-admin";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getDictionary } from "@/lib/i18n";
import { publicInputClass } from "@/lib/ui/public-styles";

export const metadata: Metadata = { title: "Catalogue", robots: { index: false } };

export default async function CatalogAdminPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  await requireAdmin(locale);
  const [products, categories] = await Promise.all([getProductsAdmin(), getCategoriesAdmin()]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {dict.admin.nav.catalog}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{products.length} {dict.common.viewAll}</p>
        </div>
        <Link href={`/${locale}/admin/catalog/new`} className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
          <Plus className="size-4" aria-hidden="true" />
          {locale === "ar" ? "منتج جديد" : "Nouveau produit"}
        </Link>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <ul className="divide-y divide-border">
          {products.map((product) => (
            <li key={product.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/${locale}/admin/catalog/${product.id}`} className="text-sm font-semibold text-foreground hover:underline">
                    {locale === "ar" ? product.nameAr : product.nameFr}
                  </Link>
                  {!product.active || product.archivedAt ? (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">archived</span>
                  ) : null}
                  {product.featured ? (
                    <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-semibold text-brand">featured</span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {locale === "ar" ? product.categoryNameAr : product.categoryNameFr} · {product.publicId}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link href={`/${locale}/p/${product.publicId}`} target="_blank" className="text-xs font-medium text-muted-foreground hover:text-foreground">
                  {dict.admin.scan.openCard}
                </Link>
                <form action={archiveProductAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={product.id} />
                  <ConfirmSubmit
                    message={locale === "ar" ? "تأرشف هذا المنتج؟" : "Archiver ce produit ?"}
                    className="inline-flex h-8 items-center rounded-lg border border-border px-2.5 text-[11px] font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive-foreground"
                  >
                    {locale === "ar" ? "أرشف" : "Archiver"}
                  </ConfirmSubmit>
                </form>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-sm font-bold text-foreground">{locale === "ar" ? "الفئات" : "Catégories"}</h2>
        <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
          {categories.map((category) => (
            <span key={category.id} className="rounded-full bg-muted px-2.5 py-1">{locale === "ar" ? category.nameAr : category.nameFr}</span>
          ))}
        </div>
        <form action={saveCategoryAction} className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input type="hidden" name="locale" value={locale} />
          <input name="nameAr" required placeholder={locale === "ar" ? "اسم الفئة بالعربية" : "Nom (AR)"} className={publicInputClass} />
          <input name="nameFr" required placeholder={locale === "ar" ? "اسم الفئة بالفرنسية" : "Nom (FR)"} className={publicInputClass} />
          <button type="submit" className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground">
            {locale === "ar" ? "زيد فئة" : "Ajouter"}
          </button>
        </form>
      </section>
    </div>
  );
}

"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { ProductImageUploader } from "@/components/admin/product-image-uploader";
import { saveProductAction, type ProductState } from "@/lib/actions/catalog";
import {
  publicErrorClass,
  publicInputClass,
  publicLabelClass,
  publicPrimaryButtonClass,
  publicSecondaryButtonClass,
} from "@/lib/ui/public-styles";

export type EditableVariant = {
  id?: string;
  labelAr: string;
  labelFr: string;
  size: string;
  price: string;
  available: boolean;
};

export type EditableProduct = {
  id: string;
  categoryId: string;
  nameAr: string;
  nameFr: string;
  shortAr: string;
  shortFr: string;
  descriptionAr: string;
  descriptionFr: string;
  family: "matelas" | "lit" | "accessoire";
  madeToOrder: boolean;
  active: boolean;
  featured: boolean;
  sort: string;
};

export function ProductForm({
  locale,
  productId,
  initial,
  variants: initialVariants,
  categories,
  image,
}: {
  locale: "ar" | "fr";
  productId: string | null;
  initial: EditableProduct;
  variants: EditableVariant[];
  categories: Array<{ id: string; nameAr: string; nameFr: string }>;
  image: { id: string; updatedAt: string } | null;
}) {
  const [state, action, pending] = useActionState<ProductState, FormData>(saveProductAction, {});
  const [variants, setVariants] = useState<EditableVariant[]>(
    initialVariants.length > 0
      ? initialVariants
      : [{ labelAr: "", labelFr: "", size: "", price: "", available: true }],
  );
  const ar = locale === "ar";

  const update = (index: number, patch: Partial<EditableVariant>) => {
    setVariants((current) =>
      current.map((variant, i) => (i === index ? { ...variant, ...patch } : variant)),
    );
  };

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-5">
        <input type="hidden" name="locale" value={locale} />
        {productId ? <input type="hidden" name="id" value={productId} /> : null}
        <input
          type="hidden"
          name="variants"
          value={JSON.stringify(
            variants.map((variant) => ({
              labelAr: variant.labelAr,
              labelFr: variant.labelFr,
              size: variant.size,
              price: variant.price,
              available: variant.available,
            })),
          )}
        />
        {state.error ? <p className={publicErrorClass}>{state.error}</p> : null}
        {state.success ? (
          <p className="rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm text-success-foreground">
            {ar ? "تم الحفظ." : "Enregistré."}
          </p>
        ) : null}

        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={publicLabelClass} htmlFor="product-name-ar">{ar ? "الاسم بالعربية" : "Nom en arabe"}</label>
              <input id="product-name-ar" name="nameAr" defaultValue={initial.nameAr} required className={publicInputClass} />
            </div>
            <div>
              <label className={publicLabelClass} htmlFor="product-name-fr">{ar ? "الاسم بالفرنسية" : "Nom en français"}</label>
              <input id="product-name-fr" name="nameFr" defaultValue={initial.nameFr} required className={publicInputClass} />
            </div>
            <div>
              <label className={publicLabelClass} htmlFor="product-category">{ar ? "الفئة" : "Catégorie"}</label>
              <select id="product-category" name="categoryId" defaultValue={initial.categoryId} className={publicInputClass}>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{ar ? category.nameAr : category.nameFr}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={publicLabelClass} htmlFor="product-family">{ar ? "النوع" : "Type"}</label>
              <select id="product-family" name="family" defaultValue={initial.family} className={publicInputClass}>
                <option value="matelas">{ar ? "مرتبة" : "Matelas"}</option>
                <option value="lit">{ar ? "سرير" : "Lit"}</option>
                <option value="accessoire">{ar ? "مستلزم" : "Accessoire"}</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={publicLabelClass} htmlFor="product-short-ar">{ar ? "وصف قصير بالعربية" : "Description courte (AR)"}</label>
              <input id="product-short-ar" name="shortAr" defaultValue={initial.shortAr} className={publicInputClass} />
            </div>
            <div className="sm:col-span-2">
              <label className={publicLabelClass} htmlFor="product-short-fr">{ar ? "وصف قصير بالفرنسية" : "Description courte (FR)"}</label>
              <input id="product-short-fr" name="shortFr" defaultValue={initial.shortFr} className={publicInputClass} />
            </div>
            <div>
              <label className={publicLabelClass} htmlFor="product-desc-ar">{ar ? "الوصف بالعربية" : "Description (AR)"}</label>
              <textarea id="product-desc-ar" name="descriptionAr" defaultValue={initial.descriptionAr} rows={4} className={`${publicInputClass} h-auto py-2`} />
            </div>
            <div>
              <label className={publicLabelClass} htmlFor="product-desc-fr">{ar ? "الوصف بالفرنسية" : "Description (FR)"}</label>
              <textarea id="product-desc-fr" name="descriptionFr" defaultValue={initial.descriptionFr} rows={4} className={`${publicInputClass} h-auto py-2`} />
            </div>
            <div>
              <label className={publicLabelClass} htmlFor="product-sort">{ar ? "الترتيب" : "Ordre"}</label>
              <input id="product-sort" name="sort" type="number" min={0} defaultValue={initial.sort} className={publicInputClass} />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={initial.active} className="size-4 accent-primary" /> {ar ? "نشط" : "Actif"}</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="featured" defaultChecked={initial.featured} className="size-4 accent-primary" /> {ar ? "مميز" : "Mis en avant"}</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="madeToOrder" defaultChecked={initial.madeToOrder} className="size-4 accent-primary" /> {ar ? "يُصنع حسب الطلب" : "Sur commande"}</label>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-foreground">{ar ? "المقاسات والأسعار" : "Tailles et prix"}</h2>
            <button
              type="button"
              onClick={() => setVariants((current) => [...current, { labelAr: "", labelFr: "", size: "", price: "", available: true }])}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              {ar ? "زيد" : "Ajouter"}
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {variants.map((variant, index) => (
              <div key={index} className="grid gap-2 rounded-xl border border-border bg-muted/30 p-2 sm:grid-cols-[1fr_1fr_1fr_1fr_auto]">
                <input value={variant.labelAr} onChange={(event) => update(index, { labelAr: event.target.value })} placeholder={ar ? "الاسم (AR)" : "Libellé (AR)"} className={publicInputClass} />
                <input value={variant.labelFr} onChange={(event) => update(index, { labelFr: event.target.value })} placeholder={ar ? "الاسم (FR)" : "Libellé (FR)"} className={publicInputClass} />
                <input value={variant.size} onChange={(event) => update(index, { size: event.target.value })} placeholder="160×190" className={publicInputClass} />
                <input value={variant.price} onChange={(event) => update(index, { price: event.target.value })} inputMode="numeric" placeholder={ar ? "السعر دج" : "Prix DA"} className={publicInputClass} />
                <button
                  type="button"
                  onClick={() => setVariants((current) => (current.length > 1 ? current.filter((_, i) => i !== index) : current))}
                  className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive-foreground"
                  aria-label={ar ? "حذف" : "Supprimer"}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{ar ? "السعر فارغ = «حسب المقاس»." : "Prix vide = « selon la taille »."}</p>
        </section>

        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={pending} className={publicPrimaryButtonClass}>
            {pending ? (ar ? "جاري الحفظ..." : "Enregistrement…") : ar ? "حفظ المنتج" : "Enregistrer le produit"}
          </button>
          <a href={`/${locale}/admin/catalog`} className={publicSecondaryButtonClass}>
            {ar ? "رجوع" : "Retour"}
          </a>
        </div>
      </form>

      {productId ? (
        <ProductImageUploader
          productId={productId}
          image={image}
          locale={locale}
          labels={{
            title: ar ? "صورة المنتج" : "Image du produit",
            hint: ar ? "أضف صورة واضحة. نضغطوها تلقائياً باش تخدم بسرعة." : "Ajoutez une photo claire. Elle est compressée automatiquement.",
            choose: ar ? "اختار صورة" : "Choisir une image",
            remove: ar ? "حذف الصورة" : "Supprimer",
            uploading: ar ? "جاري الرفع..." : "Envoi…",
            error: ar ? "ما قدرناش نقراو الصورة." : "Impossible de lire l’image.",
          }}
        />
      ) : null}
    </div>
  );
}

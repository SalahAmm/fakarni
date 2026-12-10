import type { Metadata } from "next";

import { PrintButton } from "@/components/admin/print-button";
import { requireAdmin } from "@/lib/auth/guard";
import { getCatalog, getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatDzd } from "@/lib/domain/money";
import { claimUrl, productUrl } from "@/lib/domain/urls";
import { getDictionary } from "@/lib/i18n";
import { qrSvg } from "@/lib/qr";

export const metadata: Metadata = { title: "Affiches", robots: { index: false } };

export default async function PostersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ type?: string; size?: string; lang?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  await requireAdmin(locale);
  const [settings, catalog] = await Promise.all([getPublicSettings(), getCatalog()]);
  if (!settings) return null;
  const { type = "shop", size = "A4", lang = locale } = await searchParams;
  const printLocale: Locale = lang === "fr" ? "fr" : "ar";
  const isProducts = type === "products";
  const width = size === "A5" ? "148mm" : "210mm";
  const height = size === "A5" ? "210mm" : "297mm";

  const shopQr = await qrSvg(claimUrl(printLocale, "poster"), 220);
  const productTags = isProducts
    ? await Promise.all(
        catalog.products.map(async (product) => {
          const price = product.variants
            .map((variant) => variant.priceDa)
            .filter((value): value is number => typeof value === "number");
          return {
            ...product,
            qr: await qrSvg(productUrl(printLocale, product.publicId), 140),
            minPrice: price.length > 0 ? Math.min(...price) : null,
          };
        }),
      )
    : [];

  return (
    <div className="space-y-4">
      <style>{`@media print { @page { size: ${width} ${height}; margin: 0; } body { background: #fff !important; } .no-print { display: none !important; } .print-sheet { box-shadow: none !important; border: 0 !important; margin: 0 !important; } }`}</style>
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {dict.admin.posters.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{dict.admin.posters.subtitle}</p>
        </div>
        <PrintButton label={dict.admin.posters.print} />
      </div>

      <div className="no-print flex flex-wrap gap-2">
        {[
          { key: "shop", label: dict.admin.posters.shop },
          { key: "products", label: dict.admin.posters.products },
        ].map((item) => (
          <a
            key={item.key}
            href={`/${locale}/admin/posters?type=${item.key}&size=${size}&lang=${printLocale}`}
            className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-semibold ${
              item.key === type ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"
            }`}
          >
            {item.label}
          </a>
        ))}
        {["A4", "A5"].map((item) => (
          <a
            key={item}
            href={`/${locale}/admin/posters?type=${type}&size=${item}&lang=${printLocale}`}
            className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-semibold ${
              item === size ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"
            }`}
          >
            {item}
          </a>
        ))}
        {[
          { key: "ar", label: "العربية" },
          { key: "fr", label: "Français" },
        ].map((item) => (
          <a
            key={item.key}
            href={`/${locale}/admin/posters?type=${type}&size=${size}&lang=${item.key}`}
            className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-semibold ${
              item.key === printLocale ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"
            }`}
          >
            {item.label}
          </a>
        ))}
      </div>

      {isProducts ? (
        <div className="print-sheet grid grid-cols-2 gap-3 rounded-2xl border border-border bg-white p-4 sm:grid-cols-3" style={{ width, minHeight: height }}>
          {productTags.map((product) => (
            <div key={product.id} className="flex flex-col items-center gap-1 rounded-xl border border-[#d8cbbb] bg-[#fffdf9] p-3 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a9502b]">{settings.shopName[printLocale]}</p>
              <p className="text-sm font-bold leading-tight text-[#1d1915]">{product.name[printLocale]}</p>
              <div className="my-1 size-24" dangerouslySetInnerHTML={{ __html: product.qr }} />
              <p className="text-[11px] font-semibold text-[#2f4036]">
                {product.minPrice ? `${printLocale === "ar" ? "من" : "dès"} ${formatDzd(product.minPrice, printLocale)}` : printLocale === "ar" ? "اسأل عن السعر" : "Prix sur demande"}
              </p>
              <p className="text-[9px] text-[#665c52]">{printLocale === "ar" ? "امسح للسعر والمقاسات" : "Scannez pour prix et tailles"}</p>
            </div>
          ))}
        </div>
      ) : (
        <div
          className="print-sheet flex flex-col justify-between rounded-2xl border border-border bg-[#faf6f0] p-8"
          style={{ width, minHeight: height }}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a9502b]">{settings.shopName[printLocale]}</p>
            <p className="text-[10px] text-[#665c52]">{settings.wilaya}</p>
          </div>
          <div className="my-6 space-y-4 text-center">
            <p className="text-sm font-semibold text-[#2f4036]">{printLocale === "ar" ? "هدية الزيارة" : "Cadeau de visite"}</p>
            <h1 className="text-4xl font-bold leading-tight text-[#1d1915]">{settings.offerTitle[printLocale]}</h1>
            <p className="mx-auto max-w-md text-base leading-7 text-[#4a4037]">{settings.offerSubtitle[printLocale]}</p>
            <ul className="mx-auto max-w-md space-y-2 text-start text-sm leading-6 text-[#4a4037]">
              {settings.offerBullets.map((bullet) => (
                <li key={bullet.ar + bullet.fr} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[#a9502b]" />
                  <span>{bullet[printLocale]}</span>
                </li>
              ))}
            </ul>
            <div className="mx-auto mt-4 flex flex-col items-center gap-2">
              <div className="size-40 rounded-2xl bg-white p-3" dangerouslySetInnerHTML={{ __html: shopQr }} />
              <p className="text-sm font-semibold text-[#2f4036]">{printLocale === "ar" ? "امسح. جرّب. احجز هديتك 48 ساعة." : "Scannez. Essayez. Réservez votre cadeau 48 h."}</p>
            </div>
          </div>
          <div className="border-t border-[#d8cbbb] pt-3 text-center text-xs text-[#665c52]">
            {settings.address[printLocale]} · {settings.phoneE164}
          </div>
        </div>
      )}
    </div>
  );
}

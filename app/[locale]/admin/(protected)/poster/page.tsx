import type { Metadata } from "next";
import Link from "next/link";

import { PrintButton } from "@/components/admin/print-button";
import { requireAdmin } from "@/lib/auth/guard";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { claimUrl } from "@/lib/domain/urls";
import { getOwnerCopy } from "@/lib/i18n/owner";
import { qrSvg } from "@/lib/qr";

export const metadata: Metadata = { title: "Affiche", robots: { index: false } };

export default async function PosterPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  await requireAdmin(locale);
  const settings = await getPublicSettings();
  if (!settings) return null;
  const qr = await qrSvg(claimUrl(locale, "poster"), 320, "#141b1a", "#ffffff");

  return (
    <div className="space-y-4">
      <style>{`@media print { @page { size: A4; margin: 0; } body { background: #fff !important; } .no-print { display: none !important; } .print-sheet { box-shadow: none !important; border: 0 !important; } }`}</style>
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{copy.settings.poster}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{copy.settings.posterHint}</p>
        </div>
        <PrintButton label={copy.common.print} />
      </div>

      <div className="print-sheet mx-auto flex aspect-[210/297] w-full max-w-[210mm] flex-col justify-between border border-border bg-white p-8 text-[#141b1a]">
        <div className="flex items-center justify-between border-b border-[#141b1a]/20 pb-3">
          <p className="text-sm font-bold">{settings.shopName[locale]}</p>
          <p className="text-[10px] text-[#4e5b58]">{settings.wilaya}</p>
        </div>
        <div className="space-y-5 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#b63a2b]">{copy.poster.title}</p>
          <h2 className="text-4xl font-bold leading-tight">{settings.offerTitle[locale]}</h2>
          <p className="mx-auto max-w-md text-base leading-7 text-[#4e5b58]">{settings.offerSubtitle[locale]}</p>
          <div className="mx-auto my-3 size-56 rounded-2xl border-2 border-[#141b1a] bg-white p-3" dangerouslySetInnerHTML={{ __html: qr }} />
          <p className="text-lg font-bold text-[#17324d]">{copy.poster.cta}</p>
          <p className="text-sm leading-6 text-[#4e5b58]">{copy.poster.body}</p>
        </div>
        <div className="border-t border-[#141b1a]/20 pt-3 text-center text-xs leading-6 text-[#4e5b58]">
          {settings.address[locale]} · {settings.phoneE164}
        </div>
      </div>
      <p className="no-print text-center text-sm">
        <Link href={`/${locale}/admin`} className="font-semibold text-primary hover:underline">
          {copy.common.back}
        </Link>
      </p>
    </div>
  );
}

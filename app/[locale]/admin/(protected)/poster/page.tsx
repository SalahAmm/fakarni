import type { Metadata } from "next";
import Link from "next/link";

import { PrintButton } from "@/components/admin/print-button";
import { requireAdmin } from "@/lib/auth/guard";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { claimUrl } from "@/lib/domain/urls";
import { getOwnerCopy } from "@/lib/i18n/owner";
import { qrSvg } from "@/lib/qr";

export const metadata: Metadata = { title: "Affiche", robots: { index: false } };

type PaperFormat = "a4" | "a5";

function parseFormat(raw: string | undefined): PaperFormat {
  return raw === "a5" ? "a5" : "a4";
}

/**
 * Printable QR poster.
 *
 * Geometry: the sheet is a real A4 (210 × 297 mm) or A5 (148 × 210 mm) page.
 * Every size inside the sheet is expressed in `cqw` (1% of the sheet width), so
 * on screen it is a scaled, exact preview and in print — when the stage is
 * set to the physical paper width — the same numbers resolve to millimetres:
 *   56 mm QR  = 26.667cqw on A4 / 37.838cqw on A5
 *   14 mm pad = 6.667cqw on A4
 * The QR SVG is forced to 100% × 100% of its 56 mm box (`[&_svg]:size-full`)
 * so it can never overflow or collide with the headline/footer.
 */
export default async function PosterPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ format?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  await requireAdmin(locale);
  const settings = await getPublicSettings();
  if (!settings) return null;

  const { format: rawFormat } = await searchParams;
  const format = parseFormat(rawFormat);
  const qr = await qrSvg(claimUrl(locale, "poster"), 480, "#141b1a", "#ffffff");

  const isA5 = format === "a5";
  const sheetWidth = isA5 ? "148mm" : "210mm";
  const sheetHeight = isA5 ? "210mm" : "297mm";

  const t =
    locale === "ar"
      ? {
          title: copy.settings.poster,
          hint: "معاينة البوستر قبل الطباعة. اختر A4 أو A5؛ الطباعة بلا شبكة.",
          format: "المقاس",
          a4: "A4",
          a5: "A5",
          preview: "معاينة",
          qrLabel: "رمز QR للتسجيل في الهدية",
          scan: "امسح",
        }
      : {
          title: copy.settings.poster,
          hint: "Aperçu avant impression. Choisissez A4 ou A5 ; impression sans réseau.",
          format: "Format",
          a4: "A4",
          a5: "A5",
          preview: "Aperçu",
          qrLabel: "QR code d’inscription au cadeau",
          scan: "Scannez",
        };

  return (
    <div className="poster-page space-y-4">
      <style>{`
        .poster-stage {
          container-type: inline-size;
          width: 100%;
          max-width: ${sheetWidth};
          margin-inline: auto;
        }
        .poster-sheet {
          width: 100%;
          aspect-ratio: ${isA5 ? "148 / 210" : "210 / 297"};
          display: grid;
          grid-template-rows: auto minmax(0, 1fr) auto;
          row-gap: 1.905cqw;
          padding: 34px 40px;
          padding: ${isA5 ? "8.108cqw" : "6.667cqw"} ${isA5 ? "8.108cqw" : "7.619cqw"};
          overflow: hidden;
          background: #ffffff;
          color: #141b1a;
          border: 1px solid rgba(20, 39, 48, 0.18);
          box-shadow: 0 12px 32px rgba(20, 39, 48, 0.14);
        }
        .poster-head {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 1.27cqw;
          padding-bottom: ${isA5 ? "1.691cqw" : "1.429cqw"};
          border-bottom: 0.4mm solid rgba(20, 27, 26, 0.25);
        }
        .poster-shop {
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 1.89cqw;
          font-weight: 700;
          line-height: 1.2;
        }
        .poster-wilaya {
          flex: none;
          font-size: 1.386cqw;
          line-height: 1.2;
          color: #4e5b58;
        }
        .poster-hero {
          display: flex;
          min-height: 0;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 1.905cqw;
          text-align: center;
          overflow: hidden;
        }
        .poster-eyebrow {
          margin: 0;
          font-size: 1.512cqw;
          font-weight: 700;
          letter-spacing: 0.08em;
          line-height: 1.3;
          color: #a3202a;
        }
        .poster-title {
          display: -webkit-box;
          max-width: 100%;
          margin: 0;
          overflow: hidden;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 2;
          font-size: 4.787cqw;
          font-weight: 700;
          line-height: 1.18;
          text-wrap: balance;
        }
        .poster-subtitle {
          display: -webkit-box;
          max-width: 92%;
          margin: 0;
          overflow: hidden;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 2;
          font-size: 2.016cqw;
          line-height: 1.55;
          color: #4e5b58;
        }
        .poster-qr {
          display: flex;
          width: 212px;
          height: 212px;
          width: ${isA5 ? "40.541cqw" : "28.571cqw"};
          height: ${isA5 ? "40.541cqw" : "28.571cqw"};
          flex: none;
          align-items: center;
          justify-content: center;
          padding: 12px;
          padding: ${isA5 ? "2.027cqw" : "1.905cqw"};
          overflow: hidden;
          background: #ffffff;
          border: 0.5mm solid #141b1a;
        }
        .poster-qr svg {
          display: block;
          width: 100%;
          height: 100%;
        }
        .poster-url {
          margin: -0.6cqw 0 0;
          font-size: 1.26cqw;
          line-height: 1.3;
          color: #4e5b58;
          direction: ltr;
          unicode-bidi: isolate;
        }
        .poster-fr {
          margin: 0;
          font-size: 1.512cqw;
          line-height: 1.4;
          color: #4e5b58;
        }
        .poster-steps {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 0.5em 1.4em;
          margin: 0;
          padding: 0;
          list-style: none;
          font-size: 1.26cqw;
          line-height: 1.45;
          color: #141b1a;
        }
        .poster-steps li::before {
          content: "•";
          color: #b08a5a;
          margin-inline-end: 0.35em;
        }
        .poster-cta {
          margin: 0;
          font-size: 2.268cqw;
          font-weight: 700;
          line-height: 1.3;
        }
        .poster-body {
          display: -webkit-box;
          max-width: 88%;
          margin: 0;
          overflow: hidden;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 2;
          font-size: 1.764cqw;
          line-height: 1.55;
          color: #4e5b58;
        }
        .poster-foot {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: center;
          gap: 0.4em 1.4em;
          padding-top: ${isA5 ? "1.691cqw" : "1.429cqw"};
          border-top: 0.4mm solid rgba(20, 27, 26, 0.25);
          text-align: center;
          font-size: 1.512cqw;
          line-height: 1.45;
          color: #4e5b58;
        }
        .poster-foot .poster-phone {
          direction: ltr;
          unicode-bidi: isolate;
          font-weight: 600;
          color: #141b1a;
        }
        @media print {
          @page { size: ${isA5 ? "A5" : "A4"} portrait; margin: 0; }
          html, body {
            background: #ffffff !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: hidden !important;
          }
          .no-print, header, nav { display: none !important; }
          /* The preview-only rhythm (space-y-4, toolbar margins) must not push
             the sheet past the 297 mm page and onto a blank second page. */
          .poster-page,
          .poster-page > * {
            margin: 0 !important;
            padding: 0 !important;
          }
          .poster-stage {
            width: ${sheetWidth} !important;
            max-width: none !important;
            margin: 0 !important;
          }
          .poster-sheet {
            width: ${sheetWidth} !important;
            height: ${sheetHeight} !important;
            aspect-ratio: auto !important;
            border: 0 !important;
            box-shadow: none !important;
            break-inside: avoid;
            page-break-inside: avoid;
            break-after: avoid;
            page-break-after: avoid;
          }
          .poster-sheet,
          .poster-sheet * {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      <div className="no-print flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold leading-8 text-foreground">{t.title}</h1>
          <p className="mt-1 max-w-sm text-[12px] leading-5 text-muted-foreground">{t.hint}</p>
        </div>
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label={t.format}
            className="inline-flex h-11 items-center rounded-full border border-border bg-card p-1"
          >
            {(["a4", "a5"] as const).map((paper) => (
              <Link
                key={paper}
                href={`/${locale}/admin/poster?format=${paper}`}
                aria-current={format === paper ? "true" : undefined}
                className={`pressable inline-flex h-9 items-center rounded-full px-4 text-[12px] font-semibold ${
                  format === paper
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground/75"
                }`}
              >
                {paper === "a4" ? t.a4 : t.a5}
              </Link>
            ))}
          </div>
          <PrintButton label={copy.common.print} />
        </div>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-border bg-card px-4 py-3">
        <p className="text-[12px] font-semibold text-foreground">
          {t.preview} · {isA5 ? t.a5 : t.a4} · {`${sheetWidth} × ${sheetHeight}`}
        </p>
        <p className="text-[11px] text-muted-foreground">
          <bdi>{settings.shopName[locale]}</bdi> · {settings.wilaya}
        </p>
      </div>

      <div className="print:block">
        <div className="poster-stage">
          <div className="poster-sheet">
            <div className="poster-head">
              <p className="poster-shop">{settings.shopName[locale]}</p>
              <p className="poster-wilaya">{settings.wilaya}</p>
            </div>

            <div className="poster-hero">
              <p className="poster-eyebrow">{copy.poster.title}</p>
              <h2 className="poster-title">{settings.offerTitle[locale]}</h2>
              <p className="poster-subtitle">{settings.offerSubtitle[locale]}</p>
              <div
                className="poster-qr [&_svg]:block [&_svg]:size-full"
                role="img"
                aria-label={t.qrLabel}
                dangerouslySetInnerHTML={{ __html: qr }}
              />
              <p className="poster-url">
                {new URL(claimUrl(locale, "poster")).host}
                {new URL(claimUrl(locale, "poster")).pathname}
              </p>
              <p className="poster-cta">{copy.poster.cta}</p>
              <p className="poster-fr">
                {settings.offerTitle[locale === "ar" ? "fr" : "ar"]}
              </p>
              <ul className="poster-steps">
                <li>{locale === "ar" ? "امسح QR" : "Scannez le QR"}</li>
                <li>{locale === "ar" ? "سجّل اسمك ورقمك" : "Nom + téléphone"}</li>
                <li>{locale === "ar" ? "خذ هديتك 48 ساعة" : "Cadeau 48 h"}</li>
              </ul>
              <p className="poster-body">{copy.poster.body}</p>
            </div>

            <div className="poster-foot">
              <span>{settings.address[locale]}</span>
              <span className="poster-phone">
                {formatAlgerianPhoneLocal(settings.phoneE164)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <p className="no-print text-center text-[12px]">
        <Link href={`/${locale}/admin`} className="inline-flex h-11 items-center font-semibold text-tape hover:underline">
          {copy.common.back}
        </Link>
      </p>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";

import { PrintButton } from "@/components/owner/print-button";
import { requireStaffPage } from "@/lib/auth/guard";
import { getPublicSettings } from "@/lib/db/queries/public";
import { getShopLocale } from "@/lib/shop/locale";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { storePath } from "@/lib/domain/urls";
import { getAppUrl } from "@/lib/env";
import { getCopy } from "@/lib/i18n/v2";
import { qrSvg } from "@/lib/qr";

export const metadata: Metadata = { title: "Affiche", robots: { index: false } };

type PaperFormat = "a4" | "a5";

function parseFormat(raw: string | undefined): PaperFormat {
  return raw === "a5" ? "a5" : "a4";
}

/**
 * The origin printed on the poster.
 *
 * The QR is the physical entry point of the loop, so it must encode the domain
 * the poster is printed from — not a build-time env value that can resolve to a
 * preview host or `localhost` (DESIGN-QA P1-2). The request headers carry the
 * serving host; the env value stays the last-resort fallback (cron, tests).
 * The host is validated as a bare authority before use: a request header must
 * never be able to inject a path, userinfo or a second URL into the QR.
 */
const HOST_RE = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d{1,5})?$/i;
const LOOPBACK_RE = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?$/i;

function requestOrigin(requestHeaders: Headers): string {
  const host =
    (requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "")
      .split(",")[0]
      ?.trim() ?? "";
  const protoHeader = (requestHeaders.get("x-forwarded-proto") ?? "")
    .split(",")[0]
    ?.trim()
    .toLowerCase();
  const proto =
    protoHeader === "http" || protoHeader === "https"
      ? protoHeader
      : LOOPBACK_RE.test(host)
        ? "http"
        : "https";
  if (host.length <= 255 && HOST_RE.test(host) && !host.includes("/") && !host.includes("@")) {
    return `${proto}://${host}`;
  }
  return getAppUrl();
}

/** A URL the owner can actually stick on a wall: https, not a preview host. */
function isOfficialOrigin(origin: string): boolean {
  try {
    const { hostname, protocol, port } = new URL(origin);
    return (
      protocol === "https:" &&
      port === "" &&
      !LOOPBACK_RE.test(hostname) &&
      !hostname.endsWith(".vercel.app")
    );
  } catch {
    return false;
  }
}

/**
 * Printable QR poster.
 *
 * Geometry: the sheet is a real A4 (210 × 297 mm) or A5 (148 × 210 mm) page.
 * Every size inside the sheet is expressed in `cqw` (1% of the sheet width), so
 * on screen it is a scaled, exact preview and in print — when the stage is set
 * to the physical paper width — the same numbers resolve to millimetres:
 *   56 mm QR  = 26.667cqw on A4 / 37.838cqw on A5
 *   14 mm pad = 6.667cqw on A4
 * The QR SVG is forced to 100% × 100% of its box (`[&_svg]:size-full`) so it can
 * never overflow or collide with the headline/footer. QrCard/`qrSvg` encode at
 * error correction Q with a 4-module margin, which the poster relies on.
 */
export default async function PosterPage({
  searchParams,
}: {
  searchParams: Promise<{ format?: string }>;
}) {
  const locale = await getShopLocale();
  const copy = getCopy(locale);
  await requireStaffPage("manager");
  const settings = await getPublicSettings();
  if (!settings) return null;

  const { format: rawFormat } = await searchParams;
  const format = parseFormat(rawFormat);
  const origin = requestOrigin(await headers());
  const target = `${origin}${storePath(locale, "claim")}?src=poster`;
  const printed = new URL(target);
  const officialOrigin = isOfficialOrigin(origin);
  const qr = await qrSvg(target, 480, "#000000", "#ffffff");

  const isA5 = format === "a5";
  const sheetWidth = isA5 ? "148mm" : "210mm";
  const sheetHeight = isA5 ? "210mm" : "297mm";

  return (
    <div className="poster-page space-y-3">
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
          padding: ${isA5 ? "8.108cqw" : "6.667cqw"} ${isA5 ? "8.108cqw" : "7.619cqw"};
          overflow: hidden;
          background: #ffffff;
          color: #111418;
          border: 1px solid rgba(17, 20, 24, 0.18);
          box-shadow: 0 12px 32px rgba(17, 20, 24, 0.14);
        }
        .poster-head {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 1.27cqw;
          padding-bottom: ${isA5 ? "1.691cqw" : "1.429cqw"};
          border-bottom: 0.4mm solid rgba(17, 20, 24, 0.3);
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
          width: ${isA5 ? "40.541cqw" : "28.571cqw"};
          height: ${isA5 ? "40.541cqw" : "28.571cqw"};
          flex: none;
          align-items: center;
          justify-content: center;
          padding: ${isA5 ? "2.027cqw" : "1.905cqw"};
          overflow: hidden;
          background: #ffffff;
          border: 0.5mm solid #111418;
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
        .poster-terms {
          margin: 0;
          font-size: 1.26cqw;
          line-height: 1.4;
          color: #4e5b58;
        }
        .poster-foot {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: center;
          gap: 0.4em 1.4em;
          padding-top: ${isA5 ? "1.691cqw" : "1.429cqw"};
          border-top: 0.4mm solid rgba(17, 20, 24, 0.3);
          text-align: center;
          font-size: 1.512cqw;
          line-height: 1.45;
          color: #4e5b58;
        }
        .poster-phone {
          direction: ltr;
          unicode-bidi: isolate;
          font-weight: 600;
          color: #111418;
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
          /* The preview-only rhythm (space-y, toolbar margins) must not push the
             sheet past the page and onto a blank second page. */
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
          <h1 className="text-title-1 font-semibold text-foreground">
            {copy.settings.sections.poster}
          </h1>
          <p className="mt-1 max-w-sm text-footnote text-muted-foreground">
            {copy.poster.printHint} {copy.poster.testHint}
          </p>
          {/* Checkable before printing (DESIGN-QA P1-2): the exact URL the QR
              encodes, resolved from the request host, with a warning when the
              poster is being printed from a preview/localhost origin. */}
          <p className="mt-1 max-w-sm text-footnote text-muted-foreground">
            {copy.poster.urlLabel}{" "}
            <bdi dir="ltr" className="num text-foreground break-all">
              {target}
            </bdi>
          </p>
          {officialOrigin ? null : (
            <p role="status" className="mt-1 max-w-sm text-footnote font-medium text-warning">
              {copy.poster.urlWarn}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label={copy.settings.poster.format}
            className="inline-flex h-11 items-center rounded-[12px] bg-card p-0.5"
          >
            {(["a4", "a5"] as const).map((paper) => (
              <Link
                key={paper}
                href={`/shop/poster?format=${paper}`}
                aria-current={format === paper ? "true" : undefined}
                className={`inline-flex h-10 items-center rounded-[10px] px-3 text-footnote font-semibold uppercase ${
                  format === paper
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground/70 active:bg-overlay-press"
                }`}
              >
                {paper}
              </Link>
            ))}
          </div>
          <PrintButton label={copy.settings.poster.print} />
        </div>
      </div>

      <div className="print:block">
        <div className="poster-stage">
          <div className="poster-sheet">
            <div className="poster-head">
              <p className="poster-shop">{settings.shopName[locale]}</p>
              <p className="poster-wilaya">{settings.wilaya}</p>
            </div>

            <div className="poster-hero">
              <h2 className="poster-title">{copy.poster.h1}</h2>
              <p className="poster-subtitle">{copy.poster.sub}</p>
              <div
                className="poster-qr [&_svg]:block [&_svg]:size-full"
                role="img"
                aria-label={copy.poster.scan}
                dangerouslySetInnerHTML={{ __html: qr }}
              />
              <p className="poster-url">
                {printed.host}
                {printed.pathname}
              </p>
              <p className="poster-cta">{copy.poster.scan}</p>
              <p className="poster-body">{copy.poster.gift}</p>
              <p className="poster-terms">{copy.poster.terms}</p>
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

      <p className="no-print text-center text-footnote">
        <Link
          href={`/shop`}
          className="inline-flex h-11 items-center font-semibold text-brand active:bg-overlay-press"
        >
          {copy.common.back}
        </Link>
      </p>
    </div>
  );
}

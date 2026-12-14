import type { MetadataRoute } from "next";

import { dirFor, isLocale, type Locale } from "@/lib/domain/locales";

/**
 * Owner-app manifest (v4): the brother installs THIS from the admin link —
 * home-screen icon, name «المحل», start at the console. The customer
 * manifest (root layout) still owns claim/pass installs; browsers pick the
 * manifest linked by the current page, and admin pages link this one.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string }> },
): Promise<Response> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : "ar";
  const base = `/${locale}/admin`;

  const manifest: MetadataRoute.Manifest = {
    name: "المحل — ماي لايف",
    short_name: "المحل",
    description:
      locale === "ar"
        ? "لوحة المحل: اليوم، الزوار، المسح والمتابعة."
        : "Console du magasin : aujourd’hui, visiteurs, scanner et suivi.",
    id: base,
    start_url: base,
    scope: base,
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#F2F2F7",
    theme_color: "#1428A1",
    dir: dirFor(locale),
    lang: locale,
    categories: ["business", "productivity"],
    prefer_related_applications: false,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: locale === "ar" ? "اليوم" : "Aujourd’hui",
        short_name: locale === "ar" ? "اليوم" : "Aujourd’hui",
        url: base,
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: locale === "ar" ? "المسح" : "Scanner",
        short_name: locale === "ar" ? "مسح" : "Scan",
        url: `${base}/scan`,
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };

  return Response.json(manifest, {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}

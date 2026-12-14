import type { MetadataRoute } from "next";

/**
 * Two installed products, two manifests — ADR 0008.
 *
 * The customer installs `MyLife VIP` (id/scope `/`, start `/start`: pass or
 * claim, no admin shortcuts). The shop installs `المحل — ماي لايف` (id/start/
 * scope `/shop`, ink/brass icons, no customer shortcuts). They are served by
 * route handlers so each root can link its own file in `<head>`.
 */
export const CUSTOMER_MANIFEST: MetadataRoute.Manifest = {
  name: "MyLife VIP — فكرني",
  short_name: "MyLife VIP",
  description:
    "بطاقة الزيارة، هدية محجوزة 48 ساعة، وتذكير قبل ما تنتهي. Carte de visite, cadeau réservé 48 h et rappel.",
  id: "/",
  start_url: "/start",
  scope: "/",
  display: "standalone",
  display_override: ["standalone", "minimal-ui"],
  orientation: "portrait",
  background_color: "#F3F3F1",
  theme_color: "#1428A1",
  dir: "rtl",
  lang: "ar",
  categories: ["shopping", "lifestyle"],
  prefer_related_applications: false,
  screenshots: [
    {
      src: "/screenshots/install-claim-390.png",
      sizes: "390x844",
      type: "image/png",
      form_factor: "narrow",
      label: "بطاقة الزيارة — MyLife VIP",
    },
    {
      src: "/screenshots/install-card-390.png",
      sizes: "390x844",
      type: "image/png",
      form_factor: "narrow",
      label: "بطاقة VIP والهدية",
    },
  ],
  icons: [
    {
      src: "/icons/icon-192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/icons/icon-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/icons/maskable-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],
  // No owner shortcuts: the customer install must never open the console.
};

export const SHOP_MANIFEST: MetadataRoute.Manifest = {
  name: "المحل — ماي لايف",
  short_name: "المحل",
  description:
    "لوحة المحل: اليوم، الزوار، المسح، المتابعة، والإعدادات. Console du magasin — MyLife.",
  id: "/shop",
  start_url: "/shop",
  scope: "/shop",
  display: "standalone",
  display_override: ["standalone", "minimal-ui"],
  orientation: "portrait",
  background_color: "#F3F3F1",
  theme_color: "#1428A1",
  dir: "rtl",
  lang: "ar",
  categories: ["business", "productivity"],
  prefer_related_applications: false,
  icons: [
    {
      src: "/shop/icons/icon-192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/shop/icons/icon-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/shop/icons/maskable-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],
  shortcuts: [
    {
      name: "اليوم",
      short_name: "اليوم",
      description: "افتح شاشة اليوم",
      url: "/shop",
      icons: [{ src: "/shop/icons/icon-192.png", sizes: "192x192" }],
    },
    {
      name: "المسح",
      short_name: "مسح",
      description: "امسح بطاقة زائر",
      url: "/shop/scan",
      icons: [{ src: "/shop/icons/icon-192.png", sizes: "192x192" }],
    },
  ],
};

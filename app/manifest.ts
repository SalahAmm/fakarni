import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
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
    shortcuts: [
      {
        name: "اليوم",
        short_name: "اليوم",
        description: "افتح شاشة اليوم",
        url: "/ar/admin",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "المسح",
        short_name: "مسح",
        description: "امسح بطاقة زائر",
        url: "/ar/admin/scan",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}

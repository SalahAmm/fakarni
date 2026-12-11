import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MyLife VIP — فكرني",
    short_name: "MyLife VIP",
    description:
      "بطاقة الزيارة، هدية 48 ساعة، وتذكير قبل الانتهاء. Carte VIP, cadeau 48 h et rappel.",
    id: "/ar",
    start_url: "/ar/claim",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#e8e6df",
    theme_color: "#0f1b2a",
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
        name: "لوحة المتجر",
        short_name: "المتجر",
        description: "افتح لوحة المتابعة",
        url: "/ar/admin",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "الماسح",
        short_name: "مسح",
        description: "امسح بطاقة زائر",
        url: "/ar/admin/scan",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}

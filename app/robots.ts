import type { MetadataRoute } from "next";

import { getAppUrl } from "@/lib/env";
import { locales } from "@/lib/domain/locales";

export default function robots(): MetadataRoute.Robots {
  const customerPaths = locales.flatMap((locale) => [
    `/${locale}/card`,
    `/${locale}/recover`,
    `/${locale}/claim`,
  ]);
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          // The shop app is private and has its own scope (ADR 0008).
          "/shop",
          "/shop/",
          "/shop.webmanifest",
          ...customerPaths,
          "/start",
          "/api/",
        ],
      },
    ],
    sitemap: `${getAppUrl()}/sitemap.xml`,
    host: getAppUrl(),
  };
}

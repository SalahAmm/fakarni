import type { MetadataRoute } from "next";

import { getAppUrl } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/ar/admin",
          "/fr/admin",
          "/ar/setup",
          "/fr/setup",
          "/ar/card",
          "/fr/card",
          "/ar/claim",
          "/fr/claim",
          "/api/",
        ],
      },
    ],
    sitemap: `${getAppUrl()}/sitemap.xml`,
    host: getAppUrl(),
  };
}

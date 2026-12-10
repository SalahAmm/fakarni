import type { MetadataRoute } from "next";

import { getAppUrl } from "@/lib/env";
import { locales } from "@/lib/domain/locales";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getAppUrl();
  const entries: MetadataRoute.Sitemap = [];
  for (const locale of locales) {
    entries.push(
      { url: `${base}/${locale}`, changeFrequency: "weekly", priority: 1 },
      {
        url: `${base}/${locale}/catalog`,
        changeFrequency: "weekly",
        priority: 0.8,
      },
      {
        url: `${base}/${locale}/privacy`,
        changeFrequency: "yearly",
        priority: 0.3,
      },
    );
  }
  return entries;
}

import type { MetadataRoute } from "next";

import { getAppUrl } from "@/lib/env";
import { locales } from "@/lib/domain/locales";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getAppUrl();
  return locales.map((locale) => ({
    url: `${base}/${locale}/privacy`,
    changeFrequency: "yearly",
    priority: 0.3,
  }));
}

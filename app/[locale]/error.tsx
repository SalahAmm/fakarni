"use client";

import { useParams } from "next/navigation";

import { ErrorSurface } from "@/components/system/error-surface";
import { getCopy } from "@/lib/i18n/v2";

export default function LocaleError() {
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale === "fr" ? "fr" : "ar";
  const copy = getCopy(locale);

  return (
    <ErrorSurface
      title={copy.error.generic}
      retryLabel={copy.common.retry}
      primaryHref={`/${locale}/claim`}
      primaryLabel={copy.error.home}
      secondaryHref={`/${locale}/admin`}
      secondaryLabel={copy.privacy.ownerLink}
    />
  );
}

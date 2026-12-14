"use client";

import { ErrorSurface } from "@/components/system/error-surface";
import { getCopy } from "@/lib/i18n/v2";

export default function RootError() {
  const copy = getCopy("ar");
  return (
    <ErrorSurface
      title={copy.error.generic}
      retryLabel={copy.common.retry}
      primaryHref="/ar/claim"
      primaryLabel={copy.error.home}
    />
  );
}

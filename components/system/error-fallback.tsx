"use client";

import { ErrorSurface } from "@/components/system/error-surface";
import type { Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

/**
 * The heavy half of the customer error/not-found boundaries.
 *
 * `error.tsx` and `not-found.tsx` are client files: Next ships them with every
 * route in their segment, and loads the Client Components they import on those
 * pages (see `not-found.js` in the Next docs). A static `getCopy` import there
 * put the whole AR/FR copy deck (~29 KiB gzip) plus the error surface in the
 * first load of `/ar/claim`, even though neither boundary renders on a healthy
 * page. The boundary files now load this module through `next/dynamic`, so the
 * deck is only fetched when an error or 404 actually renders. Markup, copy and
 * links are unchanged — this module is the same `ErrorSurface` call the
 * boundaries made before.
 */
export type ErrorFallbackVariant = "customer-error" | "store-error" | "not-found";

export function ErrorFallback({
  locale,
  variant,
}: {
  locale: Locale;
  variant: ErrorFallbackVariant;
}) {
  const copy = getCopy(locale);

  if (variant === "not-found") {
    return (
      <ErrorSurface
        title={copy.error.notFound}
        primaryHref={`/${locale}/claim`}
        primaryLabel={copy.error.home}
        secondaryHref={`/${locale}/recover`}
        secondaryLabel={copy.recover.title}
      />
    );
  }

  if (variant === "store-error") {
    return (
      <ErrorSurface
        title={copy.error.generic}
        body={copy.error.offline}
        retryLabel={copy.common.retry}
        primaryHref={`/${locale}/claim`}
        primaryLabel={copy.error.home}
        secondaryHref={`/${locale}/recover`}
        secondaryLabel={copy.recover.title}
      />
    );
  }

  return (
    <ErrorSurface
      title={copy.error.generic}
      retryLabel={copy.common.retry}
      primaryHref={`/${locale}/claim`}
      primaryLabel={copy.error.home}
      secondaryHref={`/${locale}/recover`}
      secondaryLabel={copy.recover.title}
    />
  );
}

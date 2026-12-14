"use client";

import dynamic from "next/dynamic";
import { useParams } from "next/navigation";

import type { ErrorFallbackVariant } from "@/components/system/error-fallback";

/**
 * Tiny lazy loader for the customer `error.tsx` / `not-found.tsx` boundaries.
 *
 * Those files are Client Components that Next ships with every route in their
 * segment, so anything they import statically ends up in the first load of
 * `/ar/claim` (measured: the whole AR/FR copy deck, ~29 KiB gzip). This wrapper
 * keeps the eager payload to the `next/dynamic` loader + `useParams`, and the
 * actual `ErrorSurface` + copy deck chunk is fetched only if the boundary
 * actually renders. The rendered UI is byte-for-byte the same as before.
 */
const ErrorFallback = dynamic(() =>
  import("@/components/system/error-fallback").then((mod) => mod.ErrorFallback),
);

export function CustomerErrorFallback({ variant }: { variant: ErrorFallbackVariant }) {
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale === "fr" ? "fr" : "ar";
  return <ErrorFallback locale={locale} variant={variant} />;
}

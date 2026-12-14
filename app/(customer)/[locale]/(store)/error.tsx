"use client";

import { CustomerErrorFallback } from "@/components/system/error-boundary-fallback";

/**
 * Error boundary for the customer store segment (`(store)`).
 *
 * Same lazy contract as the locale boundary: the heavy `ErrorSurface` + copy
 * deck chunk stays out of the first load of claim/recover/privacy and is only
 * fetched if this boundary renders.
 */
export default function StoreError() {
  return <CustomerErrorFallback variant="store-error" />;
}

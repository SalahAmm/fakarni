"use client";

import { CustomerErrorFallback } from "@/components/system/error-boundary-fallback";

/**
 * Not-found boundary for the customer app (`MyLife VIP`).
 *
 * A `not-found.js` file is shipped with every route in its segment and Next
 * loads the Client Components it imports on those pages, so this file stays a
 * thin loader: the copy deck + error surface are only fetched when a 404
 * actually renders.
 */
export default function LocaleNotFound() {
  return <CustomerErrorFallback variant="not-found" />;
}

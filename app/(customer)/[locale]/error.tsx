"use client";

import { CustomerErrorFallback } from "@/components/system/error-boundary-fallback";

/**
 * Error boundary for the customer app (`MyLife VIP`).
 *
 * The boundary itself is a Client Component (Next requirement) and is shipped
 * with every customer route, so it only mounts the lazy `CustomerErrorFallback`;
 * the copy deck and error surface load when an error actually renders.
 */
export default function LocaleError() {
  return <CustomerErrorFallback variant="customer-error" />;
}

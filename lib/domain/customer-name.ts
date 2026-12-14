import type { Locale } from "@/lib/domain/locales";

/**
 * Display label for the optional customer name (v3 phone-first claim).
 * A missing/blank name renders «زائر» / «Visiteur» — never "null", never empty.
 */
export function displayCustomerName(
  name: string | null | undefined,
  locale: Locale,
): string {
  const trimmed = (name ?? "").trim();
  if (trimmed) return trimmed;
  return locale === "ar" ? "زائر" : "Visiteur";
}

/** Claim input normalization: <2 chars after trim stores null, never errors. */
export function normalizeClaimName(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if ([...trimmed].length < 2) return null;
  return [...trimmed].slice(0, 80).join("");
}

import type { Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

/**
 * Display label for the customer's optional name (D1 §4/§9).
 *
 * `customers.name` is nullable since v2.1: the claim only requires a phone. A
 * missing, empty or whitespace-only name renders `common.unnamedVisitor`
 * («زائر» / «Client»), never the string "null" and never an empty heading.
 * The name itself is stored trimmed; callers must not re-format it.
 */
export function displayCustomerName(
  name: string | null | undefined,
  locale: Locale,
): string {
  const trimmed = (name ?? "").trim();
  return trimmed ? trimmed : getCopy(locale).common.unnamedVisitor;
}

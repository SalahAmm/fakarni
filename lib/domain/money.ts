import type { Locale } from "@/lib/domain/locales";

function groupDigits(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? "-" : "";
  const digits = String(Math.abs(rounded));
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function formatNumber(value: number): string {
  return groupDigits(value);
}

export function formatDzd(value: number, locale: Locale): string {
  const number = groupDigits(value);
  return locale === "ar" ? `${number}\u00a0دج` : `${number}\u00a0DA`;
}

export function formatPoints(value: number, locale: Locale): string {
  const number = groupDigits(value);
  return locale === "ar" ? `${number} نقطة` : `${number} pts`;
}

/**
 * Parses Algerian owner input such as "42.000", "42 000", "42,000" or Arabic
 * digits into an integer number of dinars. Returns null for empty or invalid
 * values. DA has no subunit in this app.
 */
export function parseAmountDa(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const raw = typeof input === "number" ? String(input) : input;
  const digits = raw
    .replace(/[٠-٩]/g, (char) => String("٠١٢٣٤٥٦٧٨٩".indexOf(char)))
    .replace(/[۰-۹]/g, (char) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(char)))
    .replace(/[^\d]/g, "");
  if (!digits) return null;
  const value = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(value) || value <= 0 || value > 100_000_000) {
    return null;
  }
  return value;
}

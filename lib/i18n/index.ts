import { ar, type Dictionary } from "@/lib/i18n/ar";
import { fr } from "@/lib/i18n/fr";
import type { Locale } from "@/lib/domain/locales";

const dictionaries: Record<Locale, Dictionary> = { ar, fr };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

export type ErrorCode = keyof Dictionary["errors"];

export function errorText(locale: Locale, code: string | null | undefined): string {
  if (!code) return "";
  const errors = getDictionary(locale).errors as Record<string, string>;
  return errors[code] ?? code;
}

export { ar, fr };
export type { Dictionary };

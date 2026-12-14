import { localDateKey, addDays } from "@/lib/domain/time";
import type { Locale } from "@/lib/domain/locales";
import { formatExpiry, formatRemainingHours, getCopy } from "@/lib/i18n/v2";

/**
 * Server-side label helpers for the customer surfaces.
 *
 * Everything here composes approved `lib/i18n/v2` strings with the approved
 * `formatExpiry` / `formatRemainingHours` helpers. This module is imported by
 * Server Components only: importing `getCopy` from a client island would ship
 * the whole dictionary to the browser.
 */

/**
 * Absolute expiry line («حتى اليوم 14:30» / «Jusqu'à 14 h 30 aujourd'hui»).
 *
 * `formatExpiry` already returns the day and the time together; the three
 * `pass.expiry*` keys split them because French changes the word order for
 * today/tomorrow. The split is on the first space of the approved output, so
 * the clock format always stays the one from `formatExpiry`.
 */
export function passExpiryLabel(
  locale: Locale,
  expiresAt: Date | string,
  now: Date = new Date(),
): string {
  const copy = getCopy(locale).pass;
  const formatted = formatExpiry(locale, expiresAt, now);
  const separator = formatted.indexOf(" ");
  const day = separator === -1 ? formatted : formatted.slice(0, separator);
  const time = separator === -1 ? "" : formatted.slice(separator + 1);

  const dateKey = localDateKey(expiresAt);
  const key =
    dateKey === localDateKey(now)
      ? copy.expiryToday
      : dateKey === localDateKey(addDays(now, 1))
        ? copy.expiryTomorrow
        : copy.expiryAbsolute;

  return key.replace("{day}", day).replace("{time}", time);
}

/**
 * Countdown line for an active pass: «باقي 6 ساعات», «باقي ساعة»,
 * «باقي أقل من ساعة» / « Encore 6 h », « Moins d'une heure ».
 */
export function passRemainingLabel(
  locale: Locale,
  expiresAt: Date | string,
  now: Date = new Date(),
): string {
  const remainingMs = new Date(expiresAt).getTime() - now.getTime();
  if (remainingMs <= 0) return getCopy(locale).pass.expired;
  if (remainingMs < 60 * 60 * 1000) return getCopy(locale).pass.remainingLessThanHour;
  return formatRemainingHours(locale, remainingMs / (60 * 60 * 1000));
}

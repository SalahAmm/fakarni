import type { Locale } from "@/lib/domain/locales";
import { addDays, asDate, localDateKey, localParts } from "@/lib/domain/time";

/**
 * Pluralized hour phrase for the `{hours}` placeholder.
 *
 * The deck (`docs/COPY.md` §7.2) defines the Arabic forms `ساعة` (1), `ساعتين`
 * (2), `{n} ساعات` (3–10) and `{n} ساعة` (11+); French keeps `{n} h`. The phrase
 * is meant to sit inside a sentence that already names the remaining time, so
 * the leading «باقي» / « Encore » stays in the surrounding copy:
 *
 * - `push.expiry.title` → «باقي {hours} على هديتك»
 * - `sheet.giftRemaining` → «باقي {hours}»
 * - `today.reason.expiring` → «هدية تنتهي بعد {hours}»
 * - the WhatsApp bodies → «وباقي {hours}»
 *
 * For the pass countdown label (which includes «باقي» / « Encore »), use
 * {@link formatRemainingHours}. Hours are rounded up, because a partially
 * elapsed hour means the customer still has that hour.
 *
 * Deck quirk: the French `pass.remaining` («Encore {hours} h») and
 * `push.expiry.title` («Votre cadeau expire dans {hours} h») already contain
 * the unit, so inserting this phrase there would print «h» twice. Use
 * {@link formatRemainingHours} for the pass label, and render the French push
 * title with the bare hour count. Reported to the lead; the deck stays canonical.
 */
export function formatHours(locale: Locale, hours: number): string {
  const count = wholeHours(hours);

  if (locale === "ar") {
    if (count === 1) return "ساعة";
    if (count === 2) return "ساعتين";
    if (count >= 3 && count <= 10) return `${count} ساعات`;
    return `${count} ساعة`;
  }

  return `${count} h`;
}

/**
 * Full remaining-hours label for `pass.remaining`: «باقي ساعة», «باقي ساعتين»,
 * «باقي 3 ساعات», «باقي 11 ساعة» / « Encore 1 h », « Encore 11 h ».
 *
 * The deck's `pass.remaining` template («باقي {hours} ساعة») only matches the
 * 11+ form; this helper covers the 1, 2 and 3–10 boundaries as well.
 */
export function formatRemainingHours(locale: Locale, hours: number): string {
  const phrase = formatHours(locale, hours);
  return locale === "ar" ? `باقي ${phrase}` : `Encore ${phrase}`;
}

/**
 * Counted visitor phrase (`docs/COPY.md` §9.4): «1 زائر», «2 زائرين», «3 زوار»,
 * «11 زائر» / « 1 visiteur », « 2 visiteurs ».
 */
export function formatVisitors(locale: Locale, count: number): string {
  const visitors = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;

  if (locale === "ar") {
    if (visitors === 1) return "1 زائر";
    if (visitors === 2) return "2 زائرين";
    if (visitors >= 3 && visitors <= 10) return `${visitors} زوار`;
    return `${visitors} زائر`;
  }

  return `${visitors} ${visitors === 1 ? "visiteur" : "visiteurs"}`;
}

/**
 * Minute phrase for `{minutes}` placeholders (retry after N minutes, promise
 * reminder). AR: «دقيقة» (1), «دقيقتين» (2), «{n} دقائق» (3–10), «{n} دقيقة»
 * (11+). FR: «{n} min».
 */
export function formatMinutes(locale: Locale, minutes: number): string {
  const count = Number.isFinite(minutes)
    ? Math.max(1, Math.ceil(minutes))
    : 1;

  if (locale === "ar") {
    if (count === 1) return "دقيقة";
    if (count === 2) return "دقيقتين";
    if (count >= 3 && count <= 10) return `${count} دقائق`;
    return `${count} دقيقة`;
  }

  return `${count} min`;
}

/**
 * Absolute expiry fragment used by the `{expiry}` placeholder (gift detail,
 * push body): «اليوم 14:30», «غداً 14:30», «الخميس 14:30» / « aujourd'hui
 * 14 h 30 », « demain 14 h 30 », « jeudi 14 h 30 ».
 *
 * Dates are compared and rendered in `Africa/Algiers`, never in the browser
 * time zone. The «حتى» / « Jusqu'au » prefix stays in the surrounding copy
 * (`gift.expiry`, `push.expiry.body`).
 */
export function formatExpiry(
  locale: Locale,
  date: Date | string | number,
  now: Date | string | number = new Date(),
): string {
  const expiryDay = localDateKey(date);
  const today = localDateKey(now);
  const tomorrow = localDateKey(addDays(now, 1));
  const time = formatClockTime(locale, date);

  if (expiryDay === today) {
    return `${locale === "ar" ? "اليوم" : "aujourd'hui"} ${time}`;
  }
  if (expiryDay === tomorrow) {
    return `${locale === "ar" ? "غداً" : "demain"} ${time}`;
  }
  return `${weekday(locale, date)} ${time}`;
}

const WEEKDAYS: Record<Locale, Intl.DateTimeFormat> = {
  ar: new Intl.DateTimeFormat("ar-DZ-u-nu-latn", {
    timeZone: "Africa/Algiers",
    weekday: "long",
  }),
  fr: new Intl.DateTimeFormat("fr-DZ", {
    timeZone: "Africa/Algiers",
    weekday: "long",
  }),
};

function weekday(locale: Locale, date: Date | string | number): string {
  return WEEKDAYS[locale].format(asDate(date));
}

function formatClockTime(locale: Locale, date: Date | string | number): string {
  const { hour, minute } = localParts(date);
  const minutes = String(minute).padStart(2, "0");
  if (locale === "ar") return `${String(hour).padStart(2, "0")}:${minutes}`;
  return `${hour} h ${minutes}`;
}

function wholeHours(hours: number): number {
  return Number.isFinite(hours) ? Math.max(0, Math.ceil(hours)) : 0;
}

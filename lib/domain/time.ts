import type { Locale } from "@/lib/domain/locales";

export const ALGIERS_TZ = "Africa/Algiers";

const partsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: ALGIERS_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export type LocalParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export function asDate(value: Date | string | number): Date {
  return value instanceof Date ? value : new Date(value);
}

export function localParts(value: Date | string | number, timeZone = ALGIERS_TZ): LocalParts {
  const formatter =
    timeZone === ALGIERS_TZ
      ? partsFormatter
      : new Intl.DateTimeFormat("en-GB", {
          timeZone,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
        });

  const parts = formatter.formatToParts(asDate(value));
  const get = (type: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find((item) => item.type === type);
    return part ? Number.parseInt(part.value, 10) : 0;
  };
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

export function localHour(value: Date | string | number = new Date()): number {
  return localParts(value).hour;
}

export function localDateKey(value: Date | string | number = new Date()): string {
  const parts = localParts(value);
  return `${String(parts.year).padStart(4, "0")}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function addHours(value: Date | string | number, hours: number): Date {
  return new Date(asDate(value).getTime() + hours * 60 * 60 * 1000);
}

export function addDays(value: Date | string | number, days: number): Date {
  return addHours(value, days * 24);
}

export function hoursBetween(from: Date | string | number, to: Date | string | number): number {
  return (asDate(to).getTime() - asDate(from).getTime()) / (60 * 60 * 1000);
}

export function isQuietHour(
  value: Date | string | number,
  quietStart: number,
  quietEnd: number,
): boolean {
  if (quietStart === quietEnd) return false;
  const hour = localHour(value);
  if (quietStart < quietEnd) {
    return hour >= quietStart && hour < quietEnd;
  }
  return hour >= quietStart || hour < quietEnd;
}

export function formatDateTime(
  value: Date | string | number,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" },
): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ-u-nu-latn" : "fr-DZ", {
    timeZone: ALGIERS_TZ,
    ...options,
  }).format(asDate(value));
}

export function formatDate(
  value: Date | string | number,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ-u-nu-latn" : "fr-DZ", {
    timeZone: ALGIERS_TZ,
    ...options,
  }).format(asDate(value));
}

export function formatTime(
  value: Date | string | number,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  },
): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ-u-nu-latn" : "fr-DZ", {
    timeZone: ALGIERS_TZ,
    ...options,
  }).format(asDate(value));
}

export function remainingHoursLabel(
  expiresAt: Date | string | number,
  locale: Locale,
  now = new Date(),
): string {
  const remaining = hoursBetween(now, expiresAt);
  if (remaining <= 0) return locale === "ar" ? "انتهت" : "Expiré";
  if (remaining < 1) {
    const minutes = Math.max(1, Math.ceil(remaining * 60));
    return locale === "ar" ? `${minutes} دقيقة` : `${minutes} min`;
  }
  const hours = Math.ceil(remaining);
  return locale === "ar" ? `${hours} ساعة` : `${hours} h`;
}

export function isBirthdayToday(
  birthMonth: number | null,
  birthDay: number | null,
  value: Date | string | number = new Date(),
): boolean {
  if (!birthMonth || !birthDay) return false;
  const parts = localParts(value);
  if (parts.month === birthMonth && parts.day === birthDay) return true;
  // Feb 29 birthdays are celebrated on Mar 1 in non-leap years.
  if (birthMonth === 2 && birthDay === 29 && parts.month === 3 && parts.day === 1) {
    return !isLeapYear(parts.year);
  }
  return false;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function birthdayYearKey(value: Date | string | number = new Date()): number {
  return localParts(value).year;
}

export function toIso(value: Date | string | number): string {
  return asDate(value).toISOString();
}

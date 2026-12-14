import { formatExpiry, formatHours, getCopy } from "@/lib/i18n/v2";
import type { Locale } from "@/lib/domain/locales";
import { asDate, localDateKey, localParts } from "@/lib/domain/time";
import { addDays } from "@/lib/domain/time";

/**
 * The one place reminder copy is rendered.
 *
 * Copy itself is owned by `lib/i18n/v2` (`getCopy`); this adapter only fills
 * the deck's placeholders (`{name}`, `{shop}`, `{time}`, `{expiry}`, `{hours}`,
 * `{minutes}`) with the values the engine stores on a plan. Keep it injectable:
 * `createReminderCopy()` is the default and tests can pass a stub.
 */
export type ReminderCopy = ReturnType<typeof createReminderCopy>;

export type ReminderRenderVars = {
  name: string;
  shop: string;
  /** Absolute expiry fragment: «اليوم 14:30» / « aujourd'hui 14 h 30 ». */
  expiry: string;
  /** Clock fragment: «14:30» / « 14 h 30 ». */
  time: string;
  /** Pluralized remaining hours: «12 ساعة» / « 12 h ». */
  hours: string;
  /** Bare remaining hour count, for French templates that already print « h ». */
  hoursCount: string;
  minutes: string;
  gift: string;
};

export type ReminderText = { title: string; body: string };

function replaceVars(template: string, vars: Record<string, string>): string {
  return template.replace(/\{([a-z_]+)\}/g, (match, key: string) => vars[key] ?? match);
}

/** Clock fragment in the deck's display rules: AR «14:30», FR «14 h 30». */
export function formatClockFragment(locale: Locale, date: Date | string | number): string {
  const { hour, minute } = localParts(date);
  const paddedHour = String(hour).padStart(2, "0");
  const paddedMinute = String(minute).padStart(2, "0");
  return locale === "ar" ? `${paddedHour}:${paddedMinute}` : `${hour} h ${paddedMinute}`;
}

/**
 * The pluralized `{hours}` phrase for a whole-hour count.
 *
 * The French push title is the deck quirk: it already ends with « h », so it
 * takes the bare count (`hoursCount`), not `formatHours`.
 */
export function hoursVars(locale: Locale, hours: number): { hours: string; hoursCount: string } {
  const count = Number.isFinite(hours) ? Math.max(1, Math.ceil(hours)) : 1;
  return {
    hours: locale === "ar" ? formatHours(locale, count) : `${count} h`,
    hoursCount: String(count),
  };
}

/** Builds the placeholder map for one locale from resolved plan data. */
export function buildReminderVars(input: {
  locale: Locale;
  name: string;
  shop: string;
  time: Date | string | number;
  expiry: Date | string | number;
  hours: number;
  minutes?: number;
  gift: string;
  now?: Date;
}): ReminderRenderVars {
  const locale = input.locale;
  const clock = formatClockFragment(locale, input.time);
  return {
    name: input.name,
    shop: input.shop,
    time: clock,
    expiry: formatExpiry(locale, input.expiry, input.now ?? new Date()),
    ...hoursVars(locale, input.hours),
    minutes: String(Math.max(1, Math.round(input.minutes ?? 60))),
    gift: input.gift,
  };
}

/** T−12h voucher push copy (`push.expiry.*`). */
export function renderExpiryPush(locale: Locale, vars: ReminderRenderVars): ReminderText {
  const copy = getCopy(locale).push.expiry;
  const values: Record<string, string> = {
    name: vars.name,
    shop: vars.shop,
    expiry: vars.expiry,
    hours: vars.hours,
    hoursCount: vars.hoursCount,
  };
  // French title already ends with « h »; Arabic carries the pluralized noun.
  const hoursForTitle = locale === "ar" ? vars.hours : vars.hoursCount;
  return {
    title: replaceVars(copy.title, { ...values, hours: hoursForTitle }),
    body: replaceVars(copy.body, values),
  };
}

/** Promise reminder push copy (`push.promise.*`). */
export function renderPromisePush(locale: Locale, vars: ReminderRenderVars): ReminderText {
  const copy = getCopy(locale).push.promise;
  return {
    title: replaceVars(copy.title, { minutes: vars.minutes }),
    body: replaceVars(copy.body, { name: vars.name, shop: vars.shop, time: vars.time }),
  };
}

/**
 * The manual/Cloud WhatsApp body for a voucher nudge.
 *
 * `expiryToday` vs `expiryTomorrow` is chosen in Algiers: the shop speaks about
 * the day the gift ends, not about its own calendar day boundary.
 */
export function renderVoucherWhatsapp(
  locale: Locale,
  vars: ReminderRenderVars,
  expiresAt: Date | string,
  now: Date = new Date(),
): string {
  const copy = getCopy(locale).whatsapp;
  const expiresTomorrow = localDateKey(expiresAt) === localDateKey(addDays(now, 1));
  const template = expiresTomorrow ? copy.expiryTomorrow : copy.expiryToday;
  return replaceVars(template, {
    name: vars.name,
    shop: vars.shop,
    time: vars.time,
    hours: vars.hours,
  });
}

/** Promise reminder WhatsApp body. */
export function renderPromiseWhatsapp(locale: Locale, vars: ReminderRenderVars): string {
  return replaceVars(getCopy(locale).whatsapp.promise, {
    name: vars.name,
    shop: vars.shop,
    time: vars.time,
  });
}

/** Owner follow-up body used by the queue's "open WhatsApp" when no plan body exists. */
export function renderOwnerFollowUp(locale: Locale, vars: ReminderRenderVars): string {
  return replaceVars(getCopy(locale).whatsapp.followUp, {
    name: vars.name,
    shop: vars.shop,
    time: vars.time,
  });
}

/**
 * Default adapter. A test can replace it with a recorder to assert which
 * templates the engine asked for, without importing the i18n tree.
 */
export function createReminderCopy() {
  return {
    getCopy,
    buildReminderVars,
    renderExpiryPush,
    renderPromisePush,
    renderVoucherWhatsapp,
    renderPromiseWhatsapp,
    renderOwnerFollowUp,
    formatExpiry,
    formatHours,
  };
}

/** True when `expiresAt` falls on the next Algiers calendar day (used by tests). */
export function expiresTomorrow(expiresAt: Date | string, now: Date = new Date()): boolean {
  return localDateKey(asDate(expiresAt)) === localDateKey(addDays(now, 1));
}

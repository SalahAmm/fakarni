import type { Locale } from "@/lib/domain/locales";
import { formatTime, hoursBetween, localDateKey } from "@/lib/domain/time";
import { renderTemplate } from "@/lib/domain/templates";
import { getCopy } from "@/lib/i18n/v2";
import { formatHours } from "@/lib/i18n/v2";

export type MessageVariant = "reminder" | "promise" | "followUp";

/**
 * The three approved WhatsApp bodies (copy deck §8.2) rendered for one
 * customer. The owner sends it from their own WhatsApp: this only builds the
 * prefilled text, it never claims a delivery.
 */
export function buildWhatsappMessage(input: {
  locale: Locale;
  variant: MessageVariant;
  name: string;
  shopName: string;
  expiresAt?: string | null;
  slotAt?: string | null;
  now?: Date;
}): string {
  const copy = getCopy(input.locale);
  const now = input.now ?? new Date();
  const { name, shopName } = input;

  if (input.variant === "promise" && input.slotAt) {
    return renderTemplate(copy.whatsapp.promise, {
      name,
      shop: shopName,
      time: formatTime(input.slotAt, input.locale, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
    });
  }

  if (input.variant === "followUp" && input.expiresAt) {
    return renderTemplate(copy.whatsapp.followUp, {
      name,
      shop: shopName,
      time: formatTime(input.expiresAt, input.locale, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
    });
  }

  if (input.expiresAt) {
    const hours = formatHours(input.locale, Math.max(0, hoursBetween(now, input.expiresAt)));
    const template =
      localDateKey(input.expiresAt) === localDateKey(now)
        ? copy.whatsapp.expiryToday
        : copy.whatsapp.expiryTomorrow;
    return renderTemplate(template, {
      name,
      shop: shopName,
      time: formatTime(input.expiresAt, input.locale, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
      hours,
    });
  }

  return renderTemplate(copy.whatsapp.followUp, {
    name,
    shop: shopName,
    time: formatTime(now, input.locale, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }),
  });
}

export function messageVariantLabel(locale: Locale, variant: MessageVariant): string {
  return getCopy(locale).queue.variant[variant];
}

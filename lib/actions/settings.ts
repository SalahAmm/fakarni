"use server";

import { refresh, updateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { isForbiddenError, requireStaff } from "@/lib/auth/guard";
import { getWriteDb } from "@/lib/db/write";
import { auditLog, settings } from "@/lib/db/schema";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";

export type SettingsState = {
  error?: string;
  success?: boolean;
};

const schema = z.object({
  locale: z.enum(["ar", "fr"]),
  shopNameAr: z.string().trim().min(2).max(80),
  shopNameFr: z.string().trim().min(2).max(80),
  addressAr: z.string().trim().min(3).max(160),
  addressFr: z.string().trim().min(3).max(160),
  wilaya: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(6).max(30),
  whatsapp: z.string().trim().min(6).max(30),
  offerTitleAr: z.string().trim().min(2).max(80),
  offerTitleFr: z.string().trim().min(2).max(80),
  offerSubtitleAr: z.string().trim().min(2).max(200),
  offerSubtitleFr: z.string().trim().min(2).max(200),
  offerTermsAr: z.string().trim().min(2).max(500),
  offerTermsFr: z.string().trim().min(2).max(500),
  giftNameAr: z.string().trim().min(2).max(80),
  giftNameFr: z.string().trim().min(2).max(80),
  voucherHours: z.coerce.number().int().min(1).max(168),
  promiseEnabled: z.boolean(),
  openTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  closeTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  promiseSlotHour: z.coerce.number().int().min(0).max(23),
  promiseReminderMinutes: z.coerce.number().int().min(5).max(1440),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Shop/gift settings are owner-only (ADR 0010). Returns the acting staff id, or
 * `null` for a typed 403 refusal so a manager/counter save never writes and the
 * form shows «ماشي عندك صلاحية» instead of a fake success.
 */
async function settingsActor(): Promise<string | null> {
  try {
    return (await requireStaff("owner")).staff.id;
  } catch (error) {
    if (isForbiddenError(error)) return null;
    throw error;
  }
}

export async function saveSettingsAction(
  _previousState: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const actorStaffId = await settingsActor();
  if (!actorStaffId) return { error: "forbidden" };

  const parsed = schema.safeParse({
    locale,
    shopNameAr: text(formData, "shopNameAr"),
    shopNameFr: text(formData, "shopNameFr"),
    addressAr: text(formData, "addressAr"),
    addressFr: text(formData, "addressFr"),
    wilaya: text(formData, "wilaya"),
    phone: text(formData, "phone"),
    whatsapp: text(formData, "whatsapp"),
    offerTitleAr: text(formData, "offerTitleAr"),
    offerTitleFr: text(formData, "offerTitleFr"),
    offerSubtitleAr: text(formData, "offerSubtitleAr"),
    offerSubtitleFr: text(formData, "offerSubtitleFr"),
    offerTermsAr: text(formData, "offerTermsAr"),
    offerTermsFr: text(formData, "offerTermsFr"),
    giftNameAr: text(formData, "giftNameAr"),
    giftNameFr: text(formData, "giftNameFr"),
    voucherHours: text(formData, "voucherHours"),
    promiseEnabled: formData.get("promiseEnabled") === "on",
    openTime: text(formData, "openTime") || "09:00",
    closeTime: text(formData, "closeTime") || "19:00",
    promiseSlotHour: text(formData, "promiseSlotHour") || "17",
    promiseReminderMinutes: text(formData, "promiseReminderMinutes") || "60",
  });
  if (!parsed.success) return { error: "invalid_setup" };

  const data = parsed.data;
  const phone = normalizeAlgerianPhone(data.phone);
  const whatsapp = normalizeAlgerianPhone(data.whatsapp);
  if (!phone || !whatsapp) return { error: "invalid_phone" };

  await getWriteDb().transaction(async (tx) => {
    await tx
      .update(settings)
      .set({
        shopNameAr: data.shopNameAr,
        shopNameFr: data.shopNameFr,
        addressAr: data.addressAr,
        addressFr: data.addressFr,
        wilaya: data.wilaya,
        phoneE164: phone,
        whatsappE164: whatsapp,
        offerTitleAr: data.offerTitleAr,
        offerTitleFr: data.offerTitleFr,
        offerSubtitleAr: data.offerSubtitleAr,
        offerSubtitleFr: data.offerSubtitleFr,
        offerTermsAr: data.offerTermsAr,
        offerTermsFr: data.offerTermsFr,
        giftNameAr: data.giftNameAr,
        giftNameFr: data.giftNameFr,
        voucherHours: data.voucherHours,
        promiseEnabled: data.promiseEnabled,
        openTime: data.openTime,
        closeTime: data.closeTime,
        promiseSlotHour: data.promiseSlotHour,
        promiseReminderMinutes: data.promiseReminderMinutes,
        updatedAt: new Date(),
      })
      .where(eq(settings.id, 1));
    await tx.insert(auditLog).values({
      action: "settings.update",
      entity: "settings",
      entityId: "1",
      actorStaffId,
      meta: { section: "all", locale },
    });
  });

  updateTag("settings");
  refresh();
  return { success: true };
}

/* -------------------------------------------------------------------------- */
/* v2.1 per-section settings (D2 §7)                                           */
/* -------------------------------------------------------------------------- */
/*
 * Each Settings subpage owns one action and submits only the fields it shows.
 * Nothing is carried in hidden cross-section inputs, so saving «المحل» can never
 * overwrite the gift copy (the v2 mega-page's lost-update bug).
 *
 * Optimistic concurrency (`settings_version`) is not in the v2.1 schema yet; the
 * section actions are deliberately partial, so a concurrent save of another
 * section cannot clobber this one. A same-section last-write-wins race is
 * acceptable until the additive `settings_version` column lands (E2 follow-up).
 */

const shopSectionSchema = z.object({
  locale: z.enum(["ar", "fr"]),
  shopNameAr: z.string().trim().min(2).max(80),
  shopNameFr: z.string().trim().min(2).max(80),
  addressAr: z.string().trim().min(3).max(160),
  addressFr: z.string().trim().min(3).max(160),
  phone: z.string().trim().min(6).max(30),
  whatsapp: z.string().trim().min(6).max(30),
  mapUrl: z
    .string()
    .trim()
    .max(300)
    .refine((value) => value === "" || /^https?:\/\//i.test(value), {
      message: "map_url_scheme",
    }),
});

export async function saveShopSettingsAction(
  _previousState: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const actorStaffId = await settingsActor();
  if (!actorStaffId) return { error: "forbidden" };

  const parsed = shopSectionSchema.safeParse({
    locale,
    shopNameAr: text(formData, "shopNameAr"),
    shopNameFr: text(formData, "shopNameFr"),
    addressAr: text(formData, "addressAr"),
    addressFr: text(formData, "addressFr"),
    phone: text(formData, "phone"),
    whatsapp: text(formData, "whatsapp"),
    mapUrl: text(formData, "mapUrl"),
  });
  if (!parsed.success) return { error: "invalid" };

  const data = parsed.data;
  const phone = normalizeAlgerianPhone(data.phone);
  const whatsapp = normalizeAlgerianPhone(data.whatsapp);
  if (!phone || !whatsapp) return { error: "invalid_phone" };

  await getWriteDb().transaction(async (tx) => {
    await tx
      .update(settings)
      .set({
        shopNameAr: data.shopNameAr,
        shopNameFr: data.shopNameFr,
        addressAr: data.addressAr,
        addressFr: data.addressFr,
        phoneE164: phone,
        whatsappE164: whatsapp,
        mapUrl: data.mapUrl ? data.mapUrl : null,
        updatedAt: new Date(),
      })
      .where(eq(settings.id, 1));
    await tx.insert(auditLog).values({
      action: "settings.shop",
      entity: "settings",
      entityId: "1",
      actorStaffId,
      meta: { section: "shop", locale },
    });
  });

  updateTag("settings");
  refresh();
  return { success: true };
}

const giftSectionSchema = z.object({
  locale: z.enum(["ar", "fr"]),
  giftNameAr: z.string().trim().min(2).max(80),
  giftNameFr: z.string().trim().min(2).max(80),
  offerTitleAr: z.string().trim().min(2).max(80),
  offerTitleFr: z.string().trim().min(2).max(80),
  offerSubtitleAr: z.string().trim().min(2).max(200),
  offerSubtitleFr: z.string().trim().min(2).max(200),
  offerTermsAr: z.string().trim().min(2).max(500),
  offerTermsFr: z.string().trim().min(2).max(500),
});

export async function saveGiftSettingsAction(
  _previousState: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const actorStaffId = await settingsActor();
  if (!actorStaffId) return { error: "forbidden" };

  const parsed = giftSectionSchema.safeParse({
    locale,
    giftNameAr: text(formData, "giftNameAr"),
    giftNameFr: text(formData, "giftNameFr"),
    offerTitleAr: text(formData, "offerTitleAr"),
    offerTitleFr: text(formData, "offerTitleFr"),
    offerSubtitleAr: text(formData, "offerSubtitleAr"),
    offerSubtitleFr: text(formData, "offerSubtitleFr"),
    offerTermsAr: text(formData, "offerTermsAr"),
    offerTermsFr: text(formData, "offerTermsFr"),
  });
  if (!parsed.success) return { error: "invalid" };

  const data = parsed.data;
  await getWriteDb().transaction(async (tx) => {
    await tx
      .update(settings)
      .set({
        giftNameAr: data.giftNameAr,
        giftNameFr: data.giftNameFr,
        offerTitleAr: data.offerTitleAr,
        offerTitleFr: data.offerTitleFr,
        offerSubtitleAr: data.offerSubtitleAr,
        offerSubtitleFr: data.offerSubtitleFr,
        offerTermsAr: data.offerTermsAr,
        offerTermsFr: data.offerTermsFr,
        updatedAt: new Date(),
      })
      .where(eq(settings.id, 1));
    await tx.insert(auditLog).values({
      action: "settings.gift",
      entity: "settings",
      entityId: "1",
      actorStaffId,
      meta: { section: "gift", locale },
    });
  });

  updateTag("settings");
  refresh();
  return { success: true };
}

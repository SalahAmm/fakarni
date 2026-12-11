"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { SHOP_DEFAULTS } from "@/config/shop-defaults";
import { hashPin, isValidPinFormat } from "@/lib/auth/pin";
import { createAdminSession } from "@/lib/auth/session";
import { getWriteDb } from "@/lib/db/write";
import { settings } from "@/lib/db/schema";
import { canOpenSetup } from "@/lib/env";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { DEFAULT_TEMPLATES } from "@/lib/domain/templates";

export type SetupState = {
  error?: string;
  fieldErrors?: Record<string, string>;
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
  pin: z.string().trim(),
  pinConfirm: z.string().trim(),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function setupAction(
  _previousState: SetupState,
  formData: FormData,
): Promise<SetupState> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;

  if (!canOpenSetup(text(formData, "setupKey") || null)) {
    return { error: "setup_key_invalid" };
  }

  const parsed = schema.safeParse({
    locale,
    shopNameAr: text(formData, "shopNameAr") || SHOP_DEFAULTS.shopNameAr,
    shopNameFr: text(formData, "shopNameFr") || SHOP_DEFAULTS.shopNameFr,
    addressAr: text(formData, "addressAr") || SHOP_DEFAULTS.addressAr,
    addressFr: text(formData, "addressFr") || SHOP_DEFAULTS.addressFr,
    wilaya: text(formData, "wilaya") || SHOP_DEFAULTS.wilaya,
    phone: text(formData, "phone"),
    whatsapp: text(formData, "whatsapp"),
    offerTitleAr: text(formData, "offerTitleAr") || SHOP_DEFAULTS.offerTitleAr,
    offerTitleFr: text(formData, "offerTitleFr") || SHOP_DEFAULTS.offerTitleFr,
    offerSubtitleAr: text(formData, "offerSubtitleAr") || SHOP_DEFAULTS.offerSubtitleAr,
    offerSubtitleFr: text(formData, "offerSubtitleFr") || SHOP_DEFAULTS.offerSubtitleFr,
    offerTermsAr: text(formData, "offerTermsAr") || SHOP_DEFAULTS.offerTermsAr,
    offerTermsFr: text(formData, "offerTermsFr") || SHOP_DEFAULTS.offerTermsFr,
    giftNameAr: text(formData, "giftNameAr") || SHOP_DEFAULTS.giftNameAr,
    giftNameFr: text(formData, "giftNameFr") || SHOP_DEFAULTS.giftNameFr,
    voucherHours: text(formData, "voucherHours") || SHOP_DEFAULTS.voucherHours,
    pin: text(formData, "pin"),
    pinConfirm: text(formData, "pinConfirm"),
  });

  if (!parsed.success) {
    return { error: "invalid_setup" };
  }
  const data = parsed.data;
  const phone = normalizeAlgerianPhone(data.phone);
  const whatsapp = normalizeAlgerianPhone(data.whatsapp);
  if (!phone || !whatsapp) {
    return { error: "invalid_phone" };
  }
  if (!isValidPinFormat(data.pin)) {
    return { error: "pin_format" };
  }
  if (!/^\d{6}$/.test(data.pin)) {
    return { error: "pin_format" };
  }
  if (data.pin !== data.pinConfirm) {
    return { error: "pin_mismatch" };
  }

  const pinHash = await hashPin(data.pin);
  const db = getWriteDb();

  try {
    await db.transaction(async (tx) => {
      const existing = await tx.select({ id: settings.id }).from(settings).limit(1);
      if (existing.length > 0) throw new Error("setup_locked");

      await tx.insert(settings).values({
        id: 1,
        shopNameAr: data.shopNameAr,
        shopNameFr: data.shopNameFr,
        addressAr: data.addressAr,
        addressFr: data.addressFr,
        wilaya: data.wilaya,
        phoneE164: phone,
        whatsappE164: whatsapp,
        mapUrl: SHOP_DEFAULTS.mapUrl,
        proofRating: null,
        proofCustomers: null,
        proofConfirmed: false,
        deliveryNoteAr: null,
        deliveryNoteFr: null,
        depositNoteAr: null,
        depositNoteFr: null,
        offerTitleAr: data.offerTitleAr,
        offerTitleFr: data.offerTitleFr,
        offerSubtitleAr: data.offerSubtitleAr,
        offerSubtitleFr: data.offerSubtitleFr,
        offerTermsAr: data.offerTermsAr,
        offerTermsFr: data.offerTermsFr,
        offerBullets: SHOP_DEFAULTS.offerBullets,
        giftNameAr: data.giftNameAr,
        giftNameFr: data.giftNameFr,
        giftValueDa: null,
        voucherHours: data.voucherHours,
        pointsPer100Da: 1,
        referralPoints: 0,
        birthdayOfferAr: SHOP_DEFAULTS.birthdayOfferAr,
        birthdayOfferFr: SHOP_DEFAULTS.birthdayOfferFr,
        birthdayVoucherDays: 14,
        quietStart: 21,
        quietEnd: 9,
        templates: DEFAULT_TEMPLATES,
        pinHash,
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "setup_locked") {
      return { error: "setup_locked" };
    }
    console.error("setup failed", error);
    return { error: "setup_failed" };
  }

  updateTag("settings");
  await createAdminSession(1, 1, false);
  redirect(`/${locale}/admin?welcome=1`);
}

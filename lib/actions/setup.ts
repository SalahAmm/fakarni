"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { SHOP_DEFAULTS } from "@/config/shop-defaults";
import { hashPin, isValidPinFormat } from "@/lib/auth/pin";
import { createAdminSession } from "@/lib/auth/session";
import { getWriteDb } from "@/lib/db/write";
import { insertStarterCatalog } from "@/lib/db/seed";
import { settings } from "@/lib/db/schema";
import { canOpenSetup } from "@/lib/env";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { DEFAULT_TEMPLATES } from "@/lib/domain/templates";

export type SetupState = {
  error?: string;
  fieldErrors?: Record<string, string>;
};

const setupSchema = z.object({
  locale: z.enum(["ar", "fr"]),
  shopNameAr: z.string().trim().min(2).max(80),
  shopNameFr: z.string().trim().min(2).max(80),
  addressAr: z.string().trim().min(3).max(160),
  addressFr: z.string().trim().min(3).max(160),
  wilaya: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(6).max(30),
  whatsapp: z.string().trim().min(6).max(30),
  mapUrl: z.string().trim().max(500).optional().or(z.literal("")),
  proofRating: z.string().trim().max(20).optional().or(z.literal("")),
  proofCustomers: z.coerce.number().int().min(0).max(10_000_000).optional(),
  proofConfirmed: z.boolean(),
  deliveryNoteAr: z.string().trim().max(300).optional().or(z.literal("")),
  deliveryNoteFr: z.string().trim().max(300).optional().or(z.literal("")),
  depositNoteAr: z.string().trim().max(300).optional().or(z.literal("")),
  depositNoteFr: z.string().trim().max(300).optional().or(z.literal("")),
  offerTitleAr: z.string().trim().min(2).max(80),
  offerTitleFr: z.string().trim().min(2).max(80),
  offerSubtitleAr: z.string().trim().min(2).max(200),
  offerSubtitleFr: z.string().trim().min(2).max(200),
  offerTermsAr: z.string().trim().min(2).max(500),
  offerTermsFr: z.string().trim().min(2).max(500),
  giftNameAr: z.string().trim().min(2).max(80),
  giftNameFr: z.string().trim().min(2).max(80),
  voucherHours: z.coerce.number().int().min(1).max(168),
  pointsPer100Da: z.coerce.number().int().min(0).max(100),
  referralPoints: z.coerce.number().int().min(0).max(100_000),
  quietStart: z.coerce.number().int().min(0).max(23),
  quietEnd: z.coerce.number().int().min(0).max(23),
  pin: z.string().trim(),
  pinConfirm: z.string().trim(),
  importCatalog: z.boolean(),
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

  const raw = {
    locale,
    shopNameAr: text(formData, "shopNameAr") || SHOP_DEFAULTS.shopNameAr,
    shopNameFr: text(formData, "shopNameFr") || SHOP_DEFAULTS.shopNameFr,
    addressAr: text(formData, "addressAr") || SHOP_DEFAULTS.addressAr,
    addressFr: text(formData, "addressFr") || SHOP_DEFAULTS.addressFr,
    wilaya: text(formData, "wilaya") || SHOP_DEFAULTS.wilaya,
    phone: text(formData, "phone"),
    whatsapp: text(formData, "whatsapp"),
    mapUrl: text(formData, "mapUrl"),
    proofRating: text(formData, "proofRating"),
    proofCustomers: text(formData, "proofCustomers")
      ? Number.parseInt(text(formData, "proofCustomers"), 10)
      : undefined,
    proofConfirmed: formData.get("proofConfirmed") === "on",
    deliveryNoteAr: text(formData, "deliveryNoteAr"),
    deliveryNoteFr: text(formData, "deliveryNoteFr"),
    depositNoteAr: text(formData, "depositNoteAr"),
    depositNoteFr: text(formData, "depositNoteFr"),
    offerTitleAr: text(formData, "offerTitleAr") || SHOP_DEFAULTS.offerTitleAr,
    offerTitleFr: text(formData, "offerTitleFr") || SHOP_DEFAULTS.offerTitleFr,
    offerSubtitleAr:
      text(formData, "offerSubtitleAr") || SHOP_DEFAULTS.offerSubtitleAr,
    offerSubtitleFr:
      text(formData, "offerSubtitleFr") || SHOP_DEFAULTS.offerSubtitleFr,
    offerTermsAr: text(formData, "offerTermsAr") || SHOP_DEFAULTS.offerTermsAr,
    offerTermsFr: text(formData, "offerTermsFr") || SHOP_DEFAULTS.offerTermsFr,
    giftNameAr: text(formData, "giftNameAr") || SHOP_DEFAULTS.giftNameAr,
    giftNameFr: text(formData, "giftNameFr") || SHOP_DEFAULTS.giftNameFr,
    voucherHours: text(formData, "voucherHours") || SHOP_DEFAULTS.voucherHours,
    pointsPer100Da:
      text(formData, "pointsPer100Da") || SHOP_DEFAULTS.pointsPer100Da,
    referralPoints:
      text(formData, "referralPoints") || SHOP_DEFAULTS.referralPoints,
    quietStart: text(formData, "quietStart") || SHOP_DEFAULTS.quietStart,
    quietEnd: text(formData, "quietEnd") || SHOP_DEFAULTS.quietEnd,
    pin: text(formData, "pin"),
    pinConfirm: text(formData, "pinConfirm"),
    importCatalog: formData.get("importCatalog") === "on",
  };

  const parsed = setupSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (typeof key === "string" && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return { error: "invalid_setup", fieldErrors };
  }

  const data = parsed.data;
  const phone = normalizeAlgerianPhone(data.phone);
  const whatsapp = normalizeAlgerianPhone(data.whatsapp);
  if (!phone || !whatsapp) {
    return {
      error: "invalid_phone",
      fieldErrors: {
        phone: phone ? "" : "phone_invalid",
        whatsapp: whatsapp ? "" : "phone_invalid",
      },
    };
  }

  if (!isValidPinFormat(data.pin)) {
    return { error: "pin_format", fieldErrors: { pin: "pin_format" } };
  }
  if (data.pin !== data.pinConfirm) {
    return { error: "pin_mismatch", fieldErrors: { pinConfirm: "pin_mismatch" } };
  }

  const pinHash = await hashPin(data.pin);
  const db = getWriteDb();

  try {
    await db.transaction(async (tx) => {
      const existing = await tx.select({ id: settings.id }).from(settings).limit(1);
      if (existing.length > 0) {
        throw new Error("setup_locked");
      }

      await tx.insert(settings).values({
        id: 1,
        shopNameAr: data.shopNameAr,
        shopNameFr: data.shopNameFr,
        addressAr: data.addressAr,
        addressFr: data.addressFr,
        wilaya: data.wilaya,
        phoneE164: phone,
        whatsappE164: whatsapp,
        mapUrl: data.mapUrl || SHOP_DEFAULTS.mapUrl,
        proofRating: data.proofConfirmed ? data.proofRating || null : null,
        proofCustomers: data.proofConfirmed ? data.proofCustomers ?? null : null,
        proofConfirmed: data.proofConfirmed,
        deliveryNoteAr:
          data.proofConfirmed && data.deliveryNoteAr
            ? data.deliveryNoteAr
            : null,
        deliveryNoteFr:
          data.proofConfirmed && data.deliveryNoteFr
            ? data.deliveryNoteFr
            : null,
        depositNoteAr:
          data.proofConfirmed && data.depositNoteAr ? data.depositNoteAr : null,
        depositNoteFr:
          data.proofConfirmed && data.depositNoteFr ? data.depositNoteFr : null,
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
        pointsPer100Da: data.pointsPer100Da,
        referralPoints: data.referralPoints,
        birthdayOfferAr: SHOP_DEFAULTS.birthdayOfferAr,
        birthdayOfferFr: SHOP_DEFAULTS.birthdayOfferFr,
        birthdayVoucherDays: SHOP_DEFAULTS.birthdayVoucherDays,
        quietStart: data.quietStart,
        quietEnd: data.quietEnd,
        templates: DEFAULT_TEMPLATES,
        pinHash,
      });

      if (data.importCatalog) {
        await insertStarterCatalog(tx);
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === "setup_locked") {
      return { error: "setup_locked" };
    }
    console.error("setup failed", error);
    return { error: "setup_failed" };
  }

  updateTag("settings");
  updateTag("catalog");

  await createAdminSession(1, 1);
  redirect(`/${locale}/admin?welcome=1`);
}

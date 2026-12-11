"use server";

import { refresh, updateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import { getWriteDb } from "@/lib/db/write";
import { settings } from "@/lib/db/schema";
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
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveSettingsAction(
  _previousState: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  await requireAdmin(locale);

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
  });
  if (!parsed.success) return { error: "invalid_setup" };

  const data = parsed.data;
  const phone = normalizeAlgerianPhone(data.phone);
  const whatsapp = normalizeAlgerianPhone(data.whatsapp);
  if (!phone || !whatsapp) return { error: "invalid_phone" };

  await getWriteDb()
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
      updatedAt: new Date(),
    })
    .where(eq(settings.id, 1));

  updateTag("settings");
  refresh();
  return { success: true };
}

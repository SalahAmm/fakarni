"use server";

import { refresh, updateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import { getSettingsRow } from "@/lib/db/queries/public";
import { getWriteDb } from "@/lib/db/write";
import { settings } from "@/lib/db/schema";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { parseAmountDa } from "@/lib/domain/money";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { getTemplate, type TemplateKey } from "@/lib/domain/templates";

export type SettingsState = {
  error?: string;
  success?: boolean;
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
  offerTermsAr: z.string().trim().min(2).max(1000),
  offerTermsFr: z.string().trim().min(2).max(1000),
  offerBulletsAr: z.string().trim().min(2).max(1000),
  offerBulletsFr: z.string().trim().min(2).max(1000),
  giftNameAr: z.string().trim().min(2).max(80),
  giftNameFr: z.string().trim().min(2).max(80),
  giftValue: z.string().trim().optional().or(z.literal("")),
  voucherHours: z.coerce.number().int().min(1).max(168),
  pointsPer100Da: z.coerce.number().int().min(0).max(100),
  referralPoints: z.coerce.number().int().min(0).max(100_000),
  birthdayOfferAr: z.string().trim().min(2).max(300),
  birthdayOfferFr: z.string().trim().min(2).max(300),
  quietStart: z.coerce.number().int().min(0).max(23),
  quietEnd: z.coerce.number().int().min(0).max(23),
  tplNudgeAr: z.string().trim().min(2).max(500),
  tplNudgeFr: z.string().trim().min(2).max(500),
  tplExpiryAr: z.string().trim().min(2).max(500),
  tplExpiryFr: z.string().trim().min(2).max(500),
  tplCareAr: z.string().trim().min(2).max(500),
  tplCareFr: z.string().trim().min(2).max(500),
  tplBirthdayAr: z.string().trim().min(2).max(500),
  tplBirthdayFr: z.string().trim().min(2).max(500),
  tplReferralAr: z.string().trim().min(2).max(500),
  tplReferralFr: z.string().trim().min(2).max(500),
  tplRewardAr: z.string().trim().min(2).max(500),
  tplRewardFr: z.string().trim().min(2).max(500),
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
  const current = await requireAdmin(locale);
  const parsed = schema.safeParse({
    locale,
    shopNameAr: text(formData, "shopNameAr"),
    shopNameFr: text(formData, "shopNameFr"),
    addressAr: text(formData, "addressAr"),
    addressFr: text(formData, "addressFr"),
    wilaya: text(formData, "wilaya"),
    phone: text(formData, "phone"),
    whatsapp: text(formData, "whatsapp"),
    mapUrl: text(formData, "mapUrl"),
    proofRating: text(formData, "proofRating"),
    proofCustomers: text(formData, "proofCustomers") ? Number.parseInt(text(formData, "proofCustomers"), 10) : undefined,
    proofConfirmed: formData.get("proofConfirmed") === "on",
    deliveryNoteAr: text(formData, "deliveryNoteAr"),
    deliveryNoteFr: text(formData, "deliveryNoteFr"),
    depositNoteAr: text(formData, "depositNoteAr"),
    depositNoteFr: text(formData, "depositNoteFr"),
    offerTitleAr: text(formData, "offerTitleAr"),
    offerTitleFr: text(formData, "offerTitleFr"),
    offerSubtitleAr: text(formData, "offerSubtitleAr"),
    offerSubtitleFr: text(formData, "offerSubtitleFr"),
    offerTermsAr: text(formData, "offerTermsAr"),
    offerTermsFr: text(formData, "offerTermsFr"),
    offerBulletsAr: text(formData, "offerBulletsAr"),
    offerBulletsFr: text(formData, "offerBulletsFr"),
    giftNameAr: text(formData, "giftNameAr"),
    giftNameFr: text(formData, "giftNameFr"),
    giftValue: text(formData, "giftValue"),
    voucherHours: text(formData, "voucherHours"),
    pointsPer100Da: text(formData, "pointsPer100Da"),
    referralPoints: text(formData, "referralPoints"),
    birthdayOfferAr: text(formData, "birthdayOfferAr"),
    birthdayOfferFr: text(formData, "birthdayOfferFr"),
    quietStart: text(formData, "quietStart"),
    quietEnd: text(formData, "quietEnd"),
    tplNudgeAr: text(formData, "tplNudgeAr"),
    tplNudgeFr: text(formData, "tplNudgeFr"),
    tplExpiryAr: text(formData, "tplExpiryAr"),
    tplExpiryFr: text(formData, "tplExpiryFr"),
    tplCareAr: text(formData, "tplCareAr"),
    tplCareFr: text(formData, "tplCareFr"),
    tplBirthdayAr: text(formData, "tplBirthdayAr"),
    tplBirthdayFr: text(formData, "tplBirthdayFr"),
    tplReferralAr: text(formData, "tplReferralAr"),
    tplReferralFr: text(formData, "tplReferralFr"),
    tplRewardAr: text(formData, "tplRewardAr"),
    tplRewardFr: text(formData, "tplRewardFr"),
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (typeof key === "string" && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { error: "invalid_setup", fieldErrors };
  }
  const data = parsed.data;
  const phone = normalizeAlgerianPhone(data.phone);
  const whatsapp = normalizeAlgerianPhone(data.whatsapp);
  if (!phone || !whatsapp) {
    return { error: "invalid_phone", fieldErrors: { phone: !phone ? "invalid_phone" : "", whatsapp: !whatsapp ? "invalid_phone" : "" } };
  }
  const giftValue = data.giftValue ? parseAmountDa(data.giftValue) : null;
  if (data.giftValue && giftValue === null) {
    return { error: "invalid_amount", fieldErrors: { giftValue: "invalid_amount" } };
  }

  const arBullets = data.offerBulletsAr.split("\n").map((line) => line.trim()).filter(Boolean);
  const frBullets = data.offerBulletsFr.split("\n").map((line) => line.trim()).filter(Boolean);
  const offerBullets = arBullets.map((ar, index) => ({ ar, fr: frBullets[index] ?? ar }));

  const templateKeys: Array<{ key: TemplateKey; ar: string; fr: string }> = [
    { key: "nudge", ar: data.tplNudgeAr, fr: data.tplNudgeFr },
    { key: "expiry", ar: data.tplExpiryAr, fr: data.tplExpiryFr },
    { key: "care", ar: data.tplCareAr, fr: data.tplCareFr },
    { key: "birthday", ar: data.tplBirthdayAr, fr: data.tplBirthdayFr },
    { key: "referral", ar: data.tplReferralAr, fr: data.tplReferralFr },
    { key: "reward", ar: data.tplRewardAr, fr: data.tplRewardFr },
  ];
  const templates = { ...current.templates };
  for (const template of templateKeys) {
    templates[template.key] = { ar: template.ar, fr: template.fr };
  }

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
      mapUrl: data.mapUrl || null,
      proofRating: data.proofConfirmed ? data.proofRating || null : null,
      proofCustomers: data.proofConfirmed ? data.proofCustomers ?? null : null,
      proofConfirmed: data.proofConfirmed,
      deliveryNoteAr: data.deliveryNoteAr || null,
      deliveryNoteFr: data.deliveryNoteFr || null,
      depositNoteAr: data.depositNoteAr || null,
      depositNoteFr: data.depositNoteFr || null,
      offerTitleAr: data.offerTitleAr,
      offerTitleFr: data.offerTitleFr,
      offerSubtitleAr: data.offerSubtitleAr,
      offerSubtitleFr: data.offerSubtitleFr,
      offerTermsAr: data.offerTermsAr,
      offerTermsFr: data.offerTermsFr,
      offerBullets,
      giftNameAr: data.giftNameAr,
      giftNameFr: data.giftNameFr,
      giftValueDa: giftValue,
      voucherHours: data.voucherHours,
      pointsPer100Da: data.pointsPer100Da,
      referralPoints: data.referralPoints,
      birthdayOfferAr: data.birthdayOfferAr,
      birthdayOfferFr: data.birthdayOfferFr,
      quietStart: data.quietStart,
      quietEnd: data.quietEnd,
      templates,
      updatedAt: new Date(),
    })
    .where(eq(settings.id, 1));

  updateTag("settings");
  refresh();
  return { success: true };
}

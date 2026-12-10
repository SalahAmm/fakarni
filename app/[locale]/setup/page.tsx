import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { SetupForm, type SetupCopy, type SetupDefaults } from "@/components/admin/setup-form";
import { SHOP_DEFAULTS } from "@/config/shop-defaults";
import { getSettingsRow } from "@/lib/db/queries/public";
import { canOpenSetup } from "@/lib/env";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Installation",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function SetupPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ key?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  const settings = await getSettingsRow();
  if (settings) notFound();

  const { key } = await searchParams;
  if (!canOpenSetup(key ?? null)) {
    return (
      <div className="container-page flex min-h-dvh items-center justify-center py-12">
        <div className="w-full max-w-xl rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">
            {dict.brand.name}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
            {dict.admin.setup.keyRequiredTitle}
          </h1>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">
            {dict.admin.setup.keyRequiredBody}
          </p>
          <Link
            href={`/${locale}`}
            className="mt-6 inline-flex h-11 items-center rounded-xl border border-border bg-background px-4 text-sm font-semibold text-foreground"
          >
            {dict.card.backHome}
          </Link>
        </div>
      </div>
    );
  }

  const defaults: SetupDefaults = {
    shopNameAr: SHOP_DEFAULTS.shopNameAr,
    shopNameFr: SHOP_DEFAULTS.shopNameFr,
    addressAr: SHOP_DEFAULTS.addressAr,
    addressFr: SHOP_DEFAULTS.addressFr,
    wilaya: SHOP_DEFAULTS.wilaya,
    phoneE164: SHOP_DEFAULTS.phoneE164,
    whatsappE164: SHOP_DEFAULTS.whatsappE164,
    mapUrl: SHOP_DEFAULTS.mapUrl,
    proofRating: SHOP_DEFAULTS.proofRating,
    proofCustomers: SHOP_DEFAULTS.proofCustomers,
    deliveryNoteAr: SHOP_DEFAULTS.deliveryNoteAr,
    deliveryNoteFr: SHOP_DEFAULTS.deliveryNoteFr,
    depositNoteAr: SHOP_DEFAULTS.depositNoteAr,
    depositNoteFr: SHOP_DEFAULTS.depositNoteFr,
    offerTitleAr: SHOP_DEFAULTS.offerTitleAr,
    offerTitleFr: SHOP_DEFAULTS.offerTitleFr,
    offerSubtitleAr: SHOP_DEFAULTS.offerSubtitleAr,
    offerSubtitleFr: SHOP_DEFAULTS.offerSubtitleFr,
    offerTermsAr: SHOP_DEFAULTS.offerTermsAr,
    offerTermsFr: SHOP_DEFAULTS.offerTermsFr,
    giftNameAr: SHOP_DEFAULTS.giftNameAr,
    giftNameFr: SHOP_DEFAULTS.giftNameFr,
    voucherHours: SHOP_DEFAULTS.voucherHours,
    pointsPer100Da: SHOP_DEFAULTS.pointsPer100Da,
    referralPoints: SHOP_DEFAULTS.referralPoints,
    quietStart: SHOP_DEFAULTS.quietStart,
    quietEnd: SHOP_DEFAULTS.quietEnd,
  };

  const copy: SetupCopy = {
    title: dict.admin.setup.title,
    subtitle: dict.admin.setup.subtitle,
    step1: dict.admin.setup.step1,
    step2: dict.admin.setup.step2,
    step3: dict.admin.setup.step3,
    shopNameAr: dict.admin.settings.shopNameAr,
    shopNameFr: dict.admin.settings.shopNameFr,
    addressAr: dict.admin.settings.addressAr,
    addressFr: dict.admin.settings.addressFr,
    wilaya: dict.admin.settings.wilaya,
    phone: dict.admin.settings.phone,
    whatsapp: dict.admin.settings.whatsapp,
    mapUrl: dict.admin.settings.mapUrl,
    proofRating: dict.admin.settings.proofRating,
    proofCustomers: dict.admin.settings.proofCustomers,
    deliveryNoteAr: dict.admin.settings.deliveryNoteAr,
    deliveryNoteFr: dict.admin.settings.deliveryNoteFr,
    depositNoteAr: dict.admin.settings.depositNoteAr,
    depositNoteFr: dict.admin.settings.depositNoteFr,
    offerTitleAr: dict.admin.settings.offerTitleAr,
    offerTitleFr: dict.admin.settings.offerTitleFr,
    offerSubtitleAr: dict.admin.settings.offerSubtitleAr,
    offerSubtitleFr: dict.admin.settings.offerSubtitleFr,
    offerTermsAr: dict.admin.settings.offerTermsAr,
    offerTermsFr: dict.admin.settings.offerTermsFr,
    giftNameAr: dict.admin.settings.giftNameAr,
    giftNameFr: dict.admin.settings.giftNameFr,
    voucherHours: dict.admin.settings.voucherHours,
    pointsRate: dict.admin.settings.pointsRate,
    referralPoints: dict.admin.settings.referralPoints,
    quietStart: dict.admin.settings.quietStart,
    quietEnd: dict.admin.settings.quietEnd,
    pin: dict.admin.pin,
    newPin: dict.admin.settings.newPin,
    confirmPin: dict.admin.settings.confirmPin,
    pinHint: dict.admin.setup.pinHint,
    confirmPledge: dict.admin.setup.confirmPledge,
    importCatalog: dict.admin.setup.importCatalog,
    importHint: dict.admin.setup.importHint,
    finish: dict.admin.setup.finish,
    finishing: dict.admin.setup.finishing,
    errors: dict.errors,
  };

  return (
    <div className="container-page py-10 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">
              {dict.brand.name}
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              {dict.admin.setup.title}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {dict.admin.setup.subtitle}
            </p>
          </div>
          <Link href={`/${locale}`} className="text-sm text-muted-foreground hover:text-foreground">
            {dict.card.backHome}
          </Link>
        </div>
        <SetupForm locale={locale} setupKey={key ?? null} defaults={defaults} copy={copy} />
      </div>
    </div>
  );
}

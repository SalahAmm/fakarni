import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AppSetupForm } from "@/components/admin/app-setup-form";
import { SHOP_DEFAULTS } from "@/config/shop-defaults";
import { getSettingsRow } from "@/lib/db/queries/public";
import { canOpenSetup } from "@/lib/env";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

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
  const copy = getOwnerCopy(locale);
  const settings = await getSettingsRow();
  if (settings) notFound();

  const { key } = await searchParams;
  if (!canOpenSetup(key ?? null)) {
    return (
      <div className="app-shell flex min-h-dvh items-center justify-center bg-chalk px-4">
        <div className="w-full max-w-md rounded-[4px] border border-border bg-card p-5">
          <p className="text-[11px] font-semibold leading-4 text-muted-foreground">{copy.setup.title}</p>
          <h1 className="mt-1 text-[22px] font-semibold leading-[30px] text-foreground">{copy.setup.keyTitle}</h1>
          <p className="mt-2 text-[13px] leading-5 text-muted-foreground">{copy.setup.keyBody}</p>
          <Link href={`/${locale}/claim`} className="mt-5 inline-flex h-12 items-center rounded-none bg-tape px-4 text-[13px] font-semibold text-primary-foreground">
            {copy.common.back}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell min-h-dvh bg-chalk px-4 py-6">
      <div className="mx-auto w-full max-w-[480px]">
        <p className="text-[11px] font-semibold leading-4 text-muted-foreground">{copy.setup.title}</p>
        <h1 className="mt-1 text-[22px] font-semibold leading-[30px] text-foreground">{copy.setup.title}</h1>
        <p className="mt-1 text-[13px] leading-5 text-muted-foreground">{copy.setup.subtitle}</p>
        <div className="mt-5">
          <AppSetupForm
            locale={locale}
            setupKey={key ?? null}
            values={{
              shopNameAr: SHOP_DEFAULTS.shopNameAr,
              shopNameFr: SHOP_DEFAULTS.shopNameFr,
              addressAr: SHOP_DEFAULTS.addressAr,
              addressFr: SHOP_DEFAULTS.addressFr,
              wilaya: SHOP_DEFAULTS.wilaya,
              phone: SHOP_DEFAULTS.phoneE164,
              whatsapp: SHOP_DEFAULTS.whatsappE164,
              offerTitleAr: SHOP_DEFAULTS.offerTitleAr,
              offerTitleFr: SHOP_DEFAULTS.offerTitleFr,
              offerSubtitleAr: SHOP_DEFAULTS.offerSubtitleAr,
              offerSubtitleFr: SHOP_DEFAULTS.offerSubtitleFr,
              offerTermsAr: SHOP_DEFAULTS.offerTermsAr,
              offerTermsFr: SHOP_DEFAULTS.offerTermsFr,
              giftNameAr: SHOP_DEFAULTS.giftNameAr,
              giftNameFr: SHOP_DEFAULTS.giftNameFr,
              voucherHours: String(SHOP_DEFAULTS.voucherHours),
            }}
          />
        </div>
      </div>
    </div>
  );
}

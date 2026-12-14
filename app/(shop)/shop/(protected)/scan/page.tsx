import type { Metadata } from "next";

import { ScanConsole } from "@/components/owner/scan-console";
import { PageTitle } from "@/components/system/stat-tile";
import { requireAdmin } from "@/lib/auth/guard";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

import { lookupCustomerAction, type OwnerCustomer } from "../actions";

export const metadata: Metadata = { title: "Scanner", robots: { index: false } };

export default async function ScanPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string; phone?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getCopy(locale);
  const settings = await requireAdmin(locale);
  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;

  const { token, phone } = await searchParams;
  let initialCustomer: OwnerCustomer | null = null;
  let initialError: string | null = null;

  if (token || phone) {
    const result = await lookupCustomerAction({ locale, token, phone });
    if (result.ok) {
      initialCustomer = result.customer;
    } else {
      initialError =
        result.error === "not_found"
          ? (token ? copy.scan.notFound : copy.scan.searchEmpty)
          : result.error === "invalid_phone"
            ? copy.claim.errPhone
            : copy.scan.invalid;
    }
  }

  return (
    <div className="space-y-3">
      <PageTitle title={copy.scan.title} subtitle={copy.scan.aim} />
      <ScanConsole
        locale={locale}
        shopName={shopName}
        initialCustomer={initialCustomer}
        initialError={initialError}
      />
    </div>
  );
}

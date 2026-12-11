import type { Metadata } from "next";
import Link from "next/link";
import { Printer } from "lucide-react";

import { AppPinForm } from "@/components/admin/app-pin-form";
import { AppSettingsForm } from "@/components/admin/app-settings-form";
import { requireAdmin } from "@/lib/auth/guard";
import { getSettingsRow } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

export const metadata: Metadata = { title: "Réglages", robots: { index: false } };

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  await requireAdmin(locale);
  const settings = await getSettingsRow();
  if (!settings) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{copy.settings.title}</h1>
        <Link href={`/${locale}/admin/poster`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground active:bg-secondary">
          <Printer className="size-3.5" aria-hidden="true" />
          {copy.settings.poster}
        </Link>
      </div>

      <AppSettingsForm
        locale={locale}
        values={{
          shopNameAr: settings.shopNameAr,
          shopNameFr: settings.shopNameFr,
          addressAr: settings.addressAr,
          addressFr: settings.addressFr,
          wilaya: settings.wilaya,
          phone: settings.phoneE164,
          whatsapp: settings.whatsappE164,
          offerTitleAr: settings.offerTitleAr,
          offerTitleFr: settings.offerTitleFr,
          offerSubtitleAr: settings.offerSubtitleAr,
          offerSubtitleFr: settings.offerSubtitleFr,
          offerTermsAr: settings.offerTermsAr,
          offerTermsFr: settings.offerTermsFr,
          giftNameAr: settings.giftNameAr,
          giftNameFr: settings.giftNameFr,
          voucherHours: String(settings.voucherHours),
        }}
      />

      <AppPinForm locale={locale} />

      <section className="rounded-[4px] border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">
          {locale === "ar" ? "بيانات الزوار" : "Données visiteurs"}
        </h2>
        <p className="mt-1 text-[12px] leading-5 text-muted-foreground">
          {locale === "ar"
            ? "صدّر نسخة CSV من قائمة الزوار. الحذف يتم من شاشة الزائر."
            : "Exportez une copie CSV. La suppression se fait depuis la fiche visiteur."}
        </p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/api/export/contacts"
          className="mt-3 inline-flex h-11 items-center rounded-none border border-tape px-3 text-[13px] font-semibold text-tape active:bg-tape/5"
        >
          {locale === "ar" ? "تحميل CSV" : "Télécharger le CSV"}
        </a>
      </section>
    </div>
  );
}

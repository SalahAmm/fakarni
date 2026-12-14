import type { Metadata } from "next";
import Link from "next/link";
import { Download, Printer, Users } from "lucide-react";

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

  const t =
    locale === "ar"
      ? {
          title: "الإعدادات",
          visitors: "الزوار",
          dataTitle: "بيانات الزوار",
          dataBody:
            "صدّر نسخة CSV من قائمة الزوار. الحذف يتم من شاشة الزائر — افتح الزائر ثم «حذف الزائر».",
          export: "تحميل CSV",
          openVisitors: "افتح الزوار",
          securityHint: "الرمز يتقفل تلقائياً في الخلفية. ما كانش استرجاع من التطبيق.",
        }
      : {
          title: "Réglages",
          visitors: "Visiteurs",
          dataTitle: "Données visiteurs",
          dataBody:
            "Exportez une copie CSV. La suppression se fait depuis la fiche visiteur — ouvrez le visiteur puis « Supprimer le visiteur ».",
          export: "Télécharger le CSV",
          openVisitors: "Ouvrir les visiteurs",
          securityHint: "Verrouillage automatique en arrière-plan. Aucune récupération dans l’app.",
        };

  return (
    <div className="space-y-4 pb-1">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold leading-8 text-foreground">{t.title}</h1>
          <p className="text-[12px] leading-5 text-muted-foreground">{copy.settings.shopSection}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href={`/${locale}/admin/visitors`}
            aria-label={t.visitors}
            className="inline-flex size-11 items-center justify-center border border-foreground/20 bg-card text-foreground/70 active:bg-muted"
          >
            <Users className="size-5" aria-hidden="true" strokeWidth={1.7} />
          </Link>
          <Link
            href={`/${locale}/admin/poster`}
            className="inline-flex h-11 items-center gap-1.5 border border-foreground/20 bg-card px-2.5 text-[12px] font-semibold text-foreground active:bg-muted"
          >
            <Printer className="size-4" aria-hidden="true" strokeWidth={1.7} />
            {copy.settings.poster}
          </Link>
        </div>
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
          giftStock: String(settings.giftStock),
          promiseEnabled: settings.promiseEnabled,
          openTime: settings.openTime.slice(0, 5),
          closeTime: settings.closeTime.slice(0, 5),
          promiseSlotHour: String(settings.promiseSlotHour),
          promiseReminderMinutes: String(settings.promiseReminderMinutes),
        }}
      />

      <AppPinForm locale={locale} />

      <section
        id="data"
        aria-labelledby="settings-data-title"
        className="sheet-shadow scroll-mt-4 rounded-[20px] border border-border bg-card p-4"
      >
        <h2 id="settings-data-title" className="text-[14px] font-semibold text-foreground">
          {t.dataTitle}
        </h2>
        <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{t.dataBody}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {/* API route returns a CSV attachment; a plain anchor is the correct control. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/api/export/contacts"
            className="inline-flex h-12 items-center gap-1.5 border border-tape bg-tape/5 px-3 text-[13px] font-semibold text-tape active:bg-tape/10"
          >
            <Download className="size-4" aria-hidden="true" strokeWidth={1.8} />
            {t.export}
          </a>
          <Link
            href={`/${locale}/admin/visitors`}
            className="inline-flex h-12 items-center border border-foreground/20 px-3 text-[13px] font-semibold text-foreground active:bg-muted"
          >
            {t.openVisitors}
          </Link>
        </div>
        <p className="mt-2 text-[11px] leading-5 text-muted-foreground/80">
          {t.securityHint}
        </p>
      </section>
    </div>
  );
}

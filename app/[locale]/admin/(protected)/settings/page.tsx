import type { Metadata } from "next";
import Link from "next/link";

/* eslint-disable @next/next/no-html-link-for-pages -- Download endpoints must stay real anchors. */

import { PinForm } from "@/components/admin/pin-form";
import { SettingsForm, type SettingsValues } from "@/components/admin/settings-form";
import { requireAdmin } from "@/lib/auth/guard";
import { getSettingsRow } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { DEFAULT_TEMPLATES, type TemplateKey } from "@/lib/domain/templates";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Réglages", robots: { index: false } };

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  await requireAdmin(locale);
  const settings = await getSettingsRow();
  if (!settings) return null;

  const templates: Record<string, { ar: string; fr: string }> = {};
  for (const key of Object.keys(DEFAULT_TEMPLATES) as TemplateKey[]) {
    templates[key] = settings.templates[key] ?? DEFAULT_TEMPLATES[key];
  }

  const values: SettingsValues = {
    shopNameAr: settings.shopNameAr,
    shopNameFr: settings.shopNameFr,
    addressAr: settings.addressAr,
    addressFr: settings.addressFr,
    wilaya: settings.wilaya,
    phoneE164: settings.phoneE164,
    whatsappE164: settings.whatsappE164,
    mapUrl: settings.mapUrl ?? "",
    proofRating: settings.proofRating ?? "",
    proofCustomers: settings.proofCustomers ? String(settings.proofCustomers) : "",
    proofConfirmed: settings.proofConfirmed,
    deliveryNoteAr: settings.deliveryNoteAr ?? "",
    deliveryNoteFr: settings.deliveryNoteFr ?? "",
    depositNoteAr: settings.depositNoteAr ?? "",
    depositNoteFr: settings.depositNoteFr ?? "",
    offerTitleAr: settings.offerTitleAr,
    offerTitleFr: settings.offerTitleFr,
    offerSubtitleAr: settings.offerSubtitleAr,
    offerSubtitleFr: settings.offerSubtitleFr,
    offerTermsAr: settings.offerTermsAr,
    offerTermsFr: settings.offerTermsFr,
    offerBulletsAr: settings.offerBullets.map((bullet) => bullet.ar).join("\n"),
    offerBulletsFr: settings.offerBullets.map((bullet) => bullet.fr).join("\n"),
    giftNameAr: settings.giftNameAr,
    giftNameFr: settings.giftNameFr,
    giftValue: settings.giftValueDa ? String(settings.giftValueDa) : "",
    voucherHours: String(settings.voucherHours),
    pointsPer100Da: String(settings.pointsPer100Da),
    referralPoints: String(settings.referralPoints),
    birthdayOfferAr: settings.birthdayOfferAr,
    birthdayOfferFr: settings.birthdayOfferFr,
    quietStart: String(settings.quietStart),
    quietEnd: String(settings.quietEnd),
    templates,
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {dict.admin.settings.title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{dict.admin.setup.subtitle}</p>
      </div>

      <SettingsForm locale={locale} values={values} dict={dict} />

      <PinForm
        locale={locale}
        copy={{
          currentPin: dict.admin.settings.currentPin,
          newPin: dict.admin.settings.newPin,
          confirmPin: dict.admin.settings.confirmPin,
          changePin: dict.admin.settings.changePin,
          saved: dict.admin.settings.pinChanged,
          errors: dict.errors,
        }}
      />

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-bold text-foreground">{dict.admin.settings.dataSection}</h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{dict.admin.settings.exportHint}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href="/api/export/contacts?filter=all&format=vcf" className="inline-flex h-10 items-center rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent">
            {dict.admin.settings.exportVcard}
          </a>
          <a href="/api/export/contacts?filter=all&format=csv" className="inline-flex h-10 items-center rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent">
            {dict.admin.settings.exportCsv}
          </a>
          <a href="/api/export/backup" className="inline-flex h-10 items-center rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent">
            {dict.admin.settings.backup}
          </a>
        </div>
      </section>

      <p className="text-sm">
        <Link href={`/${locale}/admin`} className="font-semibold text-brand hover:underline">
          {dict.admin.nav.dashboard}
        </Link>
      </p>
    </div>
  );
}

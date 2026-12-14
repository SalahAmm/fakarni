import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  Download,
  Lock,
  Palette,
  Printer,
  ShieldCheck,
  Users,
} from "lucide-react";

import packageJson from "@/package.json";
import { SettingsGroupForm } from "@/components/owner/settings-form";
import { SettingsSecurityForm } from "@/components/owner/settings-security";
import { ThemeToggle } from "@/components/system/theme-toggle";
import { lockAdminAction } from "@/lib/actions/auth";
import { requireAdmin } from "@/lib/auth/guard";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { getCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { title: "Réglages", robots: { index: false } };

function SettingsGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[20px] bg-card">
      <h2 className="px-4 pt-3 pb-2 text-footnote font-semibold text-muted-foreground">
        {title}
      </h2>
      <div className="px-4 pb-4">{children}</div>
    </section>
  );
}

function InfoRow({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 border-t border-separator/60 py-1.5 first:border-t-0">
      <span className="text-footnote text-muted-foreground">{label}</span>
      {value ? (
        <span className="text-end text-footnote font-medium text-foreground">
          {value}
        </span>
      ) : null}
    </div>
  );
}

/** Only http(s) map links are rendered; anything else is ignored. */
function safeHttpUrl(value: string | null): string | null {
  return value && /^https?:\/\//i.test(value) ? value : null;
}

function hostOf(value: string): string {
  try {
    return new URL(value).host;
  } catch {
    return value;
  }
}

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getCopy(locale);
  const settings = await requireAdmin(locale);

  const localPhone = formatAlgerianPhoneLocal(settings.phoneE164);
  const localWhatsapp = formatAlgerianPhoneLocal(settings.whatsappE164);
  const mapUrl = safeHttpUrl(settings.mapUrl);
  const promiseHidden: Record<string, string> = {
    openTime: settings.openTime.slice(0, 5),
    closeTime: settings.closeTime.slice(0, 5),
    promiseSlotHour: String(settings.promiseSlotHour),
    promiseReminderMinutes: String(settings.promiseReminderMinutes),
    ...(settings.promiseEnabled ? { promiseEnabled: "on" } : {}),
  };
  const giftFieldValues: Record<string, string> = {
    giftNameAr: settings.giftNameAr,
    giftNameFr: settings.giftNameFr,
    offerTitleAr: settings.offerTitleAr,
    offerTitleFr: settings.offerTitleFr,
    offerSubtitleAr: settings.offerSubtitleAr,
    offerSubtitleFr: settings.offerSubtitleFr,
    offerTermsAr: settings.offerTermsAr,
    offerTermsFr: settings.offerTermsFr,
    voucherHours: String(settings.voucherHours),
  };
  const shopFieldValues: Record<string, string> = {
    shopNameAr: settings.shopNameAr,
    shopNameFr: settings.shopNameFr,
    addressAr: settings.addressAr,
    addressFr: settings.addressFr,
    wilaya: settings.wilaya,
    phone: localPhone,
    whatsapp: localWhatsapp,
  };
  /** A group's form carries every value it does not show as a hidden input. */
  const shopGroupHidden = {
    ...giftFieldValues,
    wilaya: settings.wilaya,
    ...promiseHidden,
  };
  const giftGroupHidden = { ...shopFieldValues, ...promiseHidden };

  return (
    <div className="space-y-3">
      <h1 className="pt-1 pb-1 text-title-1 font-semibold text-foreground">
        {copy.settings.title}
      </h1>

      <SettingsGroup title={copy.settings.sections.shop}>
        <SettingsGroupForm
          locale={locale}
          idPrefix="shop"
          hidden={shopGroupHidden}
          fields={[
            {
              name: "shopNameAr",
              label: copy.settings.shop.name,
              value: settings.shopNameAr,
              dir: "rtl",
              lang: "AR",
            },
            {
              name: "shopNameFr",
              label: copy.settings.shop.name,
              value: settings.shopNameFr,
              dir: "ltr",
              lang: "FR",
            },
            {
              name: "addressAr",
              label: copy.settings.shop.address,
              value: settings.addressAr,
              dir: "rtl",
              lang: "AR",
            },
            {
              name: "addressFr",
              label: copy.settings.shop.address,
              value: settings.addressFr,
              dir: "ltr",
              lang: "FR",
            },
            {
              name: "phone",
              label: copy.settings.shop.phone,
              value: localPhone,
              type: "tel",
              dir: "ltr",
            },
            {
              name: "whatsapp",
              label: copy.settings.shop.whatsapp,
              value: localWhatsapp,
              type: "tel",
              dir: "ltr",
            },
          ]}
        />
        {mapUrl ? (
          <div className="mt-3 border-t border-separator/60 pt-2">
            <InfoRow
              label={copy.settings.shop.map}
              value={
                <a
                  href={mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand"
                  dir="ltr"
                >
                  {hostOf(mapUrl)}
                </a>
              }
            />
          </div>
        ) : null}
      </SettingsGroup>

      <SettingsGroup title={copy.settings.sections.gift}>
        <SettingsGroupForm
          locale={locale}
          idPrefix="gift"
          hidden={giftGroupHidden}
          fields={[
            {
              name: "giftNameAr",
              label: copy.settings.gift.name,
              value: settings.giftNameAr,
              dir: "rtl",
              lang: "AR",
            },
            {
              name: "giftNameFr",
              label: copy.settings.gift.name,
              value: settings.giftNameFr,
              dir: "ltr",
              lang: "FR",
            },
            {
              name: "offerTitleAr",
              label: copy.settings.gift.offerTitle,
              value: settings.offerTitleAr,
              dir: "rtl",
              lang: "AR",
            },
            {
              name: "offerTitleFr",
              label: copy.settings.gift.offerTitle,
              value: settings.offerTitleFr,
              dir: "ltr",
              lang: "FR",
            },
            {
              name: "offerSubtitleAr",
              label: copy.settings.gift.subtitle,
              value: settings.offerSubtitleAr,
              type: "textarea",
              dir: "rtl",
              lang: "AR",
            },
            {
              name: "offerSubtitleFr",
              label: copy.settings.gift.subtitle,
              value: settings.offerSubtitleFr,
              type: "textarea",
              dir: "ltr",
              lang: "FR",
            },
            {
              name: "offerTermsAr",
              label: copy.settings.gift.terms,
              value: settings.offerTermsAr,
              type: "textarea",
              dir: "rtl",
              lang: "AR",
            },
            {
              name: "offerTermsFr",
              label: copy.settings.gift.terms,
              value: settings.offerTermsFr,
              type: "textarea",
              dir: "ltr",
              lang: "FR",
            },
          ]}
        />
        <div className="mt-3 border-t border-separator/60 pt-3">
          <InfoRow
            label={copy.settings.gift.duration}
            value={
              <>
                {copy.settings.gift.durationValue}
                <span className="ms-1.5 text-caption font-normal text-muted-foreground">
                  {copy.settings.gift.durationFixed}
                </span>
              </>
            }
          />
          <InfoRow label={copy.settings.reminder.push} value={copy.settings.reminder.lead} />
          <InfoRow label={copy.settings.reminder.whatsapp} />
          <InfoRow label={copy.settings.reminder.quiet} />
        </div>
      </SettingsGroup>

      <SettingsGroup title={copy.settings.sections.appearance}>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-callout font-medium text-foreground">
            <Palette className="size-4 text-muted-foreground" aria-hidden="true" strokeWidth={1.8} />
            {copy.settings.appearance.label}
          </span>
          <ThemeToggle
            labels={{
              label: copy.settings.appearance.label,
              system: copy.settings.appearance.system,
              light: copy.settings.appearance.light,
              dark: copy.settings.appearance.dark,
            }}
          />
        </div>
      </SettingsGroup>

      <SettingsGroup title={copy.settings.sections.security}>
        <div className="mb-3 flex items-center gap-2 text-callout font-medium text-foreground">
          <ShieldCheck className="size-4 text-muted-foreground" aria-hidden="true" strokeWidth={1.8} />
          {copy.settings.security.pin}
        </div>
        <SettingsSecurityForm locale={locale} />
        <form action={lockAdminAction} className="mt-2">
          <button
            type="submit"
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-fill text-callout font-semibold text-foreground active:bg-overlay-press"
          >
            <Lock className="size-4" aria-hidden="true" strokeWidth={1.8} />
            {copy.settings.security.lock}
          </button>
        </form>
      </SettingsGroup>

      <SettingsGroup title={copy.settings.sections.data}>
        {/* API route returns a CSV attachment; a plain anchor is correct. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/api/export/contacts"
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-primary text-callout font-semibold text-primary-foreground active:bg-primary-pressed"
        >
          <Download className="size-4" aria-hidden="true" strokeWidth={1.8} />
          {copy.settings.data.export}
        </a>
        <div className="mt-2 space-y-2">
          <Link
            href={`/${locale}/admin/visitors`}
            className="flex min-h-11 items-center gap-2 text-footnote font-semibold text-brand active:bg-overlay-press"
          >
            <Users className="size-4" aria-hidden="true" strokeWidth={1.8} />
            {copy.settings.data.delete}
          </Link>
          <Link
            href={`/${locale}/privacy`}
            className="flex min-h-11 items-center text-footnote font-semibold text-brand active:bg-overlay-press"
          >
            {copy.settings.data.privacy}
          </Link>
        </div>
      </SettingsGroup>

      <SettingsGroup title={copy.settings.sections.poster}>
        <Link
          href={`/${locale}/admin/poster`}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-fill text-callout font-semibold text-foreground active:bg-overlay-press"
        >
          <Printer className="size-4" aria-hidden="true" strokeWidth={1.8} />
          {copy.settings.poster.print}
        </Link>
        <p className="mt-2 text-footnote text-muted-foreground">
          {copy.settings.poster.hint}
        </p>
        <p className="text-caption text-muted-foreground">
          {copy.settings.poster.test}
        </p>
      </SettingsGroup>

      <SettingsGroup title={copy.settings.sections.about}>
        <InfoRow
          label={copy.settings.about.version.replace("{version}", packageJson.version)}
        />
        <Link
          href={`/${locale}/privacy`}
          className="flex min-h-11 items-center text-footnote font-semibold text-brand active:bg-overlay-press"
        >
          {copy.settings.about.privacy}
        </Link>
      </SettingsGroup>
    </div>
  );
}

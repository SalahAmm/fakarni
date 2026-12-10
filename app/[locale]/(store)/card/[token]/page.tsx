import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, CalendarDays, Gift, QrCode, Sparkles, Star } from "lucide-react";

import { CardActions } from "@/components/store/card-actions";
import { Countdown } from "@/components/store/countdown";
import { EventTracker } from "@/components/store/event-tracker";
import { InstallGuide } from "@/components/store/install-guide";
import { PushOptIn } from "@/components/store/push-opt-in";
import { getPublicSettings } from "@/lib/db/queries/public";
import { getCustomerByToken } from "@/lib/db/queries/customers";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatPoints } from "@/lib/domain/money";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { remainingHoursLabel } from "@/lib/domain/time";
import { shopUrl } from "@/lib/domain/urls";
import { getDictionary } from "@/lib/i18n";
import { qrSvg } from "@/lib/qr";

export const metadata: Metadata = {
  title: "Carte VIP",
  robots: { index: false, follow: false },
};

export default async function CardPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale: rawLocale, token } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  const settings = await getPublicSettings();
  if (!settings) return null;

  const customer = await getCustomerByToken(token);
  if (!customer) notFound();

  const activeVouchers = customer.vouchers.filter((voucher) => voucher.state === "active");
  const cardLink = shopUrl(locale).replace(/\/$/, "") + `/card/${customer.publicToken}`;
  const qr = await qrSvg(cardLink, 220, "#1d1915", "#fffdf9");
  const referralUrl = `${shopUrl(locale).replace(/\/$/, "")}/claim?ref=${encodeURIComponent(customer.referralCode)}`;
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  const backHref = `/${locale}`;

  return (
    <div className="container-page py-6 sm:py-10">
      <EventTracker type="card_view" />
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Link href={backHref} className="text-sm font-medium text-muted-foreground hover:text-foreground">
            {dict.card.backHome}
          </Link>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
            {dict.brand.name}
          </span>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
          <section className="relative overflow-hidden rounded-[1.75rem] bg-primary p-5 text-primary-foreground shadow-sm sm:p-7">
            <div className="pointer-events-none absolute -end-16 -top-16 size-48 rounded-full bg-gold/15 blur-2xl" />
            <div className="relative flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
                  {settings.shopName[locale]}
                </p>
                <p className="mt-1 text-xs text-primary-foreground/65">{dict.card.title}</p>
              </div>
              <span className="rounded-full border border-gold/40 px-2.5 py-1 text-[10px] font-semibold text-gold">
                {customer.stage === "buyer" ? dict.card.buyer : dict.card.visitor}
              </span>
            </div>

            <div className="relative mt-6 flex items-start justify-between gap-5">
              <div className="min-w-0">
                <h1 className="truncate text-2xl font-bold tracking-tight sm:text-3xl">
                  {customer.name}
                </h1>
                <p className="mt-1 text-xs text-primary-foreground/60" dir="ltr">
                  {formatAlgerianPhoneLocal(customer.phone)}
                </p>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-primary-foreground/8 px-3 py-2.5">
                    <p className="text-[10px] font-medium text-primary-foreground/60">
                      {dict.card.points}
                    </p>
                    <p className="mt-0.5 text-xl font-bold tabular text-gold">
                      {formatPoints(customer.points, locale)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-primary-foreground/8 px-3 py-2.5">
                    <p className="text-[10px] font-medium text-primary-foreground/60">
                      {dict.card.referral}
                    </p>
                    <p className="mt-0.5 text-xl font-bold tracking-[0.16em] text-primary-foreground">
                      {customer.referralCode}
                    </p>
                  </div>
                </div>
              </div>
              <div className="shrink-0 rounded-2xl bg-[#fffdf9] p-2 shadow-sm">
                <div
                  className="size-24 [&_svg]:size-full sm:size-32"
                  dangerouslySetInnerHTML={{ __html: qr }}
                />
              </div>
            </div>

            <div className="relative mt-5 flex items-center justify-between gap-3 border-t border-primary-foreground/15 pt-3 text-[10px] text-primary-foreground/55">
              <span>
                {dict.card.memberSince}{" "}
                {new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ-u-nu-latn" : "fr-DZ", {
                  dateStyle: "medium",
                  timeZone: "Africa/Algiers",
                }).format(new Date(customer.createdAt))}
              </span>
              <span dir="ltr">#{customer.publicToken.slice(0, 6)}</span>
            </div>
          </section>

          <div className="space-y-4">
            <section className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <Gift className="size-4 text-brand" aria-hidden="true" />
                  {dict.card.vouchers}
                </h2>
                <span className="text-xs text-muted-foreground">
                  {activeVouchers.length > 0
                    ? `${activeVouchers.length} ${dict.common.active}`
                    : dict.card.noVouchers}
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {activeVouchers.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border bg-muted/40 px-4 py-5 text-center text-sm leading-6 text-muted-foreground">
                    {dict.card.noVouchers}
                  </p>
                ) : (
                  activeVouchers.map((voucher) => (
                    <div key={voucher.id} className="rounded-xl border border-gold/30 bg-[#fff8eb] p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-foreground">{voucher.title[locale]}</p>
                          <p className="mt-1 text-xs leading-5 text-muted-foreground">
                            {voucher.description[locale]}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-md bg-brand px-2 py-1 text-[10px] font-bold text-brand-foreground">
                          {voucher.code}
                        </span>
                      </div>
                      <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-brand">
                        <CalendarDays className="size-3.5" aria-hidden="true" />
                        <Countdown
                          expiresAt={voucher.expiresAt}
                          locale={locale}
                          prefix={dict.card.expiresIn}
                          initialLabel={remainingHoursLabel(voucher.expiresAt, locale)}
                        />
                      </p>
                    </div>
                  ))
                )}
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-[11px] leading-5 text-muted-foreground">
                <QrCode className="size-3.5" aria-hidden="true" />
                {dict.card.scanHint}
              </p>
            </section>

            <PushOptIn
              token={customer.publicToken}
              vapidPublicKey={vapidPublicKey}
              copy={{
                pushTitle: dict.card.pushTitle,
                pushBody: dict.card.pushBody,
                pushCta: dict.card.pushCta,
                pushEnabled: dict.card.pushEnabled,
                pushBlocked: dict.card.pushBlocked,
                pushDeniedHelp: dict.card.pushDeniedHelp,
                iosTitle: dict.card.iosTitle,
                iosBody: dict.card.iosBody,
                iosStep1: dict.card.iosStep1,
                iosStep2: dict.card.iosStep2,
                iosStep3: dict.card.iosStep3,
              }}
            />

            <InstallGuide
              locale={locale}
              copy={{
                installTitle: dict.card.installTitle,
                installBody: dict.card.installBody,
                installCta: dict.card.installCta,
                close: dict.common.close,
              }}
            />

            <CardActions
              locale={locale}
              token={customer.publicToken}
              referralCode={customer.referralCode}
              referralUrl={referralUrl}
              shopName={settings.shopName[locale]}
              shopPhone={settings.whatsappE164}
              shopWhatsApp={settings.whatsappE164}
              copy={{
                referral: dict.card.referral,
                referralHint: dict.card.referralHint,
                shareWhatsapp: dict.card.shareWhatsapp,
                shopWhatsapp: dict.card.shopWhatsapp,
                copyCode: dict.card.copyCode,
                copied: dict.common.copied,
                clearDevice: dict.card.clearDevice,
                clearDeviceConfirm: dict.card.clearDeviceConfirm,
                logout: dict.card.logout,
              }}
            />

            <div className="rounded-2xl border border-border bg-muted/40 p-4 text-xs leading-5 text-muted-foreground">
              <p className="flex items-center gap-1.5 font-medium text-foreground">
                <Sparkles className="size-3.5 text-gold" aria-hidden="true" />
                {dict.card.offlineNote}
              </p>
              <p className="mt-2 flex items-center gap-1.5">
                <Star className="size-3.5 text-gold" aria-hidden="true" />
                {dict.card.pointsHint}
              </p>
              <p className="mt-2 flex items-center gap-1.5">
                <BadgeCheck className="size-3.5 text-primary" aria-hidden="true" />
                {dict.card.qrHint}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

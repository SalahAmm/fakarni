import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QrCode } from "lucide-react";

import { AppCardActions } from "@/components/app/app-card-actions";
import { PassTape } from "@/components/app/pass-tape";
import { PromisePanel } from "@/components/app/promise-panel";
import { PushOptIn } from "@/components/app/push-opt-in";
import { SpringIn } from "@/components/app/spring-in";
import { InstallCard } from "@/components/pwa/install-card";
import { InstallStep } from "@/components/pwa/install-step";
import { getPromiseOptions } from "@/lib/actions/promises";
import { getCustomerByToken } from "@/lib/db/queries/customers";
import { getPublicSettings } from "@/lib/db/queries/public";
import { displayCustomerName } from "@/lib/domain/customer-name";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { remainingHoursLabel } from "@/lib/domain/time";
import { cardUrl } from "@/lib/domain/urls";
import { getOwnerCopy } from "@/lib/i18n/owner";
import { qrSvg } from "@/lib/qr";

export const metadata: Metadata = {
  title: "Carte VIP",
  robots: { index: false, follow: false },
};

export default async function CardPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<{ promise?: string; install?: string }>;
}) {
  const { locale: rawLocale, token } = await params;
  const { promise: promiseResult } = await searchParams;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  const settings = await getPublicSettings();
  if (!settings) return null;
  const customer = await getCustomerByToken(token);
  if (!customer) notFound();

  const activeVoucher = customer.vouchers.find((voucher) => voucher.state === "active") ?? null;
  const lastVoucher = activeVoucher ?? customer.vouchers[0] ?? null;
  const link = cardUrl(locale, customer.publicToken);
  const qr = await qrSvg(link, 240, "#14151a", "#ffffff");
  const localPhone = formatAlgerianPhoneLocal(customer.phone);
  const expiredOrUsed = lastVoucher && lastVoucher.state !== "active";
  const promiseState = await getPromiseOptions(customer.publicToken);

  return (
    <div className="space-y-4 pb-2">
      <SpringIn>
        <section className="overflow-hidden rounded-[26px] border border-border bg-card sheet-shadow">
          {/* Sign plate */}
          <div className="flex items-center justify-between gap-3 bg-night px-5 py-4 text-white">
            <div className="min-w-0">
              <p className="truncate text-[12px] font-medium leading-5 text-white/70">
                {settings.shopName[locale]}
              </p>
              <p className="text-[11px] font-semibold leading-4 text-white/60">
                {customer.stage === "buyer" ? copy.card.buyer : copy.card.visitor} VIP
              </p>
            </div>
            <img
              src="/brand/plaque.webp"
              width={640}
              height={224}
              alt={settings.shopName[locale]}
              className="h-9 w-24 shrink-0 rounded-[10px] object-cover"
              loading="eager"
              decoding="async"
            />
          </div>

          <div className="px-5 pt-5">
            <p className="text-[12px] leading-5 text-muted-foreground">{copy.card.title}</p>
            <h1 className="mt-1 break-words text-[28px] font-semibold leading-9 text-foreground">
              {displayCustomerName(customer.name, locale)}
            </h1>
            <p className="mt-1 text-[15px] leading-6 text-muted-foreground tabular">
              <bdi dir="ltr">{localPhone}</bdi>
            </p>
          </div>

          <div className="mt-5 flex flex-col items-center px-5">
            <div className="rounded-[20px] border border-border bg-white p-4">
              <div className="size-[176px] [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} />
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-center text-[12px] leading-5 text-muted-foreground">
              <QrCode className="size-3.5 shrink-0" aria-hidden="true" />
              {copy.card.showQr}
            </p>
          </div>

          {activeVoucher ? (
            <PassTape
              expiresAt={activeVoucher.expiresAt}
              hours={settings.voucherHours}
              locale={locale}
              initialLabel={remainingHoursLabel(activeVoucher.expiresAt, locale)}
            />
          ) : (
            <div className="mt-5 border-t border-border px-5 py-5 text-center">
              <p className="text-[15px] font-semibold text-muted-foreground">
                {lastVoucher?.state === "used" ? copy.card.used : copy.card.expired}
              </p>
            </div>
          )}

          {/* Perforation into the gift stub */}
          <div className="border-t-2 border-dashed border-border px-5 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[12px] leading-5 text-muted-foreground">{copy.card.gift}</p>
                <p className="mt-0.5 text-[17px] font-semibold leading-6 text-foreground">
                  {lastVoucher ? lastVoucher.title[locale] : copy.card.noGift}
                </p>
                {lastVoucher ? (
                  <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground tabular" dir="ltr">
                    {lastVoucher.code}
                  </p>
                ) : null}
              </div>
              {expiredOrUsed ? (
                <span className="-rotate-[4deg] whitespace-nowrap rounded-full border-2 border-stamp px-2.5 py-1 text-[12px] font-semibold leading-4 text-stamp">
                  {lastVoucher?.state === "used" ? copy.card.used : copy.card.expired}
                </span>
              ) : null}
            </div>
          </div>
        </section>
      </SpringIn>

      {activeVoucher ? (
        <PushOptIn
          token={customer.publicToken}
          locale={locale}
          vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY}
        />
      ) : null}

      <InstallStep autoOpen={false} />
      <InstallCard />

      <PromisePanel
        locale={locale}
        token={customer.publicToken}
        state={promiseState}
        result={promiseResult}
      />

      <AppCardActions
        locale={locale}
        token={customer.publicToken}
        shopPhone={settings.whatsappE164}
        cardUrl={link}
      />

      <p className="px-1 pb-4 text-[12px] leading-5 text-muted-foreground">{copy.card.offline}</p>
    </div>
  );
}

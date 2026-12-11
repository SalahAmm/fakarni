import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QrCode } from "lucide-react";

import { AppCardActions } from "@/components/app/app-card-actions";
import { PassTape } from "@/components/app/pass-tape";
import { PromisePanel } from "@/components/app/promise-panel";
import { InstallGuide } from "@/components/store/install-guide";
import { getPromiseOptions } from "@/lib/actions/promises";
import { getCustomerByToken } from "@/lib/db/queries/customers";
import { getPublicSettings } from "@/lib/db/queries/public";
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
  searchParams: Promise<{ promise?: string }>;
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
  const qr = await qrSvg(link, 240, "#232840", "#ffffff");
  const localPhone = formatAlgerianPhoneLocal(customer.phone);
  const expiredOrUsed = lastVoucher && lastVoucher.state !== "active";
  const promiseState = await getPromiseOptions(customer.publicToken);

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-[4px] border border-border bg-card">
        <div className="h-[3px] w-full bg-tape" />
        <div className="flex h-9 items-center justify-between px-3">
          <img
            src="/brand/plaque.webp"
            width={640}
            height={224}
            alt={settings.shopName[locale]}
            className="h-7 w-20 object-contain object-left"
            loading="eager"
            decoding="async"
          />
          <span className="text-[11px] leading-4 text-muted-foreground">
            {customer.stage === "buyer" ? copy.card.buyer : copy.card.visitor} VIP
          </span>
        </div>

        <div className="px-3">
          <div className="border border-dashed border-thread px-3 py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] leading-4 text-muted-foreground">{copy.card.title}</p>
                <h1 className="mt-1 break-words text-[30px] font-semibold leading-[38px] text-foreground">
                  {customer.name}
                </h1>
                <p className="mt-1 text-[15px] leading-[22px] tabular text-foreground/75" dir="ltr">
                  {localPhone}
                </p>
              </div>
              <span className="mt-1 inline-block size-1.5 shrink-0 bg-thread" aria-hidden="true" />
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col items-center px-3">
          <div className="relative rounded-none border border-[#d8d9d8] bg-white p-3">
            <span className="absolute -left-1 -top-1 size-3 border-l border-t border-foreground/45" />
            <span className="absolute -right-1 -top-1 size-3 border-r border-t border-foreground/45" />
            <span className="absolute -bottom-1 -left-1 size-3 border-b border-l border-foreground/45" />
            <span className="absolute -bottom-1 -right-1 size-3 border-b border-r border-foreground/45" />
            <div className="size-[176px] [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} />
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-center text-[12px] leading-5 text-muted-foreground">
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
          <div className="border-t border-foreground/15 px-3 py-4 text-center">
            <p className="text-[13px] font-semibold text-muted-foreground">
              {lastVoucher?.state === "used" ? copy.card.used : copy.card.expired}
            </p>
          </div>
        )}

        <div className="border-t border-dashed border-foreground/30 px-3 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] leading-4 text-muted-foreground">{copy.card.gift}</p>
              <p className="mt-0.5 text-[16px] font-semibold leading-6 text-foreground">
                {lastVoucher ? lastVoucher.title[locale] : copy.card.noGift}
              </p>
              {lastVoucher ? (
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  {lastVoucher.code}
                </p>
              ) : null}
            </div>
            {expiredOrUsed ? (
              <span className="-rotate-[4deg] whitespace-nowrap border-[1.5px] border-stamp px-2 py-1 text-[12px] font-semibold leading-4 text-stamp">
                {lastVoucher?.state === "used" ? copy.card.used : copy.card.expired}
              </span>
            ) : null}
          </div>
        </div>
      </section>

      <PromisePanel
        locale={locale}
        token={customer.publicToken}
        state={promiseState}
        result={promiseResult}
      />

      <InstallGuide
        locale={locale}
        copy={{
          installTitle: copy.card.install,
          installBody: copy.card.installBody,
          installCta: copy.card.install,
          close: copy.common.close,
        }}
      />

      <AppCardActions
        locale={locale}
        token={customer.publicToken}
        shopPhone={settings.whatsappE164}
        cardUrl={link}
      />

      <p className="px-1 text-[12px] leading-5 text-muted-foreground">{copy.card.offline}</p>
    </div>
  );
}

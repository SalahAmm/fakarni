import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { InstallProvider } from "@/components/pwa/install-provider";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { InstallRow } from "@/components/customer/install-row";
import { DirectionProvider } from "@base-ui/react/direction-provider";import { ReminderIsland } from "@/components/customer/reminder-island";
import { ListGroup, ListRow } from "@/components/system/list";
import { NavBar } from "@/components/system/nav-bar";
import { QrCard } from "@/components/system/qr";
import { buttonVariants } from "@/components/system/button";
import { getCustomerByToken } from "@/lib/db/queries/customers";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, dirFor, isLocale, type Locale } from "@/lib/domain/locales";
import { maskPhone } from "@/lib/domain/phone";
import { hoursBetween } from "@/lib/domain/time";
import { cardUrl } from "@/lib/domain/urls";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { formatExpiry, formatRemainingHours, getCopy } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return {
    title: getCopy(locale).pass.title,
    robots: { index: false, follow: false },
  };
}

export default async function CardPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<{ welcome?: string; install?: string; promise?: string }>;
}) {
  const { locale: rawLocale, token } = await params;
  const { welcome, install } = await searchParams;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const settings = await getPublicSettings();
  const customer = await getCustomerByToken(token);
  if (!settings || !customer) notFound();

  const copy = getCopy(locale);
  const shopName = settings.shopName[locale];
  const giftName = settings.giftName[locale];
  const activeVoucher =
    customer.vouchers.find((voucher) => voucher.state === "active") ??
    customer.vouchers[0] ??
    null;
  const expiresAt = activeVoucher?.expiresAt ?? null;
  const hours = expiresAt ? hoursBetween(new Date(), expiresAt) : 0;
  const active = Boolean(expiresAt && hours > 0 && !activeVoucher?.usedAt);
  const qr = cardUrl(locale, customer.publicToken);
  const whatsappText = copy.pass.whatsappText.replace("{shop}", shopName);
  const whatsappLink = whatsappHref(settings.whatsappE164, whatsappText);
  const showWelcome = welcome === "1" || install === "1";

  return (
    <DirectionProvider direction={dirFor(locale)}>
      <ServiceWorkerRegister />
      <InstallProvider locale={locale}>
      <div className="min-h-dvh bg-background">
      <NavBar title={copy.pass.navTitle} />
      <main className="screen space-y-3">
        {showWelcome ? (
          <p className="rounded-[14px] bg-success-soft px-3.5 py-2.5 text-footnote font-medium text-success">
            {copy.pass.welcome}
          </p>
        ) : null}

        <section className="overflow-hidden rounded-[26px] bg-brand-deep p-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <p className="truncate text-footnote text-white/70">{shopName}</p>
            <span className="shrink-0 text-caption text-white/60">
              {customer.stage === "buyer" ? copy.pass.used : copy.pass.giftLabel}
            </span>
          </div>

          <h1 className="mt-2 break-words text-title-1 font-semibold text-white text-balance">
            {customer.name}
          </h1>
          <p className="num mt-0.5 text-callout text-white/75">
            {maskPhone(customer.phone)}
          </p>

          <div className="mt-4 flex flex-col items-center">
            <QrCard value={qr} size={190} />
            <p className="mt-3 text-center text-footnote text-white/80">
              {copy.pass.qrCaption}
            </p>
          </div>

          <div className="mt-4 flex items-end justify-between gap-3 border-t border-white/15 pt-3">
            <div className="min-w-0">
              <p className="text-footnote text-white/70">{copy.pass.giftLabel}</p>
              <p className="truncate text-body font-semibold text-white">{giftName}</p>
            </div>
            <div className="shrink-0 text-end">
              <p className="text-headline font-semibold text-white">
                {active
                  ? formatExpiry(locale, expiresAt as string)
                  : activeVoucher?.state === "used"
                    ? copy.pass.used
                    : copy.pass.expired}
              </p>
              {active ? (
                <p className="mt-0.5 text-footnote text-white/70">
                  {formatRemainingHours(locale, hours)}
                </p>
              ) : null}
            </div>
          </div>
        </section>

        {active ? null : (
          <div className="rounded-[20px] bg-card p-4 text-center">
            <p className="text-callout font-medium text-foreground">
              {activeVoucher?.state === "used"
                ? copy.pass.usedNote
                : copy.pass.expiredNote}
            </p>
            <Link
              href={`/${locale}/claim`}
              className={cn(buttonVariants({ variant: "secondary", size: "default" }), "mt-3")}
            >
              {copy.claim.cta}
            </Link>
          </div>
        )}

        <a
          href={whatsappLink}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ size: "lg" }), "w-full")}
        >
          {copy.pass.primary}
        </a>

        <ListGroup>
          <ListRow
            href={`/${locale}/card/${customer.publicToken}/gift`}
            title={copy.pass.giftRow}
            subtitle={giftName}
          />
          <ReminderIsland
            token={customer.publicToken}
            labels={{
              row: copy.pass.reminderRow,
              on: copy.pass.reminderOn,
              title: copy.reminder.title,
              body: copy.reminder.body,
              cta: copy.reminder.cta,
              enabled: copy.reminder.enabled,
              disable: copy.reminder.disable,
              ios: copy.reminder.ios,
              iosCta: copy.reminder.iosCta,
              denied: copy.reminder.denied,
              error: copy.reminder.error,
              later: copy.reminder.later,
              whatsappLabel: copy.reminder.whatsappCta,
              whatsappHref: whatsappLink,
            }}
          />
          <InstallRow token={customer.publicToken} label={copy.pass.installRow} />
          <ListRow href={`/${locale}/privacy`} title={copy.pass.privacyRow} />
        </ListGroup>
      </main>
      </div>
      </InstallProvider>
    </DirectionProvider>
  );
}

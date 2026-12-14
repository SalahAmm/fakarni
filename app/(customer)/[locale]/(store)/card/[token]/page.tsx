import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { DirectionProvider } from "@base-ui/react/direction-provider";

import { InstallRow } from "@/components/customer/install-row";
import { ReminderIsland } from "@/components/customer/reminder-island";
import { SuccessBeats } from "@/components/customer/success-beats";
import { InstallProvider } from "@/components/pwa/install-provider";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { buttonVariants } from "@/components/system/button";
import { ListGroup, ListRow } from "@/components/system/list";
import { NavBar, navActionClass } from "@/components/system/nav-bar";
import { Num } from "@/components/system/num";
import { QrCard } from "@/components/system/qr";
import { getCustomerByToken } from "@/lib/db/queries/customers";
import { getPublicSettings } from "@/lib/db/queries/public";
import { displayCustomerName } from "@/lib/domain/customer-name";
import {
  defaultLocale,
  dirFor,
  isLocale,
  otherLocale,
  switchLocalePath,
  type Locale,
} from "@/lib/domain/locales";
import { maskPhone } from "@/lib/domain/phone";
import { hoursBetween } from "@/lib/domain/time";
import { cardUrl } from "@/lib/domain/urls";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { writeFunnelEvent } from "@/lib/funnel/track";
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

/** `pass.expiresLabel` with the formatted expiry isolated for RTL prose. */
function ExpiryLabel({
  locale,
  expiresAt,
}: {
  locale: Locale;
  expiresAt: string;
}) {
  const template = getCopy(locale).pass.expiresLabel;
  const [before = "", after = ""] = template.split("{expiry}");
  return (
    <>
      {before}
      <Num>{formatExpiry(locale, expiresAt)}</Num>
      {after}
    </>
  );
}

export default async function CardPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<{ welcome?: string; install?: string }>;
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
  const customerName = displayCustomerName(customer.name, locale);

  // Latest visitor voucher decides the pass state. Active and expiring share
  // the live QR; expired and used never redirect anywhere that could loop.
  const voucher = customer.vouchers[0] ?? null;
  const state = voucher?.state ?? "none";
  const active = state === "active";
  const expiresAt = voucher?.expiresAt ?? null;
  const hours = expiresAt ? hoursBetween(new Date(), expiresAt) : 0;
  const remaining =
    active && expiresAt
      ? hours < 1
        ? copy.pass.remainingLessThanHour
        : formatRemainingHours(locale, hours)
      : null;

  const qr = cardUrl(locale, customer.publicToken);
  const whatsappText = copy.pass.whatsappText.replace("{shop}", shopName);
  const whatsappLink = whatsappHref(settings.whatsappE164, whatsappText);

  // `?welcome=1` is the claim-success beat; old `?install=1` links keep working.
  const showWelcome = welcome === "1" || install === "1";

  const switchTo = otherLocale(locale);
  const switchHref = switchLocalePath(`/${locale}/card/${customer.publicToken}`, switchTo);

  after(async () => {
    await writeFunnelEvent({
      type: "pass_view",
      customerId: customer.id,
      isTest: customer.isTest,
      props: { customerId: customer.id, voucherState: state, locale },
    });
  });

  const reminderRow = (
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
  );

  return (
    <DirectionProvider direction={dirFor(locale)}>
      <ServiceWorkerRegister />
      <InstallProvider locale={locale} token={customer.publicToken}>
        <div className="min-h-dvh bg-background">
          <NavBar
            title={copy.pass.navTitle}
            actions={
              <Link
                href={switchHref}
                prefetch={false}
                lang={switchTo}
                hrefLang={switchTo}
                aria-label={switchTo === "ar" ? "العربية" : "Français"}
                className={cn(navActionClass, "text-footnote font-semibold")}
              >
                {switchTo === "ar" ? "العربية" : "Français"}
              </Link>
            }
          />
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
                  {state === "used"
                    ? copy.pass.used
                    : state === "expired"
                      ? copy.pass.expired
                      : copy.pass.giftLabel}
                </span>
              </div>

              <h1 className="mt-2 break-words text-title-1 font-semibold text-white text-balance">
                {customerName}
              </h1>
              <p className="mt-0.5 text-callout text-white/75">
                <Num>{maskPhone(customer.phone)}</Num>
              </p>

              {state !== "used" ? (
                <div className="mt-4 flex flex-col items-center">
                  <div className={cn(!active && "opacity-40 grayscale")}>
                    <QrCard value={qr} size={190} />
                  </div>
                  <p className="mt-3 text-center text-footnote text-white/80">
                    {copy.pass.qrCaption}
                  </p>
                </div>
              ) : null}

              <div className="mt-4 flex items-end justify-between gap-3 border-t border-white/15 pt-3">
                <div className="min-w-0">
                  <p className="text-footnote text-white/70">{copy.pass.giftLabel}</p>
                  <p className="truncate text-body font-semibold text-white">
                    {giftName}
                  </p>
                </div>
                <div className="shrink-0 text-end">
                  {active && expiresAt ? (
                    <>
                      <p className="text-footnote font-medium text-white">
                        <ExpiryLabel locale={locale} expiresAt={expiresAt} />
                      </p>
                      <p className="mt-0.5 text-footnote text-white/70">{remaining}</p>
                    </>
                  ) : (
                    <p className="text-headline font-semibold text-white">
                      {state === "used" ? copy.pass.used : copy.pass.expired}
                    </p>
                  )}
                  {state === "expired" && expiresAt ? (
                    <p className="mt-0.5 text-footnote text-white/70">
                      <Num>{formatExpiry(locale, expiresAt)}</Num>
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            {showWelcome && active ? (
              <SuccessBeats
                token={customer.publicToken}
                locale={locale}
                labels={{
                  installTitle: copy.success.installTitle,
                  installBody: copy.success.installBody,
                  reminderTitle: copy.success.reminderTitle,
                  reminderBody: copy.success.reminderBody,
                  reminderCta: copy.reminder.cta,
                  reminderEnabled: copy.reminder.enabled,
                  reminderError: copy.reminder.error,
                }}
                canOfferWhatsappReminder={!customer.whatsappOptIn}
              />
            ) : null}

            {state === "expired" ? (
              <div className="rounded-[20px] bg-card p-4 text-center">
                <p className="text-callout font-medium leading-6 text-foreground">
                  {copy.pass.expiredNote}
                </p>
                <Link
                  href={`/${locale}/claim?reissue=1`}
                  className={cn(buttonVariants({ size: "default" }), "mt-3")}
                >
                  {copy.pass.expiredCta}
                </Link>
              </div>
            ) : null}

            {state === "used" ? (
              <div className="rounded-[20px] bg-card p-4 text-center">
                <p className="text-callout font-medium leading-6 text-foreground">
                  {copy.pass.usedNote}
                </p>
              </div>
            ) : null}

            {active ? (
              <details className="rounded-[20px] bg-card px-4 py-3">
                <summary className="cursor-pointer text-footnote font-semibold text-foreground">
                  {copy.gift.howToUse}
                </summary>
                <ol className="mt-2 space-y-1.5 text-footnote leading-5 text-muted-foreground">
                  {[copy.gift.step1, copy.gift.step2, copy.gift.step3].map(
                    (step, index) => (
                      <li key={step} className="flex gap-2">
                        <span className="num shrink-0 font-semibold">{index + 1}.</span>
                        <span className="min-w-0">{step}</span>
                      </li>
                    ),
                  )}
                </ol>
              </details>
            ) : null}

            {state !== "expired" ? (
              <a
                href={whatsappLink}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ size: "lg" }), "w-full")}
              >
                {copy.pass.primary}
              </a>
            ) : null}

            <ListGroup>
              <ListRow
                href={`/${locale}/card/${customer.publicToken}/gift`}
                title={copy.pass.giftRow}
                subtitle={giftName}
              />
              {!showWelcome && active ? reminderRow : null}
              {!showWelcome ? <InstallRow token={customer.publicToken} label={copy.pass.installRow} /> : null}
              <ListRow href={`/${locale}/recover`} title={copy.claim.recover} />
              <ListRow href={`/${locale}/privacy`} title={copy.pass.privacyRow} />
            </ListGroup>
          </main>
        </div>
      </InstallProvider>
    </DirectionProvider>
  );
}

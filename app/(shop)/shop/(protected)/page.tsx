import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, CalendarClock, Printer } from "lucide-react";

import { TodayNextUp } from "@/components/owner/today-next-up";
import { buildWhatsappMessage, messageVariantLabel } from "@/components/owner/messages";
import { EmptyState } from "@/components/system/empty-state";
import { PageTitle, StatStrip } from "@/components/system/stat-tile";
import { buttonVariants } from "@/components/system/button";
import { requireAdmin } from "@/lib/auth/guard";
import { getPromisesForDay } from "@/lib/db/queries/promises";
import { getTodayData, type TodayRow } from "@/lib/db/queries/today";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatTime, hoursBetween } from "@/lib/domain/time";
import { formatHours, getCopy } from "@/lib/i18n/v2";

import { getTodayOutcomeRows } from "./visitors/visitor-data";

export const metadata: Metadata = { robots: { index: false, follow: false } };

function localDateLine(locale: Locale): string {
  const parts = new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ-u-nu-latn" : "fr-DZ", {
    timeZone: "Africa/Algiers",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const copy = getCopy(locale);
  return copy.today.date
    .replace("{weekday}", get("weekday"))
    .replace("{day}", get("day"))
    .replace("{month}", get("month"));
}

function clockLabel(locale: Locale, value: string): string {
  return formatTime(value, locale, { hour: "2-digit", minute: "2-digit", hour12: false });
}

export default async function TodayPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ welcome?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getCopy(locale);
  const settings = await requireAdmin(locale);

  const { welcome } = await searchParams;
  // `as const` keeps the tuple exact: without it `Promise.all` widens the
  // mixed tuple to `any[]` and the promise rows lose `slotAt`.
  const [data, promiseRows, arrivals] = await Promise.all([
    getTodayData(),
    getPromisesForDay(),
    getTodayOutcomeRows(),
  ] as const);
  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;

  const scheduledPromises = promiseRows
    .filter((promise) => promise.status === "scheduled")
    .sort((a, b) => (a.slotAt ?? "").localeCompare(b.slotAt ?? ""));
  const promiseByCustomer = new Map<string, (typeof scheduledPromises)[number]>(
    scheduledPromises.map((promise) => [promise.customerId, promise]),
  );
  const notContacted = data.rows.filter((row) => !row.lastOutcome).length;

  const now = new Date();
  const score = (row: TodayRow) => {
    const promise = promiseByCustomer.get(row.customerId);
    if (promise?.slotAt) {
      return hoursBetween(now, promise.slotAt) * 10;
    }
    if (row.urgent && row.expiresAt && hoursBetween(now, row.expiresAt) > 0) {
      return 1_000 + hoursBetween(now, row.expiresAt);
    }
    if (!row.lastOutcome) return 2_000;
    if (row.stage === "buyer") return 3_000;
    return 4_000;
  };
  const nextUp = [...data.rows].sort((a, b) => score(a) - score(b))[0] ?? null;
  const nextPromise = nextUp ? promiseByCustomer.get(nextUp.customerId) : undefined;

  let reasonLabel = copy.today.reason.notContacted;
  let messageVariant: "reminder" | "promise" | "followUp" = "followUp";
  if (nextUp) {
    if (nextPromise?.slotAt) {
      reasonLabel = copy.today.reason.promise.replace("{time}", clockLabel(locale, nextPromise.slotAt));
      messageVariant = "promise";
    } else if (
      nextUp.urgent &&
      nextUp.expiresAt &&
      hoursBetween(now, nextUp.expiresAt) > 0
    ) {
      reasonLabel = copy.today.reason.expiring.replace(
        "{hours}",
        formatHours(locale, Math.max(1, hoursBetween(now, nextUp.expiresAt))),
      );
      messageVariant = "reminder";
    } else if (nextUp.stage === "buyer") {
      reasonLabel = copy.today.reason.buyer;
    }
  }

  const giftLine = nextUp
    ? [
        settings.giftNameAr && settings.giftNameFr
          ? locale === "ar"
            ? settings.giftNameAr
            : settings.giftNameFr
          : null,
        nextUp.usedAt
          ? copy.sheet.giftUsed
          : nextUp.expiresAt && hoursBetween(now, nextUp.expiresAt) <= 0
            ? copy.sheet.giftExpired
            : nextUp.expiresAt
              ? copy.sheet.giftRemaining.replace(
                  "{hours}",
                  formatHours(locale, Math.max(1, hoursBetween(now, nextUp.expiresAt))),
                )
              : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;

  const message = nextUp
    ? buildWhatsappMessage({
        locale,
        variant: messageVariant,
        name: nextUp.name,
        shopName,
        expiresAt: nextUp.expiresAt,
        slotAt: nextPromise?.slotAt ?? null,
        now,
      })
    : "";

  const rateLine =
    data.completed30 < 10
      ? copy.today.collecting.replace("{remaining}", String(10 - data.completed30))
      : copy.today.rate
          .replace("{returned}", String(data.returned30))
          .replace("{rate}", String(data.returnRate));
  const rateCompanion = copy.today.rateCompanion
    .replace("{giftUsed}", String(data.giftUsed30))
    .replace("{returnedToday}", String(data.returnedToday));

  return (
    <div className="space-y-3">
      <PageTitle
        title={copy.today.title}
        subtitle={
          <>
            <span className="block">{localDateLine(locale)}</span>
            <span className="block">
              {copy.today.visitorsToday.replace("{n}", String(data.capturedToday))}
            </span>
          </>
        }
        actions={
          <Link
            href={`/${locale}/admin/poster`}
            aria-label={copy.today.print}
            className="inline-flex size-11 items-center justify-center rounded-full bg-card text-foreground/70 active:bg-overlay-press"
          >
            <Printer className="size-5" aria-hidden="true" strokeWidth={1.7} />
          </Link>
        }
      />

      {welcome === "1" ? (
        <section className="rounded-[20px] bg-brand-soft p-4">
          <p className="text-headline font-semibold text-brand-soft-foreground">
            {copy.setup.finish}
          </p>
          <p className="mt-1 text-callout text-brand-soft-foreground/80">
            {copy.setup.finishHint}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href={`/${locale}/admin/poster`}
              className={buttonVariants({ variant: "primary" })}
            >
              {copy.today.print}
            </Link>
            <Link
              href={`/${locale}/admin`}
              className={buttonVariants({ variant: "secondary" })}
            >
              {copy.install.later}
            </Link>
          </div>
        </section>
      ) : null}

      {nextUp ? (
        <TodayNextUp
          locale={locale}
          customerId={nextUp.customerId}
          name={nextUp.name}
          phone={formatAlgerianPhoneLocal(nextUp.phone)}
          whatsappOptIn={nextUp.whatsappOptIn}
          giftLine={giftLine}
          reason={reasonLabel}
          message={message}
          variantLabel={messageVariantLabel(locale, messageVariant)}
          giftActive={Boolean(
            nextUp.expiresAt &&
              !nextUp.usedAt &&
              hoursBetween(now, nextUp.expiresAt) > 0,
          )}
        />
      ) : (
        <EmptyState
          icon={<CalendarCheck aria-hidden="true" />}
          title={data.capturedToday > 0 && data.rows.length === 0 ? copy.today.allDone : copy.today.empty}
          primary={
            <Link
              href={`/${locale}/admin/new`}
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              {copy.today.emptyPrimary}
            </Link>
          }
          secondary={
            <Link
              href={`/${locale}/admin/poster`}
              className={buttonVariants({ variant: "secondary" })}
            >
              {copy.today.emptySecondary}
            </Link>
          }
        />
      )}

      <StatStrip
        cells={[
          { value: <bdi>{data.expiringSoon}</bdi>, label: copy.today.strip.expiring },
          { value: <bdi>{notContacted}</bdi>, label: copy.today.strip.notContacted },
          { value: <bdi>{scheduledPromises.length}</bdi>, label: copy.today.strip.promises },
        ]}
      />

      <section aria-labelledby="today-arrived" className="rounded-[20px] bg-card">
        <h2
          id="today-arrived"
          className="flex items-center gap-2 px-4 pt-3 text-headline font-semibold text-foreground"
        >
          <CalendarClock className="size-4 text-muted-foreground" aria-hidden="true" strokeWidth={1.8} />
          {copy.today.arrived}
        </h2>
        {arrivals.length === 0 ? (
          <p className="px-4 py-3 text-callout text-muted-foreground">{copy.today.empty}</p>
        ) : (
          <ul className="mt-1 divide-y divide-separator/70">
            {arrivals.slice(0, 6).map((arrival) => (
              <li key={`${arrival.customerId}-${arrival.createdAt}`}>
                <Link
                  href={`/${locale}/admin/visitors?visitor=${arrival.customerId}`}
                  className="flex min-h-14 items-center gap-3 px-4 py-2 pressable"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-semibold text-foreground">
                      {arrival.name}
                    </span>
                    <span className="block text-footnote text-muted-foreground" dir="ltr">
                      {formatAlgerianPhoneLocal(arrival.phone)}
                    </span>
                  </span>
                  <span className="shrink-0 text-footnote font-medium text-success-foreground">
                    {arrival.kind === "bought" ? copy.outcome.bought : copy.outcome.returned}
                  </span>
                  <span className="shrink-0 text-caption text-muted-foreground">
                    <bdi dir="ltr">{clockLabel(locale, arrival.createdAt)}</bdi>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="px-1 pt-1 pb-2">
        <p className="text-footnote font-medium text-foreground text-pretty">{rateLine}</p>
        {data.completed30 >= 10 ? (
          <p className="mt-0.5 text-caption text-muted-foreground">{rateCompanion}</p>
        ) : null}
      </footer>
    </div>
  );
}

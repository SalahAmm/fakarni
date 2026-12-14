import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarCheck, CalendarClock, Printer } from "lucide-react";

import { HomeCounters, type HomeCounterItem } from "@/components/owner/home-counters";
import { HomeNextAction, type HomeActionCard } from "@/components/owner/home-next-action";
import { buildWhatsappMessage } from "@/components/owner/messages";
import { OnboardingBanner } from "@/components/owner/onboarding/onboarding-banner";
import { EmptyState } from "@/components/system/empty-state";
import { Num } from "@/components/system/num";
import { PageTitle } from "@/components/system/stat-tile";
import { buttonVariants } from "@/components/system/button";
import { requireStaffPage } from "@/lib/auth/guard";
import { getShopHome, type ShopHomeAction } from "@/lib/db/queries/owner/home";
import { getShopLocale } from "@/lib/shop/locale";
import { displayCustomerName } from "@/lib/domain/customer-name";
import type { Locale } from "@/lib/domain/locales";
import { remainingReturnSample, resolveHomeMode } from "@/lib/domain/owner-home";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatTime, hoursBetween } from "@/lib/domain/time";
import { formatHours, formatVisitors, getShopCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { robots: { index: false, follow: false } };

function localDateLine(locale: Locale): string {
  const copy = getShopCopy(locale);
  const parts = new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ-u-nu-latn" : "fr-DZ", {
    timeZone: "Africa/Algiers",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return copy.today.date
    .replace("{weekday}", get("weekday"))
    .replace("{day}", get("day"))
    .replace("{month}", get("month"));
}

function clockLabel(locale: Locale, value: string): string {
  return formatTime(value, locale, { hour: "2-digit", minute: "2-digit", hour12: false });
}

/**
 * Home — one deterministic next action (D2 §3).
 *
 * The ranking lives in `lib/domain/owner-home.ts` and the read model excludes
 * test/deleted rows; this page only formats the ranked queue for the island and
 * renders the counters, the last-reminders line, arrivals and the n>=10 rate.
 * Role gate: `requireStaffPage("counter")` (E3 guard); the health line and the
 * Insights/Settings links are role-gated in the UI and re-checked server-side.
 */
export default async function ShopHomePage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  // Counter can open Home; Settings/Team/Insights stay owner/manager-only.
  const context = await requireStaffPage("counter");
  const { settings } = context;
  // Insights + the health line are owner/manager only (D2 §3/§7); Settings is
  // owner-only. A counter never sees those links (the guard re-checks server-side).
  const canSeeInsights = context.staff.role !== "counter";
  const showHealth = canSeeInsights;
  const canSeeSettings = context.staff.role === "owner";
  const now = new Date();
  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;

  const data = await getShopHome({ cloudEnabled: settings.whatsappCloudEnabled, now });

  const giftName =
    locale === "ar"
      ? settings.giftNameAr || settings.giftNameFr
      : settings.giftNameFr || settings.giftNameAr;

  const toCard = (action: ShopHomeAction): HomeActionCard => {
    const name = displayCustomerName(action.name, locale);
    const hours = action.gift ? hoursBetween(now, action.gift.expiresAt) : 0;
    const reason =
      action.reason === "promise" && action.promiseSlotAt
        ? copy.today.reason.promise.replace("{time}", clockLabel(locale, action.promiseSlotAt))
        : action.reason === "expiring"
          ? copy.today.reason.expiring.replace("{hours}", formatHours(locale, Math.max(1, hours)))
          : action.reason === "buyer"
            ? copy.today.reason.buyer
            : copy.today.reason.notContacted;

    const variant =
      action.promiseSlotAt
        ? "promise"
        : action.gift && new Date(action.gift.expiresAt).getTime() > now.getTime()
          ? "reminder"
          : "followUp";
    const message = buildWhatsappMessage({
      locale,
      variant,
      name,
      shopName,
      expiresAt: action.gift?.expiresAt ?? null,
      slotAt: action.promiseSlotAt,
      now,
    });

    let giftLine: string | null = null;
    if (action.gift) {
      const title =
        locale === "ar"
          ? action.gift.titleAr || giftName
          : action.gift.titleFr || giftName;
      const status = action.gift.usedAt
        ? copy.sheet.giftUsed
        : hours <= 0
          ? copy.sheet.giftExpired
          : copy.sheet.giftRemaining.replace("{hours}", formatHours(locale, Math.max(1, hours)));
      giftLine = [title, status].filter(Boolean).join(" · ");
    }

    return {
      customerId: action.customerId,
      name,
      phoneE164: action.phone,
      phoneLocal: formatAlgerianPhoneLocal(action.phone),
      whatsappOptIn: action.whatsappOptIn,
      reason,
      message,
      giftLine,
      giftActive: Boolean(
        action.gift && !action.gift.usedAt && new Date(action.gift.expiresAt).getTime() > now.getTime(),
      ),
    };
  };

  const cards = data.queue.map(toCard);
  const mode = resolveHomeMode({ hasAction: data.next !== null, visitorsToday: data.visitorsToday });

  const counterItems: HomeCounterItem[] = [
    {
      href: data.links.expiringSoon,
      label: copy.today.counter.expiring,
      count: data.counts.expiringSoon,
    },
    {
      href: data.links.needsContact,
      label: copy.today.counter.contact,
      count: data.counts.needsContact,
    },
    {
      href: data.links.promisesToday,
      label: copy.today.counter.promises,
      count: data.counts.promisesToday,
    },
  ].map((item) => ({
    ...item,
    ariaLabel: copy.today.counter.aria
      .replace("{label}", item.label)
      .replace("{n}", String(item.count)),
  }));

  const healthParts: ReactNode[] = [];
  if (data.health.lastRunAt) {
    const [before, after] = copy.today.health.lastRun.split("{time}");
    healthParts.push(
      <span key="last-run">
        {before}
        <Num>{clockLabel(locale, data.health.lastRunAt)}</Num>
        {after}
      </span>,
    );
  }
  healthParts.push(
    <span key="pending">
      {copy.today.health.pending.replace("{n}", String(data.health.pendingManual))}
    </span>,
  );
  healthParts.push(
    <span key="cloud">
      {data.health.cloudEnabled ? copy.today.health.cloudOn : copy.today.health.cloudOff}
    </span>,
  );

  const rateLine = data.rate.ready
    ? copy.today.rate
        .replace("{returned}", String(data.rate.returned))
        .replace("{rate}", String(data.rate.percent ?? 0))
    : copy.today.collecting.replace("{remaining}", String(remainingReturnSample(data.rate)));
  const rateCompanion = copy.today.rateCompanion
    .replace("{giftUsed}", String(data.rate.giftUsed))
    .replace("{returnedToday}", String(data.returnedToday));

  return (
    <div className="space-y-3">
      <PageTitle
        title={copy.today.title}
        subtitle={
          <>
            <span className="block">{localDateLine(locale)}</span>
            <span className="block">
              {copy.today.todayLabel}: {formatVisitors(locale, data.visitorsToday)}
            </span>
          </>
        }
        actions={
          <Link
            href="/shop/poster"
            aria-label={copy.today.print}
            className="inline-flex size-11 items-center justify-center rounded-full bg-card text-muted-foreground active:bg-overlay-press"
          >
            <Printer className="size-5" aria-hidden="true" strokeWidth={1.7} />
          </Link>
        }
      />

      <OnboardingBanner locale={locale} />

      {mode === "action" ? (
        <HomeNextAction locale={locale} cards={cards} />
      ) : mode === "empty" ? (
        <EmptyState
          icon={<CalendarCheck aria-hidden="true" />}
          title={copy.today.empty}
          primary={
            <Link
              href="/shop/scan"
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              {copy.today.emptyScan}
            </Link>
          }
          secondary={
            <Link href="/shop/poster" className={buttonVariants({ variant: "secondary" })}>
              {copy.today.emptyPoster}
            </Link>
          }
        />
      ) : (
        <EmptyState
          icon={<CalendarCheck aria-hidden="true" />}
          title={copy.today.allDone}
          body={copy.today.allDoneHint}
          primary={
            <Link
              href="/shop/visitors"
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              {copy.today.emptyPeople}
            </Link>
          }
        />
      )}

      <HomeCounters items={counterItems} />

      {showHealth ? (
        <section
          aria-label={copy.today.health.link}
          className="rounded-[20px] bg-card px-4 py-3"
        >
          <p className="text-callout text-foreground text-pretty">
            {healthParts.map((part, index) => (
              <span key={index}>
                {index > 0 ? " · " : null}
                {part}
              </span>
            ))}
          </p>
          <Link
            href="/shop/insights"
            className="mt-1 inline-flex min-h-11 items-center text-footnote font-semibold text-brand active:bg-overlay-press"
          >
            {copy.shop.more.insights}
          </Link>
        </section>
      ) : null}

      <section aria-labelledby="home-arrived" className="rounded-[20px] bg-card">
        <h2
          id="home-arrived"
          className="flex items-center gap-2 px-4 pt-3 text-headline font-semibold text-foreground"
        >
          <CalendarClock
            className="size-4 text-muted-foreground"
            aria-hidden="true"
            strokeWidth={1.8}
          />
          {copy.today.latest}
        </h2>
        {data.arrivals.length === 0 ? (
          <p className="px-4 py-3 text-callout text-muted-foreground">{copy.today.emptyResults}</p>
        ) : (
          <ul className="mt-1 divide-y divide-separator/70">
            {data.arrivals.map((arrival) => (
              <li key={`${arrival.customerId}-${arrival.createdAt}`}>
                <Link
                  href={`/shop/visitors?visitor=${arrival.customerId}`}
                  className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-overlay-press"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-semibold text-foreground">
                      {displayCustomerName(arrival.name, locale)}
                    </span>
                    <span className="block text-footnote text-muted-foreground">
                      <Num>{formatAlgerianPhoneLocal(arrival.phone)}</Num>
                    </span>
                  </span>
                  <span className="shrink-0 text-footnote font-medium text-success-foreground">
                    {arrival.kind === "bought"
                      ? copy.people.chip.bought
                      : copy.people.chip.returned}
                  </span>
                  <span className="shrink-0 text-caption text-muted-foreground">
                    <Num>{clockLabel(locale, arrival.createdAt)}</Num>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="space-y-2 px-1 pt-1 pb-2">
        <div>
          <p className="text-footnote font-medium text-foreground text-pretty">{rateLine}</p>
          {data.rate.ready ? (
            <p className="mt-0.5 text-caption text-muted-foreground">{rateCompanion}</p>
          ) : null}
        </div>
        {canSeeInsights || canSeeSettings ? (
          <div className="flex flex-wrap gap-2">
            {canSeeInsights ? (
              <Link
                href="/shop/insights"
                className={buttonVariants({ variant: "secondary", size: "sm" })}
              >
                {copy.shop.more.insights}
              </Link>
            ) : null}
            {canSeeSettings ? (
              <Link
                href="/shop/settings"
                className={buttonVariants({ variant: "secondary", size: "sm" })}
              >
                {copy.shop.more.settings}
              </Link>
            ) : null}
          </div>
        ) : null}
      </footer>
    </div>
  );
}

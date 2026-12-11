import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ChevronLeft } from "lucide-react";

import { VisitorFilterChips, type FilterChip } from "@/components/admin/visitor-filter-chips";
import { VisitorSearch } from "@/components/admin/visitor-search";
import {
  cancelPromiseAction,
  markPromiseOutcomeAction,
} from "@/lib/actions/promises";
import { requireAdmin } from "@/lib/auth/guard";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import type { PromiseStatus } from "@/lib/domain/promises";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatDate } from "@/lib/domain/time";
import { getOwnerCopy } from "@/lib/i18n/owner";

import {
  formatPromiseClock,
  getPromiseDayData,
  promiseSlotLabel,
  promiseSourceLabel,
  promiseStatusLabel,
  type OwnerPromise,
} from "./promise-day";

export const metadata: Metadata = { title: "الوعود", robots: { index: false } };

type PromiseFilter = "all" | "scheduled" | "arrived" | "no_show";

const FILTERS: PromiseFilter[] = ["all", "scheduled", "arrived", "no_show"];

function parseFilter(raw: string | undefined): PromiseFilter {
  return FILTERS.find((filter) => filter === raw) ?? "all";
}

export default async function PromisesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; filter?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  await requireAdmin(locale);

  const { q = "", filter: rawFilter } = await searchParams;
  const filter = parseFilter(rawFilter);
  const query = q.trim();
  const day = await getPromiseDayData(locale);

  const t =
    locale === "ar"
      ? {
          title: "الوعود",
          subtitle: "اللي قالك يرجع في وقت محدد. تابعو هنا قبل ما يضيع.",
          today: "اليوم",
          scheduled: "مبرمج",
          arrived: "وصل",
          noShow: "ما جاءش",
          all: "الكل",
          filtersLabel: "فلترة الوعود",
          searchLabel: "بحث في الوعود",
          searchPlaceholder: "الاسم أو الهاتف",
          search: "بحث",
          clear: "مسح البحت",
          emptyAll: "ما كانش وعود لهذا اليوم.",
          emptyFilter: "ما كانش وعود في هذا الفلتر.",
          emptyHint:
            "كي يجي زبون ويقول يرجع نهار آخر، سجّل الوعد من بطاقته ولا من شاشة المسح.",
          hold: "محجوز حتى",
          openCard: "افتح البطاقة",
          openVisitor: "افتح الزائر",
          metricNote: "الوعود متاع اليوم",
          noneSearch: "ما لقيناش وعود بالبحث هذا.",
          tomorrowHint: "الوعود متاع غدوة تبان هنا نهار غدوة.",
        }
      : {
          title: "Promesses",
          subtitle: "Ceux qui ont dit revenir à un moment précis. À suivre ici.",
          today: "Aujourd'hui",
          scheduled: "Prévu",
          arrived: "Venu",
          noShow: "Absent",
          all: "Toutes",
          filtersLabel: "Filtrer les promesses",
          searchLabel: "Rechercher une promesse",
          searchPlaceholder: "Nom ou téléphone",
          search: "Chercher",
          clear: "Effacer la recherche",
          emptyAll: "Aucune promesse prévue aujourd'hui.",
          emptyFilter: "Aucune promesse dans ce filtre.",
          emptyHint:
            "Quand un visiteur annonce son retour, enregistrez la promesse depuis sa carte ou le scanner.",
          hold: "Réservé jusqu'à",
          openCard: "Ouvrir la carte",
          openVisitor: "Ouvrir le visiteur",
          metricNote: "Promesses du jour",
          noneSearch: "Aucune promesse pour cette recherche.",
          tomorrowHint: "Les promesses de demain apparaîtront demain.",
        };

  const digits = query.replace(/\D/g, "");
  const matchesQuery = (promise: OwnerPromise) => {
    if (!query) return true;
    if (promise.customerName.toLowerCase().includes(query.toLowerCase())) return true;
    return digits.length >= 2 && promise.phone.includes(digits);
  };
  const searched = day.promises.filter(matchesQuery);
  const matchesFilter = (promise: OwnerPromise) =>
    filter === "all" || promise.status === filter;
  const visible = searched.filter(matchesFilter);

  const counts: Record<PromiseFilter, number> = {
    all: searched.length,
    scheduled: searched.filter((promise) => promise.status === "scheduled").length,
    arrived: searched.filter((promise) => promise.status === "arrived").length,
    no_show: searched.filter((promise) => promise.status === "no_show").length,
  };

  const href = (next: { q?: string; filter?: PromiseFilter }) => {
    const search = new URLSearchParams();
    const nextQuery = next.q ?? query;
    const nextFilter = next.filter ?? filter;
    if (nextQuery) search.set("q", nextQuery);
    if (nextFilter !== "all") search.set("filter", nextFilter);
    const suffix = search.toString();
    return `/${locale}/admin/promises${suffix ? `?${suffix}` : ""}`;
  };

  const chips: FilterChip[] = FILTERS.map((key) => ({
    key,
    label:
      key === "all"
        ? t.all
        : key === "scheduled"
          ? t.scheduled
          : key === "arrived"
            ? t.arrived
            : t.noShow,
    href: href({ filter: key }),
    active: filter === key,
    count: counts[key],
  }));

  const statusLabel = (status: PromiseStatus) => promiseStatusLabel(status, locale);
  const dayLabel = formatDate(new Date(), locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    numberingSystem: "latn",
  });

  return (
    <div className="space-y-0">
      <div className="flex items-start justify-between gap-3 pb-3">
        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold leading-8 text-foreground">{t.title}</h1>
          <p className="text-[12px] leading-5 text-muted-foreground">{dayLabel}</p>
          <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{t.subtitle}</p>
        </div>
        <Link
          href={`/${locale}/admin`}
          className="inline-flex h-11 shrink-0 items-center border border-foreground/20 bg-card px-3 text-[12px] font-semibold text-foreground active:bg-muted"
        >
          {t.today}
        </Link>
      </div>

      <section
        aria-label={t.metricNote}
        className="grid grid-cols-3 border-y border-foreground/15 bg-card"
      >
        {(
          [
            { value: day.metrics.scheduled, label: t.scheduled },
            { value: day.metrics.arrived, label: t.arrived },
            { value: day.metrics.noShow, label: t.noShow },
          ] as const
        ).map((metric, index) => (
          <div
            key={metric.label}
            className={`px-3 py-3 text-center ${index > 0 ? "border-s border-foreground/15" : ""}`}
          >
            <p className="text-[26px] font-semibold leading-7 tabular text-foreground">
              <bdi>{metric.value}</bdi>
            </p>
            <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{metric.label}</p>
          </div>
        ))}
      </section>

      <div className="space-y-2 py-3">
        <VisitorSearch
          action={`/${locale}/admin/promises`}
          id="promises-search"
          defaultValue={query}
          label={t.searchLabel}
          placeholder={t.searchPlaceholder}
          submitLabel={t.search}
          clearHref={query ? href({ q: "" }) : undefined}
          clearLabel={t.clear}
          hidden={{ filter: filter === "all" ? undefined : filter }}
        />
        <VisitorFilterChips label={t.filtersLabel} chips={chips} />
      </div>

      {visible.length === 0 ? (
        <section className="border-y border-foreground/15 bg-card px-4 py-10 text-center">
          <CalendarClock
            className="mx-auto size-8 text-muted-foreground/70"
            aria-hidden="true"
            strokeWidth={1.5}
          />
          <p className="mt-2 text-[14px] font-semibold leading-6 text-foreground">
            {query
              ? t.noneSearch
              : filter === "all"
                ? t.emptyAll
                : t.emptyFilter}
          </p>
          <p className="mx-auto mt-1 max-w-xs text-[12px] leading-5 text-muted-foreground">
            {t.emptyHint}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <Link
              href={`/${locale}/admin/visitors`}
              className="inline-flex h-11 items-center border border-tape px-3 text-[12px] font-semibold text-tape active:bg-tape/5"
            >
              {locale === "ar" ? "شوف الزوار" : "Voir les visiteurs"}
            </Link>
            <Link
              href={`/${locale}/admin/scan`}
              className="inline-flex h-11 items-center bg-tape px-3 text-[12px] font-semibold text-primary-foreground active:bg-tape/90"
            >
              {copy.scan.title}
            </Link>
          </div>
        </section>
      ) : (
        <section aria-live="polite">
          {visible.map((promise) => (
            <article key={promise.id} className="border-b border-foreground/15">
              <div className="flex gap-3 py-3">
                <div className="w-[84px] shrink-0 border-e border-foreground/15 pe-2 text-center">
                  <p className="whitespace-nowrap text-[18px] font-semibold leading-6 tabular text-foreground">
                    <bdi dir="ltr">{promiseSlotLabel(promise.slotAt, locale)}</bdi>
                  </p>
                  <p className="mt-0.5 text-[10px] font-semibold leading-4 text-muted-foreground">
                    {statusLabel(promise.status)}
                  </p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold leading-5 text-foreground">
                    {promise.customerName}
                  </p>
                  <p className="text-[11px] leading-4 text-muted-foreground" dir="ltr">
                    {formatAlgerianPhoneLocal(promise.phone)}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-5 text-foreground/75">
                    {promise.voucherTitle} · {t.hold}{" "}
                    <bdi>{formatPromiseClock(promise.holdUntil, locale)}</bdi>
                  </p>
                  <p className="text-[11px] leading-4 text-muted-foreground">
                    {promiseSourceLabel(promise.source, locale)}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/${locale}/admin/visitors?visitor=${promise.customerId}`}
                      className="inline-flex h-11 items-center gap-1 border border-foreground/20 px-2.5 text-[12px] font-semibold text-foreground active:bg-muted"
                    >
                      {t.openVisitor}
                      <ChevronLeft className="size-3.5 rtl:rotate-180" aria-hidden="true" />
                    </Link>
                    {promise.status === "scheduled" ? (
                      <>
                        <form action={markPromiseOutcomeAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="promiseId" value={promise.id} />
                          <input type="hidden" name="outcome" value="arrived" />
                          <button
                            type="submit"
                            className="inline-flex h-11 items-center bg-tape px-2.5 text-[12px] font-semibold text-primary-foreground active:bg-tape/90"
                          >
                            {copy.promise.markArrived}
                          </button>
                        </form>
                        {promise.canMarkNoShow ? (
                          <form action={markPromiseOutcomeAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="promiseId" value={promise.id} />
                            <input type="hidden" name="outcome" value="no_show" />
                            <button
                              type="submit"
                              className="inline-flex h-11 items-center border border-foreground/20 px-2.5 text-[12px] font-semibold text-foreground active:bg-muted"
                            >
                              {copy.promise.markNoShow}
                            </button>
                          </form>
                        ) : null}
                        {promise.canCancel ? (
                          <form action={cancelPromiseAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="promiseId" value={promise.id} />
                            <button
                              type="submit"
                              className="inline-flex h-11 items-center px-2 text-[12px] font-medium text-muted-foreground underline decoration-1 underline-offset-2 active:bg-muted"
                            >
                              {copy.promise.cancel}
                            </button>
                          </form>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      <p className="pt-3 text-center text-[11px] leading-5 text-muted-foreground/80">
        {t.tomorrowHint}
      </p>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ChevronLeft, Plus, Printer } from "lucide-react";

import { TodayActions } from "@/components/admin/today-actions";
import { VisitorFilterChips, type FilterChip } from "@/components/admin/visitor-filter-chips";
import { VisitorSearch } from "@/components/admin/visitor-search";
import { markPromiseOutcomeAction } from "@/lib/actions/promises";
import { confirmWhatsappAction } from "@/lib/actions/reminders";
import { requireAdmin } from "@/lib/auth/guard";
import { getWhatsappQueue } from "@/lib/db/queries/reminders";
import { getTodayData, type TodayRow } from "@/lib/db/queries/today";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { displayCustomerName } from "@/lib/domain/customer-name";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatDate, remainingHoursLabel } from "@/lib/domain/time";
import { getOwnerCopy } from "@/lib/i18n/owner";

import {
  getPromiseCustomerStatuses,
  getPromiseDayData,
  promiseSlotLabel,
  promiseStatusLabel,
} from "./promises/promise-day";

export const metadata: Metadata = { title: "Aujourd’hui", robots: { index: false } };

const FILTERS = ["all", "open", "expiring", "promised"] as const;
type TodayFilter = (typeof FILTERS)[number];

function parseFilter(raw: string | undefined): TodayFilter {
  // Default landing = the morning follow-up queue, not the whole directory.
  return FILTERS.find((filter) => filter === raw) ?? "open";
}

export default async function TodayPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; filter?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  const settings = await requireAdmin(locale);

  const { q = "", filter: rawFilter } = await searchParams;
  const filter = parseFilter(rawFilter);
  const query = q.trim();

  const [data, promiseDay, waQueue] = await Promise.all([
    getTodayData(),
    getPromiseDayData(locale),
    getWhatsappQueue(),
  ]);
  const promiseMap = await getPromiseCustomerStatuses(
    data.rows.map((row) => row.customerId),
  );

  const today = formatDate(new Date(), locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    numberingSystem: "latn",
  });

  const t =
    locale === "ar"
      ? {
          promises: "وعود اليوم",
          allPromises: "كل الوعود",
          noPromises: "ما كانش وعود اليوم.",
          promiseHint: "كي يوعّدك زبون، سجّل الوعد من بطاقته ولا من شاشة المسح.",
          promiseSlot: "الساعة",
          filtersLabel: "فلترة اليوم",
          all: "الكل",
          open: "بلا متابعة",
          expiring: "ينتهي قريباً",
          promised: "عندهم وعد",
          returned: "رجعو/شراو",
          searchLabel: "بحث في زوار اليوم",
          searchPlaceholder: "الاسم أو الهاتف",
          search: "بحث",
          clear: "مسح البحث",
          emptyFilter: "ما كانش زوار في هذا الفلتر.",
          emptySearch: "ما لقيناش زوار بهذا البحث.",
          reset: "امسح البحث",
          showAll: "شوف الكل",
          openVisitor: "افتح الزائر",
          lastResult: "آخر نتيجة",
          results: "زائر",
          registered: "سجّل زائر",
          expiringGroup: "هدايا تنتهي قريباً",
          restGroup: "الباقي",
          moreVisitors: "آخرون في قائمة الزوار",
        }
      : {
          promises: "Promesses du jour",
          allPromises: "Toutes les promesses",
          noPromises: "Aucune promesse aujourd'hui.",
          promiseHint: "Dès qu'un visiteur annonce son retour, enregistrez la promesse depuis sa carte ou le scanner.",
          promiseSlot: "à",
          filtersLabel: "Filtrer aujourd'hui",
          all: "Tous",
          open: "À suivre",
          expiring: "Expire bientôt",
          promised: "Avec promesse",
          returned: "Revenus/achats",
          searchLabel: "Rechercher dans les visiteurs du jour",
          searchPlaceholder: "Nom ou téléphone",
          search: "Chercher",
          clear: "Effacer la recherche",
          emptyFilter: "Aucun visiteur dans ce filtre.",
          emptySearch: "Aucun visiteur pour cette recherche.",
          reset: "Effacer la recherche",
          showAll: "Voir tous",
          openVisitor: "Ouvrir le visiteur",
          lastResult: "Dernier résultat",
          results: "visiteurs",
          registered: "Inscrire",
          expiringGroup: "Cadeaux qui expirent bientôt",
          restGroup: "Le reste",
          moreVisitors: "autres dans la liste des visiteurs",
        };

  const matchesQuery = (row: TodayRow) => {
    if (!query) return true;
    if ((row.name ?? "").toLowerCase().includes(query.toLowerCase())) return true;
    const digits = query.replace(/\D/g, "");
    return digits.length >= 2 && row.phone.includes(digits);
  };
  const isPromised = (row: TodayRow) => {
    const badge = promiseMap.get(row.customerId);
    return Boolean(badge && badge.status === "scheduled");
  };
  const searched = data.rows.filter(matchesQuery);
  const predicate: Record<TodayFilter, (row: TodayRow) => boolean> = {
    all: () => true,
    open: (row) => !row.lastOutcome,
    expiring: (row) => row.urgent,
    promised: isPromised,
  };
  const visible = searched.filter(predicate[filter]);
  const counts: Record<TodayFilter, number> = {
    all: searched.length,
    open: searched.filter(predicate.open).length,
    expiring: searched.filter(predicate.expiring).length,
    promised: searched.filter(predicate.promised).length,
  };

  // Morning queue order: expiring gifts first, then the rest — capped so a
  // busy day stays one thumb-scroll (the full directory lives in Visitors).
  const showGroups = !query && filter !== "expiring" && filter !== "promised";
  const urgentRows = showGroups
    ? visible.filter((row) => row.urgent && !row.usedAt).slice(0, 30)
    : [];
  const restRows = showGroups
    ? visible.filter((row) => !(row.urgent && !row.usedAt)).slice(0, 20)
    : [];
  const orderedVisible = showGroups ? [...urgentRows, ...restRows] : visible;
  const hiddenCount = visible.length - orderedVisible.length;

  const href = (next: { q?: string; filter?: TodayFilter }) => {
    const search = new URLSearchParams();
    const nextQuery = next.q ?? query;
    const nextFilter = next.filter ?? filter;
    if (nextQuery) search.set("q", nextQuery);
    if (nextFilter !== "open") search.set("filter", nextFilter);
    const suffix = search.toString();
    return `/${locale}/admin${suffix ? `?${suffix}` : ""}`;
  };

  const chips: FilterChip[] = [
    { key: "all", label: t.all, href: href({ filter: "all" }), active: filter === "all", count: counts.all },
    { key: "open", label: t.open, href: href({ filter: "open" }), active: filter === "open", count: counts.open },
    {
      key: "expiring",
      label: t.expiring,
      href: href({ filter: "expiring" }),
      active: filter === "expiring",
      count: counts.expiring,
    },
    {
      key: "promised",
      label: t.promised,
      href: href({ filter: "promised" }),
      active: filter === "promised",
      count: counts.promised,
    },
    {
      // Today's follow-up query excludes completed visitors, so this chip opens
      // the directory already filtered to returned/bought visitors.
      key: "returned",
      label: t.returned,
      href: `/${locale}/admin/visitors?filter=returned`,
      active: false,
    },
  ];

  const counters = [
    { value: data.capturedToday, label: locale === "ar" ? "زوار جدد" : "Nouveaux" },
    { value: data.expiringSoon, label: locale === "ar" ? "ينتهي اليوم" : "Expirent" },
    { value: data.openVisitors, label: locale === "ar" ? "بلا متابعة" : "À suivre" },
  ];

  const promisedToday = promiseDay.promises.filter(
    (promise) => promise.status === "scheduled",
  );

  return (
    <div className="space-y-0">
      <div className="flex items-start justify-between gap-3 pb-3">
        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold leading-8 text-foreground">{copy.today.title}</h1>
          <p className="text-[12px] leading-5 text-muted-foreground">{today}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href={`/${locale}/admin/poster`}
            aria-label={copy.today.print}
            className="inline-flex size-11 items-center justify-center border border-foreground/20 bg-card text-foreground/70 active:bg-muted"
          >
            <Printer className="size-5" aria-hidden="true" strokeWidth={1.7} />
          </Link>
          <Link
            href={`/${locale}/admin/new`}
            className="inline-flex h-11 items-center gap-1.5 bg-tape px-3 text-[13px] font-semibold text-primary-foreground active:bg-tape/90"
          >
            <Plus className="size-4" aria-hidden="true" />
            {locale === "ar" ? "زائر جديد" : "Visiteur"}
          </Link>
        </div>
      </div>

      {settings.giftStock < 10 ? (
        <p
          role="status"
          className="mb-3 rounded-[14px] border border-warning/40 bg-warning/10 px-4 py-3 text-[13px] leading-6 text-warning-foreground"
        >
          {copy.today.lowStock.replace("{count}", String(settings.giftStock))}
        </p>
      ) : null}

      <section className="grid grid-cols-3 gap-px overflow-hidden rounded-[20px] border border-border bg-border">
        {counters.map((counter) => (
          <div key={counter.label} className="bg-card px-3 py-3 text-center">
            <p className="text-[26px] font-semibold leading-7 tabular text-foreground">
              <bdi>{counter.value}</bdi>
            </p>
            <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{counter.label}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="today-promises" className="border-b border-foreground/15 bg-card">
        <div className="flex items-center justify-between gap-2 px-3 pt-3">
          <h2
            id="today-promises"
            className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground"
          >
            <CalendarClock className="size-4 text-tape" aria-hidden="true" strokeWidth={1.8} />
            {t.promises}
            {promisedToday.length > 0 ? (
              <bdi className="tabular text-[12px] text-muted-foreground">{promisedToday.length}</bdi>
            ) : null}
          </h2>
          <Link
            href={`/${locale}/admin/promises`}
            className="inline-flex h-11 items-center text-[12px] font-semibold text-tape active:bg-tape/5"
          >
            {t.allPromises}
          </Link>
        </div>
        {promisedToday.length === 0 ? (
          <div className="px-3 pb-3">
            <p className="text-[12px] leading-5 text-muted-foreground">{t.noPromises}</p>
            <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground/80">{t.promiseHint}</p>
          </div>
        ) : (
          <ul className="divide-y divide-foreground/10 pb-1">
            {promisedToday.slice(0, 2).map((promise) => (
              <li key={promise.id} className="px-3 py-2">
                <Link
                  href={`/${locale}/admin/promises?filter=scheduled`}
                  className="flex min-h-11 items-center gap-2 active:bg-muted/60"
                >
                  <span className="w-[84px] shrink-0 whitespace-nowrap text-[13px] font-semibold tabular text-foreground">
                    <bdi dir="ltr">{promiseSlotLabel(promise.slotAt, locale)}</bdi>
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] leading-5 text-foreground">
                    {promise.customerName}
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold text-muted-foreground">
                    {promiseStatusLabel(promise.status, locale)}
                  </span>
                </Link>
                <div className="mt-1.5 flex flex-wrap gap-1.5 ps-14">
                  <form action={markPromiseOutcomeAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="promiseId" value={promise.id} />
                    <input type="hidden" name="outcome" value="arrived" />
                    <button
                      type="submit"
                      className="inline-flex h-11 items-center border border-success/30 bg-success/5 px-3 text-[12px] font-semibold text-success-foreground active:bg-success/10"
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
                        className="inline-flex h-11 items-center border border-foreground/20 px-3 text-[12px] font-medium text-muted-foreground active:bg-muted"
                      >
                        {copy.promise.markNoShow}
                      </button>
                    </form>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {waQueue.length > 0 ? (
        <section aria-labelledby="today-wa-queue" className="border-b border-border bg-card">
          <h2 id="today-wa-queue" className="px-3 pt-3 text-[13px] font-semibold text-foreground">
            {copy.today.waQueue} <bdi className="tabular text-muted-foreground">{waQueue.length}</bdi>
          </h2>
          <ul className="divide-y divide-border pb-1">
            {waQueue.map((task) => (
              <li key={task.outboxId} className="px-3 py-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate text-[15px] font-semibold leading-6 text-foreground">
                    {displayCustomerName(task.name, locale)}
                  </span>
                  <bdi dir="ltr" className="shrink-0 text-[12px] leading-5 text-muted-foreground tabular">
                    {formatAlgerianPhoneLocal(task.phone)}
                  </bdi>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[12px] leading-5 text-muted-foreground">{task.body}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a
                    href={whatsappHref(task.phone, task.body)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pressable inline-flex h-11 items-center rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
                  >
                    {copy.today.whatsapp}
                  </a>
                  <form action={confirmWhatsappAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="outboxId" value={task.outboxId} />
                    <button
                      type="submit"
                      className="pressable inline-flex h-11 items-center rounded-full border border-border bg-card px-4 text-[13px] font-semibold text-foreground"
                    >
                      {copy.today.contacted}
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="space-y-2 py-3">
        <VisitorSearch
          action={`/${locale}/admin`}
          id="today-search"
          defaultValue={query}
          label={t.searchLabel}
          placeholder={t.searchPlaceholder}
          submitLabel={t.search}
          clearHref={query ? href({ q: "" }) : undefined}
          clearLabel={t.clear}
          hidden={{ filter: filter === "open" ? undefined : filter }}
        />
        <VisitorFilterChips label={t.filtersLabel} chips={chips} />
      </div>

      <div className="h-px w-full bg-rail/50" />

      <section>
        {data.rows.length === 0 ? (
          <div className="py-10 text-center">
            <p className="mx-auto max-w-xs text-[13px] leading-6 text-muted-foreground">
              {copy.today.empty}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Link
                href={`/${locale}/admin/new`}
                className="inline-flex h-12 items-center bg-tape px-4 text-[13px] font-semibold text-primary-foreground"
              >
                {locale === "ar" ? "سجّل أول زائر" : "Enregistrer un visiteur"}
              </Link>
              <Link
                href={`/${locale}/admin/poster`}
                className="inline-flex h-12 items-center border border-foreground/20 px-4 text-[13px] font-semibold text-foreground"
              >
                {locale === "ar" ? "افتح البوستر" : "Ouvrir l’affiche"}
              </Link>
            </div>
          </div>
        ) : visible.length === 0 ? (
          <div className="py-10 text-center">
            <p className="mx-auto max-w-xs text-[13px] leading-6 text-muted-foreground">
              {query ? t.emptySearch : t.emptyFilter}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {query ? (
                <Link
                  href={href({ q: "" })}
                  className="inline-flex h-11 items-center border border-foreground/20 px-3 text-[12px] font-semibold text-foreground active:bg-muted"
                >
                  {t.reset}
                </Link>
              ) : null}
              <Link
                href={href({ filter: "all" })}
                className="inline-flex h-11 items-center border border-tape px-3 text-[12px] font-semibold text-tape active:bg-tape/5"
              >
                {t.showAll}
              </Link>
            </div>
          </div>
        ) : (
          <div aria-live="polite">
            <p className="py-1.5 text-[11px] leading-4 text-muted-foreground">
              <bdi>{visible.length}</bdi> {t.results}
              {showGroups && hiddenCount > 0 ? (
                <span>
                  {" "}· <bdi>+{hiddenCount}</bdi> {t.moreVisitors}
                </span>
              ) : null}
            </p>
            {orderedVisible.map((row, index) => {
              const voucherTitle = locale === "ar" ? row.voucherTitleAr : row.voucherTitleFr;
              const remaining = row.expiresAt
                ? remainingHoursLabel(row.expiresAt, locale)
                : null;
              const expired = row.expired;
              const expiresLabel =
                remaining && !expired ? `${copy.card.expires} ${remaining}` : null;
              const badge = promiseMap.get(row.customerId);
              const stripe = row.usedAt
                ? "bg-muted-foreground/30"
                : row.urgent
                  ? "bg-stamp"
                  : "bg-night";
              const statusLabel = row.usedAt
                ? copy.today.giftUsed
                : row.lastOutcome
                  ? outcomeLabel(row.lastOutcome, copy)
                  : copy.today.open;
              return (
                <>
                  {showGroups && index === 0 && urgentRows.length > 0 ? (
                    <h3 className="px-1 pb-1 pt-3 text-[12px] font-semibold leading-5 text-muted-foreground">
                      {t.expiringGroup}
                    </h3>
                  ) : null}
                  {showGroups && index === urgentRows.length && restRows.length > 0 ? (
                    <h3 className="px-1 pb-1 pt-4 text-[12px] font-semibold leading-5 text-muted-foreground">
                      {t.restGroup}
                    </h3>
                  ) : null}
                <article key={row.customerId} className="border-b border-foreground/15">
                  <div className="flex gap-2.5 py-3">
                    <span className={`w-1 shrink-0 self-stretch ${stripe}`} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/${locale}/admin/visitors?visitor=${row.customerId}`}
                            className="flex min-h-11 items-center gap-1 active:bg-muted/50"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-[16px] font-semibold leading-6 text-foreground">
                                  {displayCustomerName(row.name, locale)}
                                </span>
                                {badge && badge.status === "scheduled" ? (
                                  <span className="inline-flex h-5 items-center gap-1 bg-tape px-1.5 text-[10px] font-semibold text-primary-foreground">
                                    {locale === "ar" ? "وعد" : "Promesse"}{" "}
                                    <bdi dir="ltr">{promiseSlotLabel(badge.slotAt, locale)}</bdi>
                                  </span>
                                ) : null}
                              </span>
                              <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground" dir="ltr">
                                {formatAlgerianPhoneLocal(row.phone)}
                              </span>
                            </span>
                            <ChevronLeft
                              className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                              aria-hidden="true"
                              strokeWidth={1.8}
                            />
                          </Link>
                          <p className="text-[12px] leading-5 text-foreground/75">
                            {voucherTitle ?? copy.today.noVoucher}
                            {expiresLabel ? ` · ${expiresLabel}` : ""}
                            {expired ? ` · ${locale === "ar" ? "الهدية انتهت" : "Cadeau expiré"}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 pt-3 text-[11px] leading-4 text-muted-foreground">
                          {statusLabel}
                        </span>
                      </div>
                      <TodayActions
                        locale={locale}
                        customerId={row.customerId}
                        name={displayCustomerName(row.name, locale)}
                        phone={row.phone}
                        customerLocale={row.locale}
                        consent={row.whatsappOptIn}
                        gift={voucherTitle}
                        expiresLabel={expiresLabel}
                      />
                    </div>
                  </div>
                </article>
                </>
              );
            })}
          </div>
        )}
      </section>

      <footer className="border-t border-rail/40 pt-4">
        <p className="text-[13px] leading-5 text-muted-foreground">
          {data.completed30 < 10 ? (
            locale === "ar" ? (
              <>نجمعو — باقي <bdi>{10 - data.completed30}</bdi> زائر</>
            ) : (
              <>En collecte — encore <bdi>{10 - data.completed30}</bdi> visiteurs</>
            )
          ) : locale === "ar" ? (
            <>آخر 30 زائر مكملين: <bdi>{data.returned30}</bdi> رجعو (<bdi>{data.returnRate}%</bdi>)</>
          ) : (
            <>30 derniers visiteurs (48 h écoulées) : <bdi>{data.returned30}</bdi> retours (<bdi>{data.returnRate} %</bdi>)</>
          )}
        </p>
        <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground/80">
          {locale === "ar"
            ? `منهم ${data.giftUsed30} خذاو الهدية · ${data.returnedToday} رجعو اليوم`
            : `dont ${data.giftUsed30} cadeaux utilisés · ${data.returnedToday} retours aujourd’hui`}
        </p>
      </footer>
    </div>
  );
}

function outcomeLabel(
  kind: string,
  copy: ReturnType<typeof getOwnerCopy>,
): string {
  const labels: Record<string, string> = {
    contacted: copy.today.contacted,
    returned: copy.today.returnedAction,
    bought: copy.today.boughtAction,
    lost: copy.today.lostAction,
    gift_used: copy.today.giftAction,
  };
  return labels[kind] ?? kind;
}

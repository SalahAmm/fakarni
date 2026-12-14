import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, Plus, Users } from "lucide-react";

import { VisitorDetailSheet, type VisitorSheetData } from "@/components/admin/visitor-detail-sheet";
import { VisitorFilterChips, type FilterChip } from "@/components/admin/visitor-filter-chips";
import { VisitorSearch } from "@/components/admin/visitor-search";
import { requireAdmin } from "@/lib/auth/guard";
import { getCustomerById } from "@/lib/db/queries/customers";
import { getCustomerOutcomes } from "@/lib/db/queries/today";
import { displayCustomerName } from "@/lib/domain/customer-name";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { remainingHoursLabel } from "@/lib/domain/time";
import { getOwnerCopy } from "@/lib/i18n/owner";

import {
  getCustomerPromise,
  getPromiseCustomerStatuses,
  promiseSlotLabel,
  promiseStatusLabel,
  type CustomerPromiseBadge,
} from "../promises/promise-day";
import { getVisitorDirectory, type VisitorListRow } from "./visitor-data";

export const metadata: Metadata = { title: "الزوار", robots: { index: false } };

const FILTERS = ["all", "open", "expiring", "promised", "returned"] as const;
type VisitorFilter = (typeof FILTERS)[number];

function parseFilter(raw: string | undefined): VisitorFilter {
  return FILTERS.find((filter) => filter === raw) ?? "all";
}

const TERMINAL_OUTCOMES = new Set(["returned", "bought", "lost"]);
const RETURNED_OUTCOMES = new Set(["returned", "bought"]);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function VisitorsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; filter?: string; visitor?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  await requireAdmin(locale);

  const { q = "", filter: rawFilter, visitor } = await searchParams;
  const filter = parseFilter(rawFilter);
  const query = q.trim();

  const rows = await getVisitorDirectory();
  const promiseMap = await getPromiseCustomerStatuses(rows.map((row) => row.customerId));
  const selectedId = visitor && UUID_RE.test(visitor) ? visitor : null;

  const t =
    locale === "ar"
      ? {
          title: "الزوار",
          subtitle: "كل زوار المتجر. اضغط على زائر باش تشوف الملف، الهدية والسجل.",
          newVisitor: "زائر جديد",
          filtersLabel: "فلترة الزوار",
          all: "الكل",
          open: "بلا متابعة",
          expiring: "ينتهي قريباً",
          promised: "عندهم وعد",
          returned: "رجعو/شراو",
          searchLabel: "بحث في الزوار",
          searchPlaceholder: "الاسم أو الهاتف",
          search: "بحث",
          clear: "مسح البحث",
          emptyAllTitle: "ما كانش زوار بعد.",
          emptyAllBody: "سجّل أول زائر كي يجي للمحل، ولا خلّيه يسجّل بروحو من البوستر.",
          emptySearch: "ما لقيناش زوار بهذا البحث.",
          emptyFilter: "ما كانش زوار في هذا الفلتر.",
          emptyPromised: "ما كانش زوار عندهم وعد. الوعد يتسجّل من بطاقة الزبون.",
          resetSearch: "امسح البحث",
          showAll: "شوف الكل",
          registerFirst: "سجّل أول زائر",
          openPoster: "افتح البوستر",
          visitor: "زائر",
          buyer: "عميل",
          promise: "وعد",
          noVoucher: "بلا هدية",
          used: "الهدية استُعملت",
          expired: "الهدية انتهت",
          last: "آخر نتيجة",
          notFound: "ما لقيناش هذا الزائر. يمكن تحذف.",
          close: "إغلاق",
          results: "زائر",
          limitNote: "نعرضو آخر 250 زائر.",
        }
      : {
          title: "Visiteurs",
          subtitle: "Tous les visiteurs. Touchez un visiteur pour voir sa fiche, son cadeau et son historique.",
          newVisitor: "Nouveau",
          filtersLabel: "Filtrer les visiteurs",
          all: "Tous",
          open: "À suivre",
          expiring: "Expire bientôt",
          promised: "Avec promesse",
          returned: "Revenus/achats",
          searchLabel: "Rechercher un visiteur",
          searchPlaceholder: "Nom ou téléphone",
          search: "Chercher",
          clear: "Effacer la recherche",
          emptyAllTitle: "Aucun visiteur pour l'instant.",
          emptyAllBody: "Enregistrez le premier visiteur, ou laissez-le s'inscrire depuis l'affiche.",
          emptySearch: "Aucun visiteur pour cette recherche.",
          emptyFilter: "Aucun visiteur dans ce filtre.",
          emptyPromised: "Aucune promesse enregistrée. La promesse se crée depuis la carte du visiteur.",
          resetSearch: "Effacer la recherche",
          showAll: "Voir tous",
          registerFirst: "Enregistrer un visiteur",
          openPoster: "Ouvrir l'affiche",
          visitor: "Visiteur",
          buyer: "Client",
          promise: "Promesse",
          noVoucher: "Sans cadeau",
          used: "Cadeau utilisé",
          expired: "Cadeau expiré",
          last: "Dernier résultat",
          notFound: "Visiteur introuvable. Il a peut-être été supprimé.",
          close: "Fermer",
          results: "visiteurs",
          limitNote: "Les 250 derniers visiteurs sont affichés.",
        };

  const digits = query.replace(/\D/g, "");
  const matchesQuery = (row: VisitorListRow) => {
    if (!query) return true;
    if ((row.name ?? "").toLowerCase().includes(query.toLowerCase())) return true;
    return digits.length >= 2 && row.phone.includes(digits);
  };

  const isPromise = (row: VisitorListRow) => {
    const badge = promiseMap.get(row.customerId);
    return Boolean(badge && badge.status === "scheduled");
  };
  const isOpen = (row: VisitorListRow) =>
    !row.lastOutcome || !TERMINAL_OUTCOMES.has(row.lastOutcome);
  const isReturned = (row: VisitorListRow) =>
    Boolean(row.lastOutcome && RETURNED_OUTCOMES.has(row.lastOutcome));
  const isExpiring = (row: VisitorListRow) => {
    if (!row.expiresAt || row.usedAt) return false;
    return row.urgent;
  };

  const searched = rows.filter(matchesQuery);
  const predicate: Record<VisitorFilter, (row: VisitorListRow) => boolean> = {
    all: () => true,
    open: isOpen,
    expiring: isExpiring,
    promised: isPromise,
    returned: isReturned,
  };
  const visible = searched.filter(predicate[filter]);
  const counts: Record<VisitorFilter, number> = {
    all: searched.length,
    open: searched.filter(isOpen).length,
    expiring: searched.filter(isExpiring).length,
    promised: searched.filter(isPromise).length,
    returned: searched.filter(isReturned).length,
  };

  const href = (next: {
    q?: string;
    filter?: VisitorFilter;
    includeVisitor?: string | null;
  }) => {
    const search = new URLSearchParams();
    const nextQuery = next.q ?? query;
    const nextFilter = next.filter ?? filter;
    if (nextQuery) search.set("q", nextQuery);
    if (nextFilter !== "all") search.set("filter", nextFilter);
    if (next.includeVisitor) search.set("visitor", next.includeVisitor);
    const suffix = search.toString();
    return `/${locale}/admin/visitors${suffix ? `?${suffix}` : ""}`;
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
      key: "returned",
      label: t.returned,
      href: href({ filter: "returned" }),
      active: filter === "returned",
      count: counts.returned,
    },
  ];

  let sheet: {
    data: VisitorSheetData;
    promise: { label: string; slotAtLabel: string } | null;
  } | null = null;

  if (selectedId) {
    const customer = await getCustomerById(selectedId);
    if (customer) {
      const [outcomes, latestPromise] = await Promise.all([
        getCustomerOutcomes(customer.id),
        getCustomerPromise(customer.id),
      ]);
      const badge: CustomerPromiseBadge | null = latestPromise;
      sheet = {
        data: {
          id: customer.id,
          publicToken: customer.publicToken,
          name: displayCustomerName(customer.name, locale),
          phone: customer.phone,
          customerLocale: customer.locale === "fr" ? "fr" : "ar",
          stage: customer.stage === "buyer" ? "buyer" : "visitor",
          createdAt: customer.createdAt.toISOString(),
          points: customer.points,
          whatsappOptIn: customer.whatsappOptIn,
          vouchers: customer.vouchers.map((voucher) => ({
            code: voucher.code,
            title: locale === "ar" ? voucher.titleAr : voucher.titleFr,
            expiresAt: voucher.expiresAt.toISOString(),
            usedAt: voucher.usedAt?.toISOString() ?? null,
          })),
          outcomes: outcomes.map((outcome: { kind: string; created_at: string }) => ({
            kind: outcome.kind,
            createdAt: new Date(outcome.created_at).toISOString(),
          })),
        },
        promise: badge
          ? {
              label: promiseStatusLabel(badge.status, locale),
              slotAtLabel: promiseSlotLabel(badge.slotAt, locale),
            }
          : null,
      };
    }
  }

  return (
    <div className="space-y-0">
      <div className="flex items-start justify-between gap-3 pb-3">
        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold leading-8 text-foreground">{t.title}</h1>
          <p className="text-[12px] leading-5 text-muted-foreground">
            <bdi>{visible.length}</bdi> {t.results}
            {query ? ` · «${query}»` : ""}
          </p>
          <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{t.subtitle}</p>
        </div>
        <Link
          href={`/${locale}/admin/new`}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 bg-tape px-3 text-[12px] font-semibold text-primary-foreground active:bg-tape/90"
        >
          <Plus className="size-4" aria-hidden="true" strokeWidth={2} />
          {t.newVisitor}
        </Link>
      </div>

      <div className="space-y-2 pb-3">
        <VisitorSearch
          action={`/${locale}/admin/visitors`}
          id="visitors-search"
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

      {rows.length === 0 ? (
        <section className="border-y border-foreground/15 bg-card px-4 py-10 text-center">
          <Users
            className="mx-auto size-8 text-muted-foreground/70"
            aria-hidden="true"
            strokeWidth={1.5}
          />
          <p className="mt-2 text-[15px] font-semibold leading-6 text-foreground">
            {t.emptyAllTitle}
          </p>
          <p className="mx-auto mt-1 max-w-xs text-[12px] leading-5 text-muted-foreground">
            {t.emptyAllBody}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <Link
              href={`/${locale}/admin/new`}
              className="inline-flex h-11 items-center bg-tape px-3 text-[12px] font-semibold text-primary-foreground active:bg-tape/90"
            >
              {t.registerFirst}
            </Link>
            <Link
              href={`/${locale}/admin/poster`}
              className="inline-flex h-11 items-center border border-foreground/20 px-3 text-[12px] font-semibold text-foreground active:bg-muted"
            >
              {t.openPoster}
            </Link>
          </div>
        </section>
      ) : visible.length === 0 ? (
        <section className="border-y border-foreground/15 bg-card px-4 py-10 text-center">
          <Users
            className="mx-auto size-8 text-muted-foreground/70"
            aria-hidden="true"
            strokeWidth={1.5}
          />
          <p className="mt-2 text-[15px] font-semibold leading-6 text-foreground">
            {query
              ? t.emptySearch
              : filter === "promised"
                ? t.emptyPromised
                : t.emptyFilter}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {query ? (
              <Link
                href={href({ q: "" })}
                className="inline-flex h-11 items-center border border-foreground/20 px-3 text-[12px] font-semibold text-foreground active:bg-muted"
              >
                {t.resetSearch}
              </Link>
            ) : null}
            <Link
              href={href({ filter: "all" })}
              className="inline-flex h-11 items-center border border-tape px-3 text-[12px] font-semibold text-tape active:bg-tape/5"
            >
              {t.showAll}
            </Link>
          </div>
        </section>
      ) : (
        <section aria-live="polite">
          {visible.map((row) => {
            const badge = promiseMap.get(row.customerId);
            const voucherTitle =
              locale === "ar" ? row.voucherTitleAr : row.voucherTitleFr;
            const expiry = row.expiresAt
              ? row.usedAt
                ? t.used
                : row.expired
                  ? t.expired
                  : `${copy.card.expires} ${remainingHoursLabel(row.expiresAt, locale)}`
              : null;
            const lastOutcome = row.lastOutcome
              ? outcomeLabel(row.lastOutcome, copy)
              : null;
            return (
              <Link
                key={row.customerId}
                href={href({ includeVisitor: row.customerId })}
                className="flex min-h-[64px] items-center gap-2 border-b border-foreground/15 py-2.5 active:bg-muted/60"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    <p className="max-w-full truncate text-[15px] font-semibold leading-5 text-foreground">
                      {displayCustomerName(row.name, locale)}
                    </p>
                    <span className="inline-flex h-5 items-center border border-foreground/20 px-1 text-[10px] font-semibold text-muted-foreground">
                      {row.stage === "buyer" ? t.buyer : t.visitor}
                    </span>
                    {badge && badge.status === "scheduled" ? (
                      <span className="inline-flex h-5 items-center gap-1 bg-tape px-1.5 text-[10px] font-semibold text-primary-foreground">
                        {t.promise} <bdi dir="ltr">{promiseSlotLabel(badge.slotAt, locale)}</bdi>
                      </span>
                    ) : null}
                    {isReturned(row) ? (
                      <span className="inline-flex h-5 items-center bg-success/10 px-1.5 text-[10px] font-semibold text-success-foreground">
                        {lastOutcome}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] leading-4 text-muted-foreground" dir="ltr">
                    {formatAlgerianPhoneLocal(row.phone)}
                  </p>
                  <p className="mt-0.5 truncate text-[12px] leading-5 text-foreground/75">
                    {voucherTitle ?? t.noVoucher}
                    {expiry ? ` · ${expiry}` : ""}
                  </p>
                </div>
                <ChevronLeft
                  className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                  aria-hidden="true"
                  strokeWidth={1.8}
                />
              </Link>
            );
          })}
        </section>
      )}

      {rows.length >= 250 ? (
        <p className="pt-3 text-center text-[11px] leading-5 text-muted-foreground/80">
          {t.limitNote}
        </p>
      ) : null}

      {selectedId && !sheet ? (
        <p
          role="alert"
          className="mt-3 border border-destructive/30 bg-destructive/5 px-4 py-3 text-[13px] leading-5 text-destructive-foreground"
        >
          {t.notFound}
        </p>
      ) : null}

      {sheet ? (
        <VisitorDetailSheet
          locale={locale}
          data={sheet.data}
          promise={sheet.promise}
          closeHref={href({})}
          cardHref={`/${locale}/card/${sheet.data.publicToken}`}
        />
      ) : null}
    </div>
  );
}

function outcomeLabel(
  kind: string,
  copy: ReturnType<typeof getOwnerCopy>,
): string {
  const labels: Record<string, string> = {
    contacted: copy.scan.contacted,
    returned: copy.scan.returned,
    bought: copy.scan.bought,
    lost: copy.scan.lost,
    gift_used: copy.scan.useGift,
  };
  return labels[kind] ?? kind;
}

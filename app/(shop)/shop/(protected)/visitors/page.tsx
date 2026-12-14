import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Plus, Search, Users } from "lucide-react";

import { VisitorSheet } from "@/components/owner/visitor-sheet";
import { buildWhatsappMessage } from "@/components/owner/messages";
import { buttonVariants } from "@/components/system/button";
import { EmptyState } from "@/components/system/empty-state";
import { PageTitle } from "@/components/system/stat-tile";
import { requireAdmin } from "@/lib/auth/guard";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { hoursBetween } from "@/lib/domain/time";
import { formatHours, formatVisitors, getCopy } from "@/lib/i18n/v2";

import {
  VISITORS_PAGE_SIZE,
  VISITOR_FILTERS,
  getVisitorCard,
  searchVisitors,
  type VisitorFilter,
  type VisitorListRow,
} from "./visitor-data";

export const metadata: Metadata = { title: "Visiteurs", robots: { index: false } };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseFilter(raw: string | undefined): VisitorFilter {
  return VISITOR_FILTERS.find((filter) => filter === raw) ?? "all";
}

function parsePage(raw: string | undefined): number {
  const value = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

export default async function VisitorsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    filter?: string;
    page?: string;
    visitor?: string;
  }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getCopy(locale);
  const settings = await requireAdmin(locale);
  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;

  const {
    q = "",
    filter: rawFilter,
    page: rawPage,
    visitor,
  } = await searchParams;
  const query = q.trim().slice(0, 80);
  const filter = parseFilter(rawFilter);
  const page = parsePage(rawPage);

  const { rows, total } = await searchVisitors({
    query,
    filter,
    page: page - 1,
    locale,
  });
  const pages = Math.max(1, Math.ceil(total / VISITORS_PAGE_SIZE));

  const selectedId = visitor && UUID_RE.test(visitor) ? visitor : null;
  const selected = selectedId ? await getVisitorCard(selectedId, locale) : null;

  const href = (next: {
    q?: string;
    filter?: VisitorFilter;
    page?: number;
    visitor?: string | null;
  }): string => {
    const search = new URLSearchParams();
    const nextQuery = next.q ?? query;
    const nextFilter = next.filter ?? filter;
    const nextPage = next.page ?? page;
    if (nextQuery) search.set("q", nextQuery);
    if (nextFilter !== "all") search.set("filter", nextFilter);
    if (nextPage > 1) search.set("page", String(nextPage));
    if (next.visitor) search.set("visitor", next.visitor);
    const suffix = search.toString();
    return `/${locale}/admin/visitors${suffix ? `?${suffix}` : ""}`;
  };

  const now = new Date();
  const giftLine = (row: VisitorListRow): string | null => {
    const status = row.usedAt
      ? copy.sheet.giftUsed
      : row.expiresAt && hoursBetween(now, row.expiresAt) <= 0
        ? copy.sheet.giftExpired
        : row.expiresAt
          ? copy.sheet.giftRemaining.replace(
              "{hours}",
              formatHours(locale, Math.max(1, hoursBetween(now, row.expiresAt))),
            )
          : null;
    const giftName =
      settings.giftNameAr && settings.giftNameFr
        ? locale === "ar"
          ? settings.giftNameAr
          : settings.giftNameFr
        : null;
    if (!giftName && !status) return null;
    return [giftName, status].filter(Boolean).join(" · ");
  };

  const outcomeLabel = (kind: string | null): string | null => {
    switch (kind) {
      case "returned":
        return copy.outcome.returned;
      case "bought":
        return copy.outcome.bought;
      case "lost":
        return copy.outcome.lost;
      case "gift_used":
        return copy.outcome.gift;
      default:
        return null;
    }
  };

  const isFiltered = filter !== "all" || query.length > 0;

  return (
    <div className="space-y-3">
      <PageTitle
        title={copy.visitors.title}
        subtitle={
          <>
            <span className="block">{formatVisitors(locale, total)}</span>
            {query ? (
              <span className="block truncate text-caption">«{query}»</span>
            ) : null}
          </>
        }
        actions={
          <span className="flex items-center gap-1">
            {/* API route returns a CSV attachment; a plain anchor is correct. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/api/export/contacts"
              aria-label={copy.visitors.export}
              className="inline-flex size-11 items-center justify-center rounded-full bg-card text-foreground/70 active:bg-overlay-press"
            >
              <Download className="size-5" aria-hidden="true" strokeWidth={1.7} />
            </a>
            <Link
              href={`/${locale}/admin/new`}
              aria-label={copy.today.emptyPrimary}
              className="inline-flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground active:bg-primary-pressed"
            >
              <Plus className="size-5" aria-hidden="true" strokeWidth={2} />
            </Link>
          </span>
        }
      />

      <Form
        action={`/${locale}/admin/visitors`}
        role="search"
        className="flex items-center gap-2"
      >
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">{copy.visitors.search}</span>
          <Search
            className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground"
            aria-hidden="true"
            strokeWidth={1.8}
          />
          <input
            type="search"
            name="q"
            defaultValue={query}
            enterKeyHint="search"
            autoComplete="off"
            placeholder={copy.visitors.searchPlaceholder}
            className="h-11 w-full rounded-[12px] border border-separator bg-card ps-9 pe-3 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-brand"
          />
        </label>
        {filter !== "all" ? (
          <input type="hidden" name="filter" value={filter} />
        ) : null}
        {query ? (
          <Link
            href={href({ q: "" })}
            className="inline-flex h-11 shrink-0 items-center rounded-[12px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press"
          >
            {copy.visitors.clear}
          </Link>
        ) : null}
      </Form>

      <nav
        aria-label={copy.visitors.title}
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5"
      >
        {VISITOR_FILTERS.map((key) => {
          const active = key === filter;
          return (
            <Link
              key={key}
              href={href({ filter: key, page: 1, visitor: null })}
              aria-current={active ? "page" : undefined}
              className={`inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-footnote font-semibold ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-foreground/70 active:bg-overlay-press"
              }`}
            >
              {copy.visitors.filter[key]}
            </Link>
          );
        })}
      </nav>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Users aria-hidden="true" />}
          title={
            isFiltered
              ? query
                ? copy.empty.search
                : copy.empty.filter
              : copy.visitors.empty
          }
          primary={
            isFiltered ? (
              <Link
                href={`/${locale}/admin/visitors`}
                className={buttonVariants({ variant: "secondary", size: "lg" })}
              >
                {copy.visitors.reset}
              </Link>
            ) : (
              <Link
                href={`/${locale}/admin/new`}
                className={buttonVariants({ variant: "primary", size: "lg" })}
              >
                {copy.today.emptyPrimary}
              </Link>
            )
          }
        />
      ) : (
        <section
          aria-live="polite"
          className="overflow-hidden rounded-[20px] bg-card"
        >
          <ul className="divide-y divide-separator/70">
            {rows.map((row) => {
              const lastLabel = outcomeLabel(row.lastOutcome);
              const line = giftLine(row);
              return (
                <li key={row.customerId}>
                  <Link
                    href={href({ visitor: row.customerId })}
                    className="flex min-h-16 items-center gap-3 px-4 py-2.5 pressable"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-body font-semibold text-foreground">
                          {row.name}
                        </span>
                        {row.stage === "buyer" ? (
                          <span className="shrink-0 text-caption font-semibold text-brand">
                            {copy.today.reason.buyer}
                          </span>
                        ) : null}
                      </span>
                      <span
                        className="mt-0.5 block text-footnote text-muted-foreground"
                        dir="ltr"
                      >
                        {formatAlgerianPhoneLocal(row.phone)}
                      </span>
                      {line ? (
                        <span className="mt-0.5 block truncate text-caption text-muted-foreground">
                          {line}
                        </span>
                      ) : null}
                    </span>
                    {lastLabel ? (
                      <span className="shrink-0 rounded-full bg-success-soft px-2 py-0.5 text-caption font-semibold text-success">
                        {lastLabel}
                      </span>
                    ) : null}
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground/70 rtl:rotate-180"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {pages > 1 ? (
        <nav
          aria-label={copy.visitors.title}
          className="flex items-center justify-between gap-2 pt-1"
        >
          {page > 1 ? (
            <Link
              href={href({ page: page - 1, visitor: null })}
              className="inline-flex h-11 items-center gap-1 rounded-[12px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press"
            >
              <ChevronLeft
                className="size-4 rtl:rotate-180"
                aria-hidden="true"
                strokeWidth={1.8}
              />
              {copy.aria.previous}
            </Link>
          ) : (
            <span aria-hidden="true" />
          )}
          <span className="num text-footnote text-muted-foreground">
            <bdi>
              {page} / {pages}
            </bdi>
          </span>
          {page < pages ? (
            <Link
              href={href({ page: page + 1, visitor: null })}
              className="inline-flex h-11 items-center gap-1 rounded-[12px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press"
            >
              {copy.visitors.loadMore}
              <ChevronLeft
                className="size-4 rotate-180 rtl:rotate-0"
                aria-hidden="true"
                strokeWidth={1.8}
              />
            </Link>
          ) : (
            <span aria-hidden="true" />
          )}
        </nav>
      ) : null}

      {selected ? (
        <VisitorSheet
          locale={locale}
          customer={{
            customerId: selected.customerId,
            publicToken: selected.publicToken,
            name: selected.name,
            phone: selected.phone,
            createdAt: selected.createdAt,
            stage: selected.stage,
            whatsappOptIn: selected.whatsappOptIn,
            voucherTitle:
              settings.giftNameAr && settings.giftNameFr
                ? locale === "ar"
                  ? settings.giftNameAr
                  : settings.giftNameFr
                : selected.voucherTitle,
            expiresAt: selected.expiresAt,
            usedAt: selected.usedAt,
            lastOutcome: selected.lastOutcome,
            lastOutcomeAt: selected.lastOutcomeAt,
            note: selected.note,
          }}
          shopName={shopName}
          message={buildWhatsappMessage({
            locale,
            variant: "followUp",
            name: selected.name,
            shopName,
            expiresAt: selected.expiresAt,
            now,
          })}
          closeHref={href({ visitor: null })}
        />
      ) : null}
    </div>
  );
}

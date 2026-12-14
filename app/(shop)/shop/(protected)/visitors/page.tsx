import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Plus, Search, Users } from "lucide-react";

import { VisitorSheet } from "@/components/owner/visitor-sheet";
import { buildWhatsappMessage } from "@/components/owner/messages";
import { visitorGates } from "@/components/owner/role-gates";
import { buttonVariants } from "@/components/system/button";
import { EmptyState } from "@/components/system/empty-state";
import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import { isStaffRole } from "@/lib/auth/roles";
import { getShopLocale } from "@/lib/shop/locale";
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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseFilter(raw: string | undefined): VisitorFilter {
  return VISITOR_FILTERS.find((filter) => filter === raw) ?? "all";
}

function parsePage(raw: string | undefined): number {
  const value = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

export default async function VisitorsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    filter?: string;
    page?: string;
    visitor?: string;
  }>;
}) {
  const locale = await getShopLocale();
  const copy = getCopy(locale);
  // People view is counter+ (ADR 0010). New is manager+ (`/shop/new` guard), the
  // CSV export is manager+ and the visitor delete is owner-only, so the UI hides
  // exactly what the server refuses (D2 §1/§7; `components/owner/role-gates.ts`).
  const { settings, staff } = await requireStaffPage("counter");
  const role = isStaffRole(staff.role) ? staff.role : "counter";
  const gates = visitorGates(role);
  const canExport = gates.export;
  const canDelete = gates.delete;
  const canCreate = gates.create;
  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;

  const { q = "", filter: rawFilter, page: rawPage, visitor } = await searchParams;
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
    return `/shop/visitors${suffix ? `?${suffix}` : ""}`;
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
            {query ? <span className="text-caption block truncate">«{query}»</span> : null}
          </>
        }
        actions={
          canExport || canCreate ? (
            <span className="flex items-center gap-1">
              {canExport ? (
                <>
                  {/* API route returns a CSV attachment; a plain anchor is correct. */}
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                  <a
                    href="/shop/export/contacts"
                    aria-label={copy.visitors.export}
                    className="bg-card text-foreground/70 active:bg-overlay-press inline-flex size-11 items-center justify-center rounded-full"
                  >
                    <Download className="size-5" aria-hidden="true" strokeWidth={1.7} />
                  </a>
                </>
              ) : null}
              {canCreate ? (
                <Link
                  href={`/shop/new`}
                  aria-label={copy.today.emptyPrimary}
                  className="bg-primary text-primary-foreground active:bg-primary-pressed inline-flex size-11 items-center justify-center rounded-full"
                >
                  <Plus className="size-5" aria-hidden="true" strokeWidth={2} />
                </Link>
              ) : null}
            </span>
          ) : undefined
        }
      />

      <Form action={`/shop/visitors`} role="search" className="flex items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">{copy.visitors.search}</span>
          <Search
            className="text-muted-foreground pointer-events-none absolute inset-y-0 start-3 my-auto size-4"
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
            className="border-separator bg-card text-body text-foreground placeholder:text-muted-foreground focus-visible:border-brand h-11 w-full rounded-[12px] border ps-9 pe-3 outline-none"
          />
        </label>
        {filter !== "all" ? <input type="hidden" name="filter" value={filter} /> : null}
        {query ? (
          <Link
            href={href({ q: "" })}
            className="text-footnote text-brand active:bg-overlay-press inline-flex h-11 shrink-0 items-center rounded-[12px] px-3 font-semibold"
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
              className={`text-footnote inline-flex h-9 shrink-0 items-center rounded-full px-3.5 font-semibold ${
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
          title={isFiltered ? (query ? copy.empty.search : copy.empty.filter) : copy.visitors.empty}
          primary={
            isFiltered ? (
              <Link
                href={`/shop/visitors`}
                className={buttonVariants({ variant: "secondary", size: "lg" })}
              >
                {copy.visitors.reset}
              </Link>
            ) : canCreate ? (
              <Link
                href={`/shop/new`}
                className={buttonVariants({ variant: "primary", size: "lg" })}
              >
                {copy.today.emptyPrimary}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <section aria-live="polite" className="bg-card overflow-hidden rounded-[20px]">
          <ul className="divide-separator/70 divide-y">
            {rows.map((row) => {
              const lastLabel = outcomeLabel(row.lastOutcome);
              const line = giftLine(row);
              return (
                <li key={row.customerId}>
                  <Link
                    href={href({ visitor: row.customerId })}
                    className="pressable flex min-h-16 items-center gap-3 px-4 py-2.5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="text-body text-foreground truncate font-semibold">
                          {row.name}
                        </span>
                        {row.stage === "buyer" ? (
                          <span className="text-caption text-brand shrink-0 font-semibold">
                            {copy.today.reason.buyer}
                          </span>
                        ) : null}
                      </span>
                      <span className="text-footnote text-muted-foreground mt-0.5 block" dir="ltr">
                        {formatAlgerianPhoneLocal(row.phone)}
                      </span>
                      {line ? (
                        <span className="text-caption text-muted-foreground mt-0.5 block truncate">
                          {line}
                        </span>
                      ) : null}
                    </span>
                    {lastLabel ? (
                      <span className="bg-success-soft text-caption text-success shrink-0 rounded-full px-2 py-0.5 font-semibold">
                        {lastLabel}
                      </span>
                    ) : null}
                    <ChevronRight
                      className="text-muted-foreground/70 size-4 shrink-0 rtl:rotate-180"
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
              className="text-footnote text-brand active:bg-overlay-press inline-flex h-11 items-center gap-1 rounded-[12px] px-3 font-semibold"
            >
              <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" strokeWidth={1.8} />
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
              className="text-footnote text-brand active:bg-overlay-press inline-flex h-11 items-center gap-1 rounded-[12px] px-3 font-semibold"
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
          canDelete={canDelete}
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

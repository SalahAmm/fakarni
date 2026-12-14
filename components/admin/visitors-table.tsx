"use client";

import {
  createColumnHelper,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import type { VisitorListRow } from "@/app/[locale]/admin/(protected)/visitors/visitor-data";
import { displayCustomerName } from "@/lib/domain/customer-name";
import type { Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatDate } from "@/lib/domain/time";
import { cn } from "@/lib/utils";

export type VisitorsTableRow = VisitorListRow & { href: string };

const PAGE_SIZE = 15;

/**
 * Directory rows with client sorting + pagination (TanStack Table).
 * Server-side chips/search still own *which* rows load; this owns order
 * and paging over the loaded set — no reloads on sort or page turns.
 */
export function VisitorsTable({ rows, locale }: { rows: VisitorsTableRow[]; locale: Locale }) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "createdAt", desc: true }]);
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: PAGE_SIZE });

  const labels =
    locale === "ar"
      ? {
          name: "الاسم",
          phone: "الهاتف",
          created: "التسجيل",
          stage: "الحالة",
          visitor: "زائر",
          buyer: "عميل",
          prev: "قبل",
          next: "بعد",
        }
      : {
          name: "Nom",
          phone: "Téléphone",
          created: "Inscription",
          stage: "Statut",
          visitor: "Visiteur",
          buyer: "Client",
          prev: "Préc.",
          next: "Suiv.",
        };

  const columnHelper = createColumnHelper<VisitorsTableRow>();
  const columns = [
    columnHelper.accessor((row) => displayCustomerName(row.name, locale), {
      id: "name",
      header: labels.name,
    }),
    columnHelper.accessor("phone", { header: labels.phone }),
    columnHelper.accessor("createdAt", { header: labels.created }),
    columnHelper.accessor("stage", { header: labels.stage }),
  ];

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const sortPills = [
    { id: "name", label: labels.name },
    { id: "phone", label: labels.phone },
    { id: "createdAt", label: labels.created },
    { id: "stage", label: labels.stage },
  ];

  return (
    <div>
      <div className="flex gap-1.5 pb-2" role="group" aria-label={labels.stage}>
        {sortPills.map((pill) => {
          const active = sorting[0]?.id === pill.id;
          const desc = active && sorting[0]?.desc;
          return (
            <button
              key={pill.id}
              type="button"
              aria-pressed={active}
              onClick={() => table.getColumn(pill.id)?.toggleSorting(desc !== true)}
              className={cn(
                "pressable inline-flex h-11 items-center gap-1 rounded-full px-3.5 text-[12px] font-semibold",
                active
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-foreground",
              )}
            >
              {pill.label}
              {active ? (
                desc ? (
                  <ArrowDown className="size-3.5" aria-hidden="true" />
                ) : (
                  <ArrowUp className="size-3.5" aria-hidden="true" />
                )
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-[20px] border border-border bg-card">
        {table.getRowModel().rows.map((tableRow) => {
          const row = tableRow.original;
          return (
            <Link
              key={row.customerId}
              href={row.href}
              className="pressable flex min-h-[64px] items-center gap-2 border-b border-border px-4 py-2.5 last:border-b-0"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  <p className="max-w-full truncate text-[15px] font-semibold leading-5 text-foreground">
                    {displayCustomerName(row.name, locale)}
                  </p>
                  <span className="inline-flex h-5 items-center rounded-full border border-border px-1.5 text-[10px] font-semibold text-muted-foreground">
                    {row.stage === "buyer" ? labels.buyer : labels.visitor}
                  </span>
                </div>
                <p className="text-[11px] leading-4 text-muted-foreground tabular" dir="ltr">
                  {formatAlgerianPhoneLocal(row.phone)}
                </p>
                <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                  {formatDate(row.createdAt, locale, { day: "numeric", month: "short" })}
                  {row.archivedAt
                    ? ` · ${locale === "ar" ? "في الأرشيف" : "Archivé"}`
                    : ""}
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
      </div>

      {table.getPageCount() > 1 ? (
        <div className="flex items-center justify-between pt-3">
          <button
            type="button"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
            className="pressable inline-flex h-11 items-center gap-1 rounded-full border border-border bg-card px-4 text-[13px] font-semibold text-foreground disabled:opacity-50"
          >
            <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            {labels.prev}
          </button>
          <bdi className="text-[12px] font-medium tabular text-muted-foreground">
            {table.getState().pagination.pageIndex + 1} / {table.getPageCount()}
          </bdi>
          <button
            type="button"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
            className="pressable inline-flex h-11 items-center gap-1 rounded-full border border-border bg-card px-4 text-[13px] font-semibold text-foreground disabled:opacity-50"
          >
            {labels.next}
            <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

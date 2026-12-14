"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  MessageCircle,
  Search,
  Tag as TagIcon,
  Trash2,
  X,
} from "lucide-react";

import { Sheet } from "@/components/system/sheet";
import { toast } from "@/components/ui/toast";
import { FilterSheet } from "@/components/owner/people/filter-sheet";
import { describeRule, fillCount } from "@/components/owner/people/describe";
import {
  bulkDeleteAction,
  bulkExportAction,
  bulkTagAction,
  deleteSegmentAction,
  prepareAudienceAction,
  prepareFilterAction,
  undoBulkAction,
} from "@/lib/actions/segments";
import type {
  AudienceSnapshot,
  FilterGroup,
  FilterRule,
  SegmentErrorCode,
} from "@/lib/db/queries/segments";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatHours, formatVisitors } from "@/lib/i18n/v2/format";
import type { Locale } from "@/lib/domain/locales";
import { cn } from "@/lib/utils";

import type {
  PeopleFilterBase,
  PeopleLabels,
  PeopleRow,
  PeopleSegments,
  PeopleSelection,
  PeopleTag,
} from "@/components/owner/people/types";

/**
 * The People list island.
 *
 * Filtering, counts and pagination are 100% server-side (URL state + the E5
 * query layer); this island only:
 * - debounces the search into the URL,
 * - renders the server-supplied rows and lets the owner long-press to select,
 * - runs the sticky bulk bar through guarded Server Actions (tag/export/delete/
 *   audience), each with an audited undo lane where the spec allows one.
 */
export function PeopleShell({
  labels,
  locale,
  filter,
  base,
  rows,
  total,
  page,
  nextHref,
  prevHref,
  segments,
  tags,
}: {
  labels: PeopleLabels;
  locale: Locale;
  filter: FilterGroup;
  base: PeopleFilterBase;
  rows: PeopleRow[];
  total: number;
  page: number;
  nextHref: string | null;
  prevHref: string | null;
  segments: PeopleSegments;
  tags: PeopleTag[];
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [search, setSearch] = useState(base.search);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectAll, setSelectAll] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [tagOpen, setTagOpen] = useState(false);
  const [tagMode, setTagMode] = useState<"add" | "remove">("add");
  const [tagName, setTagName] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteCount, setDeleteCount] = useState("");
  const [audience, setAudience] = useState<AudienceSnapshot | null>(null);
  const [person, setPerson] = useState<PeopleRow | null>(null);
  const [deleteSegment, setDeleteSegment] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selecting = selectAll || selected.size > 0;
  const selectionCount = selectAll ? total : selected.size;
  const hasFilter = filter.rules.some((rule) => rule.field !== "search") || (filter.groups?.length ?? 0) > 0;

  useEffect(() => {
    setSearch(base.search);
  }, [base.search]);

  /** Build a `/shop/people` href without re-encoding the AST client-side. */
  const href = (next: { search?: string; segment?: string | null; cursors?: string[] }) => {
    const params = new URLSearchParams();
    if (next.segment !== undefined) {
      if (next.segment) params.set("segment", next.segment);
    } else if (base.segment) {
      params.set("segment", base.segment);
    } else if (base.encodedFilter) {
      params.set("f", base.encodedFilter);
    }
    const nextSearch = next.search ?? "";
    if (nextSearch) params.set("q", nextSearch);
    for (const cursor of next.cursors ?? []) params.append("c", cursor);
    const suffix = params.toString();
    return `/shop/people${suffix ? `?${suffix}` : ""}`;
  };

  const onSearchChange = (value: string) => {
    setSearch(value);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      startTransition(() => {
        router.push(href({ search: value.trim().slice(0, 80) }));
      });
    }, 300);
  };

  const clearSelection = () => {
    setSelected(new Set());
    setSelectAll(false);
    setError(null);
  };

  const buildSelection = (): PeopleSelection =>
    selectAll ? { kind: "filter", filter } : { kind: "ids", ids: [...selected] };

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const errorText = (code: SegmentErrorCode): string => {
    switch (code) {
      case "denied":
        return labels.bulk.denied;
      case "count_changed":
      case "undo_expired":
      case "already_undone":
        return labels.errors.stale;
      case "batch_too_large":
      case "nothing_selected":
        return labels.errors.generic;
      case "duplicate":
        return labels.tags.duplicate;
      case "invalid_tag":
        return labels.tags.tooLong;
      case "max_segments":
        return labels.segments.max;
      case "share_owner_only":
        return labels.segments.shareOwnerOnly;
      default:
        return labels.errors.generic;
    }
  };

  const notify = (title: string, undo?: { auditId: string }) => {
    toast.add({
      title,
      type: "success",
      ...(undo
        ? {
            actionProps: {
              children: labels.bulk.undo,
              onClick: () => {
                void undoBulkAction({ auditId: undo.auditId }).then((result) => {
                  if (result.ok) {
                    router.refresh();
                    toast.add({ title: labels.bulk.undoHint, type: "success" });
                  } else {
                    toast.add({ title: errorText(result.error), type: "error" });
                  }
                });
              },
            },
          }
        : {}),
    });
  };

  const runBulkTag = () => {
    if (!tagName.trim()) return;
    setBusy(true);
    startTransition(async () => {
      const result = await bulkTagAction({
        selection: buildSelection(),
        mode: tagMode,
        tagName,
        expectedCount: selectionCount,
      });
      setBusy(false);
      if (!result.ok) {
        setError(errorText(result.error));
        return;
      }
      setTagOpen(false);
      setTagName("");
      clearSelection();
      notify(labels.segments.saved, { auditId: result.auditId });
      router.refresh();
    });
  };

  const runDelete = () => {
    setBusy(true);
    startTransition(async () => {
      const result = await bulkDeleteAction({
        selection: buildSelection(),
        expectedCount: selectionCount,
      });
      setBusy(false);
      if (!result.ok) {
        setError(errorText(result.error));
        return;
      }
      setDeleteOpen(false);
      setDeleteCount("");
      clearSelection();
      notify(labels.bulk.deleteHint, { auditId: result.auditId });
      router.refresh();
    });
  };

  const runExport = () => {
    setBusy(true);
    startTransition(async () => {
      const result = await bulkExportAction({
        selection: buildSelection(),
        expectedCount: selectionCount,
      });
      setBusy(false);
      if (!result.ok) {
        setError(errorText(result.error));
        return;
      }
      const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = result.filename;
      anchor.click();
      URL.revokeObjectURL(url);
      clearSelection();
      toast.add({ title: labels.export.done, type: "success" });
    });
  };

  const runAudience = () => {
    setBusy(true);
    startTransition(async () => {
      const result = await prepareAudienceAction({
        selection: buildSelection(),
        channel: "whatsapp_manual",
      });
      setBusy(false);
      if (!result.ok) {
        setError(errorText(result.error));
        return;
      }
      setAudience(result.snapshot);
    });
  };

  const activeRules = filter.rules.filter((rule) => rule.field !== "search");
  const searchRule = filter.rules.find((rule) => rule.field === "search");
  const visibleSearch = base.search || (searchRule?.field === "search" ? searchRule.value : "");

  const removeRule = (target: FilterRule) => {
    const next: FilterGroup = {
      ...filter,
      rules: filter.rules.filter((rule) => rule !== target),
    };
    startTransition(async () => {
      const result = await prepareFilterAction({ filter: next });
      if (result.ok) router.push(result.href);
      else setError(errorText(result.error));
    });
  };

  const seededChips = segments.seeded.filter((segment) => segment.chip);
  const personalChips = [...segments.personal, ...segments.shared];

  return (
    <div className="space-y-3">
      <form
        role="search"
        className="flex items-center gap-2"
        onSubmit={(event) => event.preventDefault()}
      >
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">{labels.search}</span>
          <Search
            className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground"
            aria-hidden="true"
            strokeWidth={1.8}
          />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            enterKeyHint="search"
            autoComplete="off"
            placeholder={labels.searchPlaceholder}
            className="h-11 w-full rounded-[12px] border border-separator bg-card ps-9 pe-3 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-brand"
          />
        </label>
        {visibleSearch ? (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            className="inline-flex h-11 shrink-0 items-center rounded-[12px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press"
          >
            {labels.clear}
          </button>
        ) : null}
      </form>

      <nav aria-label={labels.title} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
        <Link
          href={href({ segment: null, cursors: [] })}
          aria-current={!base.segment && !hasFilter && !visibleSearch ? "page" : undefined}
          className={chipClass(!base.segment && !hasFilter && !visibleSearch)}
        >
          {labels.chips.all}
        </Link>
        {seededChips.map((segment) => (
          <Link
            key={segment.id}
            href={`/shop/people?segment=${encodeURIComponent(segment.key ?? "")}`}
            aria-current={base.segment === segment.key ? "page" : undefined}
            className={chipClass(base.segment === segment.key)}
          >
            {labels.segments.seeded[segment.key as keyof PeopleLabels["segments"]["seeded"]] ??
              segment.name}
            <span className="num ms-1 text-caption font-normal opacity-80">
              {segment.count}
            </span>
          </Link>
        ))}
        <button type="button" onClick={() => setFilterOpen(true)} className={chipClass(false)}>
          {labels.chips.addFilter}
        </button>
      </nav>

      {personalChips.length > 0 ? (
        <nav aria-label={labels.segments.title} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
          {personalChips.map((segment) => (
            <span key={segment.id} className="inline-flex items-center gap-1">
              <Link href={segment.href} className={chipClass(false)}>
                {segment.name}
                <span className="num ms-1 text-caption font-normal opacity-80">
                  {segment.count}
                </span>
              </Link>
              {segment.canDelete ? (
                <button
                  type="button"
                  aria-label={labels.segments.delete}
                  onClick={() => setDeleteSegment({ id: segment.id, name: segment.name })}
                  className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground active:bg-overlay-press"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </span>
          ))}
        </nav>
      ) : null}

      {activeRules.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {activeRules.map((rule, index) => (
            <button
              key={`${JSON.stringify(rule)}-${index}`}
              type="button"
              onClick={() => removeRule(rule)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-soft px-3 text-footnote font-semibold text-brand-soft-foreground"
            >
              {describeRule(labels, rule, locale) ?? labels.filters.title}
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ))}
          <Link
            href={href({ segment: null, cursors: [] })}
            className="inline-flex h-9 items-center rounded-full px-3 text-footnote font-semibold text-brand active:bg-overlay-press"
          >
            {labels.filters.clearAll}
          </Link>
        </div>
      ) : null}

      <p className="text-footnote text-muted-foreground" aria-live="polite">
        {formatVisitors(locale, total)}
      </p>

      {error ? (
        <p role="alert" className="rounded-[12px] bg-destructive/10 px-3 py-2 text-footnote font-medium text-destructive">
          {error}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-12 text-center">
          <p className="text-headline font-semibold text-foreground">
            {hasFilter || visibleSearch ? labels.filteredEmpty : labels.empty}
          </p>
          {hasFilter || visibleSearch ? (
            <Link
              href="/shop/people"
              className="mt-4 inline-flex h-12 items-center rounded-[14px] bg-fill px-4 text-callout font-semibold text-foreground active:bg-overlay-press"
            >
              {labels.filteredEmptyCta}
            </Link>
          ) : null}
        </div>
      ) : (
        <section aria-live="polite" className="overflow-hidden rounded-[20px] bg-card">
          <ul className="divide-y divide-separator/70">
            {rows.map((row) => (
              <PersonRowItem
                key={row.customerId}
                labels={labels}
                locale={locale}
                row={row}
                selecting={selecting}
                checked={selectAll || selected.has(row.customerId)}
                onToggle={() => {
                  if (selectAll) {
                    setSelectAll(false);
                    setSelected(new Set([row.customerId]));
                    return;
                  }
                  toggle(row.customerId);
                }}
                onOpen={() => setPerson(row)}
              />
            ))}
          </ul>
        </section>
      )}

      {nextHref || prevHref ? (
        <nav className="flex items-center justify-between gap-2 pt-1" aria-label={labels.title}>
          {prevHref ? (
            <Link
              href={prevHref}
              className="inline-flex h-11 items-center gap-1 rounded-[12px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press"
            >
              <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" strokeWidth={1.8} />
              {labels.clear}
            </Link>
          ) : (
            <span aria-hidden="true" />
          )}
          <span className="num text-footnote text-muted-foreground">
            <bdi>{page}</bdi>
          </span>
          {nextHref ? (
            <Link
              href={nextHref}
              className="inline-flex h-11 items-center gap-1 rounded-[12px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press"
            >
              {labels.loadMore}
              <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" strokeWidth={1.8} />
            </Link>
          ) : (
            <span aria-hidden="true" />
          )}
        </nav>
      ) : null}

      {selecting ? (
        <div className="fixed inset-x-0 bottom-[calc(49px+var(--safe-b)+8px)] z-30">
          <div className="mx-auto w-full max-w-[440px] px-3">
            {!selectAll && total > selected.size ? (
              <button
                type="button"
                onClick={() => setSelectAll(true)}
                className="mb-1.5 flex min-h-11 w-full items-center justify-between gap-2 rounded-[14px] bg-card px-3 text-footnote font-semibold text-foreground shadow-sm active:bg-overlay-press"
              >
                <span>{labels.bulk.selectAll}</span>
                {total > 500 ? (
                  <span className="text-caption font-normal text-muted-foreground">
                    {fillCount(labels.bulk.selectAllWarn, total)}
                  </span>
                ) : (
                  <span className="num text-caption font-normal text-muted-foreground">
                    {formatVisitors(locale, total)}
                  </span>
                )}
              </button>
            ) : null}
            <div className="flex h-16 items-stretch gap-1 rounded-[22px] border border-separator/60 bg-card px-2 shadow-lg">
              <span className="flex min-w-0 flex-1 flex-col justify-center ps-1">
                <span className="text-caption text-muted-foreground">{labels.selectHint}</span>
                <span className="num text-callout font-semibold text-foreground">
                  {fillCount(labels.bulk.selected, selectionCount)}
                </span>
              </span>
              <BulkButton
                label={labels.bulk.message}
                icon={<MessageCircle className="size-5" aria-hidden="true" />}
                onClick={runAudience}
                disabled={busy}
              />
              <BulkButton
                label={labels.bulk.tag}
                icon={<TagIcon className="size-5" aria-hidden="true" />}
                onClick={() => {
                  setTagOpen(true);
                  setError(null);
                }}
                disabled={busy}
              />
              <BulkButton
                label={labels.bulk.export}
                icon={<Download className="size-5" aria-hidden="true" />}
                onClick={runExport}
                disabled={busy}
              />
              <BulkButton
                label={labels.bulk.delete}
                icon={<Trash2 className="size-5" aria-hidden="true" />}
                onClick={() => {
                  setDeleteOpen(true);
                  setDeleteCount("");
                  setError(null);
                }}
                disabled={busy}
                destructive
              />
              <BulkButton
                label={labels.bulk.clearSelection}
                icon={<X className="size-5" aria-hidden="true" />}
                onClick={clearSelection}
                disabled={busy}
              />
            </div>
          </div>
        </div>
      ) : null}

      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        labels={labels}
        locale={locale}
        filter={filter}
        tags={tags}
      />

      <Sheet
        open={tagOpen}
        onOpenChange={setTagOpen}
        title={labels.bulk.tagTitle}
        footer={
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={runBulkTag}
              disabled={busy || !tagName.trim()}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-[14px] bg-primary text-callout font-semibold text-primary-foreground disabled:opacity-60"
            >
              {tagMode === "add" ? labels.bulk.tagAdd : labels.bulk.tagRemove}
            </button>
            <button
              type="button"
              onClick={() => setTagOpen(false)}
              className="inline-flex h-12 items-center justify-center rounded-[14px] bg-fill px-4 text-callout font-semibold text-foreground"
            >
              {labels.sheet.close}
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="flex gap-2">
            {(["add", "remove"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={tagMode === mode}
                onClick={() => setTagMode(mode)}
                className={cn(
                  "inline-flex h-9 items-center rounded-full px-3 text-footnote font-semibold",
                  tagMode === mode
                    ? "bg-primary text-primary-foreground"
                    : "bg-fill text-foreground/70",
                )}
              >
                {mode === "add" ? labels.bulk.tagAdd : labels.bulk.tagRemove}
              </button>
            ))}
          </div>
          {tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => setTagName(tag.name)}
                  className={cn(
                    "inline-flex h-9 items-center rounded-full px-3 text-footnote font-semibold",
                    tagName === tag.name
                      ? "bg-brand-soft text-brand-soft-foreground"
                      : "bg-fill text-foreground/70",
                  )}
                >
                  {tag.name}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-footnote text-muted-foreground">{labels.tags.empty}</p>
          )}
          <input
            type="text"
            value={tagName}
            onChange={(event) => setTagName(event.target.value)}
            maxLength={40}
            placeholder={labels.tags.placeholder}
            aria-label={labels.tags.placeholder}
            className="h-11 w-full rounded-[12px] border border-separator bg-card px-3 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-brand"
          />
        </div>
      </Sheet>

      <Sheet
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={labels.bulk.deleteTitle}
        description={labels.bulk.deleteHint}
        footer={
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={runDelete}
              disabled={busy || deleteCount.trim() !== String(selectionCount)}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-[14px] bg-destructive text-callout font-semibold text-destructive-foreground disabled:opacity-60"
            >
              {labels.bulk.delete}
            </button>
            <button
              type="button"
              onClick={() => setDeleteOpen(false)}
              className="inline-flex h-12 items-center justify-center rounded-[14px] bg-fill px-4 text-callout font-semibold text-foreground"
            >
              {labels.sheet.close}
            </button>
          </div>
        }
      >
        <div className="space-y-2">
          <label className="block text-footnote font-semibold text-muted-foreground">
            {fillCount(labels.bulk.deleteConfirm, selectionCount)}
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={deleteCount}
            onChange={(event) => setDeleteCount(event.target.value)}
            className="h-11 w-full rounded-[12px] border border-separator bg-card px-3 text-body text-foreground outline-none focus-visible:border-brand"
          />
        </div>
      </Sheet>

      <Sheet
        open={audience !== null}
        onOpenChange={(open) => {
          if (!open) setAudience(null);
        }}
        title={labels.audience.title}
        description={labels.audience.reviewTitle}
        footer={
          <button
            type="button"
            onClick={() => setAudience(null)}
            className="inline-flex h-12 w-full items-center justify-center rounded-[14px] bg-fill text-callout font-semibold text-foreground"
          >
            {labels.sheet.close}
          </button>
        }
      >
        {audience ? (
          <div className="space-y-2">
            <p className="num text-body font-semibold text-foreground">
              {fillCount(labels.audience.selected, audience.selected)}
            </p>
            <p className="num text-body font-semibold text-success">
              {fillCount(labels.audience.sendable, audience.sendable)}
            </p>
            <p className="num text-body font-semibold text-muted-foreground">
              {fillCount(labels.audience.excluded, audience.excluded)}
            </p>
            <p className="text-footnote text-muted-foreground">{labels.audience.manualHint}</p>
            <p className="text-footnote text-muted-foreground">{labels.audience.frequency}</p>
            {audience.sendable === 0 ? (
              <p className="text-footnote font-semibold text-destructive">
                {labels.audience.zero}
              </p>
            ) : null}
          </div>
        ) : null}
      </Sheet>

      <Sheet
        open={deleteSegment !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteSegment(null);
        }}
        title={labels.segments.delete}
        footer={
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={() => {
                if (!deleteSegment) return;
                startTransition(async () => {
                  const result = await deleteSegmentAction({ id: deleteSegment.id });
                  if (result.ok) {
                    setDeleteSegment(null);
                    router.refresh();
                  } else {
                    setError(errorText(result.error));
                    setDeleteSegment(null);
                  }
                });
              }}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-[14px] bg-destructive text-callout font-semibold text-destructive-foreground"
            >
              {labels.segments.delete}
            </button>
            <button
              type="button"
              onClick={() => setDeleteSegment(null)}
              className="inline-flex h-12 items-center justify-center rounded-[14px] bg-fill px-4 text-callout font-semibold text-foreground"
            >
              {labels.sheet.close}
            </button>
          </div>
        }
      >
        <p className="text-callout text-foreground">
          {labels.segments.deleteConfirm.replace("{name}", deleteSegment?.name ?? "")}
        </p>
      </Sheet>

      <PersonPreview
        labels={labels}
        locale={locale}
        person={person}
        onClose={() => setPerson(null)}
      />
    </div>
  );
}

function chipClass(active: boolean): string {
  return cn(
    "inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-footnote font-semibold",
    active
      ? "bg-primary text-primary-foreground"
      : "bg-card text-foreground/70 active:bg-overlay-press",
  );
}

function BulkButton({
  label,
  icon,
  onClick,
  disabled,
  destructive = false,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={cn(
        "flex w-12 flex-col items-center justify-center gap-0.5 rounded-[16px] text-[10px] font-semibold",
        destructive ? "text-destructive" : "text-foreground/80",
        disabled ? "opacity-50" : "active:bg-overlay-press",
      )}
    >
      {icon}
      <span className="max-w-12 truncate">{label}</span>
    </button>
  );
}

function PersonRowItem({
  labels,
  locale,
  row,
  selecting,
  checked,
  onToggle,
  onOpen,
}: {
  labels: PeopleLabels;
  locale: Locale;
  row: PeopleRow;
  selecting: boolean;
  checked: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  const startPress = () => {
    longPressed.current = false;
    timer.current = setTimeout(() => {
      longPressed.current = true;
      onToggle();
    }, 500);
  };
  const cancelPress = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const outcomeLabel =
    row.lastOutcomeKind === "returned"
      ? labels.filters.outcome.returned
      : row.lastOutcomeKind === "bought"
        ? labels.filters.outcome.bought
        : row.lastOutcomeKind === "lost"
          ? labels.filters.outcome.lost
          : row.lastOutcomeKind === "gift_used"
            ? labels.sheet.giftUsed
            : null;

  const giftHoursLeft = row.giftExpiresAt
    ? (new Date(row.giftExpiresAt).getTime() - Date.now()) / 3_600_000
    : null;
  const giftLine = row.giftUsedAt
    ? labels.sheet.giftUsed
    : giftHoursLeft !== null && giftHoursLeft <= 0
      ? labels.sheet.giftExpired
      : giftHoursLeft !== null
        ? labels.sheet.giftRemaining.replace("{hours}", formatHours(locale, Math.max(1, giftHoursLeft)))
        : null;

  return (
    <li>
      <button
        type="button"
        onPointerDown={startPress}
        onPointerUp={cancelPress}
        onPointerCancel={cancelPress}
        onPointerLeave={cancelPress}
        onClick={() => {
          if (longPressed.current) {
            longPressed.current = false;
            return;
          }
          if (selecting) onToggle();
          else onOpen();
        }}
        aria-pressed={selecting ? checked : undefined}
        className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-start pressable"
      >
        {selecting ? (
          <span
            aria-hidden="true"
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-full border",
              checked
                ? "border-primary bg-primary text-primary-foreground"
                : "border-separator bg-card",
            )}
          >
            {checked ? <X className="size-3.5 rotate-45" /> : null}
          </span>
        ) : null}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-body font-semibold text-foreground">
              {row.name || formatAlgerianPhoneLocal(row.phone)}
            </span>
            {row.isTest ? (
              <span className="shrink-0 rounded-full bg-fill px-1.5 text-caption text-muted-foreground">
                {labels.testBadge}
              </span>
            ) : null}
            {row.stage === "buyer" ? (
              <span className="shrink-0 text-caption font-semibold text-brand">
                {labels.filters.stage.buyer}
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 block text-footnote text-muted-foreground" dir="ltr">
            {formatAlgerianPhoneLocal(row.phone)}
          </span>
          {giftLine ? (
            <span className="mt-0.5 block truncate text-caption text-muted-foreground">
              {giftLine}
            </span>
          ) : null}
          {row.tags.length > 0 ? (
            <span className="mt-1 flex flex-wrap gap-1">
              {row.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-fill px-1.5 py-0.5 text-caption text-muted-foreground"
                >
                  {tag}
                </span>
              ))}
            </span>
          ) : null}
        </span>
        {outcomeLabel ? (
          <span className="shrink-0 rounded-full bg-success-soft px-2 py-0.5 text-caption font-semibold text-success">
            {outcomeLabel}
          </span>
        ) : null}
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground/70 rtl:rotate-180"
          aria-hidden="true"
        />
      </button>
    </li>
  );
}

function PersonPreview({
  labels,
  locale,
  person,
  onClose,
}: {
  labels: PeopleLabels;
  locale: Locale;
  person: PeopleRow | null;
  onClose: () => void;
}) {
  const consent = person?.marketingWhatsappOptIn
    ? labels.person.consentMarketing
    : person?.whatsappOptIn
      ? labels.person.consentTransactional
      : labels.person.consentNone;
  return (
    <Sheet
      open={person !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={person?.name || labels.person.title}
      description={
        person ? (
          <span dir="ltr">{formatAlgerianPhoneLocal(person.phone)}</span>
        ) : null
      }
      footer={
        <div className="flex items-stretch gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-12 flex-1 items-center justify-center rounded-[14px] bg-fill text-callout font-semibold text-foreground"
          >
            {labels.sheet.close}
          </button>
          {person ? (
            <a
              href={`/${locale}/card/${person.publicToken}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center justify-center rounded-[14px] border border-separator px-4 text-callout font-semibold text-foreground"
            >
              {labels.person.passLink}
            </a>
          ) : null}
        </div>
      }
    >
      {person ? (
        <div className="space-y-2">
          <p className="text-footnote text-muted-foreground">{consent}</p>
          <p className="text-callout">
            <span className="text-muted-foreground">{labels.person.lastOutcome}: </span>
            <span className="font-semibold text-foreground">
              {person.lastOutcomeKind
                ? person.lastOutcomeKind === "returned"
                  ? labels.filters.outcome.returned
                  : person.lastOutcomeKind === "bought"
                    ? labels.filters.outcome.bought
                    : person.lastOutcomeKind === "lost"
                      ? labels.filters.outcome.lost
                      : labels.sheet.giftUsed
                : labels.person.noOutcome}
            </span>
          </p>
          <p className="text-callout">
            <span className="text-muted-foreground">{labels.person.lastContact}: </span>
            <span className="font-semibold text-foreground">
              {person.lastContactedAt
                ? new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : "fr-DZ", {
                    timeZone: "Africa/Algiers",
                    dateStyle: "medium",
                  }).format(new Date(person.lastContactedAt))
                : labels.person.neverContacted}
            </span>
          </p>
          <p className="text-callout">
            <span className="text-muted-foreground">{labels.filters.field.tags}: </span>
            <span className="font-semibold text-foreground">
              {person.tags.length > 0 ? person.tags.join(" · ") : labels.tags.empty}
            </span>
          </p>
        </div>
      ) : null}
    </Sheet>
  );
}

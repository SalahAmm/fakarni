"use client";

import { useEffect, useRef, useState, useTransition } from "react";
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
import type { PeopleGates } from "@/components/owner/role-gates";
import {
  buildComposerHref,
  canHandoff,
  readAudienceSnapshot,
} from "@/components/owner/people/handoff";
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
  PeopleMessageHandoff,
  PeopleRow,
  PeopleSegments,
  PeopleSelection,
  PeopleTag,
} from "@/components/owner/people/types";

/**
 * The People preview sheet state. `snapshot === null` means E5 could not compute
 * the counts (a transient failure); the handoff contract is still known, so the
 * primary «ابدا رسالة» action stays available and the composer recomputes.
 */
type AudiencePreviewState = {
  snapshot: AudienceSnapshot | null;
  error: string | null;
};

/**
 * The People list island.
 *
 * Filtering, counts and pagination are 100% server-side (URL state + the E5
 * query layer); this island only:
 * - debounces the search into the URL,
 * - renders the server-supplied rows and lets a manager+ long-press to select,
 * - runs the sticky bulk bar through guarded Server Actions (tag/export/delete/
 *   audience), each with an audited undo lane where the spec allows one.
 *
 * Role visibility comes from `peopleGates` (ADR 0010): a counter gets no filter
 * builder, no selection mode and no BulkBar — only the read-only list, search
 * and a «للقراءة فقط» cue. A manager gets filter/tag/export/message; the bulk
 * soft delete stays owner-only. Every action is still refused server-side.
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
  gates,
  initialPerson,
  handoff,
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
  /** Server-computed role visibility; never trusted over the action guards. */
  gates: PeopleGates;
  /** `?person=<id>` resolved by the RSC page; opens the sheet once. */
  initialPerson: PeopleRow | null;
  /** Server-encoded composer URL for select-all + the composer recipient cap. */
  handoff: PeopleMessageHandoff;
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
  const [audience, setAudience] = useState<AudiencePreviewState | null>(null);
  const [person, setPerson] = useState<PeopleRow | null>(null);
  const [deleteSegment, setDeleteSegment] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deepLinkPerson = useRef<string | null>(null);

  const selecting = gates.select && (selectAll || selected.size > 0);
  const selectionCount = selectAll ? total : selected.size;
  const hasFilter =
    filter.rules.some((rule) => rule.field !== "search") || (filter.groups?.length ?? 0) > 0;

  // Re-sync the input when the URL search changes underneath us (back/forward,
  // a debounce push landing, or a server action refresh). Adjusting state during
  // render — guarded by the previous prop value — is React's documented
  // alternative to an effect here, and avoids the cascading re-render that
  // `react-hooks/set-state-in-effect` flags.
  const [syncedSearch, setSyncedSearch] = useState(base.search);
  if (syncedSearch !== base.search) {
    setSyncedSearch(base.search);
    setSearch(base.search);
  }

  // `?person=<id>` deep link (D2 §4). Applied once per id so a router.refresh or
  // a bulk action never re-opens a sheet the owner closed; the URL itself stays
  // shareable/reloadable, which is the point of a deep link.
  useEffect(() => {
    if (!initialPerson) return;
    if (deepLinkPerson.current === initialPerson.customerId) return;
    deepLinkPerson.current = initialPerson.customerId;
    setPerson(initialPerson);
  }, [initialPerson]);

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
      case "no_sendable":
        return labels.audience.zero;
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
    setError(null);
    startTransition(async () => {
      const result = await prepareAudienceAction({
        selection: buildSelection(),
        channel: "whatsapp_manual",
      });
      setBusy(false);
      if (result.ok) {
        setAudience({ snapshot: result.snapshot, error: null });
        return;
      }
      // Zero sendable is still a valid preview (D3: the owner must see why), so
      // E5 throws `no_sendable` with the frozen snapshot attached. Any other
      // transient failure keeps the handoff: the composer recomputes the
      // audience server-side, and a denied role gets no dead-end button.
      if (result.error === "no_sendable") {
        const snapshot = readAudienceSnapshot(result.detail);
        if (snapshot) {
          setAudience({ snapshot, error: null });
          return;
        }
      }
      if (result.error === "denied") {
        setError(errorText(result.error));
        return;
      }
      setAudience({ snapshot: null, error: errorText(result.error) });
    });
  };

  /**
   * Primary People → Messages handoff (D2 §4, D3 §Composer). It never sends:
   * the composer owns message/channel/timing/review and hold-to-send. Select-all
   * hands the whole AST (`?f=`) so a customer outside the loaded page is never
   * dropped; an explicit selection hands validated ids and refuses above the
   * composer cap instead of silently truncating the audience.
   */
  const openComposer = () => {
    const target = selectAll
      ? ({ ok: true, href: handoff.messageHref } as const)
      : buildComposerHref({ kind: "ids", ids: [...selected] }, handoff.batchCap);
    if (!target.ok) {
      setError(errorText(target.reason));
      return;
    }
    setAudience(null);
    router.push(target.href);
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

  // Preview state for the handoff sheet. The exclusion buckets come from E5's
  // frozen snapshot (the same AST/ids the composer will resolve), so the sheet
  // never hides who was dropped or invents a count.
  const audienceSnapshot = audience?.snapshot ?? null;
  const canCompose = canHandoff(audienceSnapshot);
  const audienceExclusions = audienceSnapshot
    ? (
        [
          {
            key: "noConsent",
            label: labels.audience.exclusion.noConsent,
            count: audienceSnapshot.buckets.noConsent,
          },
          {
            key: "optedOut",
            label: labels.audience.exclusion.optedOut,
            count: audienceSnapshot.buckets.optedOut,
          },
          {
            key: "noChannel",
            label: labels.audience.exclusion.noChannel,
            count: audienceSnapshot.buckets.noDevice,
          },
          {
            key: "alreadyTargeted",
            label: labels.audience.exclusion.alreadyTargeted,
            count: audienceSnapshot.buckets.alreadyReceived,
          },
          {
            key: "frequency",
            label: labels.audience.exclusion.frequency,
            count: audienceSnapshot.buckets.frequencyCapped,
          },
        ] as const
      ).filter((row) => row.count > 0)
    : [];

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
            className="text-muted-foreground pointer-events-none absolute inset-y-0 start-3 my-auto size-4"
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
            className="border-separator bg-card text-body text-foreground placeholder:text-muted-foreground focus-visible:border-brand h-11 w-full rounded-[12px] border ps-9 pe-3 outline-none"
          />
        </label>
        {visibleSearch ? (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            className="text-footnote text-brand active:bg-overlay-press inline-flex h-11 shrink-0 items-center rounded-[12px] px-3 font-semibold"
          >
            {labels.clear}
          </button>
        ) : null}
      </form>

      <nav
        aria-label={labels.title}
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5"
      >
        <Link
          href={href({ segment: null, cursors: [] })}
          aria-current={!base.segment && !hasFilter && !visibleSearch ? "page" : undefined}
          className={chipClass(!base.segment && !hasFilter && !visibleSearch)}
        >
          {labels.chips.all}
        </Link>
        {gates.segments
          ? seededChips.map((segment) => (
              <Link
                key={segment.id}
                href={`/shop/people?segment=${encodeURIComponent(segment.key ?? "")}`}
                aria-current={base.segment === segment.key ? "page" : undefined}
                className={chipClass(base.segment === segment.key)}
              >
                {labels.segments.seeded[segment.key as keyof PeopleLabels["segments"]["seeded"]] ??
                  segment.name}
                <span className="num text-caption ms-1 font-normal">{segment.count}</span>
              </Link>
            ))
          : null}
        {gates.filter ? (
          <button type="button" onClick={() => setFilterOpen(true)} className={chipClass(false)}>
            {labels.chips.addFilter}
          </button>
        ) : (
          // Counter can read People but holds no `filters.use` capability: show
          // a static cue instead of a filter control the server would refuse.
          <span className="bg-fill text-footnote text-muted-foreground inline-flex h-9 shrink-0 items-center rounded-full px-3.5 font-semibold">
            {labels.readOnlyCue}
          </span>
        )}
      </nav>

      {gates.segments && personalChips.length > 0 ? (
        <nav
          aria-label={labels.segments.title}
          className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5"
        >
          {personalChips.map((segment) => (
            <span key={segment.id} className="inline-flex items-center gap-1">
              <Link href={segment.href} className={chipClass(false)}>
                {segment.name}
                <span className="num text-caption ms-1 font-normal">{segment.count}</span>
              </Link>
              {segment.canDelete ? (
                <button
                  type="button"
                  aria-label={labels.segments.delete}
                  onClick={() => setDeleteSegment({ id: segment.id, name: segment.name })}
                  className="text-muted-foreground active:bg-overlay-press inline-flex size-9 items-center justify-center rounded-full"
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
          {activeRules.map((rule, index) =>
            gates.filter ? (
              <button
                key={`${JSON.stringify(rule)}-${index}`}
                type="button"
                onClick={() => removeRule(rule)}
                className="bg-brand-soft text-footnote text-brand-soft-foreground inline-flex h-9 items-center gap-1.5 rounded-full px-3 font-semibold"
              >
                {describeRule(labels, rule, locale) ?? labels.filters.title}
                <X className="size-3.5" aria-hidden="true" />
              </button>
            ) : (
              // Read-only chip: the counter may land here from a Home counter
              // link (`?segment=`), so show what the list is filtered by without
              // a remove control that only the manager+ filter lane can run.
              <span
                key={`${JSON.stringify(rule)}-${index}`}
                className="bg-brand-soft text-footnote text-brand-soft-foreground inline-flex h-9 items-center rounded-full px-3 font-semibold"
              >
                {describeRule(labels, rule, locale) ?? labels.filters.title}
              </span>
            ),
          )}
          {gates.filter ? (
            <Link
              href={href({ segment: null, cursors: [] })}
              className="text-footnote text-brand active:bg-overlay-press inline-flex h-9 items-center rounded-full px-3 font-semibold"
            >
              {labels.filters.clearAll}
            </Link>
          ) : null}
        </div>
      ) : null}

      <p className="text-footnote text-muted-foreground" aria-live="polite">
        {formatVisitors(locale, total)}
      </p>

      {error ? (
        <p
          role="alert"
          className="bg-destructive/10 text-footnote text-destructive rounded-[12px] px-3 py-2 font-medium"
        >
          {error}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-12 text-center">
          <p className="text-headline text-foreground font-semibold">
            {hasFilter || visibleSearch ? labels.filteredEmpty : labels.empty}
          </p>
          {hasFilter || visibleSearch ? (
            <Link
              href="/shop/people"
              className="bg-fill text-callout text-foreground active:bg-overlay-press mt-4 inline-flex h-12 items-center rounded-[14px] px-4 font-semibold"
            >
              {labels.filteredEmptyCta}
            </Link>
          ) : null}
        </div>
      ) : (
        <section aria-live="polite" className="bg-card overflow-hidden rounded-[20px]">
          <ul className="divide-separator/70 divide-y">
            {rows.map((row) => (
              <PersonRowItem
                key={row.customerId}
                labels={labels}
                locale={locale}
                row={row}
                selecting={selecting}
                selectable={gates.select}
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
              className="text-footnote text-brand active:bg-overlay-press inline-flex h-11 items-center gap-1 rounded-[12px] px-3 font-semibold"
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
              className="text-footnote text-brand active:bg-overlay-press inline-flex h-11 items-center gap-1 rounded-[12px] px-3 font-semibold"
            >
              {labels.loadMore}
              <ChevronRight
                className="size-4 rtl:rotate-180"
                aria-hidden="true"
                strokeWidth={1.8}
              />
            </Link>
          ) : (
            <span aria-hidden="true" />
          )}
        </nav>
      ) : null}

      {/*
        The BulkBar floats above the shipped tab contract
        (`components/system/tab-bar.tsx`): a 72px lane (64px bar + 8px padding)
        above the safe area, with the 56px Scan FAB centred on the lane's top
        edge (28px overhang). 72 + 28 + 8px breathing room keeps the bar clear
        of both the bar and the FAB on every tab-root width.
      */}
      {selecting ? (
        <div className="fixed inset-x-0 bottom-[calc(var(--safe-b)+72px+28px+8px)] z-30">
          <div className="mx-auto w-full max-w-[440px] px-3">
            {!selectAll && total > selected.size ? (
              <button
                type="button"
                onClick={() => setSelectAll(true)}
                className="bg-card text-footnote text-foreground active:bg-overlay-press mb-1.5 flex min-h-11 w-full items-center justify-between gap-2 rounded-[14px] px-3 font-semibold shadow-sm"
              >
                <span>{labels.bulk.selectAll}</span>
                {total > 500 ? (
                  <span className="text-caption text-muted-foreground font-normal">
                    {fillCount(labels.bulk.selectAllWarn, total)}
                  </span>
                ) : (
                  <span className="num text-caption text-muted-foreground font-normal">
                    {formatVisitors(locale, total)}
                  </span>
                )}
              </button>
            ) : null}
            <div className="border-separator/60 bg-card flex h-16 items-stretch gap-1 rounded-[22px] border px-2 shadow-lg">
              <span className="flex min-w-0 flex-1 flex-col justify-center ps-1">
                <span className="text-caption text-muted-foreground">{labels.selectHint}</span>
                <span className="num text-callout text-foreground font-semibold">
                  {fillCount(labels.bulk.selected, selectionCount)}
                </span>
              </span>
              {gates.message ? (
                <BulkButton
                  label={labels.bulk.message}
                  icon={<MessageCircle className="size-5" aria-hidden="true" />}
                  onClick={runAudience}
                  disabled={busy}
                  primary
                />
              ) : null}
              {gates.tag ? (
                <BulkButton
                  label={labels.bulk.tag}
                  icon={<TagIcon className="size-5" aria-hidden="true" />}
                  onClick={() => {
                    setTagOpen(true);
                    setError(null);
                  }}
                  disabled={busy}
                />
              ) : null}
              {gates.export ? (
                <BulkButton
                  label={labels.bulk.export}
                  icon={<Download className="size-5" aria-hidden="true" />}
                  onClick={runExport}
                  disabled={busy}
                />
              ) : null}
              {gates.remove ? (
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
              ) : null}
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

      {gates.filter ? (
        <FilterSheet
          open={filterOpen}
          onOpenChange={setFilterOpen}
          labels={labels}
          locale={locale}
          filter={filter}
          tags={tags}
        />
      ) : null}

      {gates.tag ? (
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
                className="bg-primary text-callout text-primary-foreground inline-flex h-12 flex-1 items-center justify-center rounded-[14px] font-semibold disabled:opacity-60"
              >
                {tagMode === "add" ? labels.bulk.tagAdd : labels.bulk.tagRemove}
              </button>
              <button
                type="button"
                onClick={() => setTagOpen(false)}
                className="bg-fill text-callout text-foreground inline-flex h-12 items-center justify-center rounded-[14px] px-4 font-semibold"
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
                    "text-footnote inline-flex h-9 items-center rounded-full px-3 font-semibold",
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
                      "text-footnote inline-flex h-9 items-center rounded-full px-3 font-semibold",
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
              className="border-separator bg-card text-body text-foreground placeholder:text-muted-foreground focus-visible:border-brand h-11 w-full rounded-[12px] border px-3 outline-none"
            />
          </div>
        </Sheet>
      ) : null}

      {gates.remove ? (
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
                className="bg-destructive text-callout text-destructive-foreground inline-flex h-12 flex-1 items-center justify-center rounded-[14px] font-semibold disabled:opacity-60"
              >
                {labels.bulk.delete}
              </button>
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="bg-fill text-callout text-foreground inline-flex h-12 items-center justify-center rounded-[14px] px-4 font-semibold"
              >
                {labels.sheet.close}
              </button>
            </div>
          }
        >
          <div className="space-y-2">
            <label className="text-footnote text-muted-foreground block font-semibold">
              {fillCount(labels.bulk.deleteConfirm, selectionCount)}
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={deleteCount}
              onChange={(event) => setDeleteCount(event.target.value)}
              className="border-separator bg-card text-body text-foreground focus-visible:border-brand h-11 w-full rounded-[12px] border px-3 outline-none"
            />
          </div>
        </Sheet>
      ) : null}

      {gates.message ? (
        <Sheet
          open={audience !== null}
          onOpenChange={(open) => {
            if (!open) setAudience(null);
          }}
          title={labels.audience.title}
          description={labels.audience.reviewTitle}
          footer={
            <div className="flex items-stretch gap-2">
              <button
                type="button"
                onClick={openComposer}
                disabled={busy || !canCompose}
                className="bg-primary text-callout text-primary-foreground pressable inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-[14px] font-semibold active:opacity-90 disabled:opacity-60"
              >
                <MessageCircle className="size-4" aria-hidden="true" />
                {labels.audience.compose}
              </button>
              <button
                type="button"
                onClick={() => setAudience(null)}
                className="bg-fill text-callout text-foreground pressable inline-flex h-12 items-center justify-center rounded-[14px] px-4 font-semibold"
              >
                {labels.sheet.close}
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <p className="num text-callout text-foreground font-semibold">
              {fillCount(
                labels.audience.selected,
                audienceSnapshot?.selected ?? (selectAll ? total : selected.size),
              )}
            </p>

            {audienceSnapshot ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <AudienceStat
                    label={labels.audience.sendable.replace("{n}", "")}
                    value={audienceSnapshot.sendable}
                    tone="success"
                  />
                  <AudienceStat
                    label={labels.audience.excluded.replace("{n}", "")}
                    value={audienceSnapshot.excluded}
                    tone="muted"
                  />
                </div>
                {audienceExclusions.length > 0 ? (
                  <div className="space-y-1">
                    <p className="text-caption text-muted-foreground font-semibold">
                      {labels.audience.exclusionTitle}
                    </p>
                    <ul className="space-y-1">
                      {audienceExclusions.map((row) => (
                        <li
                          key={row.key}
                          className="text-footnote flex items-center justify-between gap-2"
                        >
                          <span className="text-muted-foreground min-w-0 truncate">
                            {row.label}
                          </span>
                          <span className="num text-foreground shrink-0 font-semibold">
                            {row.count}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-caption text-muted-foreground">
                      {labels.audience.exclusionHint}
                    </p>
                  </div>
                ) : null}
                {audienceSnapshot.sendable === 0 ? (
                  <p className="bg-destructive/5 text-footnote text-destructive rounded-[12px] px-3 py-2 font-semibold">
                    {labels.audience.zero}
                  </p>
                ) : null}
              </>
            ) : audience?.error ? (
              <p
                role="alert"
                className="bg-destructive/10 text-footnote text-destructive rounded-[12px] px-3 py-2 font-medium"
              >
                {audience.error}
              </p>
            ) : null}

            <p className="text-footnote text-muted-foreground">{labels.audience.manualHint}</p>
            <p className="text-footnote text-muted-foreground">{labels.audience.frequency}</p>
          </div>
        </Sheet>
      ) : null}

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
              className="bg-destructive text-callout text-destructive-foreground inline-flex h-12 flex-1 items-center justify-center rounded-[14px] font-semibold"
            >
              {labels.segments.delete}
            </button>
            <button
              type="button"
              onClick={() => setDeleteSegment(null)}
              className="bg-fill text-callout text-foreground inline-flex h-12 items-center justify-center rounded-[14px] px-4 font-semibold"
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
  primary = false,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
  /** «رسالة» is the BulkBar's primary action (D2 §4); it still only previews. */
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={cn(
        "pressable flex w-12 flex-col items-center justify-center gap-0.5 rounded-[16px] text-[10px] font-semibold",
        primary
          ? "bg-primary text-primary-foreground active:opacity-90"
          : destructive
            ? "text-destructive"
            : "text-foreground/80",
        disabled ? "opacity-50" : primary ? "" : "active:bg-overlay-press",
      )}
    >
      {icon}
      <span className="max-w-12 truncate">{label}</span>
    </button>
  );
}

function AudienceStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "success" | "muted";
}) {
  return (
    <div className="bg-fill rounded-[12px] px-3 py-2">
      <p className="text-caption text-muted-foreground truncate">{label}</p>
      <p
        className={cn(
          "num text-body font-semibold",
          tone === "success" ? "text-success" : "text-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function PersonRowItem({
  labels,
  locale,
  row,
  selecting,
  selectable,
  checked,
  onToggle,
  onOpen,
}: {
  labels: PeopleLabels;
  locale: Locale;
  row: PeopleRow;
  selecting: boolean;
  /** Counter has no selection mode (D2 §4); long-press stays an open. */
  selectable: boolean;
  checked: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  // Sample the clock once per mount instead of reading `Date.now()` during
  // render (impure, and unstable across re-renders). The gift label is coarse
  // ("hours left"), so a mount-stable snapshot is enough.
  const [now] = useState(() => Date.now());
  const startPress = () => {
    if (!selectable) return;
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
    ? (new Date(row.giftExpiresAt).getTime() - now) / 3_600_000
    : null;
  const giftLine = row.giftUsedAt
    ? labels.sheet.giftUsed
    : giftHoursLeft !== null && giftHoursLeft <= 0
      ? labels.sheet.giftExpired
      : giftHoursLeft !== null
        ? labels.sheet.giftRemaining.replace(
            "{hours}",
            formatHours(locale, Math.max(1, giftHoursLeft)),
          )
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
        className="pressable flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-start"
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
            <span className="text-body text-foreground truncate font-semibold">
              {row.name || formatAlgerianPhoneLocal(row.phone)}
            </span>
            {row.isTest ? (
              <span className="bg-fill text-caption text-muted-foreground shrink-0 rounded-full px-1.5">
                {labels.testBadge}
              </span>
            ) : null}
            {row.stage === "buyer" ? (
              <span className="text-caption text-brand shrink-0 font-semibold">
                {labels.filters.stage.buyer}
              </span>
            ) : null}
          </span>
          <span className="text-footnote text-muted-foreground mt-0.5 block" dir="ltr">
            {formatAlgerianPhoneLocal(row.phone)}
          </span>
          {giftLine ? (
            <span className="text-caption text-muted-foreground mt-0.5 block truncate">
              {giftLine}
            </span>
          ) : null}
          {row.tags.length > 0 ? (
            <span className="mt-1 flex flex-wrap gap-1">
              {row.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="bg-fill text-caption text-muted-foreground rounded-full px-1.5 py-0.5"
                >
                  {tag}
                </span>
              ))}
            </span>
          ) : null}
        </span>
        {outcomeLabel ? (
          <span className="bg-success-soft text-caption text-success shrink-0 rounded-full px-2 py-0.5 font-semibold">
            {outcomeLabel}
          </span>
        ) : null}
        <ChevronRight
          className="text-muted-foreground/70 size-4 shrink-0 rtl:rotate-180"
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
      description={person ? <span dir="ltr">{formatAlgerianPhoneLocal(person.phone)}</span> : null}
      footer={
        <div className="flex items-stretch gap-2">
          <button
            type="button"
            onClick={onClose}
            className="bg-fill text-callout text-foreground inline-flex h-12 flex-1 items-center justify-center rounded-[14px] font-semibold"
          >
            {labels.sheet.close}
          </button>
          {person ? (
            <a
              href={`/${locale}/card/${person.publicToken}`}
              target="_blank"
              rel="noopener noreferrer"
              className="border-separator text-callout text-foreground inline-flex h-12 items-center justify-center rounded-[14px] border px-4 font-semibold"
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
            <span className="text-foreground font-semibold">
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
            <span className="text-foreground font-semibold">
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
            <span className="text-foreground font-semibold">
              {person.tags.length > 0 ? person.tags.join(" · ") : labels.tags.empty}
            </span>
          </p>
        </div>
      ) : null}
    </Sheet>
  );
}

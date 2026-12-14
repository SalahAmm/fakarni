import { PeopleShell } from "@/components/owner/people/people-shell";
import type { PeopleSegments } from "@/components/owner/people/types";
import { PageTitle } from "@/components/system/stat-tile";
import {
  SEGMENT_KEYS,
  decodeCursor,
  decodeFilter,
  emptyFilter,
  listSavedSegments,
  listTags,
  peopleFilterHref,
  searchSegment,
  seedSegment,
  type FilterGroup,
  type SegmentKey,
} from "@/lib/db/queries/segments";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";
import { formatVisitors } from "@/lib/i18n/v2/format";

import { buildPeopleLabels } from "./labels";

/**
 * `/shop/people` — the People list (v2.1 E5, D2 §4).
 *
 * Server Component: filters, counts and pagination are read from the URL and
 * resolved by the E5 data layer on every request. The cursor is a chain:
 * `?c=<cursor>&c=<cursor>` is the bookmarkable page history, so back/forward
 * and “زيد” both work without an offset scan. No customer list is ever filtered
 * or counted in the browser.
 *
 * Guard: the `(protected)` layout already calls `requireAdmin`; TODO(E3) the
 * actor below becomes `requireStaff("manager")` with a real staff id.
 */
export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const labels = buildPeopleLabels(locale);
  const params = await searchParams;

  const rawSegment = typeof params.segment === "string" ? params.segment : null;
  const segmentKey =
    rawSegment && (SEGMENT_KEYS as readonly string[]).includes(rawSegment)
      ? (rawSegment as SegmentKey)
      : null;
  const seeded = segmentKey ? seedSegment(segmentKey) : null;
  const encodedFilter =
    typeof params.f === "string" && params.f.length <= 4096 ? params.f : null;

  const search =
    typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";

  let filter: FilterGroup = seeded
    ? seeded.filter
    : (decodeFilter(encodedFilter) ?? emptyFilter());
  if (search) {
    // Search is a qualifier, never a disjunction member: keep the segment
    // semantics (all/any) intact and AND the folded search into it.
    filter = {
      match: filter.match,
      rules: [
        ...filter.rules,
        { field: "search", op: "matches", value: search },
      ],
      ...(filter.groups ? { groups: filter.groups } : {}),
    };
  }

  // Validated cursor chain; garbage in the URL is ignored rather than 500ing.
  const rawCursors = (Array.isArray(params.c) ? params.c : [params.c]).filter(
    (value): value is string => typeof value === "string",
  );
  const cursors = rawCursors.filter((value) => decodeCursor(value) !== null).slice(0, 200);
  const cursor = cursors.length > 0 ? cursors[cursors.length - 1] : null;

  const actor = { role: "owner" as const, staffId: null };
  const [{ rows, total, nextCursor }, saved, tags] = await Promise.all([
    searchSegment({ filter, cursor, limit: 50 }),
    listSavedSegments(actor),
    listTags(),
  ]);

  const segments: PeopleSegments = {
    seeded: saved.seeded,
    personal: saved.personal.map((segment) => ({
      ...segment,
      href: peopleFilterHref(segment.filter),
    })),
    shared: saved.shared.map((segment) => ({
      ...segment,
      href: peopleFilterHref(segment.filter),
    })),
  };

  const pageHref = (next: { search?: string; cursors: string[] }): string => {
    const searchParamsOut = new URLSearchParams();
    if (segmentKey) searchParamsOut.set("segment", segmentKey);
    else if (encodedFilter && filter.rules.length > 0) searchParamsOut.set("f", encodedFilter);
    const nextSearch = next.search ?? search;
    if (nextSearch) searchParamsOut.set("q", nextSearch);
    for (const value of next.cursors) searchParamsOut.append("c", value);
    const suffix = searchParamsOut.toString();
    return `/shop/people${suffix ? `?${suffix}` : ""}`;
  };

  const nextHref = nextCursor
    ? pageHref({ cursors: [...cursors, nextCursor] })
    : null;
  const prevHref =
    cursors.length > 0 ? pageHref({ cursors: cursors.slice(0, -1) }) : null;

  return (
    <div className="space-y-3">
      <PageTitle title={labels.title} subtitle={formatVisitors(locale, total)} />
      {filter.rules.length === 0 && !segmentKey ? (
        <p className="sr-only">{copy.empty.people}</p>
      ) : null}
      <PeopleShell
        labels={labels}
        locale={locale}
        filter={filter}
        base={{
          segment: segmentKey,
          encodedFilter: segmentKey ? null : encodedFilter,
          search,
        }}
        rows={rows}
        total={total}
        page={cursors.length + 1}
        nextHref={nextHref}
        prevHref={prevHref}
        segments={segments}
        tags={tags}
      />
    </div>
  );
}

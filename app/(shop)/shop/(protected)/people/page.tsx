import { PeopleShell } from "@/components/owner/people/people-shell";
import { buildComposerHref } from "@/components/owner/people/handoff";
import type { PeopleSegments } from "@/components/owner/people/types";
import { peopleGates } from "@/components/owner/role-gates";
import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import { isStaffRole, roleAtLeast } from "@/lib/auth/roles";
import {
  MAX_BULK_BATCH,
  SEGMENT_KEYS,
  decodeCursor,
  decodeFilter,
  emptyFilter,
  encodeFilter,
  listSavedSegments,
  listTags,
  peopleFilterHref,
  searchSegment,
  seedSegment,
  type FilterGroup,
  type SavedSegments,
  type SegmentActor,
  type SegmentKey,
} from "@/lib/db/queries/segments";
import { getShopLocale } from "@/lib/shop/locale";
import { formatVisitors } from "@/lib/i18n/v2/format";

import { buildPeopleLabels } from "./labels";

/** Customer ids in deep links are uuid-only; anything else is ignored. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * A counter can read the People list but holds no `segments.manage` capability
 * (`lib/auth/roles.ts`), so saved-segment data is not even fetched for that role.
 * The filter/bulk events then stay server-refused instead of widening the page.
 */
const NO_SAVED_SEGMENTS: SavedSegments = { seeded: [], personal: [], shared: [] };

/**
 * `/shop/people` — the People list (v2.1 E5, D2 §4).
 *
 * Server Component: filters, counts and pagination are read from the URL and
 * resolved by the E5 data layer on every request. The cursor is a chain:
 * `?c=<cursor>&c=<cursor>` is the bookmarkable page history, so back/forward
 * and “زيد” both work without an offset scan. No customer list is ever filtered
 * or counted in the browser.
 *
 * Guard: People is a counter+ read (D5 §9; ADR 0010), so the page asks for
 * `requireStaffPage("counter")` itself instead of trusting the protected
 * layout. Saved segments are manager+ (`CAPABILITY_MIN_ROLE`), so the read is
 * only issued for a role that may hold it; every save/tag/delete/export Server
 * Action re-derives the real actor through its own `requireStaff("manager")`,
 * and the bulk controls stay server-refused for a counter.
 */
export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { staff } = await requireStaffPage("counter");
  const role = isStaffRole(staff.role) ? staff.role : "counter";
  const actor: SegmentActor = { role, staffId: staff.id };
  const canReadSegments = roleAtLeast(role, "manager");
  // Read-only visibility for the island (ADR 0010 / `06-staff-auth.md`): a
  // counter gets no filter builder, no selection mode and no BulkBar, a manager
  // gets export/tag/message but not the owner-only bulk delete. The Server
  // Actions and `bulkPolicyForRole` remain the enforcement point.
  const gates = peopleGates(role);
  const locale = await getShopLocale();
  const labels = buildPeopleLabels(locale);
  const params = await searchParams;

  const rawSegment = typeof params.segment === "string" ? params.segment : null;
  const segmentKey =
    rawSegment && (SEGMENT_KEYS as readonly string[]).includes(rawSegment)
      ? (rawSegment as SegmentKey)
      : null;
  const seeded = segmentKey ? seedSegment(segmentKey) : null;
  const encodedFilter = typeof params.f === "string" && params.f.length <= 4096 ? params.f : null;

  const search = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";

  let filter: FilterGroup = seeded ? seeded.filter : (decodeFilter(encodedFilter) ?? emptyFilter());
  if (search) {
    // Search is a qualifier, never a disjunction member: keep the segment
    // semantics (all/any) intact and AND the folded search into it.
    filter = {
      match: filter.match,
      rules: [...filter.rules, { field: "search", op: "matches", value: search }],
      ...(filter.groups ? { groups: filter.groups } : {}),
    };
  }

  // Validated cursor chain; garbage in the URL is ignored rather than 500ing.
  const rawCursors = (Array.isArray(params.c) ? params.c : [params.c]).filter(
    (value): value is string => typeof value === "string",
  );
  const cursors = rawCursors.filter((value) => decodeCursor(value) !== null).slice(0, 200);
  const cursor = cursors.length > 0 ? cursors[cursors.length - 1] : null;

  // `?person=<id>` deep link (D2 §4: PersonSheet is deep-linkable). The client
  // sheet can only open from a row the page already rendered, so the id is
  // resolved against this page's rows. Ids outside the page (older customers, a
  // different sort/page) need a per-id read model in the E5 query layer — that
  // seam is documented in the E18 handoff instead of fabricating a row here.
  const rawPerson = typeof params.person === "string" ? params.person : null;
  const personId = rawPerson && UUID_RE.test(rawPerson) ? rawPerson : null;

  const [{ rows, total, nextCursor }, saved, tags] = await Promise.all([
    searchSegment({ filter, cursor, limit: 50 }),
    canReadSegments ? listSavedSegments(actor) : Promise.resolve(NO_SAVED_SEGMENTS),
    // Tags only feed the filter/tag sheets (manager+), so a counter read never
    // pays for a list it cannot act on.
    canReadSegments ? listTags() : Promise.resolve([]),
  ]);

  const initialPerson = personId ? (rows.find((row) => row.customerId === personId) ?? null) : null;

  // People → Messages handoff (D2 §4, D3 §Composer). The composer accepts the
  // whole AST as `?f=<base64url>`; re-encoding the raw `?f=` URL value would
  // silently drop the AND-ed search qualifier, so the *effective* filter is
  // encoded here. Select-all therefore never degrades to "the ids I loaded".
  const handoff = buildComposerHref(
    { kind: "filter", encodedFilter: encodeFilter(filter) },
    MAX_BULK_BATCH,
  );
  const messageHref = handoff.ok ? handoff.href : "/shop/messages/new";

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

  const nextHref = nextCursor ? pageHref({ cursors: [...cursors, nextCursor] }) : null;
  const prevHref = cursors.length > 0 ? pageHref({ cursors: cursors.slice(0, -1) }) : null;

  return (
    <div className="space-y-3">
      <PageTitle title={labels.title} subtitle={formatVisitors(locale, total)} />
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
        gates={gates}
        initialPerson={initialPerson}
        handoff={{ messageHref, batchCap: MAX_BULK_BATCH }}
      />
    </div>
  );
}

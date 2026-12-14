# v2.1 advanced filters, saved segments and bulk actions — technical contract

- Related: ADR 0009 (campaigns), D2 `02-owner-control.md`, E2 schema, E5 implementation.
- Status: implementation contract for E5.

## Goals

A non-technical owner can answer “who do I want?” in two taps, see the exact count and exclusions before acting, save the view, and act on the filtered set without writing SQL or raw syntax. The same segment can feed a campaign or a bulk action. Server-side counts/filtering only; no client-side full-list filtering.

## Filter AST

```ts
type FilterGroup = { match: "all" | "any"; rules: FilterRule[]; groups?: FilterGroup[] };
type FilterRule =
  | { field: "stage"; op: "is" | "not"; value: "visitor" | "buyer" }
  | { field: "gift"; op: "is"; value: "active" | "expiring" | "expired" | "used" | "none" }
  | { field: "expiresInHours"; op: "lte" | "gte"; value: number }
  | { field: "outcome"; op: "none" | "lastIs" | "hasInLastDays"; value?: OutcomeKind; days?: number }
  | { field: "promise"; op: "today" | "upcoming" | "none" }
  | { field: "lastContact"; op: "never" | "olderThanHours" | "withinHours"; value?: number }
  | { field: "consent"; op: "is"; value: "transactional_whatsapp" | "marketing_whatsapp" | "marketing_push" | "none" }
  | { field: "installed"; op: "is"; value: boolean }
  | { field: "locale"; op: "is"; value: "ar" | "fr" }
  | { field: "source"; op: "is"; value: string }
  | { field: "tag"; op: "has" | "notHas"; value: string }
  | { field: "created"; op: "withinDays" | "before"; value: number | string }
  | { field: "search"; op: "matches"; value: string }
  | { field: "campaign"; op: "received" | "notReceived"; value: string };
```

- Zod schema in `lib/db/queries/segments.ts` (server-only); a single validated object from URL/action. Whitelist fields/operators; no raw SQL, no arbitrary column names.
- `match` AND/OR only one level for v1; groups optional for “all of these, any of those” later. The UI exposes AND only in v1, with an “any” toggle for the top group.
- `search` normalizes Arabic folding and last-9 phone; same helper as Visitors.
- Exclusions are not a filter: campaigns/bulk actions add mandatory exclusion buckets (no marketing consent, opt-out, deleted, test, already received, frequency capped, no usable channel). The preview shows **selected / excluded / sendable**.

## Saved segments

`saved_segments`: `id`, `name_ar`, `name_fr`, `filter jsonb`, `shared boolean`, `created_by staff`, timestamps. Default shared segments (seeded) are not user rows or have `shared=true`:
- “باقي <12 ساعة”, “ما تواصلناش 24 ساعة”, “رجعو وما شراوش”, “وافقو واتساب”, “اشتراو”, “جدد”.
- Personal saves allowed; owner can edit/delete own; manager can use shared; no role can delete a seeded segment.
- URL state: `/shop/people?f=<base64url-json>&page=...` or a segment id; filters remain bookmarkable; “copy link” is safe (no PII).

## Query and performance

- `buildCustomerQuery(ast, { softDeleted: false, isTest: false, now })` returns a Drizzle `SQL` fragment; no string interpolation of user values. All values parameterized.
- Counts: one `COUNT(*)` query with the same AST; pagination cursor on `(created_at, id)` or `(last_contact, id)` depending on sort; default newest; max 50/page.
- Indexes: customers(stage, deleted_at, created_at), customers(phone), customers(name), customers(marketing opt-ins), vouchers(customer_id, kind, expires_at, used_at), outcomes(customer_id, kind, reverted_at, created_at), promises(status, slot_at), customer_tag_links(tag_id, customer_id), message_deliveries(customer_id, status, created_at).
- p95 filter count <500ms, list <300ms on 10k customers; EXPLAIN in tests for the top 5 saved segments.
- “Select all” is a filter, not a list of ids: bulk action stores the AST + count + exclusion snapshot; re-checks count at execution; max batch 500 for push/campaign snapshot, manual WhatsApp ≤20.

## Bulk actions

Sticky BulkBar: `message`, `tag`, `export`, `delete`; show count. All actions:
1. Preview the AST, count, exclusions, channel/consent.
2. Confirm with a typed count for destructive/public actions; hold-to-send only for campaigns.
3. Execute as a Server Action with idempotency key; audit actor.
- `message` creates a campaign/playbook audience, not a direct mass send.
- `tag` add/remove; `export` CSV (same columns, no secrets); `delete` soft-delete with 30s undo; no hard delete in UI.
- No bulk PIN/role/outcome changes in v1.
- Undo: tag/delete in 30s; campaign cancel pending only.

## UI contracts

`FilterBar` (chips + “+ فلتر” + count), `FilterSheet` (field → operator → value; saved segment chips; apply/clear), `BulkBar` (64px above tab bar, count, primary message, overflow), `SegmentChip`, `SavedSegmentSheet`. All 44/56px targets, RTL logical positioning, no raw braces/SQL, no unexplained numbers. Empty state says which filter to remove.

## Security and edge cases

- AST is user-controlled: never interpolate; cap rules ≤10, groups ≤3, string length; reject unknown fields.
- PII in URLs: no phone/name in query except a short search string; no logs of search values.
- Deleted/test customers excluded by default; owner can’t include them accidentally; test rows shown only in a dev/test flag.
- Consent is evaluated at action time, not just preview; opt-out between preview and send drops the recipient; 0 sendable refuses with a bucket breakdown.
- Tag names unique per shop (case/space normalized), max 40 chars; no HTML.
- Saved segment name/description no secrets; XSS escaped by React.
- Filter state after customer deletion/route change; back/forward keeps state; 0 results has “clear”.

## Tests

Unit: AST parse/reject, SQL fragment parameterization, Arabic/phone folding, exclusion buckets, cursor. Integration: each field filter against seeded fixtures; count/list agree; saved segment round-trip; bulk action role guard/audit; 10k-customer p95. E2E: save segment → bulk preview → exclude no-consent → create campaign; 0 results; select-all across pages; undo.

import "server-only";

import { and, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import { customerTagLinks, customers } from "@/lib/db/schema";
import { isProduction } from "@/lib/env";

/**
 * v2.1 People — filter AST, saved segments, counts and bulk actions.
 *
 * Contract: `docs/design/v2-1/07-filters-segments.md` (E5) + D2 §4/§6.
 *
 * Security rules enforced here, not in the UI:
 * - The AST is a closed whitelist (field, operator, value types, 10 rules /
 *   3 groups). Unknown fields or operators are rejected by Zod.
 * - Every user value is bound as a query parameter. `buildCustomerQuery`
 *   returns a Drizzle `SQL` fragment; no value is ever interpolated into SQL.
 * - Deleted and test customers are excluded by default; test rows are only
 *   visible outside production (`allowTestRows`), and the page never asks.
 * - Saved segments store the AST (jsonb), never a row list or a SQL string.
 * - No search term, phone or name is written to `audit_log` (audit metadata is
 *   sanitised with `sanitizeFilterForAudit`).
 *
 * The module is the data layer: server actions in `lib/actions/segments.ts`
 * add the session guard + `refresh()`, and role checks are re-applied here so
 * the capability matrix cannot be bypassed by calling a lower layer.
 */

/* -------------------------------------------------------------------------- */
/* Filter AST                                                                  */
/* -------------------------------------------------------------------------- */

export const MAX_FILTER_RULES = 10;
export const MAX_FILTER_GROUPS = 3;
export const MAX_SEARCH_LENGTH = 80;
export const MAX_TAG_LENGTH = 40;
export const MAX_SEGMENT_NAME_LENGTH = 60;
export const MAX_SEGMENTS_PER_STAFF = 20;
export const MAX_BULK_BATCH = 500;
export const MAX_PAGE_SIZE = 50;
export const DEFAULT_PAGE_SIZE = 50;
export const GIFT_EXPIRING_SOON_HOURS = 12;
export const FREQUENCY_CAP_DAYS = 14;
export const UNDO_WINDOW_MS = 30_000;

export const OUTCOME_KINDS = ["contacted", "returned", "bought", "lost", "gift_used"] as const;
export type OutcomeKind = (typeof OUTCOME_KINDS)[number];

export const GIFT_STATES = ["active", "expiring", "expired", "used", "none"] as const;
export const CONSENT_STATES = [
  "transactional_whatsapp",
  "marketing_whatsapp",
  "marketing_push",
  "none",
] as const;
export const FILTER_MATCH = ["all", "any"] as const;
export type FilterMatch = (typeof FILTER_MATCH)[number];

const stageRule = z.object({
  field: z.literal("stage"),
  op: z.enum(["is", "not"] as const),
  value: z.enum(["visitor", "buyer"] as const),
});

const giftRule = z.object({
  field: z.literal("gift"),
  op: z.literal("is"),
  value: z.enum(GIFT_STATES),
});

const expiresInHoursRule = z.object({
  field: z.literal("expiresInHours"),
  op: z.enum(["lte", "gte"] as const),
  value: z
    .number()
    .int()
    .min(0)
    .max(24 * 365),
});

const outcomeRule = z.object({
  field: z.literal("outcome"),
  op: z.enum(["none", "lastIs", "hasInLastDays"] as const),
  value: z.enum(OUTCOME_KINDS).optional(),
  days: z.number().int().min(1).max(3650).optional(),
});

const promiseRule = z.object({
  field: z.literal("promise"),
  op: z.enum(["today", "upcoming", "none"] as const),
});

const lastContactRule = z.object({
  field: z.literal("lastContact"),
  op: z.enum(["never", "olderThanHours", "withinHours"] as const),
  value: z
    .number()
    .int()
    .min(1)
    .max(24 * 365)
    .optional(),
});

const consentRule = z.object({
  field: z.literal("consent"),
  op: z.literal("is"),
  value: z.enum(CONSENT_STATES),
});

const installedRule = z.object({
  field: z.literal("installed"),
  op: z.literal("is"),
  value: z.boolean(),
});

const localeRule = z.object({
  field: z.literal("locale"),
  op: z.literal("is"),
  value: z.enum(["ar", "fr"] as const),
});

// TODO(E5/E7): `customers` has no `source` column. The AST keeps the field so
// a future saved segment can target it, but the builder refuses it today. The
// planned derivation is `EXISTS (events WHERE type='claim' AND meta->>'source')`;
// the UI never emits this rule in v1.
const sourceRule = z.object({
  field: z.literal("source"),
  op: z.literal("is"),
  value: z.string().trim().min(1).max(40),
});

const tagRule = z.object({
  field: z.literal("tag"),
  op: z.enum(["has", "notHas"] as const),
  value: z.string().trim().min(1).max(MAX_TAG_LENGTH),
});

const createdRule = z.object({
  field: z.literal("created"),
  op: z.enum(["withinDays", "before"] as const),
  value: z.union([z.number().int().min(1).max(3650), z.string().trim().min(8).max(40)]),
});

const searchRule = z.object({
  field: z.literal("search"),
  op: z.literal("matches"),
  value: z.string().trim().min(1).max(MAX_SEARCH_LENGTH),
});

const campaignRule = z.object({
  field: z.literal("campaign"),
  op: z.enum(["received", "notReceived"] as const),
  value: z.string().trim().min(1).max(64),
});

const filterRuleUnion = z.discriminatedUnion("field", [
  stageRule,
  giftRule,
  expiresInHoursRule,
  outcomeRule,
  promiseRule,
  lastContactRule,
  consentRule,
  installedRule,
  localeRule,
  sourceRule,
  tagRule,
  createdRule,
  searchRule,
  campaignRule,
]);

function errorAt(ctx: z.RefinementCtx, path: (string | number)[], message: string) {
  ctx.addIssue({ code: "custom", message, path });
}

function parseIsoDate(value: string): number | null {
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

/** Shape + cross-field rules for one rule. */
export const filterRuleSchema = filterRuleUnion.superRefine((rule, ctx) => {
  switch (rule.field) {
    case "outcome": {
      if (rule.op === "none") {
        if (rule.value !== undefined) errorAt(ctx, ["value"], "outcome.none takes no value");
        if (rule.days !== undefined) errorAt(ctx, ["days"], "outcome.none takes no days");
        return;
      }
      if (!rule.value) errorAt(ctx, ["value"], "outcome value required");
      if (rule.op === "lastIs" && rule.days !== undefined) {
        errorAt(ctx, ["days"], "outcome.lastIs takes no days");
      }
      if (rule.op === "hasInLastDays" && rule.days === undefined) {
        errorAt(ctx, ["days"], "outcome.hasInLastDays needs days");
      }
      return;
    }
    case "lastContact": {
      if (rule.op === "never" && rule.value !== undefined) {
        errorAt(ctx, ["value"], "lastContact.never takes no value");
      }
      if (rule.op !== "never" && rule.value === undefined) {
        errorAt(ctx, ["value"], "lastContact hours required");
      }
      return;
    }
    case "created": {
      if (rule.op === "withinDays" && typeof rule.value !== "number") {
        errorAt(ctx, ["value"], "created.withinDays needs a day count");
      }
      if (rule.op === "before") {
        if (typeof rule.value !== "string" || parseIsoDate(rule.value) === null) {
          errorAt(ctx, ["value"], "created.before needs a date");
        }
      }
      return;
    }
    default:
      return;
  }
});

export type FilterRule = z.infer<typeof filterRuleUnion>;

export type FilterGroup = {
  match: FilterMatch;
  rules: FilterRule[];
  /** Optional nested groups ("all of these, any of those"). One level only. */
  groups?: FilterGroup[];
};

const filterGroupShape = z.object({
  match: z.enum(FILTER_MATCH),
  rules: z.array(filterRuleSchema).max(MAX_FILTER_RULES),
  groups: z.array(z.unknown()).max(MAX_FILTER_GROUPS).optional(),
});

export type FilterErrorCode = "invalid_filter";

/** Thrown when a user-supplied AST fails validation. */
export class FilterValidationError extends Error {
  readonly code: FilterErrorCode = "invalid_filter";
  constructor(message = "invalid filter") {
    super(message);
    this.name = "FilterValidationError";
  }
}

type GroupCounters = { rules: number; groups: number };

function parseGroup(raw: unknown, depth: number, counters: GroupCounters): FilterGroup {
  let shape: z.infer<typeof filterGroupShape>;
  try {
    shape = filterGroupShape.parse(raw);
  } catch (error) {
    const message = error instanceof z.ZodError ? error.issues[0]?.message : undefined;
    throw new FilterValidationError(message ?? "invalid filter");
  }

  counters.rules += shape.rules.length;
  if (counters.rules > MAX_FILTER_RULES) {
    throw new FilterValidationError("too many filter rules");
  }

  const rawGroups = shape.groups ?? [];
  counters.groups += rawGroups.length;
  if (counters.groups > MAX_FILTER_GROUPS) {
    throw new FilterValidationError("too many filter groups");
  }
  if (rawGroups.length > 0 && depth >= 1) {
    throw new FilterValidationError("filter groups are only one level deep");
  }

  const groups = rawGroups.map((child) => parseGroup(child, depth + 1, counters));
  const group: FilterGroup = { match: shape.match, rules: shape.rules };
  if (groups.length > 0) group.groups = groups;
  return group;
}

/**
 * Validates one user-supplied AST. This is the only entry point trusted by the
 * builder: URL state, Server Action input and `saved_segments.filter` all go
 * through it.
 */
export function parseFilterGroup(raw: unknown): FilterGroup {
  if (raw === undefined || raw === null) return emptyFilter();
  return parseGroup(raw, 0, { rules: 0, groups: 0 });
}

export function safeParseFilterGroup(raw: unknown): FilterGroup | null {
  try {
    return parseFilterGroup(raw);
  } catch {
    return null;
  }
}

export function emptyFilter(): FilterGroup {
  return { match: "all", rules: [] };
}

export function isFilterEmpty(filter: FilterGroup): boolean {
  return filter.rules.length === 0 && (filter.groups ?? []).length === 0;
}

/** URL-safe, bookmarkable AST (`?f=`). Never contains a phone or full name. */
export function encodeFilter(filter: FilterGroup): string {
  return Buffer.from(JSON.stringify(filter), "utf8").toString("base64url");
}

export function decodeFilter(raw: string | null | undefined): FilterGroup | null {
  if (!raw) return null;
  if (raw.length > 4096) return null;
  try {
    const json = Buffer.from(raw, "base64url").toString("utf8");
    return parseFilterGroup(JSON.parse(json));
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Folding (Arabic + phone) shared by search and filters                       */
/* -------------------------------------------------------------------------- */

const ARABIC_MARKS_RE = /[\u064B-\u065F\u0670\u0640]/g;
const ARABIC_LETTER_VARIANTS = "أإآٱىة";
const ARABIC_LETTER_FOLDS = "اااايه";
const WHITESPACE_RE = /\s+/g;

// Postgres has no `\u` escapes in string literals; build the same ranges from
// code points so the SQL expression and the TS fold can never drift.
const ARABIC_MARKS_PG_PATTERN = `[${String.fromCharCode(0x64b)}-${String.fromCharCode(
  0x65f,
)}${String.fromCharCode(0x670)}${String.fromCharCode(0x640)}]`;

/** Folds a search term the same way the Visitors search does. */
export function foldArabicSearch(value: string): string {
  let folded = value
    .normalize("NFKC")
    .replace(ARABIC_MARKS_RE, "")
    .replace(WHITESPACE_RE, " ")
    .trim();
  let mapped = "";
  for (const char of folded) {
    const index = ARABIC_LETTER_VARIANTS.indexOf(char);
    mapped += index >= 0 ? ARABIC_LETTER_FOLDS[index] : char;
  }
  folded = mapped.toLowerCase();
  return folded;
}

/** Last 9 digits — how Algerian phones are matched across `+213` / `0`. */
export function phoneSearchDigits(value: string): string {
  return value.replace(/\D/g, "").slice(-9);
}

/** Escapes LIKE metacharacters so a search term is always a literal. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

const FOLDED_NAME_SQL = sql`lower(btrim(translate(regexp_replace(regexp_replace(c.name, ${ARABIC_MARKS_PG_PATTERN}, '', 'g'), ${"\\s+"}, ' ', 'g'), ${ARABIC_LETTER_VARIANTS}, ${ARABIC_LETTER_FOLDS})))`;

/** Normalises a free-text tag name (case/space folded, ≤40 chars, no HTML). */
export function normalizeTagName(raw: string): string {
  if (typeof raw !== "string") throw new SegmentError("invalid_tag");
  const collapsed = raw
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>]/g, "")
    .replace(WHITESPACE_RE, " ")
    .trim()
    .toLowerCase();
  if (!collapsed) throw new SegmentError("invalid_tag");
  if (collapsed.length > MAX_TAG_LENGTH) throw new SegmentError("invalid_tag", "tag too long");
  return collapsed;
}

/** Normalises a saved-segment name (trim/collapse, ≤60 chars). */
export function normalizeSegmentName(raw: string): string {
  const collapsed = String(raw ?? "")
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(WHITESPACE_RE, " ")
    .trim();
  if (!collapsed) throw new SegmentError("invalid_filter", "segment name required");
  if (collapsed.length > MAX_SEGMENT_NAME_LENGTH) {
    throw new SegmentError("invalid_filter", "segment name too long");
  }
  return collapsed;
}

/* -------------------------------------------------------------------------- */
/* Errors and roles                                                            */
/* -------------------------------------------------------------------------- */

export const SHOP_ROLES = ["owner", "manager", "counter"] as const;
export type ShopRole = (typeof SHOP_ROLES)[number];

export type SegmentErrorCode =
  | "invalid_filter"
  | "invalid_tag"
  | "unsupported_filter"
  | "unknown_segment"
  | "seeded_locked"
  | "segment_not_found"
  | "duplicate"
  | "max_segments"
  | "share_owner_only"
  | "denied"
  | "count_changed"
  | "batch_too_large"
  | "nothing_selected"
  | "no_sendable"
  | "undo_expired"
  | "already_undone"
  | "not_found"
  | "internal";

/** Typed refusal; the action layer maps `code` to owner copy, never a stack. */
export class SegmentError extends Error {
  readonly code: SegmentErrorCode;
  readonly detail?: Record<string, unknown>;
  constructor(code: SegmentErrorCode, message?: string, detail?: Record<string, unknown>) {
    super(message ?? code);
    this.name = "SegmentError";
    this.code = code;
    this.detail = detail;
  }
}

/**
 * Capability matrix (D2 §9; ADR 0010). The acting role comes from the real
 * staff session in `lib/actions/segments.ts` (`requireStaff("manager")`).
 *
 * Export is manager+ — it is the same visitor read the role already holds
 * (`roles.ts` `visitors.export`). Delete and shared-segment management stay
 * owner-only (`data.delete`/`share_owner_only`); counter holds no bulk action.
 */
export function bulkPolicyForRole(role: ShopRole): {
  filters: boolean;
  segments: boolean;
  tag: boolean;
  export: boolean;
  delete: boolean;
  message: boolean;
  share: boolean;
} {
  switch (role) {
    case "owner":
      return {
        filters: true,
        segments: true,
        tag: true,
        export: true,
        delete: true,
        message: true,
        share: true,
      };
    case "manager":
      return {
        filters: true,
        segments: true,
        tag: true,
        export: true,
        delete: false,
        message: true,
        share: false,
      };
    case "counter":
      return {
        filters: false,
        segments: false,
        tag: false,
        export: false,
        delete: false,
        message: false,
        share: false,
      };
  }
}

export type SegmentActor = {
  staffId: string | null;
  role: ShopRole;
};

function assertCapability(
  actor: SegmentActor,
  capability: keyof ReturnType<typeof bulkPolicyForRole>,
) {
  if (!bulkPolicyForRole(actor.role)[capability]) {
    throw new SegmentError("denied");
  }
}

/* -------------------------------------------------------------------------- */
/* SQL builder                                                                 */
/* -------------------------------------------------------------------------- */

const now = (value: Date) => sql`${value.toISOString()}::timestamptz`;

const LATEST_VOUCHER_USED = sql`(SELECT v.used_at FROM vouchers v WHERE v.customer_id = c.id AND v.kind = 'visitor' ORDER BY v.issued_at DESC, v.id DESC LIMIT 1)`;
const LATEST_VOUCHER_EXPIRES = sql`(SELECT v.expires_at FROM vouchers v WHERE v.customer_id = c.id AND v.kind = 'visitor' ORDER BY v.issued_at DESC, v.id DESC LIMIT 1)`;
const LATEST_OUTCOME_KIND = sql`(SELECT o.kind FROM outcomes o WHERE o.customer_id = c.id AND o.reverted_at IS NULL ORDER BY o.created_at DESC, o.id DESC LIMIT 1)`;
const LATEST_OUTCOME_AT = sql`(SELECT o.created_at FROM outcomes o WHERE o.customer_id = c.id AND o.reverted_at IS NULL ORDER BY o.created_at DESC, o.id DESC LIMIT 1)`;
const CONTACTED_OUTCOME = sql`EXISTS (SELECT 1 FROM outcomes o WHERE o.customer_id = c.id AND o.kind = 'contacted' AND o.reverted_at IS NULL)`;

function contactedSince(at: Date, hours: number): SQL {
  return sql`EXISTS (SELECT 1 FROM outcomes o WHERE o.customer_id = c.id AND o.kind = 'contacted' AND o.reverted_at IS NULL AND o.created_at >= (${now(at)} - (${hours}::int * interval '1 hour')))`;
}

function contactedBefore(at: Date, hours: number): SQL {
  return sql`EXISTS (SELECT 1 FROM outcomes o WHERE o.customer_id = c.id AND o.kind = 'contacted' AND o.reverted_at IS NULL AND o.created_at < (${now(at)} - (${hours}::int * interval '1 hour')))`;
}

function recentOutcome(at: Date, kind: OutcomeKind, days: number): SQL {
  return sql`EXISTS (SELECT 1 FROM outcomes o WHERE o.customer_id = c.id AND o.reverted_at IS NULL AND o.kind = ${kind} AND o.created_at >= (${now(
    at,
  )} - (${days}::int * interval '1 day')))`;
}

function ruleToSql(rule: FilterRule, at: Date): SQL {
  switch (rule.field) {
    case "stage":
      return rule.op === "is" ? sql`c.stage = ${rule.value}` : sql`c.stage <> ${rule.value}`;

    case "gift": {
      switch (rule.value) {
        case "used":
          return sql`${LATEST_VOUCHER_USED} IS NOT NULL`;
        case "none":
          return sql`${LATEST_VOUCHER_EXPIRES} IS NULL`;
        case "expired":
          return sql`${LATEST_VOUCHER_USED} IS NULL AND ${LATEST_VOUCHER_EXPIRES} <= ${now(at)}`;
        case "active":
          return sql`${LATEST_VOUCHER_USED} IS NULL AND ${LATEST_VOUCHER_EXPIRES} > ${now(at)}`;
        case "expiring":
          return sql`${LATEST_VOUCHER_USED} IS NULL AND ${LATEST_VOUCHER_EXPIRES} > ${now(
            at,
          )} AND ${LATEST_VOUCHER_EXPIRES} <= (${now(at)} + (${GIFT_EXPIRING_SOON_HOURS}::int * interval '1 hour'))`;
      }
      break;
    }

    case "expiresInHours": {
      // Literal remaining hours: `lte` also matches an already-expired gift
      // (negative remaining). The UI uses `gift: expiring` for "soon".
      const comparison = rule.op === "lte" ? sql`<=` : sql`>=`;
      return sql`${LATEST_VOUCHER_EXPIRES} IS NOT NULL AND ${LATEST_VOUCHER_USED} IS NULL AND (${LATEST_VOUCHER_EXPIRES} - ${now(
        at,
      )}) ${comparison} (${rule.value}::int * interval '1 hour')`;
    }

    case "outcome": {
      if (rule.op === "none") {
        return sql`NOT EXISTS (SELECT 1 FROM outcomes o WHERE o.customer_id = c.id AND o.reverted_at IS NULL)`;
      }
      if (rule.op === "lastIs") {
        return sql`${LATEST_OUTCOME_KIND} = ${rule.value}`;
      }
      return recentOutcome(at, rule.value as OutcomeKind, rule.days ?? 1);
    }

    case "promise": {
      if (rule.op === "none") {
        return sql`NOT EXISTS (SELECT 1 FROM promises p WHERE p.customer_id = c.id AND p.status = 'scheduled')`;
      }
      if (rule.op === "today") {
        return sql`EXISTS (SELECT 1 FROM promises p WHERE p.customer_id = c.id AND p.status = 'scheduled' AND p.slot_at IS NOT NULL AND (p.slot_at AT TIME ZONE 'Africa/Algiers')::date = (${now(
          at,
        )} AT TIME ZONE 'Africa/Algiers')::date)`;
      }
      return sql`EXISTS (SELECT 1 FROM promises p WHERE p.customer_id = c.id AND p.status = 'scheduled' AND (p.slot_at >= ${now(
        at,
      )} OR (p.slot_at IS NULL AND p.hold_until >= ${now(at)})))`;
    }

    case "lastContact": {
      if (rule.op === "never") return sql`NOT ${CONTACTED_OUTCOME}`;
      if (rule.op === "withinHours") return contactedSince(at, rule.value ?? 1);
      return contactedBefore(at, rule.value ?? 1);
    }

    case "consent": {
      switch (rule.value) {
        case "transactional_whatsapp":
          return sql`c.whatsapp_opt_in = true AND c.whatsapp_opt_out_at IS NULL`;
        case "marketing_whatsapp":
          return sql`c.marketing_whatsapp_opt_in = true AND c.whatsapp_opt_out_at IS NULL`;
        case "marketing_push":
          return sql`c.marketing_push_opt_in = true`;
        case "none":
          return sql`NOT (c.whatsapp_opt_in OR c.marketing_whatsapp_opt_in OR c.marketing_push_opt_in)`;
      }
      break;
    }

    case "installed":
      return rule.value ? sql`c.installed_at IS NOT NULL` : sql`c.installed_at IS NULL`;

    case "locale":
      return sql`c.locale = ${rule.value}`;

    case "source": {
      // TODO(E5/E7): derive from `events` once the source model is agreed.
      throw new SegmentError("unsupported_filter", "source filter is not available yet");
    }

    case "tag": {
      const match = sql`(t.name = ${rule.value.toLowerCase()} OR t.id::text = ${rule.value})`;
      const exists = sql`EXISTS (SELECT 1 FROM customer_tag_links l JOIN customer_tags t ON t.id = l.tag_id WHERE l.customer_id = c.id AND ${match})`;
      return rule.op === "has" ? exists : sql`NOT ${exists}`;
    }

    case "created": {
      if (rule.op === "withinDays") {
        return sql`c.created_at >= (${now(at)} - (${Number(rule.value)}::int * interval '1 day'))`;
      }
      const date = new Date(String(rule.value));
      return sql`c.created_at < ${date.toISOString()}::timestamptz`;
    }

    case "search": {
      const folded = foldArabicSearch(rule.value);
      const digits = phoneSearchDigits(rule.value);
      const parts: SQL[] = [];
      if (folded.length >= 2) {
        parts.push(sql`${FOLDED_NAME_SQL} LIKE ${`%${escapeLikePattern(folded)}%`} ESCAPE '\\'`);
      }
      if (digits.length >= 2) {
        parts.push(sql`c.phone LIKE ${`%${digits}%`}`);
      }
      if (parts.length === 0) return sql`false`;
      return sql`(${sql.join(parts, sql` OR `)})`;
    }

    case "campaign": {
      const delivered = sql`EXISTS (SELECT 1 FROM message_deliveries d WHERE d.customer_id = c.id AND d.campaign_id::text = ${rule.value} AND d.status IN ('sent','delivered','read'))`;
      return rule.op === "received" ? delivered : sql`NOT ${delivered}`;
    }
  }
  // Unreachable: the discriminated union is exhaustive above.
  throw new SegmentError("invalid_filter", "unknown filter field");
}

function combineGroup(group: FilterGroup, at: Date): SQL | null {
  const parts: SQL[] = group.rules.map((rule) => ruleToSql(rule, at));
  for (const child of group.groups ?? []) {
    const childSql = combineGroup(child, at);
    if (childSql) parts.push(childSql);
  }
  if (parts.length === 0) return null;
  const joined = group.match === "all" ? sql.join(parts, sql` AND `) : sql.join(parts, sql` OR `);
  return sql`(${joined})`;
}

export type BuildCustomerQueryOptions = {
  now?: Date;
  /** Dev/test only: include `is_test` rows. Ignored in production. */
  allowTestRows?: boolean;
  /** Export/inspection only; the People UI never includes deleted rows. */
  includeDeleted?: boolean;
};

/**
 * The one query fragment every count/list/selection shares, so counts and
 * rows can never disagree. Deleted + test rows are excluded by default.
 */
export function buildCustomerQuery(
  filter: FilterGroup,
  options: BuildCustomerQueryOptions = {},
): SQL {
  const at = options.now ?? new Date();
  const clauses: SQL[] = [];
  if (!options.includeDeleted) clauses.push(sql`c.deleted_at IS NULL`);
  if (!(options.allowTestRows && !isProduction())) clauses.push(sql`c.is_test = false`);
  const filterSql = combineGroup(filter, at);
  if (filterSql) clauses.push(filterSql);
  return clauses.length === 1 ? (clauses[0] as SQL) : sql`(${sql.join(clauses, sql` AND `)})`;
}

/* -------------------------------------------------------------------------- */
/* Executor seam (real Neon read db in production, pg in integration tests)    */
/* -------------------------------------------------------------------------- */

export type SegmentExecutor = (query: SQL) => Promise<{ rows: Array<Record<string, unknown>> }>;

async function executeRead(query: SQL): Promise<{ rows: Array<Record<string, unknown>> }> {
  const result = await getReadDb().execute(query);
  return { rows: result.rows as Array<Record<string, unknown>> };
}

export type SegmentReadOptions = BuildCustomerQueryOptions & {
  exec?: SegmentExecutor;
};

function executor(options?: SegmentReadOptions): SegmentExecutor {
  return options?.exec ?? executeRead;
}

function toIso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value as string);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function toInt(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

function stringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item));
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/* -------------------------------------------------------------------------- */
/* Counts                                                                      */
/* -------------------------------------------------------------------------- */

export async function countSegment(
  filter: FilterGroup,
  options?: SegmentReadOptions,
): Promise<number> {
  const run = executor(options);
  const result = await run(
    sql`SELECT count(*)::int AS total FROM customers c WHERE ${buildCustomerQuery(filter, options)}`,
  );
  return toInt(result.rows[0]?.total);
}

export type CountEntry = { key: string; filter: FilterGroup };

/**
 * Counts several filters in one round-trip (one `UNION ALL`). Used by the
 * segment chips so a 6–26 chip row stays inside the p95 budget.
 */
export async function countSegmentFilters(
  entries: CountEntry[],
  options?: SegmentReadOptions,
): Promise<Record<string, number>> {
  if (entries.length === 0) return {};
  const run = executor(options);
  const parts = entries.map(
    (entry) =>
      sql`SELECT ${entry.key}::text AS key, count(*)::int AS total FROM customers c WHERE ${buildCustomerQuery(
        entry.filter,
        options,
      )}`,
  );
  const result = await run(
    sql`SELECT key, total FROM (${sql.join(parts, sql` UNION ALL `)}) AS counted`,
  );
  const counts: Record<string, number> = {};
  for (const row of result.rows) counts[String(row.key)] = toInt(row.total);
  return counts;
}

/* -------------------------------------------------------------------------- */
/* List + cursor pagination                                                    */
/* -------------------------------------------------------------------------- */

export type SegmentSort = "newest" | "contact";

export type SegmentRow = {
  customerId: string;
  publicToken: string;
  name: string;
  phone: string;
  locale: "ar" | "fr";
  stage: "visitor" | "buyer";
  whatsappOptIn: boolean;
  marketingWhatsappOptIn: boolean;
  marketingPushOptIn: boolean;
  isTest: boolean;
  createdAt: string;
  /** Full-precision timestamp for the keyset cursor (Postgres microseconds). */
  createdAtCursor: string;
  lastContactedAt: string | null;
  /** Full-precision timestamp for the keyset cursor (Postgres microseconds). */
  lastContactedAtCursor: string | null;
  lastOutcomeKind: string | null;
  lastOutcomeAt: string | null;
  installedAt: string | null;
  giftExpiresAt: string | null;
  giftUsedAt: string | null;
  tags: string[];
};

export type SegmentCursor = { t: string | null; id: string };

export type SegmentPage = {
  rows: SegmentRow[];
  total: number;
  nextCursor: string | null;
};

export function encodeCursor(cursor: SegmentCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeCursor(raw: string | null | undefined): SegmentCursor | null {
  if (!raw || raw.length > 512) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (typeof parsed !== "object" || parsed === null) return null;
    const candidate = parsed as { t?: unknown; id?: unknown };
    if (typeof candidate.id !== "string") return null;
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRe.test(candidate.id)) return null;
    if (candidate.t !== null && candidate.t !== undefined) {
      if (typeof candidate.t !== "string") return null;
      if (Number.isNaN(Date.parse(candidate.t))) return null;
      // Keep the DB precision (microseconds): `new Date(...)` would truncate to
      // milliseconds and silently skip rows created inside the same millisecond.
      return { t: candidate.t, id: candidate.id };
    }
    return { t: null, id: candidate.id };
  } catch {
    return null;
  }
}

const SEGMENT_ROW_COLUMNS = sql`
  c.id AS customer_id,
  c.public_token,
  c.name,
  c.phone,
  c.locale,
  c.stage,
  c.whatsapp_opt_in,
  c.marketing_whatsapp_opt_in,
  c.marketing_push_opt_in,
  c.is_test,
  c.created_at,
  c.last_contacted_at,
  to_char(c.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at_cursor,
  to_char(c.last_contacted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS last_contacted_at_cursor,
  ${LATEST_OUTCOME_KIND} AS last_outcome_kind,
  ${LATEST_OUTCOME_AT} AS last_outcome_at,
  c.installed_at,
  LATEST_VOUCHER.expires_at AS gift_expires_at,
  LATEST_VOUCHER.used_at AS gift_used_at,
  COALESCE(
    (SELECT json_agg(t.name ORDER BY t.name)
       FROM customer_tag_links l JOIN customer_tags t ON t.id = l.tag_id
      WHERE l.customer_id = c.id),
    '[]'::json
  ) AS tags`;

function mapSegmentRow(row: Record<string, unknown>): SegmentRow {
  return {
    customerId: String(row.customer_id),
    publicToken: String(row.public_token),
    name: row.name === null || row.name === undefined ? "" : String(row.name),
    phone: String(row.phone ?? ""),
    locale: row.locale === "fr" ? "fr" : "ar",
    stage: row.stage === "buyer" ? "buyer" : "visitor",
    whatsappOptIn: Boolean(row.whatsapp_opt_in),
    marketingWhatsappOptIn: Boolean(row.marketing_whatsapp_opt_in),
    marketingPushOptIn: Boolean(row.marketing_push_opt_in),
    isTest: Boolean(row.is_test),
    createdAt: toIso(row.created_at) ?? new Date(0).toISOString(),
    createdAtCursor:
      row.created_at_cursor === null || row.created_at_cursor === undefined
        ? (toIso(row.created_at) ?? new Date(0).toISOString())
        : String(row.created_at_cursor),
    lastContactedAt: toIso(row.last_contacted_at),
    lastContactedAtCursor:
      row.last_contacted_at_cursor === null || row.last_contacted_at_cursor === undefined
        ? null
        : String(row.last_contacted_at_cursor),
    lastOutcomeKind: row.last_outcome_kind ? String(row.last_outcome_kind) : null,
    lastOutcomeAt: toIso(row.last_outcome_at),
    installedAt: toIso(row.installed_at),
    giftExpiresAt: toIso(row.gift_expires_at),
    giftUsedAt: toIso(row.gift_used_at),
    tags: stringArray(row.tags),
  };
}

export type SearchSegmentInput = SegmentReadOptions & {
  filter: FilterGroup;
  cursor?: string | null;
  limit?: number;
  sort?: SegmentSort;
};

/**
 * Server-side filtered list, 50/page, keyset cursor on `(created_at, id)` for
 * `newest` and `(last_contacted_at, id)` for `contact` (never-contacted first,
 * which is what “who needs a call” means). The count runs on the same AST.
 */
export async function searchSegment(input: SearchSegmentInput): Promise<SegmentPage> {
  const run = executor(input);
  const at = input.now ?? new Date();
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(input.limit ?? DEFAULT_PAGE_SIZE)));
  const sort: SegmentSort = input.sort === "contact" ? "contact" : "newest";
  const cursor = decodeCursor(input.cursor);

  const where = buildCustomerQuery(input.filter, { ...input, now: at });

  let cursorClause: SQL = sql``;
  if (cursor) {
    if (sort === "newest") {
      cursorClause = sql`AND (c.created_at, c.id) < (${cursor.t ?? at.toISOString()}::timestamptz, ${cursor.id}::uuid)`;
    } else if (cursor.t === null) {
      cursorClause = sql`AND ((c.last_contacted_at IS NULL AND c.id > ${cursor.id}::uuid) OR c.last_contacted_at IS NOT NULL)`;
    } else {
      cursorClause = sql`AND (c.last_contacted_at, c.id) > (${cursor.t}::timestamptz, ${cursor.id}::uuid)`;
    }
  }

  const orderBy =
    sort === "newest"
      ? sql`ORDER BY c.created_at DESC, c.id DESC`
      : sql`ORDER BY c.last_contacted_at ASC NULLS FIRST, c.id ASC`;

  const rowsQuery = sql`
    SELECT
      ${SEGMENT_ROW_COLUMNS}
    FROM customers c
    LEFT JOIN LATERAL (
      SELECT v.expires_at, v.used_at
      FROM vouchers v
      WHERE v.customer_id = c.id AND v.kind = 'visitor'
      ORDER BY v.issued_at DESC, v.id DESC
      LIMIT 1
    ) LATEST_VOUCHER ON true
    WHERE ${where}
      ${cursorClause}
    ${orderBy}
    LIMIT ${limit + 1}::int
  `;

  const countQuery = sql`SELECT count(*)::int AS total FROM customers c WHERE ${where}`;

  const [rowsResult, countResult] = await Promise.all([run(rowsQuery), run(countQuery)]);
  const total = toInt(countResult.rows[0]?.total);
  const mapped = rowsResult.rows.map(mapSegmentRow);
  const hasMore = mapped.length > limit;
  const rows = hasMore ? mapped.slice(0, limit) : mapped;
  const last = rows[rows.length - 1];
  const nextCursor =
    hasMore && last
      ? encodeCursor({
          t: sort === "newest" ? last.createdAtCursor : last.lastContactedAtCursor,
          id: last.customerId,
        })
      : null;

  return { rows, total, nextCursor };
}

/** Explicit ids selection → the real customer ids (order stable for batches). */
export async function selectCustomerIds(
  filter: FilterGroup,
  options?: SegmentReadOptions & { limit?: number },
): Promise<{ ids: string[]; truncated: boolean }> {
  const run = executor(options);
  const limit = Math.min(MAX_BULK_BATCH, Math.max(1, options?.limit ?? MAX_BULK_BATCH));
  const result = await run(sql`
    SELECT c.id
    FROM customers c
    WHERE ${buildCustomerQuery(filter, options)}
    ORDER BY c.id ASC
    LIMIT ${limit + 1}::int
  `);
  const ids = result.rows.map((row) => String(row.id));
  return { ids: ids.slice(0, limit), truncated: ids.length > limit };
}

/* -------------------------------------------------------------------------- */
/* Seeded + saved segments                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The six shared People chips (`07-filters-segments.md`) plus the Home-only
 * “promises today” segment. Seeded segments are code-defined, not rows: no one
 * can rename/delete them, and counts are live.
 */
export const SEGMENT_KEYS = [
  "expiring12",
  "notContacted24",
  "returnedNotBought",
  "consentedWhatsapp",
  "bought",
  "new",
  "promisesToday",
] as const;
export type SegmentKey = (typeof SEGMENT_KEYS)[number];

export const SEEDED_SEGMENTS: ReadonlyArray<{
  key: SegmentKey;
  chip: boolean;
  filter: FilterGroup;
}> = [
  {
    key: "expiring12",
    chip: true,
    filter: { match: "all", rules: [{ field: "gift", op: "is", value: "expiring" }] },
  },
  {
    key: "notContacted24",
    chip: true,
    filter: {
      match: "any",
      rules: [
        { field: "lastContact", op: "never" },
        { field: "lastContact", op: "olderThanHours", value: 24 },
      ],
    },
  },
  {
    key: "returnedNotBought",
    chip: true,
    filter: {
      match: "all",
      rules: [
        { field: "stage", op: "is", value: "visitor" },
        { field: "outcome", op: "lastIs", value: "returned" },
      ],
    },
  },
  {
    key: "consentedWhatsapp",
    chip: true,
    filter: {
      match: "all",
      rules: [{ field: "consent", op: "is", value: "transactional_whatsapp" }],
    },
  },
  {
    key: "bought",
    chip: true,
    filter: { match: "all", rules: [{ field: "outcome", op: "lastIs", value: "bought" }] },
  },
  {
    key: "new",
    chip: true,
    filter: { match: "all", rules: [{ field: "created", op: "withinDays", value: 7 }] },
  },
  {
    key: "promisesToday",
    chip: false,
    filter: { match: "all", rules: [{ field: "promise", op: "today" }] },
  },
];

export function seedSegment(key: string): (typeof SEEDED_SEGMENTS)[number] | null {
  return SEEDED_SEGMENTS.find((segment) => segment.key === key) ?? null;
}

/** Validates every seeded AST at module load (a typo breaks the build, not a page). */
for (const segment of SEEDED_SEGMENTS) {
  parseFilterGroup(segment.filter);
}

/** `/shop/people?segment=<key>` — the contract Home/Insights links to. */
export function peopleSegmentHref(key: SegmentKey): string {
  return `/shop/people?segment=${encodeURIComponent(key)}`;
}

/** `/shop/people?f=<base64url(ast)>` — bookmarkable arbitrary filter. */
export function peopleFilterHref(filter: FilterGroup): string {
  return `/shop/people?f=${encodeFilter(parseFilterGroup(filter))}`;
}

export function buildPeopleHref(input: {
  segment?: SegmentKey | null;
  filter?: FilterGroup | null;
  search?: string;
  page?: number;
}): string {
  const params = new URLSearchParams();
  if (input.segment) params.set("segment", input.segment);
  else if (input.filter && !isFilterEmpty(input.filter))
    params.set("f", encodeFilter(input.filter));
  if (input.search) params.set("q", input.search);
  if (input.page && input.page > 1) params.set("page", String(input.page));
  const suffix = params.toString();
  return `/shop/people${suffix ? `?${suffix}` : ""}`;
}

export type SavedSegmentView = {
  id: string;
  key: string | null;
  seeded: boolean;
  /** True for the six People quick chips; seeded non-chips stay URL-only. */
  chip: boolean;
  name: string;
  shared: boolean;
  filter: FilterGroup;
  count: number;
  createdById: string | null;
  canDelete: boolean;
};

type SavedSegmentRow = {
  id: unknown;
  name: unknown;
  filter: unknown;
  shared: unknown;
  created_by_id: unknown;
};

function savedView(
  row: SavedSegmentRow,
  actor: SegmentActor,
  filter: FilterGroup,
  count: number,
): SavedSegmentView {
  const createdById = row.created_by_id ? String(row.created_by_id) : null;
  const shared = Boolean(row.shared);
  const canDelete =
    actor.role === "owner" || (createdById !== null && createdById === actor.staffId);
  return {
    id: String(row.id),
    key: null,
    seeded: false,
    chip: false,
    name: String(row.name),
    shared,
    filter,
    count,
    createdById,
    canDelete: canDelete && actor.role !== "counter",
  };
}

function seededView(segment: (typeof SEEDED_SEGMENTS)[number], count: number): SavedSegmentView {
  return {
    id: `seeded:${segment.key}`,
    key: segment.key,
    seeded: true,
    chip: segment.chip,
    name: segment.key,
    shared: true,
    filter: segment.filter,
    count,
    createdById: null,
    canDelete: false,
  };
}

export type SavedSegments = {
  seeded: SavedSegmentView[];
  personal: SavedSegmentView[];
  shared: SavedSegmentView[];
};

/**
 * Seeded chips + the actor's personal saves + shared saves, each with a live
 * count. Owner (current guard) sees everything; TODO(E3) manager sees shared +
 * own, counter never reaches this screen.
 */
export async function listSavedSegments(
  actor: SegmentActor,
  options?: SegmentReadOptions,
): Promise<SavedSegments> {
  assertCapability(actor, "segments");
  const run = executor(options);
  const rowsResult = await run(sql`
    SELECT id, name, filter, shared, created_by_id
    FROM saved_segments
    ORDER BY created_at ASC, id ASC
  `);

  const rows: Array<{ row: SavedSegmentRow; filter: FilterGroup }> = [];
  for (const row of rowsResult.rows as SavedSegmentRow[]) {
    const filter = safeParseFilterGroup(row.filter);
    if (!filter) continue; // A hand-edited broken row never breaks the chips.
    rows.push({ row, filter });
  }

  const entries: CountEntry[] = [
    ...SEEDED_SEGMENTS.map((segment) => ({ key: `seeded:${segment.key}`, filter: segment.filter })),
    ...rows.map((entry) => ({ key: String(entry.row.id), filter: entry.filter })),
  ];
  const counts = await countSegmentFilters(entries, options);

  const seeded = SEEDED_SEGMENTS.map((segment) =>
    seededView(segment, counts[`seeded:${segment.key}`] ?? 0),
  );
  const personal: SavedSegmentView[] = [];
  const shared: SavedSegmentView[] = [];
  for (const { row, filter } of rows) {
    const view = savedView(row, actor, filter, counts[String(row.id)] ?? 0);
    if (view.shared) shared.push(view);
    if (!view.shared && (actor.role === "owner" || view.createdById === actor.staffId)) {
      personal.push(view);
    }
  }
  return { seeded, personal, shared };
}

type SegmentDatabase = ReturnType<typeof getWriteDb>;

export type SegmentWriteOptions = {
  db?: SegmentDatabase;
  exec?: SegmentExecutor;
  now?: Date;
};

async function insertAudit(
  runner: { execute: (query: SQL) => Promise<unknown> },
  input: {
    action: string;
    entity: string;
    entityId?: string | null;
    actorStaffId: string | null;
    meta?: Record<string, unknown>;
  },
): Promise<string> {
  const meta = JSON.stringify(input.meta ?? {});
  const result = (await runner.execute(sql`
    INSERT INTO audit_log (action, entity, entity_id, actor_staff_id, meta)
    VALUES (${input.action}, ${input.entity}, ${input.entityId ?? null}, ${input.actorStaffId}, ${meta}::jsonb)
    RETURNING id
  `)) as unknown as { rows?: Array<{ id?: unknown }> };
  return String(result.rows?.[0]?.id ?? "");
}

/** Persists a validated AST as a named segment (owner/manager). */
export async function saveSavedSegment(
  input: { name: string; filter: unknown; shared?: boolean },
  actor: SegmentActor,
  options?: SegmentWriteOptions,
): Promise<SavedSegmentView> {
  assertCapability(actor, "segments");
  const name = normalizeSegmentName(input.name);
  const filter = parseFilterGroup(input.filter);
  if (isFilterEmpty(filter)) {
    throw new SegmentError("invalid_filter", "segment needs at least one rule");
  }
  const shared = Boolean(input.shared);
  if (shared && actor.role !== "owner") {
    throw new SegmentError("share_owner_only");
  }
  if (shared) assertCapability(actor, "share");

  const db = options?.db ?? getWriteDb();
  return db.transaction(async (tx) => {
    const duplicate = (await tx.execute(
      sql`SELECT id FROM saved_segments WHERE name = ${name} LIMIT 1`,
    )) as unknown as { rows: Array<{ id?: unknown }> };
    if (duplicate.rows[0]) throw new SegmentError("duplicate");

    const personalCount = (await tx.execute(
      sql`SELECT count(*)::int AS total FROM saved_segments WHERE shared = false AND created_by_id IS NOT DISTINCT FROM ${actor.staffId}`,
    )) as unknown as { rows: Array<{ total?: unknown }> };
    if (toInt(personalCount.rows[0]?.total) >= MAX_SEGMENTS_PER_STAFF) {
      throw new SegmentError("max_segments");
    }

    const inserted = (await tx.execute(sql`
      INSERT INTO saved_segments (name, filter, shared, created_by_id)
      VALUES (${name}, ${JSON.stringify(filter)}::jsonb, ${shared}, ${actor.staffId})
      RETURNING id, name, filter, shared, created_by_id
    `)) as unknown as { rows: SavedSegmentRow[] };
    const row = inserted.rows[0];
    if (!row) throw new SegmentError("invalid_filter", "segment not saved");

    await insertAudit(tx, {
      action: "segment.saved",
      entity: "segment",
      entityId: String(row.id),
      actorStaffId: actor.staffId,
      meta: { shared, rules: countRules(filter) },
    });

    return savedView(row, actor, filter, 0);
  });
}

function countRules(filter: FilterGroup): number {
  let total = filter.rules.length;
  for (const child of filter.groups ?? []) total += countRules(child);
  return total;
}

async function loadSavedRow(
  tx: { execute: (query: SQL) => Promise<unknown> },
  id: string,
): Promise<SavedSegmentRow> {
  const result = (await tx.execute(
    sql`SELECT id, name, filter, shared, created_by_id FROM saved_segments WHERE id = ${id}::uuid LIMIT 1`,
  )) as unknown as { rows: SavedSegmentRow[] };
  const row = result.rows[0];
  if (!row) throw new SegmentError("segment_not_found");
  return row;
}

export async function renameSavedSegment(
  input: { id: string; name: string },
  actor: SegmentActor,
  options?: SegmentWriteOptions,
): Promise<SavedSegmentView> {
  assertCapability(actor, "segments");
  if (input.id.startsWith("seeded:")) throw new SegmentError("seeded_locked");
  const name = normalizeSegmentName(input.name);
  const db = options?.db ?? getWriteDb();

  return db.transaction(async (tx) => {
    const row = await loadSavedRow(tx, input.id);
    const shared = Boolean(row.shared);
    const createdById = row.created_by_id ? String(row.created_by_id) : null;
    if (shared && actor.role !== "owner") throw new SegmentError("denied");
    if (!shared && createdById !== actor.staffId && actor.role !== "owner") {
      throw new SegmentError("denied");
    }

    const duplicate = (await tx.execute(
      sql`SELECT id FROM saved_segments WHERE name = ${name} AND id <> ${input.id}::uuid LIMIT 1`,
    )) as unknown as { rows: Array<{ id?: unknown }> };
    if (duplicate.rows[0]) throw new SegmentError("duplicate");

    const updated = (await tx.execute(sql`
      UPDATE saved_segments SET name = ${name}, updated_at = now()
      WHERE id = ${input.id}::uuid
      RETURNING id, name, filter, shared, created_by_id
    `)) as unknown as { rows: SavedSegmentRow[] };
    const updatedRow = updated.rows[0];
    if (!updatedRow) throw new SegmentError("segment_not_found");
    await insertAudit(tx, {
      action: "segment.renamed",
      entity: "segment",
      entityId: input.id,
      actorStaffId: actor.staffId,
    });
    const filter = safeParseFilterGroup(updatedRow.filter) ?? emptyFilter();
    return savedView(updatedRow, actor, filter, 0);
  });
}

export async function deleteSavedSegment(
  input: { id: string },
  actor: SegmentActor,
  options?: SegmentWriteOptions,
): Promise<{ id: string }> {
  assertCapability(actor, "segments");
  if (input.id.startsWith("seeded:")) throw new SegmentError("seeded_locked");
  const db = options?.db ?? getWriteDb();

  return db.transaction(async (tx) => {
    const row = await loadSavedRow(tx, input.id);
    const shared = Boolean(row.shared);
    const createdById = row.created_by_id ? String(row.created_by_id) : null;
    if (shared && actor.role !== "owner") throw new SegmentError("denied");
    if (!shared && createdById !== actor.staffId && actor.role !== "owner") {
      throw new SegmentError("denied");
    }
    await tx.execute(sql`DELETE FROM saved_segments WHERE id = ${input.id}::uuid`);
    await insertAudit(tx, {
      action: "segment.deleted",
      entity: "segment",
      entityId: input.id,
      actorStaffId: actor.staffId,
      meta: { shared },
    });
    return { id: input.id };
  });
}

/* -------------------------------------------------------------------------- */
/* Tags                                                                        */
/* -------------------------------------------------------------------------- */

export type TagView = { id: string; name: string; color: string | null; usage: number };

export async function listTags(options?: SegmentReadOptions): Promise<TagView[]> {
  const run = executor(options);
  const result = await run(sql`
    SELECT t.id, t.name, t.color, count(l.customer_id)::int AS usage
    FROM customer_tags t
    LEFT JOIN customer_tag_links l ON l.tag_id = t.id
    GROUP BY t.id, t.name, t.color
    ORDER BY t.name ASC
  `);
  return result.rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    color: row.color ? String(row.color) : null,
    usage: toInt(row.usage),
  }));
}

type SqlTransactionRunner = {
  execute: (query: SQL) => Promise<unknown>;
};

async function resolveTag(
  tx: SqlTransactionRunner,
  rawName: string,
  actor: SegmentActor,
): Promise<{ id: string; name: string; created: boolean }> {
  const name = normalizeTagName(rawName);
  const found = (await tx.execute(
    sql`SELECT id, name FROM customer_tags WHERE name = ${name} LIMIT 1`,
  )) as unknown as { rows: Array<{ id?: unknown; name?: unknown }> };
  const existing = found.rows[0];
  if (existing) return { id: String(existing.id), name: String(existing.name), created: false };

  const inserted = (await tx.execute(sql`
    INSERT INTO customer_tags (name, created_by_id)
    VALUES (${name}, ${actor.staffId})
    ON CONFLICT (name) DO NOTHING
    RETURNING id, name
  `)) as unknown as { rows: Array<{ id?: unknown; name?: unknown }> };
  const row = inserted.rows[0];
  if (row) {
    await insertAudit(tx, {
      action: "tag.created",
      entity: "tag",
      entityId: String(row.id),
      actorStaffId: actor.staffId,
    });
    return { id: String(row.id), name: String(row.name), created: true };
  }
  const raced = (await tx.execute(
    sql`SELECT id, name FROM customer_tags WHERE name = ${name} LIMIT 1`,
  )) as unknown as { rows: Array<{ id?: unknown; name?: unknown }> };
  const racedRow = raced.rows[0];
  if (!racedRow) throw new SegmentError("invalid_tag");
  return { id: String(racedRow.id), name: String(racedRow.name), created: false };
}

/* -------------------------------------------------------------------------- */
/* Bulk selection                                                              */
/* -------------------------------------------------------------------------- */

export type BulkSelection =
  { kind: "ids"; ids: string[] } | { kind: "filter"; filter: FilterGroup };

const bulkSelectionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("ids"),
    ids: z.array(z.string().uuid()).min(1).max(MAX_BULK_BATCH),
  }),
  z.object({ kind: z.literal("filter"), filter: z.unknown() }),
]);

export function parseBulkSelection(input: unknown): BulkSelection {
  const parsed = bulkSelectionSchema.safeParse(input);
  if (!parsed.success) throw new SegmentError("nothing_selected");
  if (parsed.data.kind === "filter") {
    return { kind: "filter", filter: parseFilterGroup(parsed.data.filter) };
  }
  return { kind: "ids", ids: [...new Set(parsed.data.ids)] };
}

/** Resolves a UI selection to concrete, verified, non-deleted customer ids. */
export async function resolveSelection(
  selection: BulkSelection,
  options?: SegmentReadOptions,
): Promise<{ ids: string[]; truncated: boolean }> {
  const run = executor(options);
  if (selection.kind === "filter") {
    return selectCustomerIds(selection.filter, options);
  }
  if (selection.ids.length === 0) return { ids: [], truncated: false };
  const result = await run(sql`
    SELECT c.id
    FROM customers c
    WHERE c.deleted_at IS NULL AND c.is_test = false
      AND c.id = ANY(ARRAY[${sql.join(
        selection.ids.map((id) => sql`${id}::uuid`),
        sql`, `,
      )}])
    ORDER BY c.id ASC
  `);
  return { ids: result.rows.map((row) => String(row.id)), truncated: false };
}

function selectionWhere(selection: BulkSelection, ids: string[]): SQL {
  if (selection.kind === "filter") return buildCustomerQuery(selection.filter);
  if (ids.length === 0) return sql`false`;
  return sql`c.deleted_at IS NULL AND c.is_test = false AND c.id = ANY(ARRAY[${sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  )}])`;
}

async function findAuditByKey(
  run: SegmentExecutor,
  action: string,
  idempotencyKey: string,
): Promise<{ id: string; meta: Record<string, unknown> } | null> {
  if (!idempotencyKey) return null;
  const result = await run(sql`
    SELECT id, meta
    FROM audit_log
    WHERE action = ${action}
      AND meta->>'idempotencyKey' = ${idempotencyKey}
      AND created_at > now() - interval '1 day'
    ORDER BY created_at DESC
    LIMIT 1
  `);
  const row = result.rows[0];
  if (!row) return null;
  const meta = row.meta;
  return {
    id: String(row.id),
    meta:
      typeof meta === "string"
        ? (JSON.parse(meta) as Record<string, unknown>)
        : ((meta as Record<string, unknown>) ?? {}),
  };
}

function idempotencyReplay(
  previous: { id: string; meta: Record<string, unknown> } | null,
): Record<string, unknown> | null {
  if (!previous) return null;
  const stored = previous.meta.result;
  if (!stored || typeof stored !== "object") return null;
  return { ...(stored as Record<string, unknown>), auditId: previous.id, replayed: true };
}

/* -------------------------------------------------------------------------- */
/* Bulk tag                                                                    */
/* -------------------------------------------------------------------------- */

export type BulkTagMode = "add" | "remove";
export type BulkTagResult = {
  kind: "tag";
  mode: BulkTagMode;
  count: number;
  changed: number;
  tag: { id: string; name: string };
  auditId: string;
  undoUntil: string;
  replayed?: boolean;
};

export type BulkTagInput = {
  selection: BulkSelection;
  mode: BulkTagMode;
  tagName: string;
  expectedCount?: number;
  idempotencyKey?: string;
};

/**
 * Add/remove one tag for a selection, audited, idempotent and undoable for 30 s.
 * The selection is an AST (or explicit ids), never a precomputed list from the
 * client; `expectedCount` catches a changed list between preview and confirm.
 */
export async function runBulkTag(
  input: BulkTagInput,
  actor: SegmentActor,
  options?: SegmentWriteOptions,
): Promise<BulkTagResult> {
  assertCapability(actor, "tag");
  const run = executor(options);
  const previous = await findAuditByKey(run, "bulk.tag.added", input.idempotencyKey ?? "").then(
    (tagAdded) => tagAdded ?? findAuditByKey(run, "bulk.tag.removed", input.idempotencyKey ?? ""),
  );
  const replay = idempotencyReplay(previous);
  if (replay) return replay as unknown as BulkTagResult;

  const resolved = await resolveSelection(input.selection, options);
  if (resolved.truncated) throw new SegmentError("batch_too_large");
  if (resolved.ids.length === 0) throw new SegmentError("nothing_selected");
  if (input.expectedCount !== undefined && input.expectedCount !== resolved.ids.length) {
    throw new SegmentError("count_changed", undefined, { count: resolved.ids.length });
  }

  const db = options?.db ?? getWriteDb();
  return db.transaction(async (tx) => {
    const tag = await resolveTag(tx, input.tagName, actor);
    const batchAt = new Date();

    let changed = 0;
    let removedIds: string[] = [];
    if (input.mode === "add") {
      const inserted = (await tx
        .insert(customerTagLinks)
        .values(
          resolved.ids.map((customerId) => ({
            customerId,
            tagId: tag.id,
            createdById: actor.staffId,
            createdAt: batchAt,
          })),
        )
        .onConflictDoNothing()
        .returning({ customerId: customerTagLinks.customerId })) as Array<{
        customerId: string;
      }>;
      changed = inserted.length;
    } else {
      const deleted = (await tx
        .delete(customerTagLinks)
        .where(
          and(
            inArray(customerTagLinks.customerId, resolved.ids),
            eq(customerTagLinks.tagId, tag.id),
          ),
        )
        .returning({ customerId: customerTagLinks.customerId })) as Array<{
        customerId: string;
      }>;
      removedIds = deleted.map((row) => row.customerId);
      changed = removedIds.length;
    }

    const action = input.mode === "add" ? "bulk.tag.added" : "bulk.tag.removed";
    const result: BulkTagResult = {
      kind: "tag",
      mode: input.mode,
      count: resolved.ids.length,
      changed,
      tag: { id: tag.id, name: tag.name },
      auditId: "",
      undoUntil: new Date(batchAt.getTime() + UNDO_WINDOW_MS).toISOString(),
    };

    const auditId = await insertAudit(tx, {
      action,
      entity: "customer",
      entityId: tag.id,
      actorStaffId: actor.staffId,
      meta: {
        selection: input.selection.kind,
        count: resolved.ids.length,
        changed,
        tagId: tag.id,
        tagName: tag.name,
        mode: input.mode,
        batchAt: batchAt.toISOString(),
        customers: input.mode === "remove" ? removedIds : undefined,
        idempotencyKey: input.idempotencyKey ?? null,
        result: { ...result, auditId: undefined },
      },
    });
    result.auditId = auditId;
    return result;
  });
}

/* -------------------------------------------------------------------------- */
/* Bulk delete (soft + 30 s undo)                                              */
/* -------------------------------------------------------------------------- */

export type BulkDeleteResult = {
  kind: "delete";
  count: number;
  auditId: string;
  undoUntil: string;
  replayed?: boolean;
};

export type BulkDeleteInput = {
  selection: BulkSelection;
  expectedCount?: number;
  idempotencyKey?: string;
};

export async function runBulkDelete(
  input: BulkDeleteInput,
  actor: SegmentActor,
  options?: SegmentWriteOptions,
): Promise<BulkDeleteResult> {
  assertCapability(actor, "delete");
  const run = executor(options);
  const replay = idempotencyReplay(
    await findAuditByKey(run, "bulk.delete", input.idempotencyKey ?? ""),
  );
  if (replay) return replay as unknown as BulkDeleteResult;

  const resolved = await resolveSelection(input.selection, options);
  if (resolved.truncated) throw new SegmentError("batch_too_large");
  if (resolved.ids.length === 0) throw new SegmentError("nothing_selected");
  if (input.expectedCount !== undefined && input.expectedCount !== resolved.ids.length) {
    throw new SegmentError("count_changed", undefined, { count: resolved.ids.length });
  }

  const db = options?.db ?? getWriteDb();
  return db.transaction(async (tx) => {
    const batchAt = new Date();
    const deleted = (await tx
      .update(customers)
      .set({ deletedAt: batchAt, updatedAt: batchAt })
      .where(and(inArray(customers.id, resolved.ids), isNull(customers.deletedAt)))
      .returning({ id: customers.id })) as Array<{ id: string }>;
    const count = deleted.length;

    const result: BulkDeleteResult = {
      kind: "delete",
      count,
      auditId: "",
      undoUntil: new Date(batchAt.getTime() + UNDO_WINDOW_MS).toISOString(),
    };
    const auditId = await insertAudit(tx, {
      action: "bulk.delete",
      entity: "customer",
      actorStaffId: actor.staffId,
      meta: {
        selection: input.selection.kind,
        count,
        batchAt: batchAt.toISOString(),
        idempotencyKey: input.idempotencyKey ?? null,
        result: { ...result, auditId: undefined },
      },
    });
    result.auditId = auditId;
    return result;
  });
}

/* -------------------------------------------------------------------------- */
/* Undo                                                                        */
/* -------------------------------------------------------------------------- */

export type UndoResult = { kind: "undo"; action: string; count: number; auditId: string };

export async function runUndoBulk(
  input: { auditId: string },
  actor: SegmentActor,
  options?: SegmentWriteOptions,
): Promise<UndoResult> {
  const db = options?.db ?? getWriteDb();
  const run = executor(options);

  return db.transaction(async (tx) => {
    const rows = (await tx.execute(sql`
      SELECT id, action, meta, created_at
      FROM audit_log
      WHERE id = ${input.auditId}::uuid
      LIMIT 1
    `)) as unknown as {
      rows: Array<{ id?: unknown; action?: unknown; meta?: unknown; created_at?: unknown }>;
    };
    const row = rows.rows[0];
    if (!row) throw new SegmentError("not_found");
    const action = String(row.action);
    if (!action.startsWith("bulk.")) throw new SegmentError("not_found");
    if (action === "bulk.undo") throw new SegmentError("already_undone");

    const meta =
      typeof row.meta === "string"
        ? (JSON.parse(row.meta) as Record<string, unknown>)
        : ((row.meta as Record<string, unknown>) ?? {});
    const createdAt = toIso(row.created_at);
    if (!createdAt) throw new SegmentError("undo_expired");
    const age = Date.now() - Date.parse(createdAt);
    if (age > UNDO_WINDOW_MS) throw new SegmentError("undo_expired");

    if (action === "bulk.tag.added" || action === "bulk.tag.removed") {
      assertCapability(actor, "tag");
    } else if (action === "bulk.delete") {
      assertCapability(actor, "delete");
    } else {
      throw new SegmentError("not_found");
    }

    const undone = (await run(sql`
      SELECT 1 FROM audit_log
      WHERE action = 'bulk.undo' AND meta->>'originalAuditId' = ${input.auditId}
      LIMIT 1
    `)) as { rows: unknown[] };
    if (undone.rows.length > 0) throw new SegmentError("already_undone");

    let count = 0;
    if (action === "bulk.tag.added") {
      const tagId = String(meta.tagId ?? "");
      const batchAt = String(meta.batchAt ?? createdAt);
      const removed = (await tx
        .delete(customerTagLinks)
        .where(
          and(eq(customerTagLinks.tagId, tagId), eq(customerTagLinks.createdAt, new Date(batchAt))),
        )
        .returning({ customerId: customerTagLinks.customerId })) as Array<{
        customerId: string;
      }>;
      count = removed.length;
    } else if (action === "bulk.tag.removed") {
      const tagId = String(meta.tagId ?? "");
      const customersList = Array.isArray(meta.customers)
        ? (meta.customers as unknown[]).map((id) => String(id))
        : [];
      if (customersList.length > 0) {
        const reinserted = (await tx
          .insert(customerTagLinks)
          .values(
            customersList.map((customerId) => ({
              customerId,
              tagId,
              createdById: actor.staffId,
            })),
          )
          .onConflictDoNothing()
          .returning({ customerId: customerTagLinks.customerId })) as Array<{
          customerId: string;
        }>;
        count = reinserted.length;
      }
    } else {
      const batchAt = String(meta.batchAt ?? createdAt);
      const restored = (await tx
        .update(customers)
        .set({ deletedAt: null, updatedAt: new Date() })
        .where(eq(customers.deletedAt, new Date(batchAt)))
        .returning({ id: customers.id })) as Array<{ id: string }>;
      count = restored.length;
    }

    const auditId = await insertAudit(tx, {
      action: "bulk.undo",
      entity: "customer",
      entityId: input.auditId,
      actorStaffId: actor.staffId,
      meta: { originalAuditId: input.auditId, originalAction: action, count },
    });
    return { kind: "undo" as const, action, count, auditId };
  });
}

/* -------------------------------------------------------------------------- */
/* Bulk export (same CSV shape as /api/export/contacts, selection-scoped)      */
/* -------------------------------------------------------------------------- */

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export type BulkExportResult = {
  kind: "export";
  count: number;
  filename: string;
  csv: string;
  auditId: string;
};

export type BulkExportInput = { selection: BulkSelection; expectedCount?: number };

/**
 * CSV of the selection with the existing contacts export columns and no
 * secrets. Export is manager+ (D2 §1/D5 §9; `roles.ts` `visitors.export`), the
 * same audience the role can already read; deletion and shared-segment
 * management stay owner-only.
 * TODO(E5/E7): dedupe the column list with `app/api/export/contacts/route.ts`
 * once that route accepts a filter parameter.
 */
export async function runBulkExport(
  input: BulkExportInput,
  actor: SegmentActor,
  options?: SegmentWriteOptions,
): Promise<BulkExportResult> {
  assertCapability(actor, "export");
  const run = executor(options);
  const resolved = await resolveSelection(input.selection, options);
  if (resolved.truncated) throw new SegmentError("batch_too_large");
  if (resolved.ids.length === 0) throw new SegmentError("nothing_selected");
  if (input.expectedCount !== undefined && input.expectedCount !== resolved.ids.length) {
    throw new SegmentError("count_changed", undefined, { count: resolved.ids.length });
  }

  const where = selectionWhere(input.selection, resolved.ids);
  const result = await run(sql`
    SELECT
      ${SEGMENT_ROW_COLUMNS},
      (SELECT v.code FROM vouchers v WHERE v.customer_id = c.id ORDER BY v.issued_at DESC, v.id DESC LIMIT 1) AS voucher_code,
      (SELECT v.title_ar FROM vouchers v WHERE v.customer_id = c.id ORDER BY v.issued_at DESC, v.id DESC LIMIT 1) AS voucher_title
    FROM customers c
    LEFT JOIN LATERAL (
      SELECT v.expires_at, v.used_at
      FROM vouchers v
      WHERE v.customer_id = c.id AND v.kind = 'visitor'
      ORDER BY v.issued_at DESC, v.id DESC
      LIMIT 1
    ) LATEST_VOUCHER ON true
    WHERE ${where}
    ORDER BY c.created_at DESC, c.id DESC
  `);

  const header = [
    "name",
    "phone",
    "locale",
    "whatsapp_opt_in",
    "marketing_whatsapp_opt_in",
    "marketing_push_opt_in",
    "stage",
    "created_at",
    "voucher_code",
    "voucher_title",
    "voucher_expires_at",
    "voucher_used_at",
    "last_outcome",
    "last_contacted_at",
    "tags",
  ];
  const lines = [header.join(",")];
  for (const row of result.rows) {
    const mapped = mapSegmentRow(row);
    lines.push(
      [
        mapped.name,
        mapped.phone,
        mapped.locale,
        mapped.whatsappOptIn,
        mapped.marketingWhatsappOptIn,
        mapped.marketingPushOptIn,
        mapped.stage,
        mapped.createdAt,
        row.voucher_code,
        row.voucher_title,
        mapped.giftExpiresAt,
        mapped.giftUsedAt,
        mapped.lastOutcomeKind,
        mapped.lastContactedAt,
        mapped.tags.join("|"),
      ]
        .map(csvCell)
        .join(","),
    );
  }

  const csv = `\uFEFF${lines.join("\r\n")}\r\n`;
  const db = options?.db ?? getWriteDb();
  const auditId = await db.transaction(async (tx) =>
    insertAudit(tx, {
      action: "bulk.exported",
      entity: "customer",
      actorStaffId: actor.staffId,
      meta: { count: mappedCount(lines) },
    }),
  );

  return {
    kind: "export",
    count: mappedCount(lines),
    filename: `fakarni-visitors-${new Date().toISOString().slice(0, 10)}.csv`,
    csv,
    auditId,
  };
}

function mappedCount(lines: string[]): number {
  return Math.max(0, lines.length - 1);
}

/* -------------------------------------------------------------------------- */
/* Audience snapshot (campaign/bulk message preview — never a send)            */
/* -------------------------------------------------------------------------- */

export const AUDIENCE_CHANNELS = ["push", "whatsapp_manual", "whatsapp_cloud"] as const;
export type AudienceChannel = (typeof AUDIENCE_CHANNELS)[number];

export type AudienceBuckets = {
  noConsent: number;
  optedOut: number;
  noDevice: number;
  alreadyReceived: number;
  frequencyCapped: number;
};

export type AudienceSnapshot = {
  version: 1;
  kind: "filter" | "ids";
  channel: AudienceChannel;
  campaignId: string | null;
  selected: number;
  excluded: number;
  sendable: number;
  batchCap: number;
  buckets: AudienceBuckets;
  generatedAt: string;
};

export type AudienceInput = {
  selection: BulkSelection;
  channel: AudienceChannel;
  campaignId?: string | null;
  now?: Date;
};

function channelEligible(channel: AudienceChannel): SQL {
  if (channel === "push") {
    return sql`c.marketing_push_opt_in = true AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.customer_id = c.id)`;
  }
  return sql`c.marketing_whatsapp_opt_in = true AND c.whatsapp_opt_out_at IS NULL AND c.phone IS NOT NULL`;
}

function alreadyReceived(campaignId: string): SQL {
  return sql`EXISTS (SELECT 1 FROM message_deliveries d WHERE d.customer_id = c.id AND d.campaign_id::text = ${campaignId} AND d.status IN ('sent','delivered','read'))`;
}

function frequencyCapped(at: Date): SQL {
  return sql`EXISTS (SELECT 1 FROM message_deliveries d WHERE d.customer_id = c.id AND d.status IN ('sent','delivered','read') AND d.created_at >= (${now(
    at,
  )} - (${FREQUENCY_CAP_DAYS}::int * interval '1 day')))`;
}

/** Computes selected / excluded / sendable without sending anything. */
export async function computeAudience(
  input: AudienceInput,
  options?: SegmentReadOptions,
): Promise<AudienceSnapshot> {
  const run = executor(options);
  const at = input.now ?? new Date();
  const campaignId = input.campaignId ?? null;
  const base =
    input.selection.kind === "filter"
      ? buildCustomerQuery(input.selection.filter, { ...options, now: at })
      : sql`c.deleted_at IS NULL AND c.is_test = false AND c.id = ANY(ARRAY[${sql.join(
          input.selection.ids.map((id) => sql`${id}::uuid`),
          sql`, `,
        )}])`;

  const eligible = channelEligible(input.channel);
  const capped = frequencyCapped(at);
  const received = campaignId ? alreadyReceived(campaignId) : null;

  const sendableWhere = received
    ? sql`${base} AND ${eligible} AND NOT ${capped} AND NOT ${received}`
    : sql`${base} AND ${eligible} AND NOT ${capped}`;

  const buckets: Array<{ key: keyof AudienceBuckets; where: SQL }> = [
    {
      key: "noConsent",
      where:
        input.channel === "push"
          ? sql`${base} AND NOT (c.marketing_push_opt_in = true)`
          : sql`${base} AND NOT (c.marketing_whatsapp_opt_in = true AND c.whatsapp_opt_out_at IS NULL)`,
    },
    {
      key: "optedOut",
      where: sql`${base} AND c.whatsapp_opt_out_at IS NOT NULL`,
    },
    {
      key: "noDevice",
      where:
        input.channel === "push"
          ? sql`${base} AND NOT EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.customer_id = c.id)`
          : sql`false`,
    },
    {
      key: "alreadyReceived",
      where: received ? sql`${base} AND ${received}` : sql`false`,
    },
    { key: "frequencyCapped", where: sql`${base} AND ${capped}` },
  ];

  const parts = [
    sql`SELECT 'selected'::text AS key, count(*)::int AS total FROM customers c WHERE ${base}`,
    sql`SELECT 'sendable'::text AS key, count(*)::int AS total FROM customers c WHERE ${sendableWhere}`,
    ...buckets.map(
      (bucket) =>
        sql`SELECT ${bucket.key}::text AS key, count(*)::int AS total FROM customers c WHERE ${bucket.where}`,
    ),
  ];
  const result = await run(
    sql`SELECT key, total FROM (${sql.join(parts, sql` UNION ALL `)}) AS counted`,
  );
  const counts: Record<string, number> = {};
  for (const row of result.rows) counts[String(row.key)] = toInt(row.total);

  const selected = counts.selected ?? 0;
  const sendable = Math.min(selected, counts.sendable ?? 0);
  return {
    version: 1,
    kind: input.selection.kind,
    channel: input.channel,
    campaignId,
    selected,
    excluded: Math.max(0, selected - sendable),
    sendable,
    batchCap: input.channel === "whatsapp_manual" ? 20 : MAX_BULK_BATCH,
    buckets: {
      noConsent: counts.noConsent ?? 0,
      optedOut: counts.optedOut ?? 0,
      noDevice: counts.noDevice ?? 0,
      alreadyReceived: counts.alreadyReceived ?? 0,
      frequencyCapped: counts.frequencyCapped ?? 0,
    },
    generatedAt: at.toISOString(),
  };
}

export type AudienceSelectionResult = {
  kind: "audience";
  snapshot: AudienceSnapshot;
  auditId: string;
};

export type AudienceSelectionInput = AudienceInput & { idempotencyKey?: string };

/**
 * Prepares a campaign audience: returns the frozen snapshot (AST or ids +
 * counts + exclusions) and an audit row. It never sends and never writes a
 * campaign — E4/D3 own the composer and the send plan.
 */
export async function runAudienceSelection(
  input: AudienceSelectionInput,
  actor: SegmentActor,
  options?: SegmentWriteOptions,
): Promise<AudienceSelectionResult> {
  assertCapability(actor, "message");
  const snapshot = await computeAudience(input, options);
  if (snapshot.sendable === 0) {
    throw new SegmentError("no_sendable", undefined, { snapshot });
  }

  const db = options?.db ?? getWriteDb();
  const auditId = await db.transaction(async (tx) =>
    insertAudit(tx, {
      action: "bulk.audience.prepared",
      entity: "campaign",
      actorStaffId: actor.staffId,
      meta: {
        channel: snapshot.channel,
        kind: snapshot.kind,
        selected: snapshot.selected,
        sendable: snapshot.sendable,
        excluded: snapshot.excluded,
        filter:
          input.selection.kind === "filter"
            ? sanitizeFilterForAudit(input.selection.filter)
            : undefined,
        ids: input.selection.kind === "ids" ? input.selection.ids.length : undefined,
        idempotencyKey: input.idempotencyKey ?? null,
      },
    }),
  );
  return { kind: "audience", snapshot, auditId };
}

/** Audit-safe filter copy: search terms are user text and never logged. */
export function sanitizeFilterForAudit(filter: FilterGroup): FilterGroup {
  const scrubRule = (rule: FilterRule): FilterRule =>
    rule.field === "search" ? { ...rule, value: "***" } : rule;
  return {
    match: filter.match,
    rules: filter.rules.map(scrubRule),
    groups: filter.groups?.map(sanitizeFilterForAudit),
  };
}

/* -------------------------------------------------------------------------- */
/* End of module                                                               */
/* -------------------------------------------------------------------------- */

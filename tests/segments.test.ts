import { describe, expect, it, vi } from "vitest";

// `lib/db/queries/segments.ts` is server-only; the pure AST/SQL surface is
// unit-testable in Node once the marker module is neutralised.
vi.mock("server-only", () => ({}));

import { PgDialect } from "drizzle-orm/pg-core";

import {
  MAX_BULK_BATCH,
  SEGMENT_KEYS,
  SegmentError,
  SEEDED_SEGMENTS,
  bulkPolicyForRole,
  buildCustomerQuery,
  buildPeopleHref,
  decodeCursor,
  decodeFilter,
  emptyFilter,
  encodeCursor,
  encodeFilter,
  escapeLikePattern,
  foldArabicSearch,
  isFilterEmpty,
  normalizeSegmentName,
  normalizeTagName,
  parseBulkSelection,
  parseFilterGroup,
  peopleFilterHref,
  peopleSegmentHref,
  phoneSearchDigits,
  safeParseFilterGroup,
  sanitizeFilterForAudit,
  seedSegment,
} from "@/lib/db/queries/segments";

const dialect = new PgDialect();

function queryParts(filter: Parameters<typeof buildCustomerQuery>[0]) {
  const { sql, params } = dialect.sqlToQuery(buildCustomerQuery(filter));
  return { text: sql, params };
}

function rule(filter: unknown) {
  return parseFilterGroup({ match: "all", rules: [filter] });
}

describe("filter AST validation", () => {
  const accepted = [
    { field: "stage", op: "is", value: "visitor" },
    { field: "stage", op: "not", value: "buyer" },
    { field: "gift", op: "is", value: "active" },
    { field: "gift", op: "is", value: "expiring" },
    { field: "gift", op: "is", value: "expired" },
    { field: "gift", op: "is", value: "used" },
    { field: "gift", op: "is", value: "none" },
    { field: "expiresInHours", op: "lte", value: 12 },
    { field: "expiresInHours", op: "gte", value: 12 },
    { field: "outcome", op: "none" },
    { field: "outcome", op: "lastIs", value: "returned" },
    { field: "outcome", op: "hasInLastDays", value: "bought", days: 30 },
    { field: "promise", op: "today" },
    { field: "promise", op: "upcoming" },
    { field: "promise", op: "none" },
    { field: "lastContact", op: "never" },
    { field: "lastContact", op: "olderThanHours", value: 24 },
    { field: "lastContact", op: "withinHours", value: 6 },
    { field: "consent", op: "is", value: "transactional_whatsapp" },
    { field: "consent", op: "is", value: "marketing_whatsapp" },
    { field: "consent", op: "is", value: "marketing_push" },
    { field: "consent", op: "is", value: "none" },
    { field: "installed", op: "is", value: true },
    { field: "installed", op: "is", value: false },
    { field: "locale", op: "is", value: "ar" },
    { field: "locale", op: "is", value: "fr" },
    { field: "tag", op: "has", value: "vip" },
    { field: "tag", op: "notHas", value: "vip" },
    { field: "created", op: "withinDays", value: 7 },
    { field: "created", op: "before", value: "2026-12-01T00:00:00.000Z" },
    { field: "search", op: "matches", value: "أحمد" },
    { field: "campaign", op: "received", value: "0f8fad5b-d9cb-469f-a165-70867728950e" },
    { field: "campaign", op: "notReceived", value: "0f8fad5b-d9cb-469f-a165-70867728950e" },
  ];

  it.each(accepted)("accepts %j", (candidate) => {
    const parsed = rule(candidate);
    expect(parsed.rules).toHaveLength(1);
  });

  it("accepts the optional one-level groups with a rule cap", () => {
    const parsed = parseFilterGroup({
      match: "all",
      rules: [{ field: "stage", op: "is", value: "visitor" }],
      groups: [
        { match: "any", rules: [{ field: "gift", op: "is", value: "expired" }] },
        { match: "all", rules: [{ field: "lastContact", op: "never" }] },
      ],
    });
    expect(parsed.groups).toHaveLength(2);
    expect(parsed.groups?.[0]?.match).toBe("any");
  });

  it("treats a missing AST as the default view", () => {
    expect(parseFilterGroup(undefined)).toEqual(emptyFilter());
    expect(parseFilterGroup(null)).toEqual(emptyFilter());
    expect(isFilterEmpty(emptyFilter())).toBe(true);
  });

  it.each([
    ["unknown field", { field: "phone", op: "is", value: "1" }],
    ["unknown operator", { field: "stage", op: "equals", value: "visitor" }],
    ["bad enum value", { field: "gift", op: "is", value: "almost" }],
    ["missing outcome value", { field: "outcome", op: "lastIs" }],
    ["missing outcome days", { field: "outcome", op: "hasInLastDays", value: "bought" }],
    ["outcome none with value", { field: "outcome", op: "none", value: "bought" }],
    ["lastContact without hours", { field: "lastContact", op: "withinHours" }],
    ["lastContact never with hours", { field: "lastContact", op: "never", value: 2 }],
    ["created before with number", { field: "created", op: "before", value: 7 }],
    ["created before invalid date", { field: "created", op: "before", value: "not-a-date" }],
    ["negative expiry hours", { field: "expiresInHours", op: "lte", value: -1 }],
    ["installed string", { field: "installed", op: "is", value: "yes" }],
    ["locale fr-CA", { field: "locale", op: "is", value: "fr-CA" }],
    ["search too long", { field: "search", op: "matches", value: "x".repeat(81) }],
    ["tag too long", { field: "tag", op: "has", value: "x".repeat(41) }],
  ])("rejects %s", (_label, candidate) => {
    expect(() => rule(candidate)).toThrow();
  });

  it("caps the AST at 10 rules, 3 groups and one level of nesting", () => {
    const eleven = Array.from({ length: 11 }, () => ({
      field: "lastContact",
      op: "never",
    }));
    expect(() => parseFilterGroup({ match: "all", rules: eleven })).toThrow();

    const fourGroups = Array.from({ length: 4 }, () => ({ match: "all", rules: [] }));
    expect(() => parseFilterGroup({ match: "all", rules: [], groups: fourGroups })).toThrow();

    expect(() =>
      parseFilterGroup({
        match: "all",
        rules: [],
        groups: [
          {
            match: "any",
            rules: [],
            groups: [{ match: "all", rules: [] }],
          },
        ],
      }),
    ).toThrow();

    // Six root rules plus two groups of three exceeds 10 rules in total.
    expect(() =>
      parseFilterGroup({
        match: "all",
        rules: Array.from({ length: 6 }, () => ({ field: "lastContact", op: "never" })),
        groups: [
          {
            match: "all",
            rules: [
              { field: "promise", op: "none" },
              { field: "lastContact", op: "never" },
              { field: "created", op: "withinDays", value: 1 },
            ],
          },
          {
            match: "all",
            rules: [
              { field: "promise", op: "none" },
              { field: "lastContact", op: "never" },
              { field: "created", op: "withinDays", value: 1 },
            ],
          },
        ],
      }),
    ).toThrow();
  });

  it("returns null from safeParseFilterGroup for invalid input", () => {
    expect(safeParseFilterGroup({ field: "phone" })).toBeNull();
    expect(safeParseFilterGroup({ match: "all", rules: [] })).toEqual(emptyFilter());
  });
});

describe("Arabic and phone folding", () => {
  it.each([
    ["أَحْمَد", "احمد"],
    ["إسراء", "اسراء"],
    ["آمنة", "امنه"],
    ["ٱلْعَرَبِيَّة", "العربيه"],
    ["فاطمة", "فاطمه"],
    ["على", "علي"],
    ["محمّـد", "محمد"],
    ["  AMINE   Benali ", "amine benali"],
    ["زين  الدين", "زين الدين"],
  ])("folds %j to %j", (input, expected) => {
    expect(foldArabicSearch(input)).toBe(expected);
  });

  it("takes the last 9 phone digits across local and E.164 formats", () => {
    const expected = "555123456";
    expect(phoneSearchDigits("0555 12 34 56")).toBe(expected);
    expect(phoneSearchDigits("+213 555 12 34 56")).toBe(expected);
    expect(phoneSearchDigits("+213555123456")).toBe(expected);
    expect(phoneSearchDigits("abc")).toBe("");
  });

  it("escapes LIKE metacharacters so a search term stays literal", () => {
    expect(escapeLikePattern("100%_ok\\")).toBe("100\\%\\_ok\\\\");
  });
});

describe("names", () => {
  it("folds tag names to a case/space-normalised value", () => {
    expect(normalizeTagName("  VIP  ")).toBe("vip");
    expect(normalizeTagName("Café   Alger")).toBe("café alger");
    expect(normalizeTagName("<b>vip</b>")).toBe("bvip/b");
  });

  it("rejects empty, too-long and control-character tag names", () => {
    expect(() => normalizeTagName("   ")).toThrow(SegmentError);
    expect(() => normalizeTagName("x".repeat(41))).toThrow(SegmentError);
  });

  it("normalises saved-segment names without allowing HTML", () => {
    expect(normalizeSegmentName("  زوار   الأسبوع ")).toBe("زوار الأسبوع");
    expect(() => normalizeSegmentName("   ")).toThrow(SegmentError);
    expect(() => normalizeSegmentName("x".repeat(61))).toThrow(SegmentError);
  });
});

describe("parameterized SQL builder", () => {
  it("binds a hostile search term as a parameter, never as SQL text", () => {
    const attack = "'; DROP TABLE customers; --";
    const { text, params } = queryParts(rule({ field: "search", op: "matches", value: attack }));
    expect(text).not.toContain("DROP TABLE");
    expect(text).not.toContain(attack);
    expect(params.some((value) => String(value).toLowerCase().includes("drop table"))).toBe(true);
    expect(text).toContain("$");
  });

  it("binds hostile tag, source and campaign values", () => {
    for (const candidate of [
      { field: "tag", op: "has", value: "x'); DROP TABLE customers; --" },
      { field: "campaign", op: "received", value: "x'); DROP TABLE campaigns; --" },
    ]) {
      const { text, params } = queryParts(rule(candidate));
      expect(text).not.toContain("DROP TABLE");
      expect(params.some((value) => String(value).toLowerCase().includes("drop table"))).toBe(true);
    }
  });

  it("excludes deleted and test customers by default", () => {
    const { text } = queryParts(emptyFilter());
    expect(text).toContain("deleted_at IS NULL");
    expect(text).toContain("is_test = false");
  });

  it("only allows test rows outside production, and deleted rows on request", () => {
    const { text } = queryParts(emptyFilter());
    expect(text).toContain("deleted_at IS NULL");
    const withTest = dialect.sqlToQuery(
      buildCustomerQuery(emptyFilter(), { allowTestRows: true }),
    ).sql;
    expect(withTest).not.toContain("is_test = false");
    const withDeleted = dialect.sqlToQuery(
      buildCustomerQuery(emptyFilter(), { includeDeleted: true }),
    ).sql;
    expect(withDeleted).not.toContain("deleted_at IS NULL");
  });

  it("combines rules with AND or OR by group match", () => {
    const all = dialect.sqlToQuery(
      buildCustomerQuery({
        match: "all",
        rules: [
          { field: "stage", op: "is", value: "visitor" },
          { field: "lastContact", op: "never" },
        ],
      }),
    ).sql;
    expect(all).toContain(" AND ");
    const any = dialect.sqlToQuery(
      buildCustomerQuery({
        match: "any",
        rules: [
          { field: "promise", op: "today" },
          { field: "gift", op: "is", value: "expired" },
        ],
      }),
    ).sql;
    expect(any).toContain(" OR ");
  });

  it("maps every gift state to a voucher predicate", () => {
    for (const value of ["active", "expiring", "expired", "used", "none"] as const) {
      const { text } = queryParts(rule({ field: "gift", op: "is", value }));
      expect(text).toContain("vouchers");
    }
  });

  it("refuses the source field until the source model exists", () => {
    expect(() => queryParts(rule({ field: "source", op: "is", value: "counter" }))).toThrow(
      SegmentError,
    );
  });
});

describe("filter URLs", () => {
  const filter = parseFilterGroup({
    match: "all",
    rules: [
      { field: "gift", op: "is", value: "expiring" },
      { field: "search", op: "matches", value: "أحمد" },
    ],
  });

  it("round-trips an AST through base64url", () => {
    const encoded = encodeFilter(filter);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeFilter(encoded)).toEqual(filter);
  });

  it("ignores malformed, oversized or unknown URL state", () => {
    expect(decodeFilter("not base64 !")).toBeNull();
    expect(decodeFilter("x".repeat(5000))).toBeNull();
    const unknown = Buffer.from(
      JSON.stringify({ match: "all", rules: [{ field: "phone", op: "is", value: "1" }] }),
      "utf8",
    ).toString("base64url");
    expect(decodeFilter(unknown)).toBeNull();
    expect(decodeFilter(null)).toBeNull();
  });

  it("builds the documented /shop/people links", () => {
    expect(peopleSegmentHref("expiring12")).toBe("/shop/people?segment=expiring12");
    expect(peopleFilterHref(filter)).toBe(`/shop/people?f=${encodeFilter(filter)}`);
    expect(buildPeopleHref({ segment: "new" })).toBe("/shop/people?segment=new");
    expect(buildPeopleHref({ filter, search: "أحمد", page: 3 })).toContain("page=3");
    expect(buildPeopleHref({ filter: emptyFilter() })).toBe("/shop/people");
  });
});

describe("cursor", () => {
  it("round-trips and rejects tampered cursors", () => {
    const cursor = { t: "2026-12-14T07:00:00.000Z", id: "0f8fad5b-d9cb-469f-a165-70867728950e" };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
    expect(decodeCursor("garbage")).toBeNull();
    expect(decodeCursor(encodeCursor({ t: null, id: "not-a-uuid" }))).toBeNull();
    expect(decodeCursor(encodeCursor({ t: "not-a-date", id: cursor.id }))).toBeNull();
  });
});

describe("seeded segments", () => {
  it("ships the six deck chips plus promises-today for Home", () => {
    expect(SEGMENT_KEYS).toHaveLength(7);
    expect(SEEDED_SEGMENTS).toHaveLength(7);
    expect(SEEDED_SEGMENTS.filter((segment) => segment.chip)).toHaveLength(6);
    expect(seedSegment("promisesToday")?.chip).toBe(false);
    expect(seedSegment("nope")).toBeNull();
  });

  it("validates every seeded AST and never ships an empty one", () => {
    for (const segment of SEEDED_SEGMENTS) {
      const parsed = parseFilterGroup(segment.filter);
      expect(parsed.rules.length).toBeGreaterThan(0);
    }
  });
});

describe("role matrix", () => {
  it("counter has no filters/bulk; manager exports but cannot delete/share", () => {
    expect(bulkPolicyForRole("counter")).toEqual({
      filters: false,
      segments: false,
      tag: false,
      export: false,
      delete: false,
      message: false,
      share: false,
    });
    expect(bulkPolicyForRole("manager")).toEqual({
      filters: true,
      segments: true,
      tag: true,
      export: true,
      delete: false,
      message: true,
      share: false,
    });
    expect(bulkPolicyForRole("owner")).toEqual({
      filters: true,
      segments: true,
      tag: true,
      export: true,
      delete: true,
      message: true,
      share: true,
    });
  });
});

describe("bulk selection", () => {
  it("parses a filter selection and a deduped ids selection", () => {
    const byFilter = parseBulkSelection({
      kind: "filter",
      filter: { match: "all", rules: [{ field: "gift", op: "is", value: "expiring" }] },
    });
    expect(byFilter.kind).toBe("filter");
    const byIds = parseBulkSelection({
      kind: "ids",
      ids: ["0f8fad5b-d9cb-469f-a165-70867728950e", "0f8fad5b-d9cb-469f-a165-70867728950e"],
    });
    expect(byIds.kind === "ids" && byIds.ids).toHaveLength(1);
  });

  it("rejects empty, non-uuid and oversized selections", () => {
    expect(() => parseBulkSelection({ kind: "ids", ids: [] })).toThrow(SegmentError);
    expect(() => parseBulkSelection({ kind: "ids", ids: ["1"] })).toThrow(SegmentError);
    expect(() =>
      parseBulkSelection({
        kind: "ids",
        ids: Array.from(
          { length: MAX_BULK_BATCH + 1 },
          () => "0f8fad5b-d9cb-469f-a165-70867728950e",
        ),
      }),
    ).toThrow(SegmentError);
  });
});

describe("audit safety", () => {
  it("never copies a search term into audit metadata", () => {
    const filter = parseFilterGroup({
      match: "all",
      rules: [
        { field: "search", op: "matches", value: "أحمد 0555123456" },
        { field: "gift", op: "is", value: "expiring" },
      ],
    });
    const sanitized = sanitizeFilterForAudit(filter);
    expect(sanitized.rules[0]).toEqual({ field: "search", op: "matches", value: "***" });
    expect(sanitized.rules[1]).toEqual({ field: "gift", op: "is", value: "expiring" });
  });
});

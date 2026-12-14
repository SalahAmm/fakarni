import { existsSync, readFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { assertIntegrationDatabaseAvailable } from "./support/integration-db";

// The data layer is server-only; the integration suite runs it against the
// isolated test database (Neon) with a tiny executor seam.
vi.mock("server-only", () => ({}));

import { Pool } from "@neondatabase/serverless";
import { sql as dsql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import { PgDialect } from "drizzle-orm/pg-core";
import { Client } from "pg";

import * as schema from "@/lib/db/schema";
import {
  SEEDED_SEGMENTS,
  SegmentError,
  buildCustomerQuery,
  computeAudience,
  countSegment,
  countSegmentFilters,
  deleteSavedSegment,
  listSavedSegments,
  parseFilterGroup,
  renameSavedSegment,
  runAudienceSelection,
  runBulkDelete,
  runBulkExport,
  runBulkTag,
  runUndoBulk,
  saveSavedSegment,
  searchSegment,
  type SegmentActor,
  type SegmentExecutor,
} from "@/lib/db/queries/segments";

/**
 * Integration suite for E5 (People filters/segments/bulk).
 *
 * - Uses only the isolated test database: a URL is accepted only when its name
 *   contains `test`/`e2e`/`ci`, resolved from `TEST_DATABASE_URL`/
 *   `E2E_DATABASE_URL` or `.env.test` (never from a deployment `.env`).
 * - Skips cleanly when no test database or the v2.1 migration is absent, so
 *   `pnpm test` stays green on a machine without the harness.
 * - Every fixture row is marked (`phone LIKE '+213777%'`, names `E5 …`, tag
 *   names `e5test-*`, segment names `E5TEST …`) and removed in `afterAll`.
 * - Expected counts are literals derived from the fixture plan, not from the
 *   code under test; the audience/count agreement is also checked against an
 *   independent SQL count.
 */

const PHONE_PREFIX = "+213777";
const SEGMENT_PREFIX = "E5TEST ";
const TAG_PREFIX = "e5test-";

const OWNER: SegmentActor = { role: "owner", staffId: null };
const MANAGER: SegmentActor = { role: "manager", staffId: null };
const COUNTER: SegmentActor = { role: "counter", staffId: null };

function resolveTestDatabaseUrl(): string | null {
  const candidates: Array<string | undefined> = [
    process.env.E2E_DATABASE_URL,
    process.env.TEST_DATABASE_URL,
  ];
  if (existsSync(".env.test")) {
    for (const line of readFileSync(".env.test", "utf8").split(/\r?\n/)) {
      const match = /^(?:E2E_DATABASE_URL|TEST_DATABASE_URL)=(.+)$/.exec(line.trim());
      if (match?.[1]) candidates.push(match[1]);
    }
  }
  const url = candidates.find((candidate) => candidate && candidate.length > 0);
  if (!url) return null;
  return /test|e2e|ci/i.test(url) ? url : null;
}

const databaseUrl = resolveTestDatabaseUrl();
let available = false;
if (databaseUrl) {
  const probe = new Client({ connectionString: databaseUrl, statement_timeout: 10_000 });
  try {
    await probe.connect();
    const result = await probe.query<{ schema: boolean }>(
      `SELECT to_regclass('public.saved_segments') IS NOT NULL
          AND to_regclass('public.customer_tags') IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'customers'
              AND column_name = 'marketing_whatsapp_opt_in'
          ) AS schema`,
    );
    available = result.rows[0]?.schema === true;
  } catch {
    available = false;
  } finally {
    await probe.end().catch(() => undefined);
  }
}

assertIntegrationDatabaseAvailable("People segments on the isolated test database", available);
const suite = available ? describe : describe.skip;

function phoneFor(index: number): string {
  return `${PHONE_PREFIX}${String(index).padStart(9, "0")}`;
}

const fixture = {
  total: 10_000,
  expiring: 5,
  bought: 4,
  returned: 3,
  notContacted24: 9_997,
  recentContacts: 3,
  oldContacts: 3,
  transactional: 1,
  marketingWhatsapp: 4,
  newLast7Days: 9_960,
  vipTag: 5,
  campaignReceived: 1,
  installed: 1,
  french: 1,
  deleted: 3,
  testRows: 2,
};

suite("People segments on the isolated test database", () => {
  let client: Client;
  let writePool: Pool;
  let writeDb: ReturnType<typeof drizzle<typeof schema>>;
  const dialect = new PgDialect();
  let exec: SegmentExecutor;

  const at = new Date();
  const ALL_TAG = `${TAG_PREFIX}all`;
  const baseline = { default: 0, allowTest: 0, includeDeleted: 0 };

  /** Every field assertion is scoped to the fixture rows via the E5 marker tag. */
  function scoped(rule: unknown) {
    return parseFilterGroup({
      match: "all",
      rules: [rule, { field: "tag", op: "has", value: ALL_TAG }],
    });
  }

  async function scopedCount(rule: unknown): Promise<number> {
    return countSegment(scoped(rule), { exec, now: at });
  }

  async function scalar(text: string): Promise<number> {
    const result = await client.query<{ n: number }>(text);
    return Number(result.rows[0]?.n ?? 0);
  }

  beforeAll(async () => {
    if (!databaseUrl) throw new Error("test database unavailable");
    client = new Client({ connectionString: databaseUrl, statement_timeout: 20_000 });
    await client.connect();
    exec = async (query) => {
      const { sql: text, params } = dialect.sqlToQuery(query);
      const result = await client.query(text, params);
      return { rows: result.rows as Array<Record<string, unknown>> };
    };

    writePool = new Pool({ connectionString: databaseUrl, max: 2 });
    writeDb = drizzle({ client: writePool, schema });

    // Idempotent start: drop a previous incomplete run's fixtures.
    await cleanup();

    // The demo seed (16 rows) also lives in the test database; assert deltas
    // against the pre-fixture baseline so the literals describe our fixture.
    baseline.default = await scalar(
      "SELECT count(*)::int AS n FROM customers WHERE deleted_at IS NULL AND is_test = false",
    );
    baseline.allowTest = await scalar(
      "SELECT count(*)::int AS n FROM customers WHERE deleted_at IS NULL",
    );
    baseline.includeDeleted = await scalar(
      "SELECT count(*)::int AS n FROM customers WHERE is_test = false",
    );

    // 10k active customers (~the p95 fixture size from 07-filters-segments.md).
    await client.query(`
      INSERT INTO customers
        (public_token, phone, name, locale, referral_code, stage, created_at,
         whatsapp_opt_in, marketing_whatsapp_opt_in, marketing_push_opt_in,
         installed_at, is_test)
      SELECT 'e5t' || g,
             '${PHONE_PREFIX}' || lpad(g::text, 9, '0'),
             'E5 زائر ' || g,
             'ar',
             'E5R' || g,
             'visitor',
             CASE WHEN g <= 40 THEN now() - interval '30 days' ELSE now() - interval '1 day' END,
             false, false, false,
             CASE WHEN g = 34 THEN now() ELSE NULL END,
             false
      FROM generate_series(1, 10000) g
    `);

    // Deterministic fixture groups (suffix = the 9-digit phone tail).
    await client.query(`
      UPDATE customers SET name = 'E5 أَحْمَدُ' WHERE phone = '${phoneFor(16)}';
      UPDATE customers SET name = 'E5 فاطمة'   WHERE phone = '${phoneFor(17)}';
      UPDATE customers SET name = 'E5 على'     WHERE phone = '${phoneFor(18)}';
      UPDATE customers SET locale = 'fr'       WHERE phone = '${phoneFor(35)}';
      UPDATE customers SET whatsapp_opt_in = true WHERE phone = '${phoneFor(31)}';
      UPDATE customers SET whatsapp_opt_in = true, whatsapp_opt_out_at = now()
       WHERE phone = '${phoneFor(32)}';
      UPDATE customers SET marketing_whatsapp_opt_in = true
       WHERE phone IN ('${phoneFor(6)}','${phoneFor(19)}','${phoneFor(20)}');
      UPDATE customers SET marketing_whatsapp_opt_in = true, marketing_push_opt_in = true
       WHERE phone = '${phoneFor(33)}';
      UPDATE customers SET stage = 'buyer'
       WHERE phone IN ('${phoneFor(6)}','${phoneFor(7)}','${phoneFor(8)}','${phoneFor(9)}');
    `);

    // Deleted + test rows: excluded from every default count.
    await client.query(`
      INSERT INTO customers (public_token, phone, name, locale, referral_code, stage, deleted_at)
      SELECT 'e5del' || g, '${PHONE_PREFIX}' || lpad(g::text, 9, '0'), 'E5 محيّد', 'ar',
             'E5RD' || g, 'visitor', now()
      FROM generate_series(10001, 10003) g;
      INSERT INTO customers (public_token, phone, name, locale, referral_code, stage, is_test)
      SELECT 'e5test' || g, '${PHONE_PREFIX}' || lpad(g::text, 9, '0'), 'E5 تجربة', 'ar',
             'E5RT' || g, 'visitor', true
      FROM generate_series(10004, 10005) g;
    `);

    // Visitor vouchers: 1–5 expiring in 6 h; 6–9 used; 22/23 promise windows.
    await client.query(`
      INSERT INTO vouchers
        (code, customer_id, kind, title_ar, title_fr, description_ar, description_fr,
         issued_at, expires_at, used_at)
      SELECT 'E5V' || right(c.phone, 9), c.id, 'visitor', 'هدية E5', 'Cadeau E5',
             'وصف', 'Description',
             now() - interval '2 hours',
             CASE WHEN right(c.phone, 9)::int BETWEEN 6 AND 9
                  THEN now() + interval '10 hours'
                  WHEN right(c.phone, 9)::int IN (22, 23)
                  THEN now() + interval '40 hours'
                  ELSE now() + interval '6 hours' END,
             CASE WHEN right(c.phone, 9)::int BETWEEN 6 AND 9
                  THEN now() - interval '1 hour' ELSE NULL END
      FROM customers c
      WHERE c.phone LIKE '${PHONE_PREFIX}%'
        AND right(c.phone, 9)::int BETWEEN 1 AND 9
         OR c.phone IN ('${phoneFor(22)}','${phoneFor(23)}')
    `);

    // g22: promise today (17:00 Algiers), g23: promise tomorrow.
    await client.query(`
      INSERT INTO promises (customer_id, voucher_id, slot_at, hold_until, status)
      SELECT c.id, v.id,
             CASE WHEN right(c.phone, 9)::int = 22
                  THEN (date_trunc('day', now() AT TIME ZONE 'Africa/Algiers') + interval '17 hours')
                        AT TIME ZONE 'Africa/Algiers'
                  ELSE (date_trunc('day', now() AT TIME ZONE 'Africa/Algiers') + interval '1 day 17 hours')
                        AT TIME ZONE 'Africa/Algiers' END,
             now() + interval '45 hours',
             'scheduled'
      FROM customers c
      JOIN vouchers v ON v.customer_id = c.id
      WHERE c.phone IN ('${phoneFor(22)}','${phoneFor(23)}')
    `);

    // Outcomes: bought (6–9), returned (10–12), old contact (25–27), recent (28–30).
    await client.query(`
      INSERT INTO outcomes (customer_id, kind, created_at)
      SELECT c.id, 'bought', now() - interval '30 minutes'
      FROM customers c WHERE right(c.phone, 9)::int BETWEEN 6 AND 9;
      INSERT INTO outcomes (customer_id, kind, created_at)
      SELECT c.id, 'returned', now() - interval '1 hour'
      FROM customers c WHERE right(c.phone, 9)::int BETWEEN 10 AND 12;
      INSERT INTO outcomes (customer_id, kind, created_at)
      SELECT c.id, 'contacted', now() - interval '30 hours'
      FROM customers c WHERE right(c.phone, 9)::int BETWEEN 25 AND 27;
      INSERT INTO outcomes (customer_id, kind, created_at)
      SELECT c.id, 'contacted', now() - interval '2 hours'
      FROM customers c WHERE right(c.phone, 9)::int BETWEEN 28 AND 30;

      INSERT INTO customer_tags (name) VALUES ('${TAG_PREFIX}vip');
      INSERT INTO customer_tags (name) VALUES ('${TAG_PREFIX}all');
      INSERT INTO customer_tag_links (customer_id, tag_id)
      SELECT c.id, t.id FROM customers c, customer_tags t
      WHERE t.name = '${TAG_PREFIX}all'
        AND c.phone LIKE '${PHONE_PREFIX}%'
        AND c.deleted_at IS NULL AND c.is_test = false;
      INSERT INTO customer_tag_links (customer_id, tag_id)
      SELECT c.id, t.id FROM customers c, customer_tags t
      WHERE t.name = '${TAG_PREFIX}vip' AND right(c.phone, 9)::int BETWEEN 1 AND 5;

      INSERT INTO push_subscriptions (customer_id, endpoint, p256dh, auth)
      SELECT id, 'https://e5.test/push/6', 'e5-p256dh', 'e5-auth'
      FROM customers WHERE phone = '${phoneFor(6)}';
    `);

    // One completed delivery for g6→ frequency cap + campaign received.
    const campaign = await client.query<{ id: string }>(
      `INSERT INTO campaigns (title_ar, title_fr, body_ar, body_fr, status, channel, type)
       VALUES ('E5TEST حملة', 'E5TEST campagne', 'نص', 'Texte', 'completed', 'whatsapp_manual', 'campaign')
       RETURNING id`,
    );
    const campaignId = campaign.rows[0]?.id;
    if (!campaignId) throw new Error("campaign fixture missing");
    await client.query(
      `INSERT INTO message_deliveries
         (campaign_id, customer_id, channel, status, idempotency_key, created_at)
       SELECT $1::uuid, id, 'whatsapp_manual', 'delivered', 'e5test:delivery:6',
              now() - interval '1 day'
       FROM customers WHERE phone = '${phoneFor(6)}'`,
      [campaignId],
    );
  }, 180_000);

  afterAll(async () => {
    try {
      await cleanup();
    } finally {
      await writePool?.end().catch(() => undefined);
      await client?.end().catch(() => undefined);
    }
  }, 120_000);

  async function cleanup(): Promise<void> {
    await client.query(`DELETE FROM saved_segments WHERE name LIKE '${SEGMENT_PREFIX}%'`);
    await client.query(`DELETE FROM customer_tags WHERE name LIKE '${TAG_PREFIX}%'`);
    await client.query("DELETE FROM audit_log WHERE meta->>'idempotencyKey' LIKE 'e5test-%'");
    await client.query(`DELETE FROM campaigns WHERE title_ar LIKE 'E5TEST%'`);
    await client.query(`DELETE FROM customers WHERE phone LIKE '${PHONE_PREFIX}%'`);
  }

  async function codeCount(filter: unknown): Promise<number> {
    return countSegment(parseFilterGroup(filter), { exec, now: at });
  }

  async function auditCount(action: string): Promise<number> {
    const result = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM audit_log WHERE action = $1`,
      [action],
    );
    return result.rows[0]?.n ?? 0;
  }

  async function idsForSuffixes(suffixes: number[]): Promise<string[]> {
    const result = await client.query<{ id: string }>(
      `SELECT id FROM customers WHERE phone = ANY($1::text[]) ORDER BY phone`,
      [suffixes.map(phoneFor)],
    );
    return result.rows.map((row) => row.id);
  }

  describe("filter counts", () => {
    it("counts the default view without deleted or test rows", async () => {
      expect(await codeCount({ match: "all", rules: [] })).toBe(baseline.default + fixture.total);
    });

    it("counts each field family against the fixture plan", async () => {
      expect(await scopedCount({ field: "gift", op: "is", value: "expiring" })).toBe(
        fixture.expiring,
      );
      expect(await scopedCount({ field: "gift", op: "is", value: "used" })).toBe(fixture.bought);
      expect(await scopedCount({ field: "gift", op: "is", value: "none" })).toBe(
        fixture.total - fixture.expiring - fixture.bought - 2, // 22/23 have vouchers
      );
      expect(await scopedCount({ field: "stage", op: "is", value: "buyer" })).toBe(fixture.bought);
      expect(await scopedCount({ field: "outcome", op: "lastIs", value: "bought" })).toBe(
        fixture.bought,
      );
      expect(await scopedCount({ field: "outcome", op: "lastIs", value: "returned" })).toBe(
        fixture.returned,
      );
      expect(
        await scopedCount({ field: "outcome", op: "hasInLastDays", value: "bought", days: 30 }),
      ).toBe(fixture.bought);
      expect(
        await scopedCount({ field: "consent", op: "is", value: "transactional_whatsapp" }),
      ).toBe(fixture.transactional);
      expect(await scopedCount({ field: "consent", op: "is", value: "marketing_whatsapp" })).toBe(
        fixture.marketingWhatsapp,
      );
      expect(await scopedCount({ field: "locale", op: "is", value: "fr" })).toBe(fixture.french);
      expect(await scopedCount({ field: "installed", op: "is", value: true })).toBe(
        fixture.installed,
      );
      expect(await scopedCount({ field: "tag", op: "has", value: `${TAG_PREFIX}vip` })).toBe(
        fixture.vipTag,
      );
      expect(await scopedCount({ field: "tag", op: "notHas", value: `${TAG_PREFIX}vip` })).toBe(
        fixture.total - fixture.vipTag,
      );
      expect(await scopedCount({ field: "created", op: "withinDays", value: 7 })).toBe(
        fixture.newLast7Days,
      );
      expect(await scopedCount({ field: "lastContact", op: "withinHours", value: 24 })).toBe(
        fixture.recentContacts,
      );
      expect(await scopedCount({ field: "lastContact", op: "olderThanHours", value: 24 })).toBe(
        fixture.oldContacts,
      );
      expect(await scopedCount({ field: "promise", op: "none" })).toBe(fixture.total - 2);
    });
    it("agrees with the already-received campaign filter", async () => {
      const campaign = await client.query<{ id: string }>(
        `SELECT id FROM campaigns WHERE title_ar = 'E5TEST حملة' LIMIT 1`,
      );
      const id = campaign.rows[0]?.id ?? "";
      expect(await scopedCount({ field: "campaign", op: "received", value: id })).toBe(
        fixture.campaignReceived,
      );
      expect(await scopedCount({ field: "campaign", op: "notReceived", value: id })).toBe(
        fixture.total - fixture.campaignReceived,
      );
    });

    it("returns the same number as the independent audit-free SQL count", async () => {
      const filter = {
        match: "all" as const,
        rules: [
          { field: "outcome" as const, op: "lastIs" as const, value: "returned" as const },
          { field: "stage" as const, op: "is" as const, value: "visitor" as const },
        ],
      };
      const independent = await client.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM customers c
         WHERE c.deleted_at IS NULL AND c.is_test = false
           AND c.stage = 'visitor'
           AND (SELECT o.kind FROM outcomes o
                 WHERE o.customer_id = c.id AND o.reverted_at IS NULL
                 ORDER BY o.created_at DESC, o.id DESC LIMIT 1) = 'returned'
           AND c.phone LIKE $1`,
        [`${PHONE_PREFIX}%`],
      );
      expect(await codeCount(filter)).toBe(independent.rows[0]?.n);
    });

    it("only includes test rows when the dev flag is on", async () => {
      const t = new Date();
      expect(
        await countSegment(parseFilterGroup({ match: "all", rules: [] }), {
          exec,
          now: t,
          allowTestRows: true,
        }),
      ).toBe(baseline.allowTest + fixture.total + fixture.testRows);
      expect(
        await countSegment(parseFilterGroup({ match: "all", rules: [] }), {
          exec,
          now: t,
          includeDeleted: true,
        }),
      ).toBe(baseline.includeDeleted + fixture.total + fixture.deleted);
    });

    it("counts many segments in one round-trip", async () => {
      const counts = await countSegmentFilters(
        SEEDED_SEGMENTS.map((segment) => ({ key: segment.key, filter: segment.filter })),
        { exec, now: at },
      );
      for (const segment of SEEDED_SEGMENTS) {
        const single = await countSegment(segment.filter, { exec, now: at });
        expect(counts[segment.key], segment.key).toBe(single);
      }
      // Fixture floors: the demo seed rows may add to each segment.
      expect(counts.expiring12).toBeGreaterThanOrEqual(fixture.expiring);
      expect(counts.returnedNotBought).toBeGreaterThanOrEqual(fixture.returned);
      expect(counts.bought).toBeGreaterThanOrEqual(fixture.bought);
      expect(counts.notContacted24).toBeGreaterThanOrEqual(fixture.notContacted24);
    });
  });

  describe("Arabic + phone search", () => {
    it("finds a diacritic name with a folded term", async () => {
      const filter = parseFilterGroup({
        match: "all",
        rules: [{ field: "search", op: "matches", value: "e5 احمد" }],
      });
      const page = await searchSegment({ filter, exec, now: at });
      expect(page.total).toBe(1);
      expect(page.rows[0]?.customerId).toBe((await idsForSuffixes([16]))[0]);
    });

    it("finds a name written with ى/ة using ي/ه", async () => {
      const ta = await searchSegment({
        filter: parseFilterGroup({
          match: "all",
          rules: [{ field: "search", op: "matches", value: "e5 علي" }],
        }),
        exec,
        now: at,
      });
      expect(ta.total).toBe(1);
      const fa = await searchSegment({
        filter: parseFilterGroup({
          match: "all",
          rules: [{ field: "search", op: "matches", value: "e5 فاطمه" }],
        }),
        exec,
        now: at,
      });
      expect(fa.total).toBe(1);
    });

    it("matches the last 9 digits of a phone", async () => {
      const page = await searchSegment({
        filter: parseFilterGroup({
          match: "all",
          rules: [{ field: "search", op: "matches", value: "777000000016" }],
        }),
        exec,
        now: at,
      });
      expect(page.total).toBe(1);
      expect(page.rows[0]?.phone).toBe(phoneFor(16));
    });
  });

  describe("counts, list and cursor", () => {
    it("keeps count and list totals in agreement for every seeded segment", async () => {
      for (const segment of SEEDED_SEGMENTS) {
        const count = await countSegment(segment.filter, { exec, now: at });
        const page = await searchSegment({ filter: segment.filter, exec, now: at });
        expect(page.total, segment.key).toBe(count);
        expect(page.rows.length, segment.key).toBeLessThanOrEqual(50);
        if (count > 0) expect(page.rows.length, segment.key).toBe(Math.min(50, count));
      }
    });

    it("paginates with a keyset cursor without duplicates or gaps", async () => {
      const filter = parseFilterGroup({
        match: "all",
        rules: [
          {
            field: "created",
            op: "before",
            value: new Date(at.getTime() - 10 * 24 * 3600_000).toISOString(),
          },
        ],
      });
      const expected = 40; // g1..g40 are 30 days old
      const seen: string[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < 10; page += 1) {
        const result = await searchSegment({ filter, cursor, limit: 7, exec, now: at });
        seen.push(...result.rows.map((row) => row.customerId));
        cursor = result.nextCursor;
        if (!cursor) break;
      }
      expect(seen).toHaveLength(expected);
      expect(new Set(seen).size).toBe(expected);
      expect(cursor).toBeNull();
    });

    it("supports the contact sort with never-contacted first", async () => {
      const filter = parseFilterGroup({
        match: "all",
        rules: [
          {
            field: "created",
            op: "before",
            value: new Date(at.getTime() - 10 * 24 * 3600_000).toISOString(),
          },
        ],
      });
      const seen: string[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < 10; page += 1) {
        const result = await searchSegment({
          filter,
          cursor,
          limit: 15,
          sort: "contact",
          exec,
          now: at,
        });
        if (page === 0) expect(result.rows[0]?.lastContactedAt).toBeNull();
        seen.push(...result.rows.map((row) => row.customerId));
        cursor = result.nextCursor;
        if (!cursor) break;
      }
      expect(new Set(seen).size).toBe(40);
    });

    it("resolves a select-all filter to at most the batch cap", async () => {
      const { ids, truncated } = await searchSegment({
        filter: parseFilterGroup({ match: "all", rules: [] }),
        limit: 50,
        exec,
        now: at,
      }).then(async (page) => ({
        ids: page.rows.map((row) => row.customerId),
        truncated: page.total > 500,
      }));
      expect(truncated).toBe(true);
      expect(ids).toHaveLength(50);
    });
  });

  describe("saved segments", () => {
    it("round-trips save → list → rename → delete with a live count", async () => {
      const filter = parseFilterGroup({
        match: "all",
        rules: [{ field: "stage", op: "is", value: "buyer" }],
      });
      const saved = await saveSavedSegment({ name: `${SEGMENT_PREFIX}acheteurs`, filter }, OWNER, {
        db: writeDb,
      });
      expect(saved.id).toBeTruthy();

      let list = await listSavedSegments(OWNER, { exec, now: at });
      const entry = list.personal.find((segment) => segment.id === saved.id);
      expect(entry?.count).toBe(
        await countSegment(filter, { exec, now: at }),
      );
      expect(entry?.canDelete).toBe(true);

      const renamed = await renameSavedSegment(
        { id: saved.id, name: `${SEGMENT_PREFIX}buyers` },
        OWNER,
        { db: writeDb },
      );
      expect(renamed.name).toBe(`${SEGMENT_PREFIX}buyers`);

      await deleteSavedSegment({ id: saved.id }, OWNER, { db: writeDb });
      list = await listSavedSegments(OWNER, { exec, now: at });
      expect(list.personal.some((segment) => segment.id === saved.id)).toBe(false);
    });

    it("rejects duplicate names, empty filters and counter access", async () => {
      const filter = parseFilterGroup({
        match: "all",
        rules: [{ field: "lastContact", op: "never" }],
      });
      await saveSavedSegment({ name: `${SEGMENT_PREFIX}never`, filter }, OWNER, {
        db: writeDb,
      });
      await expect(
        saveSavedSegment({ name: `${SEGMENT_PREFIX}never`, filter }, OWNER, { db: writeDb }),
      ).rejects.toMatchObject({ code: "duplicate" });
      await expect(
        saveSavedSegment(
          { name: `${SEGMENT_PREFIX}empty`, filter: { match: "all", rules: [] } },
          OWNER,
          { db: writeDb },
        ),
      ).rejects.toMatchObject({ code: "invalid_filter" });
      await expect(listSavedSegments(COUNTER, { exec, now: at })).rejects.toMatchObject({
        code: "denied",
      });
      await expect(
        deleteSavedSegment({ id: "seeded:expiring12" }, OWNER, { db: writeDb }),
      ).rejects.toMatchObject({ code: "seeded_locked" });
      await expect(
        saveSavedSegment({ name: `${SEGMENT_PREFIX}shared`, filter, shared: true }, MANAGER, {
          db: writeDb,
        }),
      ).rejects.toMatchObject({ code: "share_owner_only" });
    });

    it("enforces the 20 personal segment cap", async () => {
      await client.query(`DELETE FROM saved_segments WHERE name LIKE '${SEGMENT_PREFIX}cap%'`);
      for (let index = 0; index < 20; index += 1) {
        await client.query(
          `INSERT INTO saved_segments (name, filter, shared, created_by_id)
           VALUES ($1, '{"match":"all","rules":[{"field":"promise","op":"none"}]}'::jsonb, false, NULL)`,
          [`${SEGMENT_PREFIX}cap ${index}`],
        );
      }
      await expect(
        saveSavedSegment(
          {
            name: `${SEGMENT_PREFIX}cap overflow`,
            filter: parseFilterGroup({ match: "all", rules: [{ field: "promise", op: "none" }] }),
          },
          OWNER,
          { db: writeDb },
        ),
      ).rejects.toMatchObject({ code: "max_segments" });
      await client.query(`DELETE FROM saved_segments WHERE name LIKE '${SEGMENT_PREFIX}cap%'`);
    });
  });

  describe("bulk actions: roles, audit, undo", () => {
    it("refuses every bulk action for the counter without writing audit", async () => {
      const before = await auditCount("bulk.tag.added");
      await expect(
        runBulkTag(
          {
            selection: { kind: "ids", ids: await idsForSuffixes([41]) },
            mode: "add",
            tagName: `${TAG_PREFIX}denied`,
          },
          COUNTER,
          { db: writeDb, exec, now: at },
        ),
      ).rejects.toMatchObject({ code: "denied" });
      expect(await auditCount("bulk.tag.added")).toBe(before);
    });

    it("adds a tag for a manager with an audited actor and 30 s undo", async () => {
      const ids = await idsForSuffixes([44, 45]);
      const tagKey = `e5test-${crypto.randomUUID()}`;
      const result = await runBulkTag(
        {
          selection: { kind: "ids", ids },
          mode: "add",
          tagName: `${TAG_PREFIX}undo`,
          expectedCount: 2,
          idempotencyKey: tagKey,
        },
        MANAGER,
        { db: writeDb, exec, now: at },
      );
      expect(result.changed).toBe(2);
      expect(result.count).toBe(2);
      const audit = await client.query<{ id: string; action: string; actor: string | null }>(
        `SELECT id, action, actor_staff_id AS actor FROM audit_log WHERE id = $1::uuid`,
        [result.auditId],
      );
      expect(audit.rows[0]?.action).toBe("bulk.tag.added");
      expect(audit.rows[0]?.actor).toBeNull(); // TODO(E3): staff id

      // Idempotent replay does not double-write.
      const replay = await runBulkTag(
        {
          selection: { kind: "ids", ids },
          mode: "add",
          tagName: `${TAG_PREFIX}undo`,
          expectedCount: 2,
          idempotencyKey: "0f8fad5b-d9cb-469f-a165-70867728950f",
        },
        MANAGER,
        { db: writeDb, exec, now: at },
      );
      expect(replay.replayed).toBe(true);

      const undo = await runUndoBulk({ auditId: result.auditId }, MANAGER, {
        db: writeDb,
        exec,
        now: at,
      });
      expect(undo.count).toBe(2);
      await expect(
        runUndoBulk({ auditId: result.auditId }, MANAGER, { db: writeDb, exec, now: at }),
      ).rejects.toMatchObject({ code: "already_undone" });
    });

    it("undoes a tag removal inside the window", async () => {
      const ids = await idsForSuffixes([1, 2, 3]);
      const result = await runBulkTag(
        {
          selection: { kind: "ids", ids },
          mode: "remove",
          tagName: `${TAG_PREFIX}vip`,
          expectedCount: 3,
        },
        OWNER,
        { db: writeDb, exec, now: at },
      );
      expect(result.changed).toBe(3);
      const after = await codeCount({
        match: "all",
        rules: [{ field: "tag", op: "has", value: `${TAG_PREFIX}vip` }],
      });
      expect(after).toBe(fixture.vipTag - 3);
      const undo = await runUndoBulk({ auditId: result.auditId }, OWNER, {
        db: writeDb,
        exec,
        now: at,
      });
      expect(undo.count).toBe(3);
      expect(
        await codeCount({
          match: "all",
          rules: [{ field: "tag", op: "has", value: `${TAG_PREFIX}vip` }],
        }),
      ).toBe(fixture.vipTag);
    });

    it("refuses an undo older than 30 seconds", async () => {
      const stale = await client.query<{ id: string }>(
        `INSERT INTO audit_log (action, entity, meta, created_at)
         VALUES ('bulk.delete', 'customer',
                 '{"batchAt":"2026-01-01T00:00:00.000Z"}'::jsonb,
                 now() - interval '60 seconds')
         RETURNING id`,
      );
      await expect(
        runUndoBulk({ auditId: stale.rows[0]?.id ?? "" }, OWNER, { db: writeDb, exec, now: at }),
      ).rejects.toMatchObject({ code: "undo_expired" });
    });

    it("soft-deletes with an owner audit and restores on undo", async () => {
      const ids = await idsForSuffixes([41, 42, 43]);
      const deleteKey = `e5test-${crypto.randomUUID()}`;
      const before = await codeCount({ match: "all", rules: [] });
      const result = await runBulkDelete(
        {
          selection: { kind: "ids", ids },
          expectedCount: 3,
          idempotencyKey: deleteKey,
        },
        OWNER,
        { db: writeDb, exec, now: at },
      );
      expect(result.count).toBe(3);
      expect(await codeCount({ match: "all", rules: [] })).toBe(before - 3);

      const deleted = await client.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM customers WHERE phone = ANY($1::text[]) AND deleted_at IS NOT NULL`,
        [[phoneFor(41), phoneFor(42), phoneFor(43)]],
      );
      expect(deleted.rows[0]?.n).toBe(3);

      const audit = await client.query<{ action: string }>(
        `SELECT action FROM audit_log WHERE id = $1::uuid`,
        [result.auditId],
      );
      expect(audit.rows[0]?.action).toBe("bulk.delete");

      const undo = await runUndoBulk({ auditId: result.auditId }, OWNER, {
        db: writeDb,
        exec,
        now: at,
      });
      expect(undo.count).toBe(3);
      expect(await codeCount({ match: "all", rules: [] })).toBe(before);
    });

    it("refuses a count mismatch between preview and execution", async () => {
      await expect(
        runBulkDelete(
          { selection: { kind: "ids", ids: await idsForSuffixes([46]) }, expectedCount: 9 },
          OWNER,
          { db: writeDb, exec, now: at },
        ),
      ).rejects.toMatchObject({ code: "count_changed" });
    });

    it("exports the selection as CSV for manager+ (never counter), no secrets", async () => {
      const result = await runBulkExport(
        {
          selection: {
            kind: "filter",
            filter: parseFilterGroup({
              match: "all",
              rules: [{ field: "tag", op: "has", value: `${TAG_PREFIX}vip` }],
            }),
          },
        },
        OWNER,
        { db: writeDb, exec, now: at },
      );
      expect(result.count).toBe(fixture.vipTag);
      const lines = result.csv.trim().split("\r\n");
      expect(lines[0]?.startsWith("name,phone,")).toBe(true);
      expect(lines).toHaveLength(fixture.vipTag + 1);
      expect(result.csv).toContain(PHONE_PREFIX);
      expect(result.csv).not.toContain("pin_hash");
      expect(result.csv).not.toContain("marketing_consent_source");

      // D2 §1/D5 §9: «export» is manager+ — the same visitor read the role
      // already holds. Deletion/share stay owner-only.
      const managerExport = await runBulkExport(
        {
          selection: {
            kind: "filter",
            filter: parseFilterGroup({
              match: "all",
              rules: [{ field: "tag", op: "has", value: `${TAG_PREFIX}vip` }],
            }),
          },
        },
        MANAGER,
        { db: writeDb, exec, now: at },
      );
      expect(managerExport.count).toBe(fixture.vipTag);
      await expect(
        runBulkExport({ selection: { kind: "ids", ids: await idsForSuffixes([1]) } }, COUNTER, {
          db: writeDb,
          exec,
          now: at,
        }),
      ).rejects.toMatchObject({ code: "denied" });
    });
  });

  describe("campaign audience", () => {
    it("computes selected / excluded / sendable buckets without sending", async () => {
      const filter = parseFilterGroup({
        match: "all",
        rules: [{ field: "consent", op: "is", value: "marketing_whatsapp" }],
      });
      const snapshot = await computeAudience(
        { selection: { kind: "filter", filter }, channel: "whatsapp_manual" },
        { exec, now: at },
      );
      expect(snapshot.selected).toBe(fixture.marketingWhatsapp);
      expect(snapshot.buckets.frequencyCapped).toBe(1); // g6 received one yesterday
      expect(snapshot.sendable).toBe(fixture.marketingWhatsapp - 1);
      expect(snapshot.excluded).toBe(1);
      expect(snapshot.batchCap).toBe(20);

      const prepared = await runAudienceSelection(
        { selection: { kind: "filter", filter }, channel: "whatsapp_manual" },
        MANAGER,
        { db: writeDb, exec, now: at },
      );
      expect(prepared.snapshot.sendable).toBe(fixture.marketingWhatsapp - 1);
      const audit = await client.query<{ action: string; meta: Record<string, unknown> }>(
        `SELECT action, meta FROM audit_log WHERE id = $1::uuid`,
        [prepared.auditId],
      );
      expect(audit.rows[0]?.action).toBe("bulk.audience.prepared");
    });

    it("refuses a zero-sendable audience with the bucket breakdown", async () => {
      const filter = parseFilterGroup({
        match: "all",
        rules: [{ field: "consent", op: "is", value: "marketing_push" }],
      });
      await expect(
        runAudienceSelection({ selection: { kind: "filter", filter }, channel: "push" }, OWNER, {
          db: writeDb,
          exec,
          now: at,
        }),
      ).rejects.toMatchObject({
        code: "no_sendable",
        detail: { snapshot: { selected: 1, sendable: 0 } },
      });
    });

    it("counts an explicit ids selection and refuses counter access", async () => {
      const snapshot = await computeAudience(
        {
          selection: { kind: "ids", ids: await idsForSuffixes([31, 32]) },
          channel: "whatsapp_manual",
        },
        { exec, now: at },
      );
      expect(snapshot.selected).toBe(2);
      expect(snapshot.sendable).toBe(0); // no marketing consent of any kind
      expect(snapshot.buckets.optedOut).toBe(1);
      await expect(
        runAudienceSelection(
          {
            selection: { kind: "ids", ids: await idsForSuffixes([31]) },
            channel: "whatsapp_manual",
          },
          COUNTER,
          { db: writeDb, exec, now: at },
        ),
      ).rejects.toMatchObject({ code: "denied" });
    });
  });

  describe("performance at 10k customers", () => {
    it("keeps the filtered count under budget for the seeded segments", async () => {
      const timings: Array<{ key: string; ms: number }> = [];
      for (const segment of SEEDED_SEGMENTS) {
        const { sql: text, params } = dialect.sqlToQuery(
          dsql`SELECT count(*)::int AS total FROM customers c WHERE ${buildCustomerQuery(segment.filter, { now: at })}`,
        );
        const result = await client.query<Record<string, unknown>>(
          `EXPLAIN (ANALYZE, FORMAT JSON) ${text}`,
          params,
        );
        const plan = result.rows[0]?.["QUERY PLAN"];
        const parsed = typeof plan === "string" ? JSON.parse(plan) : plan;
        const executionTime = Number(
          (parsed as Array<{ "Execution Time"?: number }>)[0]?.["Execution Time"] ?? 0,
        );
        timings.push({ key: segment.key, ms: executionTime });
      }
      const slowest = timings.reduce((max, item) => Math.max(max, item.ms), 0);
      console.log(
        "E5 count plans (ms):",
        timings.map((item) => `${item.key}=${item.ms.toFixed(1)}`).join(" "),
      );
      expect(slowest).toBeLessThan(500);
    }, 120_000);

    it("keeps the paged list inside the remote-latency-adjusted budget", async () => {
      const baseline: number[] = [];
      for (let index = 0; index < 3; index += 1) {
        const start = performance.now();
        await client.query("select 1");
        baseline.push(performance.now() - start);
      }
      const roundTrip = Math.min(...baseline);
      const durations: number[] = [];
      for (let index = 0; index < 3; index += 1) {
        const start = performance.now();
        const page = await searchSegment({
          filter: SEEDED_SEGMENTS.find((segment) => segment.key === "new")?.filter ?? {
            match: "all",
            rules: [],
          },
          exec,
          now: at,
        });
        durations.push(performance.now() - start);
        expect(page.rows.length).toBeGreaterThan(0);
      }
      const p95 =
        durations.sort((left, right) => left - right)[Math.max(0, durations.length - 1)] ?? 0;
      const estimatedDbTime = Math.max(0, p95 - roundTrip * 2);
      console.log(
        `E5 list p95(remote)=${p95.toFixed(5)}ms estimated-db=${estimatedDbTime.toFixed(1)}ms round-trip=${roundTrip.toFixed(1)}ms`,
      );
      // 07 budget: list < 300 ms on 10k; the remote Neon round-trip is excluded.
      expect(estimatedDbTime).toBeLessThan(300);
    }, 120_000);
  });
});

import { existsSync, readFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { assertIntegrationDatabaseAvailable } from "./support/integration-db";

// The auth data layer is server-only; this suite runs it against the isolated
// test database. Cookie/header access is mocked with an in-memory jar so the
// device-reuse behavior is exercised end-to-end.
vi.mock("server-only", () => ({}));

const hoisted = vi.hoisted(() => {
  const jar = new Map<string, string>();
  return {
    jar,
    cookies: async () => ({
      get: (name: string) =>
        jar.has(name) ? { name, value: jar.get(name) as string } : undefined,
      set: (nameOrOptions: unknown, value?: string) => {
        if (typeof nameOrOptions === "string") {
          jar.set(nameOrOptions, String(value ?? ""));
          return;
        }
        if (
          nameOrOptions &&
          typeof nameOrOptions === "object" &&
          "name" in nameOrOptions &&
          "value" in nameOrOptions
        ) {
          const cookie = nameOrOptions as { name: string; value: string };
          jar.set(cookie.name, cookie.value);
        }
      },
      delete: (nameOrOptions: unknown) => {
        if (typeof nameOrOptions === "string") {
          jar.delete(nameOrOptions);
          return;
        }
        if (nameOrOptions && typeof nameOrOptions === "object" && "name" in nameOrOptions) {
          jar.delete((nameOrOptions as { name: string }).name);
        }
      },
    }),
    headers: async () => new Headers({ "user-agent": "Mozilla/5.0 (Linux; Android 14) Mobile" }),
  };
});

vi.mock("next/headers", () => ({ cookies: hoisted.cookies, headers: hoisted.headers }));

import { eq, inArray } from "drizzle-orm";
import { Client } from "pg";

import { hashPin } from "@/lib/auth/pin";
import {
  generateInviteCode,
  inviteCodeHash,
  inviteExpiryFrom,
} from "@/lib/auth/invites";
import {
  consumeInviteForStaff,
  ensureFoundingOwner,
  resolveDeviceForLogin,
  verifyStaffPin,
} from "@/lib/auth/staff";
import { closeWriteDb, getWriteDb } from "@/lib/db/write";
import {
  auditLog,
  staff,
  staffDevices,
  staffInvites,
} from "@/lib/db/schema";

/**
 * Integration suite for the staff identity (ADR 0010) on the isolated test DB.
 *
 * - Only an isolated test database is accepted (`test`/`e2e`/`ci` in the name,
 *   from `TEST_DATABASE_URL`/`E2E_DATABASE_URL`/`.env.test`).
 * - Skips cleanly when the test database or the E2 staff tables are absent.
 * - Fixture names are `E3TEST …`, invite ids and staff ids are tracked and
 *   removed in `afterAll`; no other suite's rows are touched.
 * - Never uses production data, real WhatsApp or push.
 */

const NAME_PREFIX = "E3TEST";
const FIXED_PIN = "482913";

function readDotEnvTest(): Record<string, string> {
  if (!existsSync(".env.test")) return {};
  const values: Record<string, string> = {};
  for (const line of readFileSync(".env.test", "utf8").split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.+)$/.exec(line.trim());
    if (match?.[1] && match[2]) values[match[1]] = match[2];
  }
  return values;
}

const fileEnv = readDotEnvTest();

function resolveTestDatabaseUrl(): string | null {
  const candidates = [
    process.env.E2E_DATABASE_URL,
    process.env.TEST_DATABASE_URL,
    fileEnv.TEST_DATABASE_URL,
    fileEnv.E2E_DATABASE_URL,
  ];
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
      `SELECT to_regclass('public.staff') IS NOT NULL
          AND to_regclass('public.staff_invites') IS NOT NULL
          AND to_regclass('public.staff_devices') IS NOT NULL AS schema`,
    );
    available = result.rows[0]?.schema === true;
  } catch {
    available = false;
  } finally {
    await probe.end().catch(() => undefined);
  }
}

assertIntegrationDatabaseAvailable("staff identity on the isolated test database", available);
const suite = available ? describe : describe.skip;

suite("staff identity on the isolated test database", () => {
  let client: Client;
  const createdStaffIds: string[] = [];
  const createdInviteIds: string[] = [];
  let foundingOwnerId: string | null = null;

  beforeAll(async () => {
    if (!databaseUrl) throw new Error("test database unavailable");
    process.env.DATABASE_URL = databaseUrl;
    process.env.SESSION_SECRET = fileEnv.SESSION_SECRET ?? "E3-test-session-secret-0123456789abcdef";
    client = new Client({ connectionString: databaseUrl, statement_timeout: 20_000 });
    await client.connect();
  });

  afterAll(async () => {
    const db = getWriteDb();
    if (createdStaffIds.length > 0) {
      await db.delete(auditLog).where(inArray(auditLog.actorStaffId, createdStaffIds));
      await db.delete(auditLog).where(inArray(auditLog.entityId, createdStaffIds));
      await db.delete(staff).where(inArray(staff.id, createdStaffIds));
    }
    if (foundingOwnerId) {
      await db.delete(auditLog).where(eq(auditLog.actorStaffId, foundingOwnerId));
      await db.delete(auditLog).where(eq(auditLog.entityId, foundingOwnerId));
      await db.delete(staff).where(eq(staff.id, foundingOwnerId));
    }
    if (createdInviteIds.length > 0) {
      await db.delete(staffInvites).where(inArray(staffInvites.id, createdInviteIds));
    }
    await closeWriteDb();
    await client.end().catch(() => undefined);
  });

  async function insertInvite(options: {
    role?: "counter" | "manager";
    expiresAt?: Date;
    createdAt?: Date;
    code?: string;
  } = {}): Promise<{ code: string; id: string }> {
    const code = options.code ?? generateInviteCode();
    const now = new Date();
    const createdAt = options.createdAt ?? now;
    const expiresAt = options.expiresAt ?? inviteExpiryFrom(now);
    const inserted = await getWriteDb()
      .insert(staffInvites)
      .values({
        codeHash: inviteCodeHash(code, process.env.SESSION_SECRET as string),
        role: options.role ?? "counter",
        expiresAt,
        createdAt,
      })
      .returning({ id: staffInvites.id });
    const row = inserted[0];
    if (!row) throw new Error("invite_not_inserted");
    createdInviteIds.push(row.id);
    return { code, id: row.id };
  }

  it("creates the founding Owner once under concurrent first logins", async (context) => {
    const existing = await client.query<{ n: string }>("SELECT count(*)::text AS n FROM staff");
    if (Number(existing.rows[0]?.n ?? 0) > 0) {
      // The shared isolated database already has staff rows (another suite ran
      // first); the idempotency contract is covered by the unit suite.
      context.skip();
      return;
    }
    const rows = await client.query<{
      pin_hash: string;
      pin_version: number;
      session_version: number;
    }>("SELECT pin_hash, pin_version, session_version FROM settings LIMIT 1");
    const settingsRow = rows.rows[0];
    if (!settingsRow) {
      context.skip();
      return;
    }
    const fakeSettings = {
      pinHash: settingsRow.pin_hash,
      pinVersion: settingsRow.pin_version,
      sessionVersion: settingsRow.session_version,
    } as Parameters<typeof ensureFoundingOwner>[0];

    const results = await Promise.all([
      ensureFoundingOwner(fakeSettings),
      ensureFoundingOwner(fakeSettings),
    ]);
    expect(results[0]?.id).toBe(results[1]?.id);
    foundingOwnerId = results[0]?.id ?? null;
    const count = await client.query<{ n: string }>(
      "SELECT count(*)::text AS n FROM staff WHERE role = 'owner'",
    );
    expect(Number(count.rows[0]?.n ?? 0)).toBe(1);
  });

  it("consumes an invite exactly once atomically and records the audit actor", async () => {
    const first = await insertInvite({ role: "manager" });
    const pinHash = await hashPin(FIXED_PIN);
    const joined = await consumeInviteForStaff({
      code: first.code,
      name: `${NAME_PREFIX} manager`,
      pinHash,
    });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    createdStaffIds.push(joined.staff.id);
    expect(joined.staff.role).toBe("manager");
    expect(joined.staff.active).toBe(true);
    expect(joined.staff.pinVersion).toBe(1);
    expect(joined.staff.sessionVersion).toBe(1);

    const inviteRow = await client.query<{ used_at: Date | null }>(
      "SELECT used_at FROM staff_invites WHERE id = $1",
      [first.id],
    );
    expect(inviteRow.rows[0]?.used_at).not.toBeNull();

    const auditRow = await client.query<{ n: string }>(
      "SELECT count(*)::text AS n FROM audit_log WHERE action = 'staff.invite.joined' AND actor_staff_id = $1",
      [joined.staff.id],
    );
    expect(Number(auditRow.rows[0]?.n ?? 0)).toBe(1);

    // Replay of the same invite is refused.
    const replay = await consumeInviteForStaff({
      code: first.code,
      name: `${NAME_PREFIX} replay`,
      pinHash,
    });
    expect(replay).toEqual({ ok: false, reason: "used" });

    // Two concurrent claims: exactly one wins.
    const second = await insertInvite({ role: "counter" });
    const concurrent = await Promise.all([
      consumeInviteForStaff({ code: second.code, name: `${NAME_PREFIX} race-a`, pinHash }),
      consumeInviteForStaff({ code: second.code, name: `${NAME_PREFIX} race-b`, pinHash }),
    ]);
    const won = concurrent.filter((result) => result.ok);
    expect(won).toHaveLength(1);
    for (const result of won) createdStaffIds.push(result.staff.id);
    expect(concurrent.some((result) => !result.ok)).toBe(true);
  });

  it("rejects expired and unknown invites", async () => {
    const now = Date.now();
    const expired = await insertInvite({
      createdAt: new Date(now - 25 * 60 * 60 * 1000),
      expiresAt: new Date(now - 60 * 60 * 1000),
    });
    const pinHash = await hashPin(FIXED_PIN);
    expect(
      await consumeInviteForStaff({
        code: expired.code,
        name: `${NAME_PREFIX} expired`,
        pinHash,
      }),
    ).toEqual({ ok: false, reason: "expired" });
    expect(
      await consumeInviteForStaff({
        code: "000001",
        name: `${NAME_PREFIX} unknown`,
        pinHash,
      }),
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("verifies the staff PIN and refuses suspended or deleted accounts", async () => {
    const invite = await insertInvite({ role: "counter" });
    const pinHash = await hashPin(FIXED_PIN);
    const joined = await consumeInviteForStaff({
      code: invite.code,
      name: `${NAME_PREFIX} pin`,
      pinHash,
    });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    const staffId = joined.staff.id;
    createdStaffIds.push(staffId);

    expect((await verifyStaffPin(staffId, FIXED_PIN)).ok).toBe(true);
    expect(await verifyStaffPin(staffId, "999999")).toEqual({
      ok: false,
      reason: "wrong_pin",
    });

    await getWriteDb()
      .update(staff)
      .set({ active: false, updatedAt: new Date() })
      .where(eq(staff.id, staffId));
    expect(await verifyStaffPin(staffId, FIXED_PIN)).toEqual({
      ok: false,
      reason: "inactive",
    });

    await getWriteDb()
      .update(staff)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(staff.id, staffId));
    expect(await verifyStaffPin(staffId, FIXED_PIN)).toEqual({
      ok: false,
      reason: "deleted",
    });
  });

  it("reuses one device row per browser and issues a new row after revocation", async () => {
    const invite = await insertInvite({ role: "counter" });
    const pinHash = await hashPin(FIXED_PIN);
    const joined = await consumeInviteForStaff({
      code: invite.code,
      name: `${NAME_PREFIX} device`,
      pinHash,
    });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    const staffId = joined.staff.id;
    createdStaffIds.push(staffId);

    hoisted.jar.clear();
    const first = await resolveDeviceForLogin(staffId, "ar");
    const second = await resolveDeviceForLogin(staffId, "ar");
    expect(second).toBe(first);

    const live = await client.query<{ n: string }>(
      "SELECT count(*)::text AS n FROM staff_devices WHERE staff_id = $1 AND revoked_at IS NULL",
      [staffId],
    );
    expect(Number(live.rows[0]?.n ?? 0)).toBe(1);
    const label = await client.query<{ label: string }>(
      "SELECT label FROM staff_devices WHERE id = $1",
      [first],
    );
    expect(label.rows[0]?.label).toContain("هاتف");

    await getWriteDb()
      .update(staffDevices)
      .set({ revokedAt: new Date(), updatedAt: new Date() })
      .where(eq(staffDevices.id, first));
    const afterRevoke = await resolveDeviceForLogin(staffId, "ar");
    expect(afterRevoke).not.toBe(first);
    const rows = await client.query<{ n: string }>(
      "SELECT count(*)::text AS n FROM staff_devices WHERE staff_id = $1",
      [staffId],
    );
    expect(Number(rows.rows[0]?.n ?? 0)).toBe(2);
  });

  it("keeps the shop-locale settings row untouched by the staff suite", async () => {
    const result = await client.query<{ n: string }>(
      "SELECT count(*)::text AS n FROM settings",
    );
    expect(Number(result.rows[0]?.n ?? 0)).toBe(1);
  });
});

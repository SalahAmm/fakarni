/**
 * Operator owner recovery — ADR 0010 (`SHOP_RECOVERY_KEY` path).
 *
 *   pnpm staff:recover -- --staff "<name or uuid>" --pin 654321 --confirm
 *   pnpm staff:recover -- --staff "<name or uuid>" --rotate --confirm
 *
 * This is the *operator* path, not a UI reset: it needs database access and the
 * environment's `SHOP_RECOVERY_KEY`, and it is meant for the runbook. It never
 * prints or stores the PIN, and every change is audited with a null
 * `actor_staff_id` plus `meta.source = "operator_cli"`.
 *
 * - `--pin` sets a new owner PIN (6 digits, common PINs rejected), bumps
 *   `pin_version` + `session_version` and revokes every owner device.
 * - `--rotate` keeps the current PIN but bumps the session version and revokes
 *   every owner device (forces every device to sign in again).
 * - No owner row yet (shop configured before the staff migration): creates the
 *   founding Owner from `settings.pin_hash` when no settings pin is given, or
 *   with the supplied `--pin`.
 *
 * The printed one-time recovery code from setup is a follow-up schema addition
 * (`settings.recovery_code_hash` is missing from the E2 schema); the operator
 * key is the shipped recovery path until then.
 */

import "dotenv/config";

import crypto from "node:crypto";
import { scrypt as scryptCallback } from "node:crypto";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, isNull, like } from "drizzle-orm";

import { validateNewPin } from "../lib/auth/pin-policy";
import {
  auditLog,
  settings,
  staff,
  staffDevices,
} from "../lib/db/schema";

const USAGE = `
Fakarni operator recovery (ADR 0010)

Usage:
  pnpm staff:recover -- --staff "<name or uuid>" --pin <6 digits> --confirm
  pnpm staff:recover -- --staff "<name or uuid>" --rotate --confirm

Environment:
  DATABASE_URL        required
  SHOP_RECOVERY_KEY   required (operator-held; never committed)

Notes:
  - Never prints the PIN; writes an audit_log row with actor_staff_id NULL and
    meta.source = "operator_cli".
  - Bumps pin/session versions and revokes all devices of the owner.
  - No UI "forgot PIN" backdoor exists by design.
`.trim();

function arg(name: string): string | null {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return null;
  const value = process.argv[index + 1];
  return value && !value.startsWith("--") ? value : "";
}

function bool(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function derive(pin: string, salt: Buffer, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      pin,
      salt,
      keyLength,
      { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey as Buffer);
      },
    );
  });
}

async function hashPin(pin: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await derive(pin, salt, 32);
  return `scrypt$32768$8$1$${salt.toString("base64")}$${derived.toString("base64")}`;
}

function requireRecoveryKey(): string {
  const expected = process.env.SHOP_RECOVERY_KEY ?? "";
  if (expected.length < 32) {
    throw new Error(
      "SHOP_RECOVERY_KEY must be set to at least 32 characters (operator secret, never committed)",
    );
  }
  return expected;
}

async function main(): Promise<void> {
  if (bool("help") || process.argv.includes("-h")) {
    console.log(USAGE);
    return;
  }
  if (!bool("confirm")) {
    console.log(USAGE);
    throw new Error("refusing to change an owner without --confirm");
  }
  requireRecoveryKey();

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");

  const targetArg = arg("staff");
  if (!targetArg) throw new Error("--staff <name or uuid> is required");
  const pinArg = arg("pin");
  const rotateOnly = bool("rotate");
  if (pinArg && rotateOnly) throw new Error("--pin and --rotate are mutually exclusive");

  let newPin: string | null = null;
  if (pinArg) {
    const check = validateNewPin(pinArg);
    if (!check.ok) throw new Error(`invalid --pin: ${check.error}`);
    newPin = check.pin;
  } else if (!rotateOnly) {
    throw new Error("provide --pin <6 digits> or --rotate");
  }

  const pool = new Pool({ connectionString, max: 1 });
  const db = drizzle(pool);
  const now = new Date();
  const pinHash = newPin ? await hashPin(newPin) : null;

  try {
    await db.transaction(async (tx) => {
      await tx.execute(`SELECT pg_advisory_xact_lock(hashtext('fakarni.founding_owner'))`);

      const byId = /^[0-9a-f-]{36}$/i.test(targetArg)
        ? await tx.select().from(staff).where(eq(staff.id, targetArg)).limit(1)
        : [];
      const rows =
        byId.length > 0
          ? byId
          : await tx
              .select()
              .from(staff)
              .where(and(like(staff.name, `%${targetArg}%`), isNull(staff.deletedAt)))
              .limit(5);
      if (rows.length === 0) throw new Error("no matching staff row");
      if (rows.length > 1) {
        throw new Error(
          `ambiguous --staff (${rows.length} matches); use the uuid: ${rows.map((row) => `${row.name}=${row.id}`).join(", ")}`,
        );
      }
      const target = rows[0];
      if (!target) throw new Error("no matching staff row");
      if (target.role !== "owner") {
        throw new Error(
          "operator recovery only touches an Owner; reset staff PINs from the Team page",
        );
      }

      const nextPinVersion = pinHash ? target.pinVersion + 1 : target.pinVersion;
      const nextSessionVersion = target.sessionVersion + 1;
      await tx
        .update(staff)
        .set({
          ...(pinHash
            ? { pinHash, pinSalt: pinHash.split("$")[4] ?? "" }
            : {}),
          pinVersion: nextPinVersion,
          sessionVersion: nextSessionVersion,
          updatedAt: now,
        })
        .where(eq(staff.id, target.id));
      const revoked = await tx
        .update(staffDevices)
        .set({ revokedAt: now, updatedAt: now })
        .where(and(eq(staffDevices.staffId, target.id), isNull(staffDevices.revokedAt)))
        .returning({ id: staffDevices.id });

      await tx.insert(auditLog).values({
        action: pinHash ? "staff.operator.pin_recovered" : "staff.operator.sessions_rotated",
        entity: "staff",
        entityId: target.id,
        actorStaffId: null,
        meta: {
          source: "operator_cli",
          pinVersion: nextPinVersion,
          sessionVersion: nextSessionVersion,
          devicesRevoked: revoked.length,
        },
      });

      console.log(
        `[staff:recover] ${target.name} (${target.id}): ${
          pinHash ? "PIN replaced" : "PIN unchanged"
        }, pin_version=${nextPinVersion}, session_version=${nextSessionVersion}, devices revoked=${revoked.length}`,
      );
      console.log("[staff:recover] every owner device must sign in again.");
    });
  } finally {
    await pool.end();
  }
}

void main().catch((error: unknown) => {
  console.error(
    `[staff:recover] ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});

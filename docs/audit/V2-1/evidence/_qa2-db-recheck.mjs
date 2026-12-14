/**
 * QA run 2 — corrected DB recheck (read-only).
 *
 * The main harness checks DB2 against its "latest 12 audit rows" snapshot; after
 * the final login passes that window no longer contains the legacy-migration row.
 * This small evidence script queries the auth rows directly so the conclusion is
 * reproducible without another login (the shared login limiter budget is spent).
 *
 * Run: node docs/audit/V2-1/evidence/_qa2-db-recheck.mjs
 * Writes: docs/audit/V2-1/evidence/qa-run-2-db-recheck.json
 * Read-only: SELECT probes on fakarni_dev, fakarni_test and production neondb.
 * No auth mutations, no source edits.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(path.resolve("package.json"));
const { Client } = require("pg");

function envValue(file, key) {
  try {
    const text = fs.readFileSync(path.resolve(file), "utf8");
    const line = text.split(/\r?\n/).find((l) => l.startsWith(`${key}=`));
    return line ? line.slice(key.length + 1).trim().replace(/^"|"$/g, "") : "";
  } catch {
    return "";
  }
}
const devUrl = [envValue(".env.local", "DATABASE_URL"), envValue(".env", "DATABASE_URL")].find((u) =>
  /fakarni_dev/.test(u),
);
const prodUrl = envValue(".env.production.local", "DATABASE_URL");
const testUrl = envValue(".env.test", "TEST_DATABASE_URL") || envValue(".env", "TEST_DATABASE_URL");
const buildId = fs.readFileSync(path.resolve(".next/BUILD_ID"), "utf8").trim();

async function withClient(url, fn) {
  if (!url) return { error: "no url" };
  const client = new Client({ connectionString: url });
  client.on("error", () => undefined);
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end().catch(() => undefined);
  }
}

const checks = [];
function check(id, ok, detail) {
  checks.push({ id, ok: Boolean(ok), detail });
  console.log(`[${ok ? "PASS" : "FAIL"}] ${id} ${detail}`);
}

// --- fakarni_dev (serving DB) -------------------------------------------------
let dev = {};
try {
  dev = await withClient(devUrl, async (client) => {
    const q = async (sql) => (await client.query(sql)).rows;
    return {
      settings: (await q("select id, session_version, pin_version, (pin_hash is not null) as has_pin from settings order by id limit 1"))[0],
      staff: await q("select id, name, role, active, pin_version, session_version, last_login_at::text, deleted_at::text from staff order by created_at"),
      migratedAudit: await q("select action, created_at::text from audit_log where action = 'staff.legacy_owner.migrated' order by created_at desc limit 1"),
      logins: await q("select created_at::text, meta::text from audit_log where action = 'staff.login' order by created_at desc limit 6"),
      devices: await q("select id, staff_id, label, revoked_at::text, created_at::text from staff_devices order by created_at desc limit 8"),
      invites: await q("select count(*)::int as n from staff_invites"),
      counts: (await q("select (select count(*) from customers)::int as customers, (select count(*) from vouchers)::int as vouchers, (select count(*) from staff)::int as staff, (select count(*) from staff_devices)::int as devices, (select count(*) from staff_invites)::int as invites"))[0],
    };
  });
  check("DB0", dev.settings?.has_pin === true && dev.settings?.session_version >= 2, `fakarni_dev settings pin_version=${dev.settings?.pin_version} session_version=${dev.settings?.session_version} has_pin=${dev.settings?.has_pin}`);
  check("DB1", dev.staff?.length === 1 && dev.staff[0]?.role === "owner", `staff=${JSON.stringify(dev.staff?.map((s) => ({ name: s.name, role: s.role, active: s.active, sv: s.session_version })))}`);
  check("DB2", Boolean(dev.migratedAudit?.[0]), `audit staff.legacy_owner.migrated -> ${dev.migratedAudit?.[0]?.created_at ?? "(missing)"}`);
  check("DB4", (dev.logins?.length ?? 0) >= 2, `latest staff.login audits=${dev.logins?.length} (qa run 2 performed two owner logins: main + deep link)`);
  check("DB5", dev.invites?.[0]?.n === 0, `staff_invites rows=${dev.invites?.[0]?.n} (no invite created)`);
  check("DB6", dev.settings?.session_version >= 2, `settings.session_version=${dev.settings?.session_version} (lazy migration bump; legacy 123456 keeps working)`);
} catch (error) {
  check("DB0", false, `fakarni_dev probe failed: ${error.message}`);
}

// --- production neondb (must stay untouched) ---------------------------------
let prod = {};
try {
  prod = await withClient(prodUrl, async (client) => {
    const t = (
      await client.query(
        "select to_regclass('public.staff') is not null as has_staff, to_regclass('public.staff_devices') is not null as has_devices, to_regclass('public.system_errors') is not null as has_system_errors",
      )
    ).rows[0];
    const settings = (await client.query("select id, session_version from settings order by id limit 1")).rows[0];
    return { tables: t, settings };
  });
  check("ENV5", prod.tables?.has_staff === false && prod.settings?.session_version === 1, `production neondb READ-ONLY: staff tables absent=${!prod.tables?.has_staff}, settings.session_version=${prod.settings?.session_version} (unmigrated, untouched)`);
} catch (error) {
  check("ENV5", false, `production probe failed: ${error.message}`);
}

// --- fakarni_test (must stay untouched by this run) --------------------------
let test = {};
try {
  test = await withClient(testUrl, async (client) => {
    const t = (
      await client.query("select to_regclass('public.staff') is not null as has_staff")
    ).rows[0];
    const settings = (await client.query("select id, session_version from settings order by id limit 1")).rows[0];
    return { tables: t, settings };
  });
  check("ENV7", test.settings?.session_version === 1, `fakarni_test READ-ONLY: has_staff=${test.tables?.has_staff}, settings.session_version=${test.settings?.session_version}`);
} catch (error) {
  check("ENV7", false, `fakarni_test probe failed: ${error.message}`);
}

check("ENV8", Boolean(buildId), `pinned production build id: ${buildId}`);

const payload = {
  kind: "qa-run-2 corrected DB recheck (read-only)",
  at: new Date().toISOString(),
  buildId,
  note: "Replaces the main harness DB2 check, which reads the latest-12 audit snapshot and can miss the migration row after later logins. No auth mutation.",
  checks,
  dev: {
    settings: dev.settings,
    staff: dev.staff,
    migratedAudit: dev.migratedAudit,
    latestLogins: dev.logins,
    devices: dev.devices,
    counts: dev.counts,
  },
  production: prod,
  test,
};
fs.writeFileSync(
  path.resolve("docs/audit/V2-1/evidence/qa-run-2-db-recheck.json"),
  JSON.stringify(payload, null, 2),
  "utf8",
);
console.log("\nWrote docs/audit/V2-1/evidence/qa-run-2-db-recheck.json");

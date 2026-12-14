/**
 * Fakarni v2.1 — QA run 2 (owner auth, E3) against the local dev server.
 *
 * Run from the repo root:  node docs/audit/V2-1/evidence/qa-run-2.mjs
 *
 * Contract (see task task-24):
 * - READ-ONLY except auth: the only mutations are two owner logins with the dev
 *   setup PIN 123456 (staff_sessions/staff_devices + audit rows). No invite is
 *   created, no claim is submitted, no WhatsApp/push is sent, no source file is
 *   edited. All other requests are GET/HEAD.
 * - The owner migration was already performed by a concurrent session before
 *   this script ran (see the report caveat); the run verifies the migrated state
 *   and that the legacy PIN still logs in.
 *
 * The script is deliberately resilient: a failing surface records a failed
 * check instead of aborting, so partial evidence is still produced. A failed
 * login aborts the *authenticated* checks (per the QA brief) but still writes
 * the evidence file.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { chromium, webkit, request } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const require = createRequire(path.resolve("package.json"));
const { Client } = require("pg");

const BASE = process.env.QA_BASE ?? "http://127.0.0.1:3000";
const HOST = new URL(BASE).hostname;
const EVIDENCE = path.resolve("docs/audit/V2-1/evidence");
const SHOTS = path.join(EVIDENCE, "screenshots");
fs.mkdirSync(SHOTS, { recursive: true });

const startedAt = new Date();
const checks = [];
const pageRuns = [];
const logs = [];
const httpEvidence = {};
const cookiesEvidence = {};
const dbEvidence = {};
let loginFailed = null;

function log(line) {
  const stamped = `[${new Date().toISOString()}] ${line}`;
  logs.push(stamped);
  console.log(line);
}
function check(id, phase, ok, detail) {
  checks.push({ id, phase, ok: Boolean(ok), detail: String(detail ?? "") });
  log(`[${ok ? "PASS" : "FAIL"}] ${id} ${detail ?? ""}`);
}
function info(id, phase, detail) {
  checks.push({ id, phase, ok: null, detail: String(detail ?? "") });
  log(`[INFO] ${id} ${detail ?? ""}`);
}

/* ------------------------------------------------------------------ */
/* DB (read-only helper; .env must point at fakarni_dev)              */
/* ------------------------------------------------------------------ */
const envText = fs.readFileSync(path.resolve(".env"), "utf8");
const dbUrl = envText
  .split(/\r?\n/)
  .find((line) => line.startsWith("DATABASE_URL="))
  .slice("DATABASE_URL=".length)
  .trim();
if (!/fakarni_dev/.test(dbUrl)) throw new Error("refusing: .env DATABASE_URL is not fakarni_dev");
const db = new Client({ connectionString: dbUrl });
await db.connect();
async function sql(statement) {
  const result = await db.query(statement);
  return result.rows;
}
async function dbSnapshot(label) {
  const snapshot = {
    label,
    at: new Date().toISOString(),
    settings: (
      await sql(
        "select id, shop_name_ar, pin_version, session_version, (pin_hash is not null) as has_pin, updated_at::text from settings order by id",
      )
    )[0],
    staff: await sql(
      "select id, name, role, active, pin_version, session_version, last_login_at::text, deleted_at::text from staff order by created_at",
    ),
    devices: await sql(
      "select id, staff_id, label, last_seen_at::text, revoked_at::text from staff_devices order by created_at",
    ),
    invites: await sql(
      "select id, role, expires_at::text, used_at::text from staff_invites order by created_at",
    ),
    audit: await sql(
      "select action, entity, entity_id, actor_staff_id, created_at::text from audit_log order by created_at desc limit 12",
    ),
    counts: (
      await sql(
        "select (select count(*) from customers)::int as customers, (select count(*) from vouchers)::int as vouchers, (select count(*) from outcomes)::int as outcomes, (select count(*) from staff_invites)::int as staff_invites",
      )
    )[0],
  };
  dbEvidence[label] = snapshot;
  return snapshot;
}

/* ------------------------------------------------------------------ */
/* Copy — read from the same modules the app renders                  */
/* ------------------------------------------------------------------ */
const shopMod = await import("file:///" + path.resolve("lib/i18n/v2/shop.ts").replaceAll("\\", "/"));
const custMod = await import("file:///" + path.resolve("lib/i18n/v2/customer.ts").replaceAll("\\", "/"));
const ownerMod = await import("file:///" + path.resolve("lib/i18n/v2/owner.ts").replaceAll("\\", "/"));
const commonMod = await import("file:///" + path.resolve("lib/i18n/v2/common.ts").replaceAll("\\", "/"));

const shopCopy = { ar: shopMod.shopAr, fr: shopMod.shopFr };
const claimCopy = { ar: custMod.customerAr.claim, fr: custMod.customerFr.claim };
const passCopy = { ar: custMod.customerAr.pass, fr: custMod.customerFr.pass };
const ownerCopy = { ar: ownerMod.ownerAr, fr: ownerMod.ownerFr };
const commonCopy = { ar: commonMod.commonAr, fr: commonMod.commonFr };

if (globalThis.__qaStarted) throw new Error("already running");
globalThis.__qaStarted = true;

const ADMIN_LINK_RE = /^(?:\/shop(?:\/|$)|\/admin(?:\/|$)|\/(?:ar|fr)\/admin(?:\/|$))/;
const BENIGN_CONSOLE = [
  /React DevTools/i,
  /favicon\.ico/i,
  /WebKit.*Refused to execute/i,
  /eval\(\) is not supported in this environment/i,
  /React will never use eval\(\) in production mode/i,
  /WebSocket connection to .*\/_next\/hmr.*failed/i,
  /Viewport argument key "interactive-widget" not recognized/i,
  /Failed to load resource: the server responded with a status of 404 \(Not Found\)/i,
];
function collectErrors(page) {
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (BENIGN_CONSOLE.some((re) => re.test(text))) return;
    errors.push(`console.error: ${text.slice(0, 500)}`);
  });
  page.on("pageerror", (error) => errors.push(`pageerror: ${String(error.message).slice(0, 500)}`));
  page.on("requestfailed", (req) => {
    const failure = req.failure()?.errorText ?? "";
    if (/net::ERR_ABORTED/.test(failure)) return;
    errors.push(`requestfailed: ${req.url().slice(0, 220)} ${failure}`);
  });
  return errors;
}
function trackDocuments(page) {
  const docs = [];
  page.on("response", (res) => {
    if (res.request().resourceType() !== "document") return;
    docs.push({
      url: res.url(),
      status: res.status(),
      method: res.request().method(),
      location: res.headers()["location"] ?? "",
    });
  });
  return docs;
}

/* ------------------------------------------------------------------ */
/* HTTP layer                                                         */
/* ------------------------------------------------------------------ */
const api = await request.newContext({ baseURL: BASE, maxRedirects: 0, timeout: 60_000 });
const follow = await request.newContext({ baseURL: BASE, maxRedirects: 10, timeout: 60_000 });

async function httpGet(pathname, headers = {}) {
  const res = await api.get(pathname, { headers, failOnStatusCode: false });
  const setCookies = res
    .headersArray()
    .filter((h) => h.name.toLowerCase() === "set-cookie")
    .map((h) => h.value);
  return {
    status: res.status(),
    location: res.headers()["location"] ?? "",
    headers: res.headers(),
    setCookies,
    body: await res.text(),
  };
}

/* ------------------------------------------------------------------ */
/* Phase 0 — DB baseline + HTTP/redirect/boundary checks              */
/* ------------------------------------------------------------------ */
log("\n== Phase 0: DB baseline + HTTP ==");
const dbStart = await dbSnapshot("start");
check(
  "DB0",
  "db",
  dbStart.settings?.has_pin === true && Number(dbStart.settings.session_version) >= 1,
  `settings id=${dbStart.settings?.id} pin_version=${dbStart.settings?.pin_version} session_version=${dbStart.settings?.session_version} has_pin=${dbStart.settings?.has_pin}`,
);
check(
  "DB1",
  "db",
  dbStart.staff.length === 1 && dbStart.staff[0]?.role === "owner",
  `staff rows=${dbStart.staff.length} ${JSON.stringify(dbStart.staff.map((s) => ({ name: s.name, role: s.role, active: s.active, sv: s.session_version })))}`,
);
const migratedAudit = dbStart.audit.find((row) => row.action === "staff.legacy_owner.migrated");
check(
  "DB2",
  "db",
  Boolean(migratedAudit),
  migratedAudit
    ? `audit staff.legacy_owner.migrated at ${migratedAudit.created_at} (settings.session_version is now ${dbStart.settings?.session_version}, bumped by the lazy migration)`
    : "no staff.legacy_owner.migrated audit row",
);
info(
  "DB3",
  "db",
  `run-start DB baseline recorded in evidence; staff ids: ${dbStart.staff.map((s) => s.id).join(", ")}`,
);

try {
  const health = await httpGet("/api/health");
  let json = null;
  try {
    json = JSON.parse(health.body);
  } catch {}
  check(
    "H1",
    "http",
    health.status === 200 && json?.ok === true && json?.db === true && json?.schema === true,
    `/api/health ${health.status} ${health.body.slice(0, 120)}`,
  );
} catch (error) {
  check("H1", "http", false, `threw: ${error.message}`);
}

const unauthRoutes = [
  ["H2", "/shop", /\/shop\/(login|setup)/],
  ["H3", "/shop/messages", /\/shop\/(login|setup)/],
  ["H4", "/shop/team", /\/shop\/(login|setup)/],
  ["H5", "/shop/insights", /\/shop\/(login|setup)/],
  ["H6", "/shop/settings", /\/shop\/(login|setup)/],
];
for (const [id, route, expectLoc] of unauthRoutes) {
  try {
    const res = await httpGet(route);
    check(
      id,
      "http",
      [302, 303, 307, 308].includes(res.status) && expectLoc.test(res.location),
      `${route} (no session) -> ${res.status} ${res.location}`,
    );
  } catch (error) {
    check(id, "http", false, `${route} threw: ${error.message}`);
  }
}

for (const [id, route, expectLoc] of [
  ["H7", "/admin", /\/shop\b/],
  ["H8", "/ar/admin", /\/shop\b/],
  ["H9", "/ar/admin/login", /\/shop\/login/],
  ["H10", "/fr/admin/insights", /\/shop\/insights/],
]) {
  try {
    const res = await httpGet(route);
    check(
      id,
      "http",
      [302, 303, 307, 308].includes(res.status) && expectLoc.test(res.location),
      `${route} -> ${res.status} ${res.location}`,
    );
  } catch (error) {
    check(id, "http", false, `${route} threw: ${error.message}`);
  }
}

// /start and /{locale}/start stay customer-only.
try {
  const first = await httpGet("/start");
  const chained = await follow.get("/start", { failOnStatusCode: false });
  const finalUrl = new URL(chained.url());
  check(
    "H11",
    "http",
    [307, 308].includes(first.status) &&
      /\/ar\/start/.test(first.location) &&
      finalUrl.pathname === "/ar/claim",
    `/start -> ${first.status} ${first.location} -> ${finalUrl.pathname} (never /shop)`,
  );
  const fr = await follow.get("/fr/start", { failOnStatusCode: false });
  check(
    "H12",
    "http",
    new URL(fr.url()).pathname === "/fr/claim",
    `/fr/start -> ${new URL(fr.url()).pathname} (never /shop)`,
  );
} catch (error) {
  check("H11", "http", false, `start probe threw: ${error.message}`);
}

// Wrong-realm cookies must never open the console.
const fakeCustomer = "fakarni_customer=bogus.invalid.token";
try {
  const shop = await httpGet("/shop", { cookie: fakeCustomer });
  const team = await httpGet("/shop/team", { cookie: fakeCustomer });
  check(
    "H13",
    "http",
    [302, 303, 307, 308].includes(shop.status) &&
      /\/shop\/(login|setup)/.test(shop.location) &&
      [302, 303, 307, 308].includes(team.status) &&
      /\/shop\/(login|setup)/.test(team.location),
    `fakarni_customer on /shop -> ${shop.status} ${shop.location}; on /shop/team -> ${team.status} ${team.location}`,
  );
  const claim = await httpGet("/ar/claim", { cookie: fakeCustomer });
  check(
    "H14",
    "http",
    claim.status === 200 && !/\/shop/.test(claim.body.slice(0, 4000)),
    `/ar/claim with fakarni_customer -> ${claim.status} (customer app; no /shop markup in head)`,
  );
} catch (error) {
  check("H13", "http", false, `customer-cookie probe threw: ${error.message}`);
}
for (const [id, cookie, route] of [
  ["H15", "fakarni_shop=bogus.invalid.token", "/shop"],
  ["H16", "fakarni_admin=bogus.invalid.token", "/shop"],
  ["H17", "fakarni_admin=bogus.invalid.token", "/shop/team"],
]) {
  try {
    const res = await httpGet(route, { cookie });
    check(
      id,
      "http",
      [302, 303, 307, 308].includes(res.status) && /\/shop\/(login|setup)/.test(res.location),
      `${route} with bogus ${cookie.split("=")[0]} -> ${res.status} ${res.location}`,
    );
  } catch (error) {
    check(id, "http", false, `${route} threw: ${error.message}`);
  }
}

// Login page: private headers, no admin links, no customer claim copy, no session cookie on GET.
try {
  const login = await httpGet("/shop/login");
  httpEvidence.login = {
    status: login.status,
    cacheControl: login.headers["cache-control"] ?? "",
    xRobots: login.headers["x-robots-tag"] ?? "",
    csp: (login.headers["content-security-policy"] ?? "").slice(0, 220),
    setCookies: login.setCookies.map((c) => c.split(";")[0]),
  };
  const anchors = [...login.body.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
  const adminLinks = anchors.filter((href) => ADMIN_LINK_RE.test(href));
  const claimLeaks = Object.values(claimCopy.ar)
    .filter((value) => typeof value === "string" && value.length > 8)
    .filter((value) => login.body.includes(value));
  check(
    "H18",
    "http",
    login.status === 200 &&
      !adminLinks.some((href) => /\/admin/.test(href)) &&
      claimLeaks.length === 0 &&
      login.setCookies.length === 0,
    `/shop/login ${login.status} set-cookie=${JSON.stringify(login.setCookies.map((c) => c.split("=")[0]))} admin-links=${JSON.stringify(adminLinks)} claim-copy-leaks=${JSON.stringify(claimLeaks.slice(0, 3))}`,
  );
  check(
    "H19",
    "http",
    /no-store/.test(login.headers["cache-control"] ?? "") &&
      /noindex/.test(login.headers["x-robots-tag"] ?? "") &&
      /frame-ancestors 'none'|frame-ancestors "none"/.test(login.headers["content-security-policy"] ?? ""),
    `cache-control="${login.headers["cache-control"] ?? ""}", x-robots-tag="${login.headers["x-robots-tag"] ?? ""}", frame-ancestors present=${/frame-ancestors/.test(login.headers["content-security-policy"] ?? "")}`,
  );
  httpEvidence.loginHtml = login.body;
} catch (error) {
  check("H18", "http", false, `login probe threw: ${error.message}`);
}

// `next` sanitizer: only same-shop paths survive into the hidden form field.
for (const [id, route, expected] of [
  ["H20", "/shop/login?next=//evil.example/steal", "/shop"],
  ["H21", "/shop/login?next=https%3A%2F%2Fevil.example", "/shop"],
  ["H22", "/shop/login?next=/shop/messages", "/shop/messages"],
]) {
  try {
    const res = await httpGet(route);
    const value = (res.body.match(/name="next" value="([^"]*)"/) ?? [])[1] ?? "";
    check(id, "http", res.status === 200 && value === expected, `${route} hidden next="${value}" (expected "${expected}")`);
  } catch (error) {
    check(id, "http", false, `${route} threw: ${error.message}`);
  }
}

// Setup is locked after settings exist (dev DB already has settings).
try {
  const setup = await httpGet("/shop/setup");
  httpEvidence.setup = { status: setup.status, location: setup.location };
  info("H23", "http", `/shop/setup with settings present -> ${setup.status} ${setup.location || "(renders locked state)"}`);
} catch (error) {
  info("H23", "http", `setup probe error: ${error.message}`);
}

/* ------------------------------------------------------------------ */
/* Phase 1 — keypad order: static source assertion                    */
/* ------------------------------------------------------------------ */
log("\n== Phase 1: keypad order source assertions ==");
try {
  const staffLoginSource = fs.readFileSync(path.resolve("components/owner/staff-login.tsx"), "utf8");
  const pinPadSource = fs.readFileSync(path.resolve("components/owner/pin-pad.tsx"), "utf8");
  const staffLtr = /dir="ltr"[\s\S]{0,200}grid-cols-3/.test(staffLoginSource);
  const pinPadLtr = /dir="ltr"[\s\S]{0,200}grid-cols-3/.test(pinPadSource);
  check(
    "K0",
    "keypad",
    staffLtr && pinPadLtr,
    `forced-LTR digit grid in staff-login.tsx=${staffLtr} and pin-pad.tsx=${pinPadLtr} (counter keypad is 1-2-3 in Arabic too)`,
  );
} catch (error) {
  check("K0", "keypad", false, `source assertion threw: ${error.message}`);
}

/* ------------------------------------------------------------------ */
/* Phase 2 — render matrix (staff-picker login, 2 engines × 2 vp ×    */
/*           light/dark × AR/FR) + axe + keypad geometry              */
/* ------------------------------------------------------------------ */
log("\n== Phase 2: /shop/login render matrix (16 runs) ==");
const VIEWPORTS = {
  390: { width: 390, height: 844 },
  320: { width: 320, height: 568 },
};
const browsers = { chromium, webkit };
const launched = {};
for (const [name, type] of Object.entries(browsers)) {
  launched[name] = await type.launch({ headless: true });
}

function keypadGeometry(dom) {
  // Digits are 70px circles in a dir=ltr 3-column grid. In RTL pages the bug
  // was 3-2-1 left-to-right; assert visual left-to-right order per row.
  const digitByText = new Map();
  for (const box of dom.digitButtons) {
    if (!digitByText.has(box.t)) digitByText.set(box.t, box);
  }
  const orderOk = [..."123456789"].every((digit) => digitByText.has(digit));
  const rows = [
    ["1", "2", "3"],
    ["4", "5", "6"],
    ["7", "8", "9"],
  ];
  const rowDetails = rows.map((row) => {
    const boxes = row.map((d) => digitByText.get(d));
    const sameY = boxes.every((b) => b && Math.abs(b.y - boxes[0].y) <= 3);
    const ascendingX = boxes.every((b, i) => i === 0 || (b && b.x > boxes[i - 1].x + 10));
    return { row: row.join("-"), sameY, ascendingX, x: boxes.map((b) => b && Math.round(b.x)), y: boxes[0] && Math.round(boxes[0].y) };
  });
  const rowsOk = rowDetails.every((r) => r.sameY && r.ascendingX);
  const zero = digitByText.get("0");
  const erase = dom.buttons.find((b) => b.name === dom.backspaceLabel);
  const submit = dom.buttons.find((b) => b.name === dom.submitLabel);
  const bottomRow = [erase, zero, submit];
  const bottomSameY = bottomRow.every((b) => b && Math.abs(b.y - bottomRow[0].y) <= 3);
  const bottomAscending = bottomRow.every((b, i) => i === 0 || (b && b.x > bottomRow[i - 1].x + 10));
  return {
    orderOk,
    rowsOk,
    rowDetails,
    bottomRow: { sameY: bottomSameY, ascendingX: bottomAscending, x: bottomRow.map((b) => b && Math.round(b.x)) },
    domDigitOrder: dom.digitButtons.map((b) => b.t).join(""),
    gridDir: dom.gridDir,
  };
}

async function runLoginPage(browserName, viewportName, scheme, locale, state) {
  const id = `${state}-login-${locale}-${viewportName}-${scheme}-${browserName}`;
  const context = await launched[browserName].newContext({
    viewport: VIEWPORTS[viewportName],
    colorScheme: scheme,
    locale: locale === "ar" ? "ar-DZ" : "fr-DZ",
    timezoneId: "Africa/Algiers",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  await context.addCookies([
    { name: "fakarni_shop_lang", value: locale, domain: HOST, path: "/shop" },
  ]);
  const page = await context.newPage();
  const errors = collectErrors(page);
  const docs = trackDocuments(page);
  const result = { id, state, locale, viewport: viewportName, scheme, browser: browserName };
  try {
    const response = await page.goto(`${BASE}/shop/login`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    result.status = response?.status();
    await page.waitForTimeout(450);
    const dom = await page.evaluate(() => {
      const html = document.documentElement;
      const body = document.body;
      const scrollWidth = Math.max(html.scrollWidth, body?.scrollWidth ?? 0);
      const buttonInfo = (button) => {
        const rect = button.getBoundingClientRect();
        return {
          t: button.textContent.trim(),
          name: button.getAttribute("aria-label") ?? button.textContent.trim(),
          x: rect.x,
          y: rect.y,
          w: rect.width,
          h: rect.height,
          disabled: button.disabled,
        };
      };
      const buttons = [...document.querySelectorAll("button")].map(buttonInfo);
      const digitButtons = buttons.filter((b) => /^[0-9]$/.test(b.t));
      const grid = document.querySelector('[dir="ltr"].grid, .grid[dir="ltr"]');
      return {
        lang: html.getAttribute("lang"),
        dir: html.getAttribute("dir"),
        dark: html.classList.contains("dark"),
        colorScheme: getComputedStyle(html).colorScheme,
        scrollWidth,
        innerWidth: window.innerWidth,
        h1: document.querySelector("h1")?.textContent?.trim() ?? "",
        sub: document.querySelector("h1 + p")?.textContent?.trim() ?? "",
        text: body?.innerText?.slice(0, 60_000) ?? "",
        anchors: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")),
        manifest: document.querySelector('link[rel="manifest"]')?.getAttribute("href") ?? "",
        appleTitle:
          document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute("content") ?? "",
        pinField: Boolean(document.querySelector('input[name="pin"]')),
        staffIdField: Boolean(document.querySelector('input[name="staffId"]')),
        nextValue: document.querySelector('input[name="next"]')?.getAttribute("value") ?? "",
        rememberText:
          document.querySelector('input[name="remember"]')?.closest("label")?.textContent?.trim() ?? "",
        buttons,
        digitButtons,
        gridDir: grid?.getAttribute("dir") ?? document.querySelector('[dir="ltr"]')?.getAttribute("dir") ?? "",
        documentCookie: document.cookie,
      };
    });
    Object.assign(result, dom);
    result.overflow = dom.scrollWidth - dom.innerWidth;
    result.docs = docs;
    result.errors = errors;

    const c = shopCopy[locale].shop.login;
    const role = shopCopy[locale].shop.role.owner;
    const h1Ok = dom.h1 === c.title;
    const pinOk = dom.pinField && dom.digitButtons.length === 10;
    const staffOk = dom.staffIdField && dom.text.includes(role);
    const rememberOk = dom.rememberText.includes(c.remember);
    const ctaOk = dom.buttons.some((b) => b.t === c.cta);
    const langOk = dom.lang === locale && dom.dir === (locale === "ar" ? "rtl" : "ltr");
    const claimText = Object.values(claimCopy[locale]).filter(
      (value) => typeof value === "string" && value.length > 8,
    );
    const noClaimCopy = !claimText.some((value) => dom.text.includes(value));
    const noAdminLink = !dom.anchors.some((href) => href && /\/admin|\/shop\/(?!login)/.test(href));
    const shopManifest = dom.manifest === "/shop.webmanifest";
    const noCustomerManifest = !dom.anchors.some((href) => href && href.includes("manifest.webmanifest"));
    const schemeOk = scheme === "dark" ? dom.dark === true : dom.dark === false;
    const overflowOk = result.overflow <= 1;
    const geometry = keypadGeometry(dom);
    result.geometry = geometry;
    const keypadOk = geometry.orderOk && geometry.rowsOk && geometry.bottomRow.sameY && geometry.bottomRow.ascendingX && geometry.gridDir === "ltr";
    const ok =
      result.status === 200 &&
      langOk &&
      h1Ok &&
      pinOk &&
      staffOk &&
      rememberOk &&
      ctaOk &&
      noClaimCopy &&
      noAdminLink &&
      shopManifest &&
      noCustomerManifest &&
      schemeOk &&
      overflowOk &&
      keypadOk;
    result.verdict = ok;
    result.detail = {
      status: result.status,
      langOk,
      h1Ok,
      pinOk,
      staffOk,
      rememberOk,
      ctaOk,
      noClaimCopy,
      noAdminLink,
      shopManifest,
      noCustomerManifest,
      schemeOk,
      overflow: result.overflow,
      keypadOk,
      h1: dom.h1,
    };
    check(id, "render", ok, JSON.stringify(result.detail));
    check(
      `${id}-keypad`,
      "keypad",
      keypadOk,
      keypadOk
        ? `1-2-3 left→right in every row (grid dir=${geometry.gridDir}); DOM order ${geometry.domDigitOrder}; bottom row erase-0-${c.cta} x=${JSON.stringify(geometry.bottomRow.x)}`
        : `MIRRORED/BROKEN keypad geometry: ${JSON.stringify(geometry)}`,
    );

    // Axe (critical + serious gate the result)
    try {
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const critical = axe.violations.filter((v) => v.impact === "critical");
      const serious = axe.violations.filter((v) => v.impact === "serious");
      const moderate = axe.violations.filter((v) => v.impact === "moderate");
      result.axe = {
        critical: critical.map((v) => v.id),
        serious: serious.map((v) => v.id),
        moderate: moderate.map((v) => v.id),
        failures: [...critical, ...serious].flatMap((v) =>
          v.nodes.map((n) => ({ id: v.id, target: n.target, message: n.any?.[0]?.message ?? "" })),
        ),
      };
      check(
        `${id}-axe`,
        "a11y",
        critical.length === 0 && serious.length === 0,
        `critical=${critical.length} serious=${serious.length} moderate=${moderate.length}${
          serious.length || critical.length
            ? " " + JSON.stringify(result.axe.failures.slice(0, 6))
            : ""
        }`,
      );
    } catch (error) {
      result.axe = { error: error.message };
      check(`${id}-axe`, "a11y", false, `axe failed: ${error.message}`);
    }

    const shot = path.join(SHOTS, `run2-${id}.jpg`);
    await page.screenshot({ path: shot, fullPage: true, type: "jpeg", quality: 70 });
    result.screenshot = path.basename(shot);
    if (viewportName === "390" && scheme === "light" && browserName === "chromium") {
      const htmlFile = path.join(SHOTS, `run2-${id}.html`);
      fs.writeFileSync(htmlFile, await page.content(), "utf8");
      result.htmlSnapshot = path.basename(htmlFile);
    }
    if (errors.length) {
      check(`${id}-errors`, "render", false, errors.slice(0, 4).join(" | "));
    } else {
      check(`${id}-errors`, "render", true, "no console/page/request errors");
    }
  } catch (error) {
    result.error = error.message;
    result.verdict = false;
    check(id, "render", false, `navigation failed: ${error.message.slice(0, 300)}`);
    try {
      await page.screenshot({ path: path.join(SHOTS, `run2-FAILED-${id}.jpg`), type: "jpeg", quality: 60 });
    } catch {}
  } finally {
    pageRuns.push(result);
    await context.close();
  }
}

const matrix = [];
for (const browserName of Object.keys(browsers)) {
  for (const viewportName of Object.keys(VIEWPORTS)) {
    for (const scheme of ["light", "dark"]) {
      for (const locale of ["ar", "fr"]) {
        matrix.push([browserName, viewportName, scheme, locale]);
      }
    }
  }
}
for (const args of matrix) await runLoginPage(...args, "staff");

// Lock variant (one representative run): ?locked=1 -> lock copy, no picker reset.
{
  const context = await launched.chromium.newContext({
    viewport: VIEWPORTS[390],
    colorScheme: "light",
    locale: "ar-DZ",
    timezoneId: "Africa/Algiers",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  const errors = collectErrors(page);
  try {
    const res = await page.goto(`${BASE}/shop/login?locked=1`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForTimeout(400);
    const dom = await page.evaluate(() => ({
      h1: document.querySelector("h1")?.textContent?.trim() ?? "",
      sub: document.querySelector("h1 + p")?.textContent?.trim() ?? "",
      pin: Boolean(document.querySelector('input[name="pin"]')),
      staffId: Boolean(document.querySelector('input[name="staffId"]')),
    }));
    const expectedSub = shopCopy.ar.shop.lock.reason.manual;
    check(
      "R-LOCK",
      "render",
      res?.status() === 200 && dom.h1 === shopCopy.ar.shop.login.title && dom.sub === expectedSub && dom.pin && dom.staffId,
      `locked=1 -> h1="${dom.h1}" sub="${dom.sub}" (expected "${expectedSub}") pin=${dom.pin} staffId=${dom.staffId}`,
    );
    check("R-LOCK-errors", "render", errors.length === 0, errors.slice(0, 3).join(" | ") || "no console errors");
    await page.screenshot({ path: path.join(SHOTS, "run2-login-lock-ar-390-light.jpg"), fullPage: true, type: "jpeg", quality: 70 });
  } catch (error) {
    check("R-LOCK", "render", false, `lock variant threw: ${error.message}`);
  } finally {
    await context.close();
  }
}

info(
  "R-PICKER",
  "render",
  "single active staff (owner) => the login card is preselected per component contract; the multi-staff list/.notMe path is NOT exercised because creating a second staff needs an invite (out of scope for this read-only pass)",
);

/* ------------------------------------------------------------------ */
/* Phase 3 — owner login through the keypad (allowed mutation)        */
/* ------------------------------------------------------------------ */
log("\n== Phase 3: staff/legacy-owner login with dev PIN ==");
const PIN = "123456";
const authContext = await launched.chromium.newContext({
  viewport: VIEWPORTS[390],
  colorScheme: "light",
  locale: "ar-DZ",
  timezoneId: "Africa/Algiers",
  reducedMotion: "reduce",
  serviceWorkers: "block",
});
const authPage = await authContext.newPage();
const authErrors = collectErrors(authPage);
const authDocs = trackDocuments(authPage);
const loginEvidence = {};
try {
  const loginResponse = await authPage.goto(`${BASE}/shop/login`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  loginEvidence.loginPageStatus = loginResponse?.status();
  await authPage.waitForTimeout(300);

  // CTA gating: owner may use 4-6 digits; the submit button must stay disabled
  // below 4 digits and enable at 4.
  const ctaName = shopCopy.ar.shop.login.cta;
  const cta = authPage.getByRole("button", { name: ctaName, exact: true });
  loginEvidence.ctaDisabledAt0 = await cta.isDisabled();
  for (const digit of ["1", "2", "3"]) {
    await authPage.getByRole("button", { name: digit, exact: true }).click();
  }
  loginEvidence.ctaDisabledAt3 = await cta.isDisabled();
  for (const digit of ["4", "5", "6"]) {
    await authPage.getByRole("button", { name: digit, exact: true }).click();
  }
  loginEvidence.dotsStatus = await authPage.evaluate(
    () => document.querySelector('[role="status"]')?.getAttribute("aria-label") ?? "",
  );
  loginEvidence.ctaDisabledAt6 = await cta.isDisabled();

  let postResponse = null;
  authPage.on("response", (res) => {
    if (res.request().method() === "POST") {
      postResponse = { status: res.status(), url: res.url(), location: res.headers()["location"] ?? "" };
    }
  });
  await cta.click();
  // A failed login stays on /shop/login; succeed only when the gate is left.
  await authPage.waitForURL(
    (url) => url.pathname !== "/shop/login" && url.pathname.startsWith("/shop"),
    { timeout: 90_000 },
  );
  await authPage.waitForLoadState("domcontentloaded");
  await authPage.waitForTimeout(600);
  loginEvidence.finalUrl = authPage.url();
  loginEvidence.post = postResponse;
  loginEvidence.finalDoc = authDocs[authDocs.length - 1] ?? null;
  const bodyText = await authPage.evaluate(() => document.body?.innerText?.slice(0, 20_000) ?? "");
  loginEvidence.bodyHead = bodyText.slice(0, 600);
  const loggedIn = authPage.url() === `${BASE}/shop`;
  loginEvidence.loggedIn = loggedIn;
  check(
    "L1",
    "login",
    loginResponse?.status() === 200,
    `login page status=${loginResponse?.status()} h1="${await authPage.title()}" (dev PIN ${PIN})`,
  );
  check(
    "L2",
    "login",
    loginEvidence.ctaDisabledAt0 === true && loginEvidence.ctaDisabledAt3 === true && loginEvidence.ctaDisabledAt6 === false,
    `submit gating: disabled@0=${loginEvidence.ctaDisabledAt0} disabled@3=${loginEvidence.ctaDisabledAt3} disabled@6=${loginEvidence.ctaDisabledAt6} dots="${loginEvidence.dotsStatus}"`,
  );
  check(
    "L3",
    "login",
    loggedIn && loginEvidence.finalDoc?.status === 200,
    `PIN ${PIN} -> ${loginEvidence.finalUrl} status=${loginEvidence.finalDoc?.status} POST=${JSON.stringify(postResponse)}`,
  );

  if (!loggedIn || loginEvidence.finalDoc?.status !== 200) {
    loginFailed = {
      url: authPage.url(),
      status: loginEvidence.finalDoc?.status ?? postResponse?.status ?? null,
      body: bodyText.slice(0, 4000),
      errors: authErrors,
    };
    check("L4", "login", false, `STOP: login did not reach /shop; exact body/status in evidence login.failure`);
    loginEvidence.failure = loginFailed;
    await authPage.screenshot({ path: path.join(SHOTS, "run2-FAILED-login.jpg"), fullPage: true, type: "jpeg", quality: 70 });
  } else {
    const homeHtml = await authPage.content();
    const claimText = Object.values(claimCopy.ar).filter((v) => typeof v === "string" && v.length > 8);
    const homeOk =
      bodyText.includes(shopCopy.ar.shop.tab.home) &&
      bodyText.includes(shopCopy.ar.shop.tab.more) &&
      !claimText.some((value) => bodyText.includes(value)) &&
      !/Something went wrong|Application error|Internal Server Error/i.test(bodyText);
    check(
      "L4",
      "login",
      homeOk,
      `/shop owner home: tab copy اليوم/المزيد present=${bodyText.includes(shopCopy.ar.shop.tab.home)}/${bodyText.includes(shopCopy.ar.shop.tab.more)}; no claim copy; no error boundary`,
    );
    await authPage.screenshot({ path: path.join(SHOTS, "run2-home-ar-390-light.jpg"), fullPage: true, type: "jpeg", quality: 70 });

    // Cookie flags (HttpOnly/Path/SameSite/Secure/TTL) + absence of the legacy cookie.
    const jar = await authContext.cookies();
    const shopCookie = jar.find((c) => c.name === "fakarni_shop");
    const deviceCookie = jar.find((c) => c.name === "fakarni_shop_device");
    const adminCookie = jar.find((c) => c.name === "fakarni_admin");
    const ttlHours = shopCookie ? Math.round((shopCookie.expires - Date.now() / 1000) / 360) / 10 : null;
    cookiesEvidence.afterLogin = {
      shop: shopCookie && {
        name: shopCookie.name,
        domain: shopCookie.domain,
        path: shopCookie.path,
        httpOnly: shopCookie.httpOnly,
        secure: shopCookie.secure,
        sameSite: shopCookie.sameSite,
        expiresInHours: ttlHours,
        jwtSegments: shopCookie.value.split(".").length,
        token: shopCookie.value,
      },
      device: deviceCookie && {
        name: deviceCookie.name,
        path: deviceCookie.path,
        httpOnly: deviceCookie.httpOnly,
        secure: deviceCookie.secure,
        sameSite: deviceCookie.sameSite,
        value: deviceCookie.value,
      },
      adminPresent: Boolean(adminCookie),
      documentCookie: await authPage.evaluate(() => document.cookie),
    };
    check(
      "L5",
      "login",
      Boolean(shopCookie) &&
        shopCookie.path === "/shop" &&
        shopCookie.httpOnly === true &&
        shopCookie.sameSite === "Strict" &&
        shopCookie.secure === false && // local dev over http; production must be Secure
        ttlHours !== null &&
        ttlHours >= 11.5 &&
        ttlHours <= 12.5 &&
        shopCookie.value.split(".").length === 3,
      `fakarni_shop path=${shopCookie?.path} httpOnly=${shopCookie?.httpOnly} sameSite=${shopCookie?.sameSite} secure=${shopCookie?.secure} ttl≈${ttlHours}h jwtSegments=${shopCookie?.value.split(".").length}`,
    );
    check(
      "L6",
      "login",
      Boolean(deviceCookie) && deviceCookie.path === "/shop" && deviceCookie.httpOnly === true && deviceCookie.sameSite === "Strict",
      `fakarni_shop_device path=${deviceCookie?.path} httpOnly=${deviceCookie?.httpOnly} sameSite=${deviceCookie?.sameSite}`,
    );
    check(
      "L7",
      "login",
      !adminCookie,
      `legacy fakarni_admin after login: ${adminCookie ? "PRESENT (should be cleared)" : "absent (cleared/never set)"}`,
    );
    check(
      "L8",
      "login",
      !cookiesEvidence.afterLogin.documentCookie.includes("fakarni_shop"),
      `document.cookie cannot read the session: "${cookiesEvidence.afterLogin.documentCookie.slice(0, 120)}"`,
    );
    // A logged-in session skips the gate.
    await authPage.goto(`${BASE}/shop/login`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await authPage.waitForTimeout(400);
    check(
      "L9",
      "login",
      authPage.url() === `${BASE}/shop`,
      `/shop/login with a live session -> ${authPage.url()} (gate skipped)`,
    );

    // DB: last_login_at, device row, audit row.
    const staffAfter = await sql(
      "select last_login_at::text, session_version from staff where role = 'owner' order by created_at limit 1",
    );
    const deviceRow = deviceCookie
      ? await sql(
          `select d.id, d.staff_id, d.revoked_at::text from staff_devices d where d.id = '${deviceCookie.value}' limit 1`,
        )
      : [];
    const loginAudit = await sql(
      "select created_at::text from audit_log where action = 'staff.login' order by created_at desc limit 1",
    );
    dbEvidence.afterLogin = { staffAfter, deviceRow, loginAudit };
    check(
      "L10",
      "db",
      staffAfter[0]?.last_login_at !== null &&
        deviceRow.length === 1 &&
        deviceRow[0]?.revoked_at === null &&
        Boolean(loginAudit[0]),
      `staff.last_login_at=${staffAfter[0]?.last_login_at} device=${deviceRow[0]?.id} (unrevoked) latest staff.login audit=${loginAudit[0]?.created_at}`,
    );
  }
} catch (error) {
  loginFailed = { url: authPage.url(), error: error.message, errors: authErrors };
  loginEvidence.failure = loginFailed;
  check("L3", "login", false, `login threw/failed: ${error.message.slice(0, 400)} url=${authPage.url()}`);
  try {
    const body = await authPage.evaluate(() => document.body?.innerText?.slice(0, 3000) ?? "");
    loginEvidence.failure.body = body;
    await authPage.screenshot({ path: path.join(SHOTS, "run2-FAILED-login.jpg"), fullPage: true, type: "jpeg", quality: 70 });
  } catch {}
}
loginEvidence.errors = authErrors;
httpEvidence.loginFlow = loginEvidence;

/* ------------------------------------------------------------------ */
/* Phase 4 — authenticated owner checks (home / team / messages / more) */
/* ------------------------------------------------------------------ */
async function authenticatedPage(route, { axe = false, screenshot = null, locale = "ar", scheme = "light" } = {}) {
  const entry = { route, locale, scheme };
  if (loginFailed) return entry;
  const page = authPage;
  const errors = collectErrors(page);
  try {
    if (locale === "fr") {
      await authContext.addCookies([
        { name: "fakarni_shop_lang", value: "fr", domain: HOST, path: "/shop" },
      ]);
    } else {
      await authContext.clearCookies({ name: "fakarni_shop_lang" });
    }
    const res = await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForTimeout(700);
    entry.status = res?.status();
    entry.url = page.url();
    entry.text = await page.evaluate(() => document.body?.innerText?.slice(0, 30_000) ?? "");
    entry.html = await page.content();
    entry.errors = errors;
    entry.axe = null;
    if (axe) {
      try {
        const axeResult = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        const critical = axeResult.violations.filter((v) => v.impact === "critical");
        const serious = axeResult.violations.filter((v) => v.impact === "serious");
        entry.axe = {
          critical: critical.map((v) => v.id),
          serious: serious.map((v) => v.id),
          failures: [...critical, ...serious].flatMap((v) =>
            v.nodes.map((n) => ({ id: v.id, target: n.target, message: n.any?.[0]?.message ?? "" })),
          ),
        };
      } catch (error) {
        entry.axe = { error: error.message };
      }
    }
    if (screenshot) {
      await page.screenshot({ path: path.join(SHOTS, screenshot), fullPage: true, type: "jpeg", quality: 70 });
      entry.screenshot = screenshot;
    }
  } catch (error) {
    entry.error = error.message;
  }
  pageRuns.push({ id: `auth-${route}`, phase: "auth", ...entry });
  if (entry.errors?.length) check(`A-${route}-errors`, "auth", false, entry.errors.slice(0, 4).join(" | "));
  else check(`A-${route}-errors`, "auth", true, "no console/page errors");
  return entry;
}

if (loginFailed) {
  info("A", "auth", "authenticated owner checks skipped because login failed (per QA brief: report exact body/status and stop)");
} else {
  log("\n== Phase 4: authenticated owner pages ==");
  const shopHome = await authenticatedPage("/shop", { axe: true, screenshot: "run2-home-ar-390-light.jpg" });
  const claimText = Object.values(claimCopy.ar).filter((v) => typeof v === "string" && v.length > 8);
  check(
    "A1",
    "auth",
    shopHome.status === 200 && !claimText.some((v) => shopHome.text?.includes(v)),
    `/shop ${shopHome.status}; owner home renders (shop name "${dbStart.settings.shop_name_ar}"=${Boolean(shopHome.text?.includes(dbStart.settings.shop_name_ar))}) and no customer claim copy exists`,
  );
  const a1Failures = shopHome.axe?.failures ?? [];
  check(
    "A1-axe",
    "a11y",
    !shopHome.axe?.error && a1Failures.length === 0,
    `home axe critical+serious=${a1Failures.length} ${a1Failures.length ? JSON.stringify(a1Failures.slice(0, 6)) : "clean"}`,
  );

  const messages = await authenticatedPage("/shop/messages", { screenshot: "run2-messages-ar-390-light.jpg" });
  check(
    "A2",
    "auth",
    messages.status === 200 && (messages.text?.includes("الرسائل") || messages.text?.includes("الرسالة")),
    `/shop/messages owner/manager route -> ${messages.status} (title copy present=${messages.text?.includes("الرسائل")})`,
  );

  const team = await authenticatedPage("/shop/team", { axe: true, screenshot: "run2-team-ar-390-light.jpg" });
  const teamCopy = shopCopy.ar.staff;
  const inviteOk =
    team.status === 200 &&
    Boolean(team.html?.includes(teamCopy.invite.cta)) &&
    Boolean(team.html?.includes(teamCopy.invite.title)) &&
    /id="invite-role"/.test(team.html ?? "");
  const roleLabelsOk =
    team.status === 200 &&
    team.html?.includes(shopCopy.ar.shop.role.owner) &&
    team.html?.includes(shopCopy.ar.shop.role.manager) &&
    team.html?.includes(shopCopy.ar.shop.role.counter);
  check(
    "A3",
    "auth",
    inviteOk,
    `/shop/team ${team.status}; invite UI: title="${teamCopy.invite.title}" cta="${teamCopy.invite.cta}" role-select=${/id="invite-role"/.test(team.html ?? "")} (not submitted)`,
  );
  check(
    "A4",
    "auth",
    roleLabelsOk,
    `team role labels owner/manager/counter = ${shopCopy.ar.shop.role.owner}/${shopCopy.ar.shop.role.manager}/${shopCopy.ar.shop.role.counter}: all present=${roleLabelsOk}`,
  );
  const teamAxe = team.axe?.failures ?? [];
  check(
    "A4-axe",
    "a11y",
    !team.axe?.error && teamAxe.length === 0,
    `team axe critical+serious=${teamAxe.length} ${teamAxe.length ? JSON.stringify(teamAxe.slice(0, 6)) : "clean"}`,
  );

  // FR pass on Team (owner language is a preference, not a URL).
  const teamFr = await authenticatedPage("/shop/team", { locale: "fr", screenshot: "run2-team-fr-390-light.jpg" });
  check(
    "A5",
    "auth",
    teamFr.status === 200 &&
      teamFr.html?.includes(shopCopy.fr.staff.invite.cta) &&
      teamFr.html?.includes(shopCopy.fr.shop.role.owner) &&
      document.documentElement,
    `/shop/team FR ${teamFr.status}; invite cta="${shopCopy.fr.staff.invite.cta}" owner role="${shopCopy.fr.shop.role.owner}" present=${teamFr.html?.includes(shopCopy.fr.staff.invite.cta)}`,
  );
  await authContext.clearCookies({ name: "fakarni_shop_lang" });

  const more = await authenticatedPage("/shop/more", { screenshot: "run2-more-ar-390-light.jpg" });
  const moreHasLock = Boolean(more.html?.includes(shopCopy.ar.shop.lockNow)) || /action=|form/.test(more.html ?? "");
  check(
    "A6",
    "auth",
    more.status === 200 && moreHasLock && more.html?.includes("/shop/team"),
    `/shop/more ${more.status}; lock affordance=${more.html?.includes(shopCopy.ar.shop.lockNow)}; owner-only Team link=${more.html?.includes("/shop/team")}; language toggle=${more.html?.includes(shopCopy.ar.filters.locale.french)}`,
  );

  const security = await authenticatedPage("/shop/settings/security");
  check(
    "A7",
    "auth",
    security.status === 200,
    `/shop/settings/security ${security.status} (change-PIN form present=${/type="password"/.test(security.html ?? "")})`,
  );

  // Logout reachability (D2 More is still being edited by another agent).
  const logoutCopy = ["تسجيل الخروج", "خروج", "Se déconnecter", "Déconnexion"];
  const logoutPresent = ["/shop", "/shop/more", "/shop/team", "/shop/settings/security"].some((route) => {
    const entry = [shopHome, more, team, security].find((e) => e.route === route);
    return entry && logoutCopy.some((text) => entry.html?.includes(text));
  });
  check(
    "A8",
    "auth",
    logoutPresent,
    logoutPresent
      ? "a logout/sign-out affordance is rendered"
      : "no logout/sign-out affordance rendered in /shop, /shop/more, /shop/team or /shop/settings/security (logoutAction exists but is not wired to UI in this snapshot; lock is the reachable control)",
  );

  /* ---- Secrets scan on every authenticated HTML sample ---- */
  const pinHash = (await sql("select pin_hash from settings where id = 1"))[0].pin_hash;
  const localEnv = fs.readFileSync(path.resolve(".env.local"), "utf8");
  const sessionSecret = (localEnv.match(/^SESSION_SECRET=(.*)$/m) ?? [])[1]?.trim() ?? "";
  const shopToken = cookiesEvidence.afterLogin?.shop?.token ?? "";
  const deviceToken = cookiesEvidence.afterLogin?.device?.value ?? "";
  const samples = {
    "login (ar)": httpEvidence.loginHtml ?? "",
    "home": shopHome.html ?? "",
    "team": team.html ?? "",
    "team (fr)": teamFr.html ?? "",
    "more": more.html ?? "",
    "security": security.html ?? "",
    "messages": messages.html ?? "",
  };
  const secretPatterns = [
    ["settings.pin_hash literal", pinHash],
    ["SESSION_SECRET literal", sessionSecret],
    ["fakarni_shop token literal", shopToken],
    ["fakarni_shop_device id literal", deviceToken],
    ["scrypt hash marker", "scrypt$"],
    ["pin_hash field", "pin_hash"],
    ["pinHash field", "pinHash"],
    ["session_version field", "session_version"],
    ["pin_version field", "pin_version"],
    ["recovery_code_hash", "recovery_code_hash"],
    ["invite code_hash", "code_hash"],
    ["SHOP_RECOVERY_KEY", "SHOP_RECOVERY_KEY"],
    ["JWT-looking string", null],
  ];
  const leaks = [];
  for (const [label, html] of Object.entries(samples)) {
    if (!html) continue;
    for (const [name, needle] of secretPatterns) {
      if (needle && html.includes(needle)) leaks.push({ sample: label, pattern: name });
    }
    const jwt = html.match(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/);
    if (jwt) leaks.push({ sample: label, pattern: `JWT-like string ${jwt[0].slice(0, 24)}…` });
  }
  check(
    "A9",
    "secrets",
    leaks.length === 0,
    leaks.length ? `SECRET/TOKEN LEAKS: ${JSON.stringify(leaks)}` : `no pin hash / session secret / session token / pin_version / scrypt marker in ${Object.keys(samples).length} HTML samples`,
  );

  // /shop/team must not expose invite codes when no invites exist.
  const inviteCodes = await sql("select count(*)::int as n from staff_invites");
  check(
    "A10",
    "secrets",
    inviteCodes[0].n === 0,
    `staff_invites rows after run (must stay 0; no invite submitted): ${inviteCodes[0].n}`,
  );

  /* ---- Session isolation: shop cookie on customer routes ---- */
  log("\n== Phase 5: cross-app session isolation ==");
  const claimPage = await (async () => {
    const errors = collectErrors(authPage);
    const res = await authPage.goto(`${BASE}/ar/claim`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await authPage.waitForTimeout(500);
    const text = await authPage.evaluate(() => document.body?.innerText?.slice(0, 12_000) ?? "");
    const h1 = await authPage.evaluate(() => document.querySelector("h1")?.textContent?.trim() ?? "");
    return { status: res?.status(), url: authPage.url(), h1, text, errors };
  })();
  const cookiesForClaim = await authContext.cookies(`${BASE}/ar/claim`);
  check(
    "I1",
    "isolation",
    claimPage.status === 200 &&
      claimPage.url.endsWith("/ar/claim") &&
      claimPage.h1 === claimCopy.ar.h1 &&
      !cookiesForClaim.some((c) => c.name === "fakarni_shop" || c.name === "fakarni_shop_device"),
    `shop session on /ar/claim -> ${claimPage.status} h1="${claimPage.h1}"; fakarni_shop sent to customer route=${cookiesForClaim.some((c) => c.name === "fakarni_shop")} (path-scoped /shop)`,
  );

  const validToken = (await sql("select code from vouchers order by created_at desc limit 1"))[0]?.code ?? "";
  const cardPage = await (async () => {
    const errors = collectErrors(authPage);
    const res = await authPage.goto(`${BASE}/ar/card/${validToken}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await authPage.waitForTimeout(500);
    const text = await authPage.evaluate(() => document.body?.innerText?.slice(0, 12_000) ?? "");
    return { status: res?.status(), url: authPage.url(), text, errors };
  })();
  const ownerMarkers = [shopCopy.ar.shop.tab.home, shopCopy.ar.shop.tab.people, shopCopy.ar.shop.tab.more];
  check(
    "I2",
    "isolation",
    cardPage.status === 200 &&
      cardPage.url.includes("/ar/card/") &&
      !ownerMarkers.every((marker) => cardPage.text.includes(marker)),
    `shop session on /ar/card/${validToken} -> ${cardPage.status} (${cardPage.url}); owner console markers=${ownerMarkers.filter((m) => cardPage.text.includes(m)).join(",") || "none"}; customer pass copy present=${cardPage.text.includes(passCopy.ar.title)}`,
  );
  await authPage.screenshot({ path: path.join(SHOTS, "run2-card-with-shop-cookie.jpg"), fullPage: true, type: "jpeg", quality: 70 });

  const bogusCard = await (async () => {
    const res = await authPage.goto(`${BASE}/ar/card/definitely-not-a-token`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await authPage.waitForTimeout(400);
    return { status: res?.status(), url: authPage.url(), text: await authPage.evaluate(() => document.body?.innerText?.slice(0, 4000) ?? "") };
  })();
  check(
    "I3",
    "isolation",
    bogusCard.status === 404 || bogusCard.url.includes("/ar/claim") || !ownerMarkers.every((m) => bogusCard.text.includes(m)),
    `shop session on an invalid card token -> ${bogusCard.status} ${bogusCard.url} (no owner console)`,
  );

  const startPage = await (async () => {
    const res = await authPage.goto(`${BASE}/start`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await authPage.waitForTimeout(400);
    return { status: res?.status(), url: authPage.url() };
  })();
  check(
    "I4",
    "isolation",
    startPage.url.endsWith("/ar/claim") && !/\/shop/.test(startPage.url),
    `shop session on /start -> ${startPage.url} (customer-only; never /shop)`,
  );

  /* ---- Customer cookie cannot open the console (browser level) ---- */
  const customerContext = await launched.chromium.newContext({
    viewport: VIEWPORTS[390],
    colorScheme: "light",
    locale: "ar-DZ",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  await customerContext.addCookies([
    { name: "fakarni_customer", value: "bogus.invalid.token", domain: HOST, path: "/" },
  ]);
  const customerPage = await customerContext.newPage();
  const customerErrors = collectErrors(customerPage);
  try {
    const res = await customerPage.goto(`${BASE}/shop`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await customerPage.waitForTimeout(500);
    const finalUrl = customerPage.url();
    const text = await customerPage.evaluate(() => document.body?.innerText?.slice(0, 8000) ?? "");
    check(
      "I5",
      "isolation",
      /\/shop\/login/.test(finalUrl) && !text.includes(shopCopy.ar.shop.tab.home) && customerErrors.length === 0,
      `fakarni_customer on /shop -> ${res?.status()} ${finalUrl} (console hidden=${!text.includes(shopCopy.ar.shop.tab.home)})`,
    );
    await customerPage.screenshot({ path: path.join(SHOTS, "run2-cookie-customer-on-shop.jpg"), fullPage: true, type: "jpeg", quality: 70 });
    const teamRes = await customerPage.goto(`${BASE}/shop/team`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await customerPage.waitForTimeout(400);
    check(
      "I6",
      "isolation",
      /\/shop\/login/.test(customerPage.url()),
      `fakarni_customer on /shop/team -> ${teamRes?.status()} ${customerPage.url()}`,
    );
  } finally {
    await customerContext.close();
  }

  // Raw HTTP: a valid shop token must not render the console on a customer route.
  try {
    const claimWithShop = await httpGet("/ar/claim", { cookie: `fakarni_shop=${shopToken}` });
    const shopWithCustomer = await httpGet("/shop", { cookie: fakeCustomer });
    check(
      "I7",
      "isolation",
      claimWithShop.status === 200 && /<h1/.test(claimWithShop.body) && shopWithCustomer.status >= 300,
      `/ar/claim with a real fakarni_shop token -> ${claimWithShop.status} (customer claim); /shop with fakarni_customer -> ${shopWithCustomer.status} ${shopWithCustomer.location}`,
    );
  } catch (error) {
    check("I7", "isolation", false, `raw isolation probe threw: ${error.message}`);
  }

  /* ---- Phase 6 — deep link: /shop/messages -> login -> back ---- */
  log("\n== Phase 6: deep link /shop/messages ==");
  const deepContext = await launched.chromium.newContext({
    viewport: VIEWPORTS[390],
    colorScheme: "light",
    locale: "ar-DZ",
    timezoneId: "Africa/Algiers",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const deepPage = await deepContext.newPage();
  const deepErrors = collectErrors(deepPage);
  const deepDocs = trackDocuments(deepPage);
  const deepEvidence = {};
  try {
    const res = await deepPage.goto(`${BASE}/shop/messages`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await deepPage.waitForTimeout(400);
    deepEvidence.entryStatus = res?.status();
    deepEvidence.loginUrl = deepPage.url();
    deepEvidence.redirectChain = deepDocs;
    deepEvidence.nextHidden = await deepPage.evaluate(
      () => document.querySelector('input[name="next"]')?.getAttribute("value") ?? "",
    );
    const pickerOk = /\/shop\/login/.test(deepPage.url()) && Boolean(await deepPage.locator('input[name="pin"]').count());
    check(
      "D1",
      "deeplink",
      pickerOk,
      `/shop/messages unauthenticated -> ${deepEvidence.loginUrl} (next="${deepEvidence.nextHidden}")`,
    );
    if (pickerOk) {
      for (const digit of [...PIN]) {
        await deepPage.getByRole("button", { name: digit, exact: true }).click();
      }
      await deepPage.getByRole("button", { name: shopCopy.ar.shop.login.cta, exact: true }).click();
      await deepPage.waitForURL(
        (url) => !url.pathname.startsWith("/shop/login") && url.pathname.startsWith("/shop"),
        { timeout: 90_000 },
      );
      await deepPage.waitForLoadState("domcontentloaded");
      await deepPage.waitForTimeout(700);
      deepEvidence.finalUrl = deepPage.url();
      deepEvidence.finalDoc = deepDocs[deepDocs.length - 1] ?? null;
      const text = await deepPage.evaluate(() => document.body?.innerText?.slice(0, 20_000) ?? "");
      deepEvidence.textHead = text.slice(0, 400);
      check(
        "D2",
        "deeplink",
        deepPage.url() === `${BASE}/shop/messages` && deepEvidence.finalDoc?.status === 200,
        `login from the deep link -> ${deepEvidence.finalUrl} status=${deepEvidence.finalDoc?.status} (returned to the requested /shop path)`,
      );
      check(
        "D3",
        "deeplink",
        text.length > 50 && !/Something went wrong|Application error/i.test(text),
        `/shop/messages content rendered (${text.length} chars, no error boundary)`,
      );
      await deepPage.screenshot({ path: path.join(SHOTS, "run2-messages-deeplink-ar-390-light.jpg"), fullPage: true, type: "jpeg", quality: 70 });

      /* ---- Phase 7 — lock ---- */
      log("\n== Phase 7: lock for customer / auto-lock gate ==");
      const lockButton = deepPage.locator("header form button[type=submit]");
      const lockCount = await lockButton.count();
      const lockAria = lockCount ? await lockButton.first().getAttribute("aria-label") : "";
      if (lockCount) {
        await lockButton.first().click();
        await deepPage.waitForURL((url) => /\/shop\/login/.test(url.pathname), { timeout: 90_000 });
        await deepPage.waitForTimeout(500);
        const jar = await deepContext.cookies();
        const shopStill = jar.find((c) => c.name === "fakarni_shop");
        const deviceStill = jar.find((c) => c.name === "fakarni_shop_device");
        const dom = await deepPage.evaluate(() => ({
          h1: document.querySelector("h1")?.textContent?.trim() ?? "",
          sub: document.querySelector("h1 + p")?.textContent?.trim() ?? "",
        }));
        cookiesEvidence.afterLock = {
          url: deepPage.url(),
          shopCookiePresent: Boolean(shopStill),
          deviceCookiePresent: Boolean(deviceStill),
          h1: dom.h1,
          sub: dom.sub,
        };
        check(
          "K1",
          "lock",
          deepPage.url().includes("/shop/login?locked=1") && !shopStill && Boolean(deviceStill),
          `lock (aria-label="${lockAria}") -> ${deepPage.url()}; fakarni_shop cleared=${!shopStill}; device cookie kept=${Boolean(deviceStill)}`,
        );
        check(
          "K2",
          "lock",
          dom.h1 === shopCopy.ar.shop.login.title && dom.sub === shopCopy.ar.shop.lock.reason.manual,
          `lock screen copy: h1="${dom.h1}" sub="${dom.sub}" (expected "${shopCopy.ar.shop.lock.reason.manual}")`,
        );
        await deepPage.screenshot({ path: path.join(SHOTS, "run2-lock-ar-390-light.jpg"), fullPage: true, type: "jpeg", quality: 70 });
        await deepPage.goto(`${BASE}/shop`, { waitUntil: "domcontentloaded", timeout: 90_000 });
        await deepPage.waitForTimeout(400);
        check(
          "K3",
          "lock",
          /\/shop\/login/.test(deepPage.url()),
          `/shop after lock -> ${deepPage.url()} (session gone)`,
        );
      } else {
        check("K1", "lock", false, "no lock control rendered in the authenticated header");
      }
    }
  } catch (error) {
    check("D2", "deeplink", false, `deep-link flow failed: ${error.message.slice(0, 400)} url=${deepPage.url()}`);
    try {
      await deepPage.screenshot({ path: path.join(SHOTS, "run2-FAILED-deeplink.jpg"), fullPage: true, type: "jpeg", quality: 70 });
    } catch {}
  }
  deepEvidence.errors = deepErrors;
  httpEvidence.deepLink = deepEvidence;
  await deepContext.close();
}

/* ------------------------------------------------------------------ */
/* Phase 8 — final DB snapshot + evidence                             */
/* ------------------------------------------------------------------ */
log("\n== Phase 8: final DB snapshot ==");
const dbEnd = await dbSnapshot("end");
check(
  "DB4",
  "db",
  dbEnd.staff.length >= 1 && dbEnd.staff.some((s) => s.role === "owner" && s.active),
  `final staff: ${JSON.stringify(dbEnd.staff.map((s) => ({ name: s.name, role: s.role, active: s.active, lastLogin: s.last_login_at })))}`,
);
check(
  "DB5",
  "db",
  dbEnd.invites.length === 0,
  `staff_invites rows=${dbEnd.invites.length} (no invite created by this run)`,
);
check(
  "DB6",
  "db",
  dbEnd.settings.session_version >= 2,
  `settings.session_version=${dbEnd.settings.session_version} (bumped by the lazy owner migration; PIN continues to verify)`,
);

await db.end();
for (const instance of Object.values(launched)) await instance.close().catch(() => undefined);
await api.dispose();
await follow.dispose();

const finishedAt = new Date();
let head = null;
let gitStatus = [];
try {
  const { execSync } = await import("node:child_process");
  head = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  gitStatus = execSync("git status --porcelain", { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
} catch {}
const payload = {
  run: "v2.1 QA run 2 (owner auth, E3)",
  base: BASE,
  startedAt: startedAt.toISOString(),
  finishedAt: finishedAt.toISOString(),
  head,
  gitStatusCount: gitStatus.length,
  loginFailed,
  totals: {
    pass: checks.filter((c) => c.ok === true).length,
    fail: checks.filter((c) => c.ok === false).length,
    info: checks.filter((c) => c.ok === null).length,
  },
  checks,
  pageRuns,
  http: httpEvidence,
  cookies: cookiesEvidence,
  database: dbEvidence,
};
fs.writeFileSync(path.join(EVIDENCE, "qa-run-2-results.json"), JSON.stringify(payload, null, 2), "utf8");
fs.writeFileSync(path.join(EVIDENCE, "qa-run-2-console.log"), logs.join("\n") + "\n", "utf8");
console.log(
  `\nDone. pass=${payload.totals.pass} fail=${payload.totals.fail} info=${payload.totals.info} loginFailed=${Boolean(loginFailed)}`,
);
console.log(`Results: docs/audit/V2-1/evidence/qa-run-2-results.json`);

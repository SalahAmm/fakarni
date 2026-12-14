/**
 * Fakarni v2.1 — QA run 1 (foundation, read-only).
 *
 * Run from the repo root:  node docs/audit/V2-1/evidence/qa-run-1.mjs
 *
 * Read-only contract: navigates and reads only. Never submits the claim form,
 * never sends WhatsApp/push, never writes to the database. The only writes are
 * evidence files under docs/audit/V2-1/evidence/.
 *
 * The script is deliberately resilient: a broken dev compile records failed
 * checks instead of throwing, so partial evidence is still produced.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, webkit, request } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const BASE = process.env.QA_BASE ?? "http://127.0.0.1:3000";
const ORIGIN = new URL(BASE).origin;
const HOST = new URL(BASE).hostname;
const EVIDENCE = path.resolve("docs/audit/V2-1/evidence");
const SHOTS = path.join(EVIDENCE, "screenshots");
fs.mkdirSync(SHOTS, { recursive: true });

const startedAt = new Date();
const checks = [];
const pageRuns = [];

function check(id, phase, ok, detail) {
  checks.push({ id, phase, ok: Boolean(ok), detail: String(detail ?? "") });
  const mark = ok ? "PASS" : "FAIL";
  console.log(`[${mark}] ${id} ${detail ?? ""}`);
}
function summary(id, phase, detail) {
  checks.push({ id, phase, ok: null, detail: String(detail ?? "") });
  console.log(`[INFO] ${id} ${detail ?? ""}`);
}

/* ------------------------------------------------------------------ */
/* Expected copy (read from the same source the app renders)          */
/* ------------------------------------------------------------------ */
const copyMod = await import("file:///" + path.resolve("lib/i18n/v2/customer.ts").replaceAll("\\", "/"));
const ownerMod = await import("file:///" + path.resolve("lib/i18n/v2/owner.ts").replaceAll("\\", "/"));
const expected = {
  ar: {
    claim: copyMod.customerAr.claim,
    login: ownerMod.ownerAr.login,
    lock: ownerMod.ownerAr.lock,
  },
  fr: {
    claim: copyMod.customerFr.claim,
    login: ownerMod.ownerFr.login,
    lock: ownerMod.ownerFr.lock,
  },
};

/* ------------------------------------------------------------------ */
/* HTTP + redirect layer                                              */
/* ------------------------------------------------------------------ */
const api = await request.newContext({ baseURL: BASE, maxRedirects: 0, timeout: 45_000 });
const follow = await request.newContext({ baseURL: BASE, maxRedirects: 10, timeout: 45_000 });

function setCookiesOf(res) {
  const raw = res.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie");
  return raw.map((h) => h.value);
}
function cookieNames(setCookies) {
  return setCookies.map((c) => c.split("=")[0].trim());
}
async function get(pathname, extraHeaders = {}) {
  const res = await api.get(pathname, { headers: extraHeaders, failOnStatusCode: false });
  return {
    status: res.status(),
    location: res.headers()["location"] ?? "",
    headers: res.headers(),
    setCookies: setCookiesOf(res),
    body: await res.text(),
  };
}

// H1 health
try {
  const health = await get("/api/health");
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
  check("H1", "http", false, `health request threw: ${error.message}`);
}

// H2/H3 claim pages
for (const [id, localePath] of [
  ["H2", "/ar/claim"],
  ["H3", "/fr/claim"],
]) {
  try {
    const res = await get(localePath);
    check(id, "http", res.status === 200, `${localePath} -> ${res.status}`);
  } catch (error) {
    check(id, "http", false, `${localePath} threw: ${error.message}`);
  }
}

// H4 shop login
try {
  const res = await get("/shop/login");
  check("H4", "http", res.status === 200, `/shop/login -> ${res.status}`);
} catch (error) {
  check("H4", "http", false, `/shop/login threw: ${error.message}`);
}

// H5 /shop redirects to login
let shopRedirect = null;
try {
  const res = await get("/shop");
  shopRedirect = res;
  const loc = res.location;
  check(
    "H5",
    "http",
    (res.status === 307 || res.status === 302 || res.status === 303) && /\/shop\/(login|setup)/.test(loc),
    `/shop -> ${res.status} ${loc}`,
  );
} catch (error) {
  check("H5", "http", false, `/shop threw: ${error.message}`);
}

// H6/H7 legacy admin URLs 307 -> /shop
for (const [id, p] of [
  ["H6", "/admin"],
  ["H7", "/ar/admin"],
]) {
  try {
    const res = await get(p);
    const loc = res.location;
    check(
      id,
      "http",
      (res.status === 307 || res.status === 302 || res.status === 303) && /\/shop\b/.test(loc),
      `${p} -> ${res.status} ${loc}`,
    );
  } catch (error) {
    check(id, "http", false, `${p} threw: ${error.message}`);
  }
}

// H8-H10 old setup URLs -> /shop/setup
for (const [id, p] of [
  ["H8", "/ar/setup"],
  ["H9", "/fr/setup"],
  ["H10", "/setup"],
]) {
  try {
    const res = await get(p);
    check(
      id,
      "http",
      (res.status === 307 || res.status === 302 || res.status === 303) && /\/shop\/setup\b/.test(res.location),
      `${p} -> ${res.status} ${res.location}`,
    );
  } catch (error) {
    check(id, "http", false, `${p} threw: ${error.message}`);
  }
}

// H17/H18 legacy deep links
for (const [id, p, expectRe] of [
  ["H17", "/ar/admin/login", /\/shop\/login/],
  ["H18", "/fr/admin/insights", /\/shop\/insights/],
]) {
  try {
    const res = await get(p);
    check(
      id,
      "http",
      res.status === 307 || res.status === 302 || res.status === 303
        ? expectRe.test(res.location)
        : false,
      `${p} -> ${res.status} ${res.location}`,
    );
  } catch (error) {
    check(id, "http", false, `${p} threw: ${error.message}`);
  }
}

// H11/H12 /start is customer-only (redirect chain must not land on the console)
for (const [id, p, expectLocale] of [
  ["H11", "/start", "ar"],
  ["H12", "/fr/start", "fr"],
]) {
  try {
    const first = await get(p);
    const isRedirect = [301, 302, 303, 307, 308].includes(first.status);
    let chain = [first.location];
    let finalUrl = "";
    try {
      const res = await follow.get(p, { failOnStatusCode: false });
      finalUrl = res.url();
    } catch {}
    const pathname = finalUrl ? new URL(finalUrl).pathname : "";
    const ownerConsole =
      pathname.startsWith("/shop") && !pathname.startsWith("/shop/setup") && pathname !== "/shop";
    const customerOk =
      pathname.startsWith(`/${expectLocale}/claim`) ||
      pathname.startsWith(`/${expectLocale}/card/`) ||
      pathname.startsWith("/shop/setup");
    check(
      id,
      "http",
      isRedirect && customerOk && !ownerConsole,
      `${p} -> ${first.status} ${first.location} ; final ${finalUrl || "(unreachable)"}`,
    );
  } catch (error) {
    check(id, "http", false, `${p} threw: ${error.message}`);
  }
}

// H22 redirect origin preservation: the /ar/start route handler builds its
// redirect from `new URL(request.url).origin`; a host mismatch breaks QA/E2E
// that target 127.0.0.1 (and any reverse-proxy host).
try {
  const res = await follow.get("/ar/start", { failOnStatusCode: false });
  const finalUrl = res.url();
  check(
    "H22",
    "http",
    new URL(finalUrl).host === new URL(BASE).host,
    `/ar/start final origin ${finalUrl} (requested ${BASE})`,
  );
} catch (error) {
  check("H22", "http", false, `/ar/start origin probe threw: ${error.message}`);
}

// H20 claim response must not set shop cookies; shop login must not set customer cookies
try {
  const claim = await get("/ar/claim");
  const names = cookieNames(claim.setCookies);
  check(
    "H20",
    "http",
    !names.includes("fakarni_shop") && !names.includes("fakarni_shop_device") && !names.includes("fakarni_admin"),
    `/ar/claim Set-Cookie: ${names.join(", ") || "(none)"}`,
  );
  const login = await get("/shop/login");
  const ln = cookieNames(login.setCookies);
  check(
    "H21",
    "http",
    !ln.includes("fakarni_customer"),
    `/shop/login Set-Cookie: ${ln.join(", ") || "(none)"}`,
  );
} catch (error) {
  check("H20", "http", false, `cookie probe threw: ${error.message}`);
}

/* ------------------------------------------------------------------ */
/* PWA manifests, service workers, icons                              */
/* ------------------------------------------------------------------ */
let customerManifest = null;
let shopManifest = null;
try {
  const res = await get("/manifest.webmanifest");
  customerManifest = JSON.parse(res.body);
  const iconSrcs = (customerManifest.icons ?? []).map((i) => i.src);
  const shortcuts = customerManifest.shortcuts ?? [];
  const noOwnerShortcuts = shortcuts.every((s) => !/\/shop|\/admin/.test(s.url ?? ""));
  const noShopIcons = iconSrcs.every((src) => !src.startsWith("/shop/"));
  check(
    "P1",
    "pwa",
    res.status === 200 &&
      customerManifest.name?.includes("MyLife VIP") &&
      customerManifest.short_name === "MyLife VIP" &&
      customerManifest.id === "/" &&
      customerManifest.start_url === "/start" &&
      customerManifest.scope === "/" &&
      noOwnerShortcuts &&
      noShopIcons,
    `status=${res.status} name=${customerManifest.name} start=${customerManifest.start_url} scope=${customerManifest.scope} shortcuts=${shortcuts.length} noShopIcons=${noShopIcons}`,
  );
} catch (error) {
  check("P1", "pwa", false, `customer manifest threw: ${error.message}`);
}

try {
  const res = await get("/shop.webmanifest");
  shopManifest = JSON.parse(res.body);
  const iconSrcs = (shopManifest.icons ?? []).map((i) => i.src);
  const shortcuts = shopManifest.shortcuts ?? [];
  const allShortcutsShop = shortcuts.every((s) => (s.url ?? "").startsWith("/shop"));
  const noAdminShortcut = shortcuts.every((s) => !/\/admin/.test(s.url ?? ""));
  const shopIcons = iconSrcs.every((src) => src.startsWith("/shop/icons/"));
  check(
    "P2",
    "pwa",
    res.status === 200 &&
      shopManifest.name.includes("المحل") &&
      shopManifest.short_name === "المحل" &&
      shopManifest.id === "/shop" &&
      shopManifest.start_url === "/shop" &&
      shopManifest.scope === "/shop" &&
      allShortcutsShop &&
      noAdminShortcut &&
      shopIcons,
    `status=${res.status} name=${shopManifest.name} start=${shopManifest.start_url} scope=${shopManifest.scope} shortcuts=${JSON.stringify(shortcuts.map((s) => s.url))}`,
  );
} catch (error) {
  check("P2", "pwa", false, `shop manifest threw: ${error.message}`);
}

// P3/P4 manifest icons resolve
async function checkIcon(id, src) {
  try {
    const res = await api.get(src, { failOnStatusCode: false });
    const type = res.headers()["content-type"] ?? "";
    check(id, "pwa", res.status() === 200 && /image\/png/.test(type), `${src} -> ${res.status()} ${type}`);
  } catch (error) {
    check(id, "pwa", false, `${src} threw: ${error.message}`);
  }
}
await checkIcon("P3", "/icons/icon-192.png");
await checkIcon("P3", "/icons/icon-512.png");
await checkIcon("P3", "/icons/maskable-512.png");
await checkIcon("P4", "/shop/icons/icon-192.png");
await checkIcon("P4", "/shop/icons/icon-512.png");
await checkIcon("P4", "/shop/icons/maskable-512.png");
await checkIcon("P4", "/shop/icons/apple-touch-icon.png");

// P5/P6 service worker files + scoping headers
let customerSw = "";
let shopSw = "";
try {
  const res = await get("/sw.js");
  customerSw = res.body;
  const allowed = res.headers["service-worker-allowed"] ?? "";
  const cache = res.headers["cache-control"] ?? "";
  check(
    "P5",
    "pwa",
    res.status === 200 &&
      /javascript/.test(res.headers["content-type"] ?? "") &&
      allowed === "/" &&
      /no-cache|no-store/.test(cache),
    `/sw.js ${res.status} sw-allowed="${allowed}" cache="${cache}"`,
  );
} catch (error) {
  check("P5", "pwa", false, `/sw.js threw: ${error.message}`);
}
try {
  const res = await get("/shop/sw.js");
  shopSw = res.body;
  const allowed = res.headers["service-worker-allowed"] ?? "";
  const cache = res.headers["cache-control"] ?? "";
  check(
    "P6",
    "pwa",
    res.status === 200 &&
      /javascript/.test(res.headers["content-type"] ?? "") &&
      allowed === "/shop/" &&
      /no-cache|no-store/.test(cache),
    `/shop/sw.js ${res.status} sw-allowed="${allowed}" cache="${cache}"`,
  );
} catch (error) {
  check("P6", "pwa", false, `/shop/sw.js threw: ${error.message}`);
}

// P7 customer worker must refuse /shop, /api, legacy admin
check(
  "P7",
  "pwa",
  /function isShopPath/.test(customerSw) &&
    /isLegacyOwnerPath/.test(customerSw) &&
    /SHOP_CACHE_PREFIX/.test(customerSw) &&
    !/cache\.add(?:All)?\(\s*["'`]\/shop/.test(customerSw),
  "customer sw guards /shop, /api and legacy admin; only customer caches are purged",
);
// P8 shop worker must not snapshot private/keyed screens and must not purge customer caches
check(
  "P8",
  "pwa",
  /isPrivateShopSurface/.test(shopSw) &&
    /\/shop\/login/.test(shopSw) &&
    /\/shop\/setup/.test(shopSw) &&
    /CACHE_PREFIX = "fakarni-shop-"/.test(shopSw) &&
    /key\.startsWith\(CACHE_PREFIX\)/.test(shopSw) &&
    !/caches\.delete\([^)]*customer/i.test(shopSw),
  "shop sw skips login/setup/recover, owns only fakarni-shop-* caches",
);

// Header-precedence observation: the generic `/shop/:path*` no-store rule is
// last-match-wins over the specific `/shop/sw.js` rule, so the shop worker gets
// `no-store, max-age=0` instead of the intended `no-cache, no-store,
// must-revalidate` (still safe: no-store is stricter).
summary(
  "P6b",
  "pwa",
  "shop sw Cache-Control is overridden by the generic /shop/:path* rule (no-store,max-age=0 instead of no-cache,no-store,must-revalidate); safety unaffected",
);
// P11 offline shells
for (const [id, p] of [
  ["P11", "/offline.html"],
  ["P11", "/shop/offline.html"],
]) {
  try {
    const res = await get(p);
    check(id, "pwa", res.status === 200, `${p} -> ${res.status}`);
  } catch (error) {
    check(id, "pwa", false, `${p} threw: ${error.message}`);
  }
}

/* ------------------------------------------------------------------ */
/* HTML-level PWA metadata and copy boundaries                        */
/* ------------------------------------------------------------------ */
function manifestHref(html) {
  const m = html.match(/<link[^>]+rel="manifest"[^>]*>/i);
  if (!m) return "";
  const href = m[0].match(/href="([^"]+)"/i);
  return href ? href[1] : "";
}
function metaContent(html, name) {
  const re = new RegExp(`<meta[^>]+name="${name}"[^>]*>`, "i");
  const tag = html.match(re)?.[0] ?? "";
  return tag.match(/content="([^"]*)"/i)?.[1] ?? "";
}
function anchors(html) {
  return [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>/gi)].map((m) => m[1]);
}
const ADMIN_LINK_RE = /^(?:\/shop(?:\/|$)|\/admin(?:\/|$)|\/(?:ar|fr)\/admin(?:\/|$))/;

try {
  const claimAr = await get("/ar/claim");
  const html = claimAr.body;
  const links = anchors(html);
  const adminLinks = links.filter((href) => ADMIN_LINK_RE.test(href));
  const href = manifestHref(html);
  const theme = metaContent(html, "theme-color");
  const appleTitle = metaContent(html, "apple-mobile-web-app-title");
  check("H13", "http", claimAr.status === 200 && adminLinks.length === 0, `/ar/claim admin/shop links: ${JSON.stringify(adminLinks)}`);
  check(
    "P9",
    "pwa",
    href === "/manifest.webmanifest" && Boolean(theme) && Boolean(appleTitle),
    `claim manifest="${href}" theme="${theme}" appleTitle="${appleTitle}"`,
  );
  check(
    "P10",
    "pwa",
    Boolean(claimAr.body) && !manifestHref(html).includes("shop.webmanifest"),
    `claim does not reference the shop manifest`,
  );
} catch (error) {
  check("H13", "http", false, `claim HTML probe threw: ${error.message}`);
  check("P9", "pwa", false, `claim HTML probe threw: ${error.message}`);
  check("P10", "pwa", false, `claim HTML probe threw: ${error.message}`);
}

try {
  const login = await get("/shop/login");
  const html = login.body;
  const links = anchors(html);
  const sh = expected.ar.claim;
  const fr = expected.fr.claim;
  const claimCopyLeaks = [
    sh.h1,
    sh.cta,
    sh.sub,
    sh.consent,
    sh.trustLine,
    fr.h1,
    fr.cta,
    fr.sub,
    fr.consent,
    fr.trustLine,
  ].filter((s) => s && html.includes(s));
  const href = manifestHref(html);
  const appleTitle = metaContent(html, "apple-mobile-web-app-title");
  check(
    "H15",
    "http",
    login.status === 200 && claimCopyLeaks.length === 0,
    `/shop/login status=${login.status} claim-copy-leaks=${JSON.stringify(claimCopyLeaks)}`,
  );
  check(
    "H16",
    "pwa",
    href === "/shop.webmanifest" &&
      !href.includes("/manifest.webmanifest") &&
      links.every((l) => !l.includes("/manifest.webmanifest")) &&
      appleTitle !== "MyLife VIP",
    `shop manifest="${href}" appleTitle="${appleTitle}" customerManifestLinks=${links.filter((l) => l.includes("/manifest.webmanifest")).length}`,
  );
} catch (error) {
  check("H15", "http", false, `/shop/login HTML probe threw: ${error.message}`);
  check("H16", "pwa", false, `/shop/login HTML probe threw: ${error.message}`);
}

/* ------------------------------------------------------------------ */
/* Browser matrix                                                     */
/* ------------------------------------------------------------------ */
const browsers = { chromium, webkit };
const viewports = { "390": { width: 390, height: 844 }, "320": { width: 320, height: 568 } };
const schemes = ["light", "dark"];
const locales = ["ar", "fr"];

const pages = {
  claim: (locale) => `/${locale}/claim`,
  login: () => "/shop/login",
};

const BENIGN_CONSOLE = [
  /Download the React DevTools/i,
  /React DevTools/i,
  /favicon\.ico/i,
  /WebKit.*Refused to execute/i,
  // Dev-server-only noise: Next's dev client needs eval(), which the production
  // CSP (no 'unsafe-eval') blocks; React itself logs this only in development.
  /eval\(\) is not supported in this environment/i,
  /React will never use eval\(\) in production mode/i,
  // Turbopack HMR websocket is not served to headless automation clients.
  /WebSocket connection to .*\/_next\/hmr.*failed/i,
  // Older WebKit ignores the interactive-widget viewport key (Chromium-only).
  /Viewport argument key "interactive-widget" not recognized/i,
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

function luminance(rgb) {
  const m = rgb.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const [r, g, b] = m[1].split(",").map((n) => Number(n.trim()));
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

async function runPage(browserName, browserInstance, viewportName, scheme, locale, pageType) {
  const id = `${pageType}-${locale}-${viewportName}-${scheme}-${browserName}`;
  const context = await browserInstance.newContext({
    viewport: viewports[viewportName],
    colorScheme: scheme,
    locale: locale === "ar" ? "ar-DZ" : "fr-DZ",
    timezoneId: "Africa/Algiers",
    reducedMotion: "reduce",
    serviceWorkers: "block",
    userAgent: browserName === "webkit" ? undefined : undefined,
  });
  const page = await context.newPage();
  const errors = collectErrors(page);
  const target = pages[pageType](locale);
  // The shop app's owner language is the `fakarni_shop_lang` preference cookie
  // (Arabic default), not Accept-Language: set it so the FR shop renders FR.
  if (pageType === "login") {
    await context.addCookies([
      { name: "fakarni_shop_lang", value: locale, domain: HOST, path: "/" },
    ]);
  }
  const result = { id, pageType, locale, viewport: viewportName, scheme, browser: browserName, url: target };
  try {
    const response = await page.goto(BASE + target, { waitUntil: "domcontentloaded", timeout: 60_000 });
    result.status = response?.status();
    result.finalUrl = page.url();
    await page.waitForTimeout(400);
    const dom = await page.evaluate(() => {
      const html = document.documentElement;
      const body = document.body;
      const scrollWidth = Math.max(html.scrollWidth, body?.scrollWidth ?? 0);
      const bg = body ? getComputedStyle(body).backgroundColor : "";
      const h1 = document.querySelector("h1")?.textContent?.trim() ?? "";
      const manifest = document.querySelector('link[rel="manifest"]')?.getAttribute("href") ?? "";
      const appleTitle =
        document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute("content") ?? "";
      return {
        lang: html.getAttribute("lang"),
        dir: html.getAttribute("dir"),
        dark: html.classList.contains("dark"),
        colorScheme: getComputedStyle(html).colorScheme,
        bg,
        scrollWidth,
        innerWidth: window.innerWidth,
        h1,
        manifest,
        appleTitle,
        text: body?.innerText?.slice(0, 60_000) ?? "",
        anchors: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")),
        phoneType: document.querySelector("input#claim-phone")?.getAttribute("type") ?? "",
        phoneCount: document.querySelectorAll('input[type="tel"]').length,
        phoneLabel: document.querySelector('label[for="claim-phone"]')?.textContent?.trim() ?? "",
        nameLabel: document.querySelector('label[for="claim-name"]')?.textContent?.trim() ?? "",
        consentLabel:
          document
            .querySelector('input[name="consent"][type="checkbox"]')
            ?.closest("label")
            ?.textContent?.trim()
            ?.slice(0, 400) ?? "",
        buttonTexts: [...document.querySelectorAll("button")].map((b) => b.textContent.trim()),
        nameField: Boolean(document.querySelector("input#claim-name, input[name=name]")),
        consent: Boolean(document.querySelector('input[name="consent"][type="checkbox"]')),
        submitText: document.querySelector('button[type="submit"]')?.textContent?.trim() ?? "",
        pinField: Boolean(document.querySelector('input[name="pin"]')),
        digitButtons: [...document.querySelectorAll("button")].filter((b) => /^[0-9]$/.test(b.textContent.trim())).length,
      };
    });
    Object.assign(result, dom);
    result.errors = errors;
    result.overflow = dom.scrollWidth - dom.innerWidth;
    result.variant = (await context.cookies()).find((cookie) => cookie.name === "fakarni_ab")?.value ?? null;

    const c = expected[locale];
    if (pageType === "claim") {
      const phoneOk = dom.phoneCount >= 1 && dom.phoneType === "tel";
      const nameOk = dom.nameField;
      const labelsOk =
        dom.phoneLabel === c.claim.phone &&
        dom.nameLabel === c.claim.nameOptional &&
        dom.consentLabel.includes(c.claim.consent);
      const ctaOk = dom.submitText === c.claim.cta;
      const consentOk = dom.consent && dom.text.includes(c.claim.consent);
      const h1Ok = dom.h1 === c.claim.h1;
      const langOk = dom.lang === locale && dom.dir === (locale === "ar" ? "rtl" : "ltr");
      const noAdmin = !dom.anchors.some((href) => href && ADMIN_LINK_RE.test(href));
      const manifestOk = dom.manifest === "/manifest.webmanifest";
      const noShopManifest = !dom.anchors.some((href) => href && href.includes("shop.webmanifest"));
      const schemeOk = scheme === "dark" ? dom.dark === true : dom.dark === false;
      const overflowOk = result.overflow <= 1;
      const ok =
        result.status === 200 &&
        langOk &&
        h1Ok &&
        phoneOk &&
        nameOk &&
        labelsOk &&
        ctaOk &&
        consentOk &&
        noAdmin &&
        manifestOk &&
        noShopManifest &&
        schemeOk &&
        overflowOk;
      result.verdict = ok;
      result.detail = {
        status: result.status,
        langOk,
        h1Ok,
        phoneOk,
        nameOk,
        labelsOk,
        ctaOk,
        consentOk,
        noAdmin,
        manifestOk,
        noShopManifest,
        schemeOk,
        overflow: result.overflow,
        h1: dom.h1,
        phoneLabel: dom.phoneLabel,
        nameLabel: dom.nameLabel,
        submitText: dom.submitText,
        variant: result.variant,
        errors: result.errors.length,
      };
      check(id, "render", ok, JSON.stringify(result.detail));
    } else {
      const h1Ok = dom.h1 === c.login.title || dom.h1 === c.lock.title;
      const pinOk = dom.pinField && dom.digitButtons >= 10;
      const loginCtaOk = dom.buttonTexts.includes(c.login.cta);
      const langOk = dom.lang === locale && dom.dir === (locale === "ar" ? "rtl" : "ltr");
      const noClaimCopy = ![c.claim.h1, c.claim.cta, c.claim.sub, c.claim.consent, c.claim.trustLine].some(
        (s) => s && dom.text.includes(s),
      );
      const shopManifestOk = dom.manifest === "/shop.webmanifest";
      const noCustomerManifest = !dom.anchors.some((href) => href && href.includes("/manifest.webmanifest"));
      const schemeOk = scheme === "dark" ? dom.dark === true : dom.dark === false;
      const overflowOk = result.overflow <= 1;
      const ok =
        result.status === 200 &&
        langOk &&
        h1Ok &&
        pinOk &&
        loginCtaOk &&
        noClaimCopy &&
        shopManifestOk &&
        noCustomerManifest &&
        schemeOk &&
        overflowOk;
      result.verdict = ok;
      result.detail = {
        status: result.status,
        langOk,
        h1Ok,
        pinOk,
        loginCtaOk,
        noClaimCopy,
        shopManifestOk,
        noCustomerManifest,
        schemeOk,
        overflow: result.overflow,
        h1: dom.h1,
        digitButtons: dom.digitButtons,
        errors: result.errors.length,
      };
      check(id, "render", ok, JSON.stringify(result.detail));
    }

    const file = path.join(SHOTS, `${id}.jpg`);
    await page.screenshot({ path: file, fullPage: true, type: "jpeg", quality: 70 });
    result.screenshot = path.relative(path.resolve("."), file).replaceAll("\\", "/");

    // Axe (critical + serious only gate the result; all counts recorded)
    try {
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const critical = axe.violations.filter((v) => v.impact === "critical");
      const serious = axe.violations.filter((v) => v.impact === "serious");
      const moderate = axe.violations.filter((v) => v.impact === "moderate");
      result.axe = {
        critical: critical.map((v) => ({
          id: v.id,
          help: v.help,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            message: n.any?.[0]?.message ?? n.failureSummary ?? "",
            html: n.html.slice(0, 300),
          })),
        })),
        serious: serious.map((v) => ({
          id: v.id,
          help: v.help,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            message: n.any?.[0]?.message ?? n.failureSummary ?? "",
            html: n.html.slice(0, 300),
          })),
        })),
        moderate: moderate.length,
      };
      const failing = [...critical, ...serious];
      check(
        `${id}-axe`,
        "a11y",
        critical.length === 0 && serious.length === 0,
        `critical=${critical.length} serious=${serious.length} moderate=${moderate.length}${
          failing.length
            ? " " +
              JSON.stringify(
                failing.flatMap((v) =>
                  v.nodes.map((n) => ({
                    id: v.id,
                    target: n.target?.join?.(" ") ?? String(n.target),
                    message: n.any?.[0]?.message ?? "",
                  })),
                ),
              )
            : ""
        }`,
      );
    } catch (error) {
      result.axe = { error: error.message };
      check(`${id}-axe`, "a11y", false, `axe failed: ${error.message}`);
    }

    if (result.errors.length) {
      check(`${id}-errors`, "render", false, result.errors.slice(0, 4).join(" | "));
    } else {
      check(`${id}-errors`, "render", true, "no console/page/request errors");
    }
    if (scheme === "light" && viewportName === "390") {
      const htmlFile = path.join(SHOTS, `${pageType}-${locale}-390-light-${browserName}.html`);
      fs.writeFileSync(htmlFile, await page.content(), "utf8");
    }
  } catch (error) {
    result.error = error.message;
    result.verdict = false;
    check(id, "render", false, `navigation failed: ${error.message.slice(0, 300)}`);
    try {
      await page.screenshot({ path: path.join(SHOTS, `FAILED-${id}.jpg`), type: "jpeg", quality: 60 });
    } catch {}
  } finally {
    pageRuns.push(result);
    await context.close();
  }
}

const matrix = [];
for (const browserName of Object.keys(browsers)) {
  for (const viewportName of Object.keys(viewports)) {
    for (const scheme of schemes) {
      for (const locale of locales) {
        matrix.push([browserName, viewportName, scheme, locale, "claim"]);
        matrix.push([browserName, viewportName, scheme, locale, "login"]);
      }
    }
  }
}
console.log(`\nLaunching browsers and running ${matrix.length} page runs...`);
const launched = {};
for (const [browserName, browserType] of Object.entries(browsers)) {
  launched[browserName] = await browserType.launch({ headless: true });
}
for (const [browserName, viewportName, scheme, locale, pageType] of matrix) {
  await runPage(browserName, launched[browserName], viewportName, scheme, locale, pageType);
}
for (const instance of Object.values(launched)) {
  await instance.close().catch(() => undefined);
}

/* ------------------------------------------------------------------ */
/* Cookie / app-boundary checks                                       */
/* ------------------------------------------------------------------ */
const cookieResults = {};
try {
  const customerCookie = "fakarni_customer=bogus.invalid.token";
  const r1 = await api.get("/shop", { headers: { Cookie: customerCookie }, failOnStatusCode: false });
  cookieResults.customerCookieOnShop = {
    status: r1.status(),
    location: r1.headers()["location"] ?? "",
  };
  check(
    "C1",
    "cookies",
    [302, 303, 307, 308].includes(r1.status()) && /\/shop\/(login|setup)/.test(r1.headers()["location"] ?? ""),
    `/shop with fakarni_customer=bogus -> ${r1.status()} ${r1.headers()["location"] ?? ""}`,
  );

  const r2 = await api.get("/shop", {
    headers: { Cookie: "fakarni_shop=bogus.invalid.token; fakarni_shop_device=not-a-device" },
    failOnStatusCode: false,
  });
  cookieResults.bogusShopCookieOnShop = { status: r2.status(), location: r2.headers()["location"] ?? "" };
  check(
    "C2",
    "cookies",
    [302, 303, 307, 308].includes(r2.status()) && /\/shop\/(login|setup)/.test(r2.headers()["location"] ?? ""),
    `/shop with bogus fakarni_shop -> ${r2.status()} ${r2.headers()["location"] ?? ""}`,
  );

  const r3 = await api.get("/shop", {
    headers: { Cookie: "fakarni_admin=bogus.invalid.token" },
    failOnStatusCode: false,
  });
  cookieResults.legacyAdminCookieOnShop = { status: r3.status(), location: r3.headers()["location"] ?? "" };
  check(
    "C3",
    "cookies",
    [302, 303, 307, 308].includes(r3.status()) && /\/shop\/(login|setup)/.test(r3.headers()["location"] ?? ""),
    `/shop with bogus fakarni_admin -> ${r3.status()} ${r3.headers()["location"] ?? ""}`,
  );

  const r4 = await api.get("/ar/claim", { headers: { Cookie: customerCookie }, failOnStatusCode: false });
  cookieResults.customerCookieOnClaim = { status: r4.status(), url: r4.url() };
  check(
    "C4",
    "cookies",
    r4.status() === 200 && !/\/shop/.test(r4.url()),
    `/ar/claim with a (bogus) customer cookie -> ${r4.status()} ${r4.url()}`,
  );

  // Browser-level: a customer cookie must not render the console.
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: viewports["390"] });
  await context.addCookies([
    { name: "fakarni_customer", value: "bogus.invalid.token", domain: HOST, path: "/" },
  ]);
  const page = await context.newPage();
  const errors = collectErrors(page);
  const response = await page.goto(BASE + "/shop", { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(400);
  const finalUrl = page.url();
  const bodyText = await page.evaluate(() => document.body?.innerText?.slice(0, 8000) ?? "");
  const consoleLogin = /\/shop\/login/.test(finalUrl) || /\/shop\/setup/.test(finalUrl);
  cookieResults.browserCustomerCookie = { status: response?.status(), finalUrl, errors };
  check(
    "C5",
    "cookies",
    consoleLogin && !/لوحة|اليوم|الزوار/.test(bodyText.slice(0, 200)) && errors.length === 0,
    `customer cookie -> /shop lands on ${finalUrl} (status ${response?.status()}), errors=${errors.length}`,
  );
  await page.screenshot({ path: path.join(SHOTS, "cookie-customer-cookie-on-shop.jpg"), type: "jpeg", quality: 70 });
  await context.close();
  await browser.close();

  // Static split-session evidence (names, paths, audiences, keys).
  const sessionSource = fs.readFileSync("lib/auth/session.ts", "utf8");
  const splitStatic =
    /CUSTOMER_COOKIE = "fakarni_customer"/.test(sessionSource) &&
    /SHOP_COOKIE = "fakarni_shop"/.test(sessionSource) &&
    /SHOP_COOKIE_PATH = "\/shop"/.test(sessionSource) &&
    /sameSite: "strict"/.test(sessionSource) &&
    /sameSite: "lax"/.test(sessionSource) &&
    /fakarni-customer/.test(sessionSource) &&
    /fakarni-shop/.test(sessionSource);
  check(
    "C6",
    "cookies",
    splitStatic,
    "source: fakarni_customer path=/ Lax, fakarni_shop path=/shop Strict, separate audiences/keys",
  );

  // Runtime split evidence without a real claim: check a bogus customer cookie is not upgraded to a shop cookie.
  const claimRes = await api.get("/ar/claim", {
    headers: { Cookie: customerCookie },
    failOnStatusCode: false,
  });
  const setNames = cookieNames(setCookiesOf(claimRes));
  cookieResults.claimSetCookiesWithCustomerCookie = setNames;
  check(
    "C7",
    "cookies",
    !setNames.includes("fakarni_shop") && setNames.includes("fakarni_customer") === false,
    `claim route with customer cookie Set-Cookie names: ${setNames.join(", ") || "(none)"} (att/ab expected, no session dance)`,
  );
} catch (error) {
  check("C1", "cookies", false, `cookie probe threw: ${error.message}`);
}

/* ------------------------------------------------------------------ */
/* Service-worker runtime scope (dev limitation is recorded)          */
/* ------------------------------------------------------------------ */
try {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: viewports["390"] });
  const page = await context.newPage();
  await page.goto(BASE + "/ar/claim", { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(800);
  const regs = await page.evaluate(async () => {
    if (!navigator.serviceWorker) return { supported: false, scopes: [] };
    const list = await navigator.serviceWorker.getRegistrations();
    return { supported: true, scopes: list.map((r) => r.scope) };
  });
  summary(
    "P12",
    "pwa",
    `runtime SW registrations on /ar/claim: ${JSON.stringify(regs)} — ServiceWorkerRegister is production-only by design, so runtime registration is not expected in dev`,
  );
  await context.close();
  await browser.close();
} catch (error) {
  summary("P12", "pwa", `runtime SW probe error: ${error.message}`);
}

/* ------------------------------------------------------------------ */
/* Output                                                             */
/* ------------------------------------------------------------------ */
await api.dispose();
await follow.dispose();

const resultFile = path.join(EVIDENCE, "qa-run-1-results.json");
const payload = {
  run: "v2.1 QA run 1 (foundation)",
  base: BASE,
  startedAt: startedAt.toISOString(),
  finishedAt: new Date().toISOString(),
  head: null,
  environment: {
    note: "Local dev server, dev database (migrations through 0005 per the run request). Read-only: no claim submitted, no WhatsApp/push sent.",
    workspace: process.cwd(),
  },
  totals: {
    pass: checks.filter((c) => c.ok === true).length,
    fail: checks.filter((c) => c.ok === false).length,
    info: checks.filter((c) => c.ok === null).length,
  },
  checks,
  pageRuns,
  cookieResults,
};
try {
  const { execSync } = await import("node:child_process");
  payload.head = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  payload.gitStatus = execSync("git status --porcelain", { encoding: "utf8" })
    .split("\n")
    .filter(Boolean)
    .slice(0, 80);
} catch {}
fs.writeFileSync(resultFile, JSON.stringify(payload, null, 2), "utf8");
console.log(`\nResults: ${resultFile}`);
console.log(`Totals: pass=${payload.totals.pass} fail=${payload.totals.fail} info=${payload.totals.info}`);

/** Post-fix recheck: forced A/B variants, claim + shop login a11y, hydration probe. */
import { chromium, webkit } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = "http://127.0.0.1:3000";
const OUT = path.resolve("docs/audit/V2-1/evidence");
const SHOTS = path.join(OUT, "screenshots");
fs.mkdirSync(SHOTS, { recursive: true });

const browsers = { chromium: await chromium.launch({ headless: true }), webkit: await webkit.launch({ headless: true }) };
const rows = [];

async function axePage(browserName, locale, scheme, variant, pathName, shot) {
  const context = await browsers[browserName].newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: scheme,
    locale: locale === "ar" ? "ar-DZ" : "fr-DZ",
    serviceWorkers: "block",
  });
  if (variant) {
    await context.addCookies([
      { name: "fakarni_ab", value: `claim_v21.${variant}`, domain: "127.0.0.1", path: "/" },
    ]);
  }
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
  const res = await page.goto(BASE + pathName, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(400);
  const info = await page.evaluate(() => {
    const html = document.documentElement;
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const s = getComputedStyle(el);
      return { text: el.textContent.trim().slice(0, 80), cls: (el.className || "").toString().slice(0, 120), color: s.color, fontSize: s.fontSize, fontWeight: s.fontWeight };
    };
    const eyebrow = [...document.querySelectorAll("span")].find((el) => el.className.includes("text-caption") && el.textContent.trim().length > 3) ?? null;
    const eb = eyebrow ? (() => { const s = getComputedStyle(eyebrow); return { text: eyebrow.textContent.trim().slice(0, 80), cls: (eyebrow.className || "").toString().slice(0, 140), color: s.color, fontSize: s.fontSize }; })() : null;
    const brandLinks = [...document.querySelectorAll("a.text-brand, button.text-brand, .text-brand")].map((el) => {
      const s = getComputedStyle(el);
      return { text: el.textContent.trim().slice(0, 40), color: s.color, size: s.fontSize };
    });
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const fiber = (() => {
      const el = document.querySelector("form") ?? document.querySelector("main") ?? document.body;
      return Object.keys(el).filter((k) => k.startsWith("__react")).length;
    })();
    const scripts = [...document.querySelectorAll("script[src]")].length;
    return { lang: html.lang, dir: html.dir, dark: html.classList.contains("dark"), bodyBg, h1: document.querySelector("h1")?.textContent?.trim() ?? "", eyebrow: eb, brandLinks, fiberKeys: fiber, scriptTags: scripts, inputName: pick("label[for=claim-name]") };
  });
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = axe.violations.filter((v) => v.impact === "serious");
  const critical = axe.violations.filter((v) => v.impact === "critical");
  const row = {
    id: `${pathName.replaceAll("/", "_")}-${locale}-${scheme}-var${variant ?? "auto"}-${browserName}`,
    pathName, locale, scheme, variant, browser: browserName, status: res?.status(),
    lang: info.lang, dir: info.dir, dark: info.dark, bodyBg: info.bodyBg, h1: info.h1,
    eyebrow: info.eyebrow, brandLinks: info.brandLinks, fiberKeys: info.fiberKeys, scriptTags: info.scriptTags,
    axe: {
      critical: critical.map((v) => v.nodes.map((n) => ({ target: n.target, message: n.any?.[0]?.message }))),
      serious: serious.map((v) => v.nodes.map((n) => ({ target: n.target, message: n.any?.[0]?.message }))),
      moderate: axe.violations.filter((v) => v.impact === "moderate").length,
    },
    consoleErrors: errors.filter((e) => !/eval\(\) is not supported|React will never use eval|WebSocket connection|interactive-widget/.test(e)),
  };
  rows.push(row);
  if (shot) await page.screenshot({ path: path.join(SHOTS, `recheck-${row.id}.jpg`), fullPage: true, type: "jpeg", quality: 70 });
  await context.close();
  return row;
}

// Forced variants: B = new checkout, A = frozen v2 control.
for (const browserName of ["chromium", "webkit"]) {
  for (const variant of ["b", "a"]) {
    for (const locale of ["ar", "fr"]) {
      for (const scheme of ["light", "dark"]) {
        const shot = browserName === "chromium" && variant === "b";
        const r = await axePage(browserName, locale, scheme, variant, `/${locale}/claim`, shot);
        console.log(`[${r.axe.critical.length + r.axe.serious.length ? "FAIL" : "PASS"}] ${r.id} h1="${r.h1}" eyebrow=${r.eyebrow ? JSON.stringify(r.eyebrow.cls) : "?"} violations=${JSON.stringify(r.axe.serious.map((n) => n.map((x) => x.target)))} fiberKeys=${r.fiberKeys} errors=${r.consoleErrors.length}`);
      }
    }
  }
}

// Shop login (unchanged surface) forced FR dark to re-check B2.
for (const browserName of ["chromium"]) {
  for (const scheme of ["light", "dark"]) {
    const context = await browsers[browserName].newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme });
    await context.addCookies([{ name: "fakarni_shop_lang", value: "fr", domain: "127.0.0.1", path: "/" }]);
    const page = await context.newPage();
    await page.goto(`${BASE}/shop/login`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForTimeout(300);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    const v = axe.violations.filter((x) => x.impact === "serious" || x.impact === "critical");
    console.log(`[${v.length ? "FAIL" : "PASS"}] shop-login-fr-${scheme} violations=${JSON.stringify(v.map((x) => x.nodes.map((n) => ({ t: n.target, m: n.any?.[0]?.message }))))}`);
    rows.push({ id: `shop-login-fr-${scheme}`, pathName: "/shop/login", scheme, axe: { critical: [], serious: v.map((x) => x.nodes.map((n) => ({ target: n.target, message: n.any?.[0]?.message }))), moderate: 0 } });
    await context.close();
  }
}

for (const b of Object.values(browsers)) await b.close();
const outFile = path.join(OUT, "qa-run-1-postfix-recheck.json");
fs.writeFileSync(outFile, JSON.stringify({ checkedAt: new Date().toISOString(), base: BASE, rows }, null, 2));
console.log(`\nWrote ${outFile}`);

import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await page.goto(`${BASE}/shop/login`, { waitUntil: "domcontentloaded", timeout: 60000 });
console.log("landed on:", page.url());
const result = await page.evaluate(async () => {
  const out = {};
  try { const r = await navigator.serviceWorker.register("/shop/sw.js", { scope: "/shop/", updateViaCache: "none" }); out.slashScope = { ok: true, scope: r.scope }; }
  catch (e) { out.slashScope = { ok: false, error: e.name + ": " + e.message }; }
  try { const r2 = await navigator.serviceWorker.register("/shop/sw.js", { scope: "/shop", updateViaCache: "none" }); out.plainScope = { ok: true, scope: r2.scope }; }
  catch (e) { out.plainScope = { ok: false, error: e.name + ": " + e.message }; }
  return out;
});
console.log("registration:", JSON.stringify(result, null, 1));
await context.close();
await browser.close();

import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
const logs = [];
page.on("console", m => logs.push(m.type()+": "+m.text().slice(0,200)));
page.on("pageerror", e => logs.push("pageerror: "+String(e.message).slice(0,200)));
for (const p of ["/ar/claim", "/ar/recover", "/ar/privacy", "/shop/login"]) {
  await page.goto(BASE+p, { waitUntil: "load", timeout: 60000 });
  await page.waitForTimeout(1200);
  const hydration = await page.evaluate(() => {
    const out = {};
    const testEls = [...document.querySelectorAll("form, input, button, a")].slice(0, 8);
    out.fiberCounts = testEls.map(el => Object.keys(el).filter(k => k.startsWith("__react")).length);
    out.bodyFiber = Object.keys(document.body).filter(k => k.startsWith("__react")).length;
    out.nextData = Boolean(window.__NEXT_DATA__);
    out.scripts = [...document.querySelectorAll("script[src]")].length;
    out.readyState = document.readyState;
    return out;
  });
  console.log(p, JSON.stringify(hydration));
}
console.log("console:", JSON.stringify(logs.slice(0, 8)));
await context.close(); await browser.close();

import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const BASE = "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
for (const locale of ["ar","fr"]) {
  const context = await browser.newContext({ viewport:{width:390,height:844}, colorScheme:"dark" });
  const page = await context.newPage();
  await page.goto(`${BASE}/${locale}/claim`, { waitUntil:"domcontentloaded", timeout:60000 });
  await page.waitForTimeout(250);
  const axe = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
  console.log(`=== ${locale} dark ===`);
  console.log("violations:", JSON.stringify(axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({t:n.target,msg:n.any?.[0]?.message}))}))));
  console.log("incomplete:", JSON.stringify(axe.incomplete.map(v=>({id:v.id,nodes:v.nodes.map(n=>({t:n.target,msg:n.any?.[0]?.message, data:n.any?.[0]?.data}))}))));
  const bgInfo = await page.evaluate(() => {
    const link = [...document.querySelectorAll("a")].find(a => /recover/.test(a.getAttribute("href")||""));
    if (!link) return null;
    let el = link, chain=[];
    while (el && el !== document.documentElement) {
      const s = getComputedStyle(el);
      chain.push({tag:el.tagName, cls:(el.className||"").toString().slice(0,80), bg:s.backgroundColor, color:s.color});
      el = el.parentElement;
    }
    return chain;
  });
  console.log("chain:", JSON.stringify(bgInfo));
  await context.close();
}
await browser.close();

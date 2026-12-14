import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const BASE = "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport:{width:390,height:844}, colorScheme:"dark", locale:"ar-DZ" });
const page = await context.newPage();
await page.goto(`${BASE}/ar/claim`, { waitUntil:"domcontentloaded", timeout:60000 });
await page.waitForTimeout(300);
const info = await page.evaluate(() => {
  const links = [...document.querySelectorAll('a[href*="/recover"]')].map(a=>{
    const r = a.getBoundingClientRect(); const s=getComputedStyle(a);
    return { href:a.getAttribute("href"), text:a.textContent.trim(), color:s.color, fs:s.fontSize, fw:s.fontWeight, rect:[r.x,r.y,r.width,r.height], display:s.display, visibility:s.visibility };
  });
  return { links, bodyBg: getComputedStyle(document.body).backgroundColor };
});
console.log("AR dark recover links:", JSON.stringify(info,null,1));
const axe = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
console.log("violations:", JSON.stringify(axe.violations.map(v=>v.nodes.map(n=>({t:n.target,msg:n.any?.[0]?.message})))));
console.log("passes count:", axe.passes.length, "incomplete:", axe.incomplete.length);
await context.close();
const c2 = await browser.newContext({ viewport:{width:390,height:844}, colorScheme:"dark", locale:"fr-DZ" });
const p2 = await c2.newPage();
await p2.goto(`${BASE}/fr/claim`, { waitUntil:"domcontentloaded", timeout:60000 });
await p2.waitForTimeout(300);
const axe2 = await new AxeBuilder({ page: p2 }).withRules(["color-contrast"]).analyze();
console.log("FR violations:", JSON.stringify(axe2.violations.map(v=>v.nodes.map(n=>({t:n.target,msg:n.any?.[0]?.message})))));
await c2.close();
await browser.close();

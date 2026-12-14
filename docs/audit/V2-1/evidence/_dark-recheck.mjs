import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const BASE = "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
for (const locale of ["ar","fr","ar","fr"]) {
  const context = await browser.newContext({ viewport:{width:390,height:844}, colorScheme:"dark" });
  const page = await context.newPage();
  await page.goto(`${BASE}/${locale}/claim`, { waitUntil:"domcontentloaded", timeout:60000 });
  await page.waitForTimeout(300);
  const links = await page.evaluate(() => [...document.querySelectorAll("a")].map(a=>{
    const s=getComputedStyle(a);
    return {text:a.textContent.trim().slice(0,24), href:a.getAttribute("href"), color:s.color, weight:s.fontWeight, size:s.fontSize};
  }));
  const axe = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa"]).analyze();
  const v = axe.violations.filter(x=>x.impact==="critical"||x.impact==="serious");
  console.log(locale, "dark violations:", JSON.stringify(v.map(x=>x.nodes.map(n=>({t:n.target,m:n.any?.[0]?.message})))));
  console.log(locale, "recover links:", JSON.stringify(links.filter(l=>(l.href||"").includes("recover"))));
  await context.close();
}
await browser.close();

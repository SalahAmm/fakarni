import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const BASE = "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
for (const locale of ["ar", "fr"]) {
  for (const scheme of ["dark", "light"]) {
    for (const run of [1, 2]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme });
      const page = await context.newPage();
      await page.goto(`${BASE}/${locale}/claim`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForTimeout(250);
      const variant = (await context.cookies()).find((c) => c.name === "fakarni_ab")?.value;
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze();
      const v = axe.violations.filter((x) => x.impact === "critical" || x.impact === "serious");
      const links = await page.evaluate(() => [...document.querySelectorAll("a")].map((a) => {
        const s = getComputedStyle(a);
        return { text: a.textContent.trim().slice(0,30), color: s.color, weight: s.fontWeight, size: s.fontSize, href: a.getAttribute("href") };
      }));
      const brand = links.filter((l) => l.color !== "rgb(20, 21, 26)" && l.color !== "rgb(243, 243, 241)");
      console.log(`--- ${locale} ${scheme} run${run} variant=${variant} violations=${v.map(x=>x.id+":"+x.nodes.length).join(",")||"none"}`);
      console.log("   links:", JSON.stringify(links));
      await context.close();
    }
  }
}
await browser.close();

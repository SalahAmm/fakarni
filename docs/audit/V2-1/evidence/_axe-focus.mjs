/** Focused axe detail for the claim color-contrast violations (QA run 1). */
import { chromium, webkit } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const BASE = "http://127.0.0.1:3000";
const targets = [
  { locale: "ar", scheme: "light" },
  { locale: "fr", scheme: "light" },
  { locale: "ar", scheme: "dark" },
  { locale: "fr", scheme: "dark" },
];
const browser = await chromium.launch({ headless: true });
const out = [];
for (const { locale, scheme } of targets) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme });
  const page = await context.newPage();
  await page.goto(`${BASE}/${locale}/claim`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(300);
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  for (const v of axe.violations.filter((x) => x.impact === "critical" || x.impact === "serious")) {
    out.push({
      locale,
      scheme,
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        html: n.html.slice(0, 600),
        failureSummary: n.failureSummary,
        any: n.any?.map((a) => ({ message: a.message, data: a.data })),
      })),
    });
  }
  // computed styles of the flagged elements
  const info = await page.evaluate(() => {
    const results = [];
    for (const el of document.querySelectorAll("p, span, a, label, summary, h1, button, small")) {
      const style = getComputedStyle(el);
      const text = (el.textContent ?? "").trim().slice(0, 60);
      if (!text) continue;
      const bg = getComputedStyle(el.closest("main") ?? document.body).backgroundColor;
      results.push({ tag: el.tagName, text, color: style.color, bg, size: style.fontSize, weight: style.fontWeight });
    }
    return results;
  });
  out.push({ locale, scheme, textStyles: info.slice(0, 60) });
  await context.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 2));

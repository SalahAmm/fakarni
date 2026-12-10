import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

const outDir = path.resolve("docs/screenshots");
fs.mkdirSync(outDir, { recursive: true });
const base = process.env.BASE_URL ?? "http://localhost:3000";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
let productId = null;
try {
  const result = await pool.query("SELECT public_id FROM products ORDER BY sort LIMIT 1");
  productId = result.rows[0]?.public_id ?? null;
} finally {
  await pool.end();
}

const browser = await chromium.launch({ headless: true });
const errors = [];

async function shot(name, url, options = {}) {
  const context = await browser.newContext({
    viewport: options.viewport ?? { width: 390, height: 844 },
    deviceScaleFactor: 1,
    locale: options.locale ?? "ar-DZ",
    isMobile: options.mobile ?? true,
    hasTouch: options.mobile ?? true,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${name}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${name} console: ${message.text()}`);
  });
  await page.goto(`${base}${url}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, name), fullPage: options.fullPage ?? true });
  if (options.login) {
    await page.fill("#admin-pin", "123456");
    await Promise.all([
      page.waitForURL(/\/admin$/, { timeout: 20000 }),
      page.click('button[type="submit"]'),
    ]);
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(outDir, options.login), fullPage: true });
  }
  await context.close();
}

await shot("home-ar-mobile.png", "/ar");
await shot("home-fr-mobile.png", "/fr", { locale: "fr-FR" });
await shot("home-ar-desktop.png", "/ar", {
  viewport: { width: 1440, height: 1000 },
  mobile: false,
  locale: "ar-DZ",
});
if (productId) {
  await shot("product-ar-mobile.png", `/ar/p/${productId}`);
}
await shot("card-ar-mobile.png", "/ar/card/VISITORCARD00001");
await shot("login-ar-mobile.png", "/ar/admin/login", {
  locale: "ar-DZ",
  login: "admin-dashboard-ar.png",
});

await browser.close();
console.log(JSON.stringify({ screenshots: fs.readdirSync(outDir), errors }, null, 2));

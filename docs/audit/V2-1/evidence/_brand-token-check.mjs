import { chromium } from "@playwright/test";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport:{width:390,height:844}, colorScheme:"dark" });
await context.addCookies([{name:"fakarni_shop_lang",value:"fr",domain:"127.0.0.1",path:"/"}]);
const page = await context.newPage();
await page.goto("http://127.0.0.1:3000/shop/login",{waitUntil:"domcontentloaded",timeout:60000});
await page.waitForTimeout(300);
const info = await page.evaluate(() => {
  const root = getComputedStyle(document.documentElement);
  const link = document.querySelector(".mt-7");
  return { brandToken: root.getPropertyValue("--brand").trim(), linkColor: link?getComputedStyle(link).color:null, bodyBg: getComputedStyle(document.body).backgroundColor };
});
console.log(JSON.stringify(info));
await browser.close();

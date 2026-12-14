import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
for (const [locale, pathName] of [["ar","/ar/claim"],["fr","/fr/claim"]]) {
  for (const [width,height] of [[390,844],[320,568]]) {
    for (const scheme of ["light","dark"]) {
      const context = await browser.newContext({ viewport:{width,height}, colorScheme: scheme });
      if (pathName.startsWith("/")) await context.addCookies([{name:"fakarni_ab",value:"claim_v21.b",domain:"127.0.0.1",path:"/"}]);
      const page = await context.newPage();
      await page.goto(BASE+pathName, {waitUntil:"domcontentloaded",timeout:60000});
      await page.waitForTimeout(250);
      const m = await page.evaluate(() => {
        const h=document.documentElement,b=document.body;
        const phone=document.querySelector("input#claim-phone")?.getBoundingClientRect();
        const cta=document.querySelector('button[type="submit"]')?.getBoundingClientRect();
        return { scrollW: Math.max(h.scrollWidth,b.scrollWidth), innerW: innerWidth, phoneY: phone?Math.round(phone.y):null, ctaBottom: cta?Math.round(cta.bottom):null };
      });
      console.log(`claim ${locale} ${width} ${scheme}: overflow=${m.scrollW-m.innerW} phoneY=${m.phoneY} ctaBottom=${m.ctaBottom}`);
      await context.close();
    }
  }
}
// AR vs FR keypad order on shop login
for (const lang of ["ar","fr"]) {
  const context = await browser.newContext({ viewport:{width:390,height:844} });
  await context.addCookies([{name:"fakarni_shop_lang",value:lang,domain:"127.0.0.1",path:"/"}]);
  const page = await context.newPage();
  await page.goto(BASE+"/shop/login",{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForTimeout(250);
  const buttons = await page.evaluate(() => [...document.querySelectorAll("button")].filter(b=>/^[0-9]$/.test(b.textContent.trim())).map(b=>{const r=b.getBoundingClientRect();return {t:b.textContent.trim(),x:Math.round(r.x),y:Math.round(r.y)}}).sort((a,b)=>a.y-b.y||a.x-b.x).map(b=>b.t));
  console.log(`shop login ${lang} keypad visual order:`, JSON.stringify(buttons));
  await page.screenshot({ path:`docs/audit/V2-1/evidence/screenshots/recheck-login-${lang}-390-light.jpg`, fullPage:true, type:"jpeg", quality:70 });
  await context.close();
}
await browser.close();

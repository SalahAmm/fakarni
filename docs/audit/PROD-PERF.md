# PROD-PERF — live production performance verification

Read-only audit of the deployed Fakarni app. Written by `prod-perf` (task-12); no app code or production data was modified.

- **Audited URLs:** `https://fakarni-gray.vercel.app/ar/claim` and `https://fakarni-gray.vercel.app/ar/admin/login`
- **Audit date:** 2026-12-11, 07:57–08:07 UTC (08:57–09:07 Africa/Algiers)
- **Deployment:** Vercel `cdg1` (Paris); Neon is `us-east-1` per `docs/PERFORMANCE.md` (not independently re-verified in this audit)
- **Access:** both pages are public and returned `200` without auth. `/ar/claim` and `/ar/admin/login` were measured as a first-time visitor would see them (fresh browser profile). Protected admin screens and `/ar/card/<token>` were **not** measured because they require the owner PIN / a live card token.

## Verdict

The live claim page **meets every number in `docs/PERFORMANCE.md`** (98 / LCP 1.4 s / TBT 180 ms), and beats the LCP target by ~150 ms. The remaining performance is already close to the React/Next floor; the largest headroom is in font bytes and the single render-blocking stylesheet, not in the app code.

| Budget | `docs/PERFORMANCE.md` | Live median (mobile, claim) | Verdict |
| --- | ---: | ---: | --- |
| Lighthouse Performance | 98 | **99** (98–99 over 3 runs) | **met / beat** |
| LCP | 1.4 s | **1.25 s** (1.245–1.250) | **met** (−150 ms) |
| TBT | 180 ms | **131 ms** (92–173) | **met** |
| CLS | 0 | **0** | **met** |
| Public first-load JS | ~110 KB gzip near floor | 148.1 KB compressed scripts / 10 requests (framework floor ≈112.5 KB = 76 %) | above the documented figure — see below |
| CSS | ~10.6 KB gzip | 10.3–10.7 KB | **met** |
| Critical fonts | ≤100 KB | 99.5 KB preloaded (4 woff2) | **met, zero margin** |
| Third-party requests | 0 | **0** (0 B) | **met** |
| LCP image | 27,896 B WebP, `fetchpriority=high` | 28.1 KB, preloaded, image audit 0 savings | **met** |
| AGENTS.md floor (≥95 / LCP ≤2.0 / CLS ≤0.05) | — | 98–99 / 1.25 s / 0 | **met** |
| INP ≤200 ms | — | not measured (lab-only audit; no CrUX field data for this origin) | unknown |

Live claim is **dynamic** (`Cache-Control: private, no-cache, no-store`, `X-Vercel-Cache: MISS`) by design: the setup lock and the signed-in-customer redirect force a server render. The `admin/login` page is also dynamic and public (PIN form, no auth wall).

## Method

- **Lighthouse 13.8.0**, Chrome for Testing 159.0.8154.6 (Playwright `chromium-1248`), mobile preset (Moto G Power, Slow 4G, 4× CPU, `--throttling-method=simulate`), performance category only:
  `CHROME_PATH=…\chromium-1248\chrome-win64\chrome.exe npx --yes lighthouse <url> --only-categories=performance --form-factor=mobile --screenEmulation.mobile --throttling-method=simulate --output=json --output-path=… --chrome-flags="--headless=new --no-sandbox"`
- All measurements were simulated (lantern) after a real page load; TTFB was additionally measured with `curl` from Casablanca against `cdg1`.
- Claim mobile was run **3×** (07:57:55Z, 07:58:27Z, 07:58:39Z); login mobile **1×** (07:59:27Z); claim desktop preset **1×** (08:06:34Z, contextual only). Raw JSON dumps live in `%TEMP%\fakarni-perf\` (not committed).
- One earlier login run aborted with Lighthouse `NO_NAVSTART` (headless transcript glitch) and was retried successfully; no numbers from the failed run are used.

## 1. Claim — `/ar/claim` (mobile)

### 1.1 Lighthouse metrics

| Run | Score | FCP | LCP | TBT | CLS | SI | TTI | Transfer |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 99 | 0.83 s | 1.245 s | 131 ms | 0 | 1.514 s | 2.441 s | 308,018 B |
| 2 | 99 | 0.88 s | 1.250 s | 92 ms | 0 | 1.545 s | 2.443 s | 307,676 B |
| 3 | 98 | 0.84 s | 1.250 s | 173 ms | 0 | 1.567 s | 2.489 s | 308,060 B |
| **Median** | **99** | **0.84 s** | **1.250 s** | **131 ms** | **0** | **1.545 s** | **2.443 s** | **≈308 KB** |

TBT varies ±40 % between identical runs (92–173 ms); the 173 ms run still passes. LCP is stable to ±5 ms.

### 1.2 TTFB

| Measurement | Claim | Login |
| --- | ---: | ---: |
| LH LCP-insight TTFB subpart (Slow-4G model) | 158 / 175 / 167 ms | 143 ms |
| LH `server-response-time` audit (trace-derived) | 35 / 34 / 35 ms | 33 ms |
| `curl` TTFB from Casablanca incl. DNS/TCP/TLS, p50 of 6 | **176 ms** (148–256) | **330 ms** (326–565) |
| `curl` first-byte wait after TLS completes, p50 of 3 | **79 ms** (68–168) | **245 ms** (242–426) |

Lighthouse's `server-response-time` is trace-derived think time and excludes connection/edge queueing; the `curl` rows are the observed end-to-end TTFB. The claim TTFB is healthy for a dynamic function in `cdg1`. Login is ~2–4× slower server-side than claim: `app/[locale]/admin/login/page.tsx:30` does `getSettingsRow()` and `:46` calls `getValidAdminSettings()`, which reads the same settings row again (`lib/auth/guard.ts`) — two uncached Neon reads where claim uses the `unstable_cache` public settings plus a JWT cookie. This is an admin-path latency finding, not a claim-budget item.

### 1.3 Transfer by resource type (Lighthouse `resource-summary`)

| Type | Requests | Transfer (run 1) | Notes |
| --- | ---: | ---: | --- |
| Script | 10 | 150,668 B | largest: 74,053 B (react-dom) + 38,803 B (router/app) |
| Font | 4 | 99,744 B | all four preloaded `High` priority |
| Image | 1 | 28,109 B | LCP: `/brand/storefront-strip.webp` |
| Stylesheet | 1 | 10,349 B | 49,287 B decoded; only render-blocking request |
| Document | 1 | 8,552 B | 30,699 B decoded incl. RSC flight data (~19 KB inline) |
| Other | 7 | 10,596 B | manifest 1,257 B, favicon 4,048 B, icon-192 1,408 B, 4 RSC prefetches |
| Media | 0 | 0 | — |
| **Third-party** | **0** | **0 B** | **all 24 requests same-origin** |
| **Total** | **24** | **≈301 KiB** | |

Third-party audit is empty: no analytics, no Google Fonts connection, fonts are self-hosted under `/_next/static/immutable/media/`.

### 1.4 Fonts (critical path)

The `Link` response header preloads four woff2 files; all were fetched at `High` priority in parallel with CSS and the LCP image:

| Preloaded file | Subset / weight | Resource | Wire |
| --- | --- | ---: | ---: |
| `…861d9be630ba44be-s.p…woff2` | Arabic 600 | 35,884 B | 36,135–36,303 B |
| `…941d061a2bd9e7fe-s.p…woff2` | Arabic 400 | 33,512 B | 33,764–33,791 B |
| `…4237cb37ca93cea7-s.p…woff2` | Latin 400 | 15,092 B | 15,334–15,399 B |
| `…3b5f3cdc08f76084-s.p…woff2` | Latin 600 | 13,944 B | 14,178–14,336 B |
| **Preloaded total** | | **98,432 B** | **99,496–99,744 B** |
| `…8c532a9e…`, `…d628deca…` (Cyrillic-ext 400/600) | not preloaded | 712 / 732 B | not fetched |
| `…eafc2389…`, `…f050114b…` (Latin-ext 400/600) | not preloaded | 3,908 / 3,908 B | not fetched |

Fonts are 32 % of the whole page transfer. `display: swap` and the generated adjusted fallback (`size-adjust: 101.17 %`) keep CLS at 0, so the fonts are not blocking text paint — they are consuming bandwidth ahead of the LCP image on Slow 4G.

### 1.5 JavaScript

- 10 script requests, **150.7 KB compressed** (474.0 KB decoded). `script-treemap-data` encoded attribution: react-dom `1wrgrj2nae6ul.js` 73,822 B; router/app `3dy9siprp2-le.js` 38,641 B; then `3uf5…` 10,401 B, `2ud5…` 8,150 B, `20nu5…` 4,981 B, `turbopack…` 4,842 B, `2k41…` 4,047 B, `10q…` 2,086 B, `178u…` 621 B, `0uk9…` 557 B. Framework floor = 112,463 B (76 %). The `<script noModule>` legacy chunk is emitted but not fetched by modern Chrome.
- Main-thread: 0.8–0.9 s total, of which script evaluation ≈0.37–0.41 s (4× CPU slowdown); JS execution time 0.4 s; **3 long tasks**, the largest 213 ms on `3dy9…` at ~2.3 s after navigation start in run 1 (post-LCP hydration/router work).
- Wasted code at first paint: treemap marks 191,243 of 474,039 decoded script bytes unused (react-dom 96,546 B, router/app 53,587 B); Lighthouse's conservative `unused-javascript` estimate is 30,988 B (42 %) of the react-dom chunk.
- The claim page itself ships **no page-level client island**: `AppClaimForm` is a server component with a server-action `<form>`; the only root island is `ServiceWorkerRegister` (`components/pwa/service-worker-register.tsx`, registers after `window.load`) plus the AppTopBar locale switcher. Most of this JS is the App Router floor.
- Extra requests after load: 4 `text/x-component` RSC prefetches at 0.5–1.1 s — two for `/ar/card` and two for `/ar/privacy` — triggered by the auto-prefetching `<Link>`s in `components/app/app-claim-form.tsx:81,85,91`. Each is a dynamic function invocation (the responses are `no-store`), so they add server work for no cache benefit.

### 1.6 CSS and first paint

One stylesheet, `/_next/static/immutable/chunks/2f1ivlp04ioz5.css`: 10,291–10,698 B wire / 49,287 B decoded, `VeryHigh` priority, render-blocking. Lighthouse 13's `render-blocking-insight` scores 0 and estimates **70–150 ms** savings across runs. The LCP breakdown for claim:

`timeToFirstByte 158–175 ms + resourceLoadDelay 61–96 ms + resourceLoadDuration 42–73 ms + elementRenderDelay 495–529 ms`

The LCP element is the storefront strip (`app/[locale]/(store)/claim/page.tsx:36-43`): 680×272 intrinsic, explicit `width`/`height`, `fetchpriority="high"`, WebP 27,896 B, preloaded from the document (`<link rel=preload as=image>`); `lcp-discovery-insight` and `image-delivery-insight` both pass with 0 savings. First paint happens at 0.83–0.88 s, so ~0.5 s of the LCP is render delay after the image is already fetched — the blocking CSS and the font bandwidth are the usual suspects.

## 2. Admin login — `/ar/admin/login` (mobile)

| Metric | Value |
| --- | ---: |
| Score | **97** |
| FCP / LCP | 0.807 s / **0.807 s** (LCP element is body text, no image) |
| TBT / CLS | 182 ms / 0 |
| SI / TTI | 1.450 s / 2.368 s |
| Transfer | 285,884 B (279 KiB), 22 requests |
| Script / Font / CSS / Document / Other | 160,461 B (11 req) / 99,543 B / 10,290 B / 5,873 B / 9,717 B |
| Third-party | 0 B |
| LCP breakdown | TTFB 143 ms + elementRenderDelay 642 ms |
| Render-blocking CSS | 1 request, 10,290 B, est. 130 ms |
| TTFB (curl from Casablanca, p50) | 330 ms incl. DNS/TCP/TLS (245 ms first-byte wait) |

Same font/CSS/JS profile as claim plus one page chunk (`3opy…` 9,906 B, the PIN form). The page also auto-prefetches `/ar/claim` twice. TBT 182 ms is marginally above the claim budget (180 ms) but login has no documented target; the meaningful number here is the ~245 ms server think time caused by the two uncached settings reads.

Context only: a true desktop-preset run of claim (`--preset=desktop`, no CPU/network throttling) scored **100** with LCP 0.356 s, TBT 2 ms, CLS 0.

## 3. Cache headers (observed on the live deployment)

| Resource | `Cache-Control` | Edge behaviour |
| --- | --- | --- |
| HTML `/ar/claim` | `private, no-cache, no-store, max-age=0, must-revalidate` | `X-Vercel-Cache: MISS` |
| HTML `/ar/admin/login` | same + `X-Robots-Tag: noindex, nofollow` | `MISS` |
| `/_next/static/immutable/chunks/*.js`, `*.css`, `media/*.woff2` | `public,max-age=31536000,immutable` | `HIT`, `Age` ≈ 907 s |
| `/brand/*.webp` | `public, max-age=31536000, immutable` | `HIT` |
| `/manifest.webmanifest` | `public, max-age=0, must-revalidate` + `ETag` | `MISS`, `Age: 0` (function-rendered every time) |
| `/icons/*.png` | `public, max-age=0, must-revalidate` + `ETag` | revalidated (`Age: 21`) |
| `/sw.js` | `no-cache, no-store, must-revalidate` + `Service-Worker-Allowed: /` | `HIT` (correct for a service worker) |
| `/ar/offline`, `/fr/offline` | `public, max-age=0, must-revalidate` | 200, 15,920 / 15,656 B |

Hashed build assets and brand images are correctly immutable; HTML is correctly `no-store`. The weak links are the non-hashed **icons, favicon and manifest**, which are revalidated on every visit (≈6.8 KB of conditional requests) even though they change at most once per deploy. `manifest.webmanifest` is also served by a function on every request (`MISS`/`Age: 0`) despite being static data.

## 4. Manifest / PWA / service worker

- **Manifest:** `GET /manifest.webmanifest` → 200, `application/manifest+json`, 1,100 B. Valid for installability: `name`, `short_name`, `id: "/ar"`, `start_url: "/ar/claim"`, `scope: "/"`, `display: standalone` (+ `display_override`), `orientation: portrait`, `background_color: #eef1f0`, `theme_color: #17324d`, `dir: rtl`, `lang: ar`, icons 192 any / 512 any / 512 maskable, two shortcuts (`/ar/admin`, `/ar/admin/scan`), categories `shopping`, `lifestyle`.
- **Icons:** `/icons/icon-192.png` 1,190 B, `/icons/icon-512.png` 3,666 B, `/icons/maskable-512.png` 3,183 B, `/icons/apple-touch-icon.png` 1,106 B, `/icons/badge-72.png` 194 B — all 200 and same-origin.
- **HTML wiring:** `<link rel="manifest" href="/manifest.webmanifest">`, `apple-mobile-web-app-*` meta, `mobile-web-app-capable`, `theme-color #1428a1` (**mismatch** with the manifest's `theme_color #17324d`), icons linked, `next-size-adjust`.
- **Service worker:** `GET /sw.js` → 200, 4,626 B, `fakarni-v2`, `updateViaCache: none`, registered only in production after `window.load` (`components/pwa/service-worker-register.tsx:13-20`), so it never delays first-load metrics. Precaches 7 URLs on install (icons ×3, `plaque.webp`, `storefront-strip.webp`, `/ar/offline`, `/fr/offline` ≈77 KB decoded), cache-first for static assets, network-first for navigations, offline card fallback, Web Push handlers. First-load Lighthouse runs are uncontrolled by the SW, so the SW did not affect the numbers above.
- **Back/forward cache:** Lighthouse `bf-cache` score 0 — "main resource has `cache-control: no-store`" and "JS request received `no-store`". Back-navigation to claim re-renders from the server. Acceptable for a personalised flow, but it is the reason back/forward cannot reuse a page.
- PWA capability is therefore intact (manifest + installable icons + service worker); the remaining PWA perf gap is caching, not markup.

## 5. Comparison with `docs/PERFORMANCE.md`

The claim row in `docs/PERFORMANCE.md` (*98 / 1.4 s / 180 ms / CLS 0*) reproduces **or is beaten** on the live deployment. Two statements in that doc need a refresh:

1. **"Public first-load JS is near the React/Next floor (~110KB gzip)"** — the live page ships **150.7 KB compressed** (148.1 KB encoded by treemap) across 10 requests. The React/Next floor is still the dominant part (≈112.5 KB, 76 %), so "dominated by the framework floor" is true, but the total is ~36 % above the figure quoted and should be re-baselined (the earlier `docs/audit/PERF.md` also measured ≈146 KB, so the live number is consistent with that audit, not with the 110 KB line).
2. **"Fonts ≤100KB critical"** is met at 99.5 KB, i.e. **at the limit with no margin** — adding a weight or a subset would break it.

Everything else in the doc matches the live deployment: zero third-party requests, self-hosted fonts, WebP brand images with immutable caching, plain `<img>` + `width`/`height` + `fetchpriority="high"` for the LCP image, dynamic claim page due to the setup lock, `cdg1` functions with Neon in `us-east-1`.

## 6. Top 3 bottlenecks and concrete fixes

Ranked by the bandwidth/timing they demonstrably consume on a mid-range phone over Slow 4G. None of these break the current budget — they are the headroom between 99 and 100 and between LCP 1.25 s and ~1.0 s.

### #1 — Four preloaded woff2 files, 99.5 KB, all `High` priority (32 % of page bytes)

**Evidence.** `Link` header preloads Arabic 400/600 (69.4 KB) **and** Latin 400/600 (29.0 KB); all four are fetched at `High` priority racing the 28 KB LCP image and the 10.3 KB render-blocking CSS. At the modelled 1.47 Mbps that is ≈540 ms of bandwidth for fonts alone, where the page copy is Arabic-first and only a handful of Latin strings ("48h", the phone placeholder, brand name) need the Latin faces. This is the largest single payload after JS and the only budget sitting exactly at its limit.

**Fix.** Stop preloading the Latin faces:
- Preferred: declare two `next/font` instances — Arabic weights with `preload: true`, Latin faces with `preload: false` — keeping the same `--font-plex` variable wiring (`app/[locale]/layout.tsx:13-19`). Latin then loads lazily via `unicode-range` when a Latin glyph paints, behind the LCP image.
- Or, if the few Latin glyphs can tolerate the adjusted fallback, ship only `subsets: ["arabic"]` and drop the Latin faces entirely.
- Do not add weights/subsets without re-checking the ≤100 KB critical-font budget.

**Expected gain:** −29 KB critical bytes (≈ −160 ms of Slow-4G bandwidth), less contention on the LCP image, LCP target ~1.0–1.1 s; verify the Arabic FOUT/visual diff (CLS should stay 0 through the existing adjusted fallback).

### #2 — One 10.3 KB render-blocking stylesheet gates first paint

**Evidence.** The only render-blocking request is the single Tailwind stylesheet; Lighthouse estimates **70–150 ms** savings, and the LCP `elementRenderDelay` is 495–529 ms on claim (642 ms on login) even though the LCP image completes its load early. CSS is already preloaded via the `Link` header and immutable-cached, so this cost is first-visit only — exactly the QR-entry case.

**Fix.** Enable `experimental.inlineCss: true` in `next.config.ts` (supported and documented in the installed Next 16.5.1: inlines all CSS into `<head>` in production builds). Trade-offs are documented: global (not per-route), styles are duplicated in the RSC payload on initial load, returning visitors re-download CSS with HTML. For a 10.3 KB gzip stylesheet on a single-visit mobile entry page this is likely net-positive; measure before/after with Lighthouse and revert if the HTML+TBT trade-off loses. Alternative if inlining is rejected: accept the first-visit cost (returning visitors already benefit from the immutable cache) and reduce blocking bytes rather than the request.

**Expected gain:** one fewer round trip and ~70–150 ms of blocking; subsequent-visit behaviour unchanged (cached HTML is `no-store` anyway).

### #3 — JS floor plus idle hydration and duplicated RSC prefetches

**Evidence.** 150.7 KB compressed JS in 10 requests; script evaluation 0.37–0.41 s at 4× CPU; TBT 92–173 ms; a 213 ms long task at ~2.3 s in one run (router/hydration after LCP); 191 KB of 474 KB decoded script bytes are unused at first paint. On top of the framework floor, the claim page issues **4 dynamic RSC prefetches** (`/ar/card` ×2, `/ar/privacy` ×2) after load, each a function invocation returning `no-store`.

**Fix.** Cheap and safe first: pass `prefetch={false}` to the three `<Link>`s in `components/app/app-claim-form.tsx:81,85,91` (and the `/ar/claim` link on the login page). That removes the 4 function invocations per claim view and the idle RSC/hydration work they trigger. Do **not** try to shrink the framework chunk with extra libraries or code-splitting tricks — the claim page has no page-level client island left (`AppClaimForm` is a server form; only the SW registrar and locale switcher hydrate). The next real step is the static-shell/PPR work already sketched in `docs/PERFORMANCE.md`, not micro-optimising the 148 KB floor.

**Expected gain:** fewer serverless invocations and a smaller post-load main-thread tail (helps TBT variance and INP once measurable); JS budget cannot fall below ~112 KB without an architecture change.

## 7. Smaller findings (ordered by effort/value)

1. **Weak cache TTLs on non-hashed static files.** `/icons/*`, `/favicon.ico` and `/manifest.webmanifest` are `max-age=0, must-revalidate`, so every visit revalidates them (≈6.8 KB, 3 conditional requests) and the manifest is server-rendered each time (`MISS`). Give the icons/favicon a long TTL (they are deploy-versioned by content) and serve the manifest statically (`export const dynamic = "force-static"` in `app/manifest.ts` or move it to `public/`) with `max-age` ≥ 3600.
2. **`bf-cache` blocked by `no-store`.** Two failure reasons on claim. If back/forward reuse of the claim form is desired, `private, no-cache` would allow bfcache while still requiring revalidation; keep `no-store` on card/token pages where personal data is rendered. Decide against the setup/session redirect behaviour before changing.
3. **Manifest/meta theme-colour mismatch.** `app/manifest.ts:16` `theme_color #17324d` vs `<meta name="theme-color" content="#1428a1">` (viewport theme colour in `app/[locale]/layout.tsx`). Cosmetic, but the installed app and browser chrome differ by default.
4. **Login TTFB (~245 ms server think).** Two uncached settings reads (`app/[locale]/admin/login/page.tsx:30,46` → `getSettingsRow` twice via the guard). A short-tagged settings cache with `updateTag('settings')` on settings mutations would cut most of it, but must preserve the PIN/session-version revocation semantics (`lib/auth/guard.ts`); treat as a separate, carefully-reviewed change.
5. **`docs/PERFORMANCE.md` JS figure** should be re-baselined to the measured 148 KB compressed (framework floor ≈112.5 KB), or annotated as "framework floor", so the next audit does not flag a false regression.
6. **TBT variance** of ±40 % between identical Lighthouse runs means a single run is not a reliable gate; gate on the median of 3 (as done here).
7. **Card page and protected admin screens** remain unmeasured (no production token/PIN). The prior `docs/audit/PERF.md` card LCP concern (3.2 s on the local build, TTFB-driven) could not be re-verified against this deployment and should not be assumed fixed or broken.

## 8. Caveats

- Lab-only measurement: Lighthouse mobile uses the Slow-4G/Moto G Power lantern model; there is no CrUX field data for this origin. TTFB was measured with `curl` from Casablanca (RTT 20–30 ms to `cdg1`), which is not field traffic.
- Fresh Chrome profile for every run: no disk cache and no service-worker control, so repeat-visit numbers are inferred from immutable cache headers, not measured.
- One login run only; login TBT (182 ms) has no documented target and one sample cannot establish variance.
- The claim page is dynamic and its TTFB is serverless-function latency, not edge latency; the 176 ms p50 from Casablanca is healthy but should not be compared with static-asset TTFB.
- INP is not measured by Lighthouse and there is no field data, so interaction latency remains a proxy via TBT.

## 9. Reproduction

```powershell
$env:CHROME_PATH = "C:\Users\Fool\AppData\Local\ms-playwright\chromium-1248\chrome-win64\chrome.exe"
npx --yes lighthouse https://fakarni-gray.vercel.app/ar/claim `
  --only-categories=performance --form-factor=mobile --screenEmulation.mobile `
  --throttling-method=simulate --output=json --output-path="$env:TEMP\perf-claim.json" `
  --chrome-flags="--headless=new --no-sandbox" --quiet
# repeat 3x; use medians. Login: same command against /ar/admin/login.
# Desktop context: same command with --preset=desktop (do not combine with --form-factor=mobile).

# TTFB (TLS excluded = time_starttransfer - time_appconnect):
curl.exe -s -o NUL -w "dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer}`n" `
  https://fakarni-gray.vercel.app/ar/claim
```

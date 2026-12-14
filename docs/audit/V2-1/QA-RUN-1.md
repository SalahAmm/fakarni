# QA Run 1 — v2.1 foundation (read-only)

**Date:** 2026-12-14 (Africa/Casablanca; all timestamps local unless marked Z)
**Branch:** `feat/v2-1-production` @ `7578df3` (`7578df39ca01269d2cff40b47ee14ed8942a438f`)
**Target:** `http://127.0.0.1:3000` (local dev server, dev database)
**DB:** `/api/health` → `{"ok":true,"service":"fakarni","db":true,"schema":true}`; Drizzle journal has 6 migrations (`0000`–`0005_mixed_marvex`) — dev DB is migrated through 0005 as expected.
**Evidence dir (exact):** `D:\fakarni\docs\audit\V2-1\evidence\` (workspace-relative `docs/audit/V2-1/evidence/`)

> **Read-only guarantee.** Only GET/HEAD requests were made. No claim form was submitted, no Server Action was invoked, no customer/voucher row was created, no WhatsApp or push was sent, no production system was touched, and no source file was edited. The Playwright harness runs with `serviceWorkers: "block"` for the visual/a11y matrix and uses detached contexts for the two registration probes.

> **Moving-tree caveat (important).** The working tree was being actively edited by other v2.1 agents during this run (`e3-auth`, `e5-filters`, `e6-customer`, `e7-owner`, `e9-performance` were all running). At the start count the tree had **145 modified tracked files**. The measured pass below is a **snapshot at 08:59:22–09:00:52 local**, not a frozen release verdict; two findings (`/shop/sw.js` header, claim name label) were changing *during* the run. Re-run after all E-tasks land before using these counts as a release gate. See [§11](#11-moving-tree-caveats).

---

## 1. Verdict

| Metric | Result |
| --- | --- |
| Checks run | **142** |
| Pass | **115** |
| Fail | **25** |
| Info | **2** |
| Claim page matrix (2 engines × 320/390 × light/dark × AR/FR) | **9 / 16 pass** |
| Shop login matrix (same 16 cells) | **16 / 16 pass** |
| Axe critical+serious clean | **16 / 32 page runs** |
| Horizontal overflow (all 32 runs) | **0 px** in every run |
| Console/page errors (gated) | **0** (dev-only noise excluded; see §11.3) |
| Cookie/session split checks | **7 / 7 pass** |
| HTTP + redirect checks | **18 / 19 pass** |
| PWA/manifest/SW checks | **17 / 20 pass**, 2 info |

**Foundation verdict: PASS.** The measured snapshot below (08:59–09:00) found two real WCAG-AA defects, an A/B label divergence and a few low-severity findings; a **post-fix recheck at 09:20–09:24** confirmed the two contrast defects, the mirrored keypad, the `/ar/start` origin leak and the shop-SW cache-header override are **all fixed**, and the A/B label difference is **intentional** (variant A is the frozen v2 control). Everything the foundation pass was asked to prove about the **two-app split, redirects, manifests, service-worker scopes, cookie names/paths, PWA metadata, no cross-app links/copy, and 320/390 layout passed**. Remaining after the recheck: one P3 config deviation (`Service-Worker-Allowed: /shop` missing its trailing slash) and one **environment** blocker (the shared dev server hydrates no client island — an E1/E8 dev-runtime issue, not island code, which gates interaction-level QA only). See [§9](#9-post-fix-recheck-0920-0924) for the recheck evidence.

---

## 2. What was verified (pass/fail table)

> **These tables are the 08:59–09:00 measured snapshot (pre-fix).** The 09:20–09:24 post-fix recheck — forced A/B variants, 18/18 axe clean, B1/B2/B4/B6 resolved — is in [§9](#9-post-fix-recheck-0920-0924).

| # | Area | Checks | Pass | Fail | Notes |
| --- | --- | --- | --- | --- | --- |
| H | Health + redirects + app boundary (HTML) | 19 | 18 | 1 | only H22 (dev origin) fails |
| P | Manifests, service workers, icons, offline shells, PWA metadata | 20 | 17 | 1 (+2 info) | P6 header deviation |
| R | Render matrix (claim + shop login, 32 page runs) | 64 | 57 | 7 | all 7 are variant-A name label |
| A | Axe critical/serious on claim + login | 32 | 16 | 16 | 8 light-mode claim, 4 FR-dark claim, 4 FR-dark login |
| C | Session cookies / cross-app boundary | 7 | 7 | 0 | negative-cookie tests only, see §8 |

Full per-check list, raw detail and per-run objects: `docs/audit/V2-1/evidence/qa-run-1-results.json`.
Raw console: `docs/audit/V2-1/evidence/qa-run-1-console.log`.

### 2.1 Health, redirects, boundary checks

| ID | Check | Result | Evidence |
| --- | --- | --- | --- |
| H1 | `/api/health` 200 with `ok/db/schema: true` | PASS | `{"ok":true,"service":"fakarni","db":true,"schema":true}` |
| H2 | `/ar/claim` 200 | PASS | rendered AR claim |
| H3 | `/fr/claim` 200 | PASS | rendered FR claim |
| H4 | `/shop/login` 200 | PASS | owner PIN wall renders |
| H5 | `/shop` → login | PASS | `307 /shop/login` |
| H6 | `/admin` → `/shop` | PASS | `307 /shop` |
| H7 | `/ar/admin` → `/shop` | PASS | `307 /shop` |
| H8 | `/ar/setup` → `/shop/setup` | PASS | `307 /shop/setup` |
| H9 | `/fr/setup` → `/shop/setup` | PASS | `307 /shop/setup` |
| H10 | `/setup` → `/shop/setup` | PASS | `307 /shop/setup` |
| H11 | `/start` customer-only (final target not the console) | PASS | `307 /ar/start` → `/ar/claim` |
| H12 | `/fr/start` customer-only | PASS | `307 /fr/claim` |
| H13 | claim HTML contains no `/shop` or `/admin` links | PASS | `links: []` |
| H15 | `/shop/login` contains zero customer claim copy (AR+FR h1/sub/cta/consent/trust) | PASS | `claim-copy-leaks: []` |
| H16 | shop login links only `/shop.webmanifest`, never customer manifest; apple title ≠ MyLife VIP | PASS | manifest `/shop.webmanifest`, apple title `المحل — ماي لايف`, 0 customer-manifest links |
| H17 | `/ar/admin/login` → `/shop/login` | PASS | `307 /shop/login` |
| H18 | `/fr/admin/insights` → `/shop/insights` | PASS | `307 /shop/insights` |
| H20 | claim response sets no shop/admin cookie | PASS | `Set-Cookie: (none)` on first load; only `fakarni_att`/`fakarni_ab` on subsequent (`SameSite=Lax`, `Path=/`) |
| H21 | shop login response sets no customer cookie | PASS | `Set-Cookie: (none)` |
| H22 | redirect keeps the requested origin | **FAIL** | `/ar/start` → `Location: http://localhost:3000/ar/claim` even when requested via `127.0.0.1:3000` — see B5 |

`/shop/login` response headers verified as private: `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`; `/ar/claim`: `Cache-Control: no-store`. Full security headers (CSP, HSTS, COOP, frame-ancestors `none`) present on every route sampled.

### 2.2 PWA: manifests, service workers, icons, metadata

| ID | Check | Result | Detail |
| --- | --- | --- | --- |
| P1 | Customer `/manifest.webmanifest` | PASS | `MyLife VIP — فكرني`, short `MyLife VIP`, id `/`, start `/start`, scope `/`, **0 shortcuts**, no `/shop` icons |
| P2 | Shop `/shop.webmanifest` | PASS | `المحل — ماي لايف`, short `المحل`, id/start `/shop`, scope `/shop`, shortcuts `["/shop","/shop/scan"]` only, `/shop/icons/*` only |
| P3 | Customer icons resolve (192/512/maskable) | PASS | 200 `image/png` each |
| P4 | Shop icons resolve (192/512/maskable/apple-touch) | PASS | 200 `image/png` each |
| P5 | `/sw.js` headers | PASS | 200 JS, `Service-Worker-Allowed: /`, `Cache-Control: no-cache, no-store, must-revalidate` |
| P6 | `/shop/sw.js` headers | **FAIL** | `Service-Worker-Allowed: /shop` (missing trailing slash; spec/comment say `/shop/`); `Cache-Control: no-store, max-age=0` instead of intended no-cache rule — see B4 |
| P7 | Customer SW guards `/shop`, `/api`, legacy admin; never caches owner HTML; only purges customer caches | PASS | static assertion against `public/sw.js` |
| P8 | Shop SW skips login/setup/join/recover, snapshots only `/shop`, owns only `fakarni-shop-*` caches | PASS | static assertion against `public/shop/sw.js` |
| P9 | Claim PWA metadata | PASS | `link[rel=manifest]="/manifest.webmanifest"`, `theme-color="#1428A1"`, apple title `MyLife VIP` |
| P10 | Claim never references the shop manifest | PASS | — |
| P11 | Offline shells | PASS | `/offline.html` 200, `/shop/offline.html` 200 |
| P12 | Runtime SW registration (informational) | INFO | 0 registrations expected: `ServiceWorkerRegister` is production-only (`NODE_ENV !== "production"` early return). Registration/scope was proven manually — see P6/B4 |
| P6b | Cache-header precedence observation | INFO | the generic `/shop/:path*` `no-store` rule is last-match-wins over the specific `/shop/sw.js` cache rule |

### 2.3 Render matrix — 2 browsers × 2 viewports × light/dark × AR/FR

| Dimension | Result |
| --- | --- |
| Viewports | 390×844 and 320×568, no horizontal overflow (max delta **0 px**) |
| Engines | Chromium 1255 + WebKit 2388 (Playwright 1.65.2) |
| Themes | light + dark applied (`html.dark`, `color-scheme` verified) |
| Locales | AR `lang=ar dir=rtl`, FR `lang=fr dir=ltr` on every run |
| Claim fields | `input#claim-phone[type=tel][inputmode=tel][dir=ltr][required]`, `input#claim-name`, consent checkbox in a 44px row, sticky submit CTA; labels/placeholders/focus ring present |
| Claim CTA | exact copy match: `احجز هديتي` / `Réserver mon cadeau` |
| Shop login | owner-branded PIN wall: shop name in header (e.g. `ماي لايف ماتريس`), `Accès équipe` / `دخول الفريق`, 10 digit buttons + delete + open, hidden `input[name=pin]`, shop manifest only, zero customer claim copy |
| Screenshots | 32 page screenshots + 1 boundary screenshot, JPEG full-page — `docs/audit/V2-1/evidence/screenshots/` |
| HTML snapshots | 8 files (`*-390-light-*.html`) for copy/SEO inspection |

Representative screenshots:
- ![AR claim 390 light](evidence/screenshots/claim-ar-390-light-chromium.jpg)
- ![FR claim 320 dark](evidence/screenshots/claim-fr-320-dark-chromium.jpg)
- ![FR shop login 390 light](evidence/screenshots/login-fr-390-light-chromium.jpg)
- ![customer cookie cannot open /shop](evidence/screenshots/cookie-customer-cookie-on-shop.jpg)

The 7 failing render cells are **not layout/lang/field failures** — they are the variant-A name label copy divergence (B3): all seven have `status=200`, correct `lang/dir`, correct phone/consent/CTA, 0 overflow, 0 console errors, and only `labelsOk=false` because the name field label is `الاسم`/`Nom` instead of `الاسم (اختياري)`/`Nom (facultatif)`.

### 2.4 Axe (critical + serious only gate)

| Surface/mode | Runs | Clean | Failing rule | Detail |
| --- | --- | --- | --- | --- |
| Claim, light, AR+FR, both engines, 320+390 | 8 | **0** | `color-contrast` (serious) | `.text-muted-foreground/80` eyebrow: `#7b7d83` on `#f3f3f1`, 12px → **3.7:1** (needs 4.5) |
| Claim, dark, FR, both engines, 320+390 | 4 | **0** | `color-contrast` (serious) | `.text-brand` recover link: `#2f55e8` on `#0a0b0e`, 13px → **3.35:1** |
| Claim, dark, AR | 4 | 4 | — | axe reported clean, but the same computed pair (`rgb(47,85,232)` on `rgb(10,11,14)` = **3.35:1**) is present; tooling gap, treat as the same defect (B2) |
| Shop login, light (AR+FR) | 8 | 8 | — | — |
| Shop login, dark, AR | 4 | 4 | — | — |
| Shop login, dark, FR | 4 | **0** | `color-contrast` (serious) | `.mt-7` “Code oublié ?” link: `#2f55e8` on `#0a0b0e`, 15px → **3.35:1** |

Zero critical violations anywhere; zero serious violations on all light-mode shop-login runs.

### 2.5 Cookie / session split

| ID | Check | Result |
| --- | --- | --- |
| C1 | `/shop` with forged `fakarni_customer` cookie → `/shop/login` (never the console) | PASS (`307`) |
| C2 | `/shop` with forged `fakarni_shop` cookie → `/shop/login` | PASS (`307`) |
| C3 | `/shop` with forged legacy `fakarni_admin` cookie → `/shop/login` | PASS (`307`) |
| C4 | `/ar/claim` with a forged customer cookie still renders the claim (no cross-redirect) | PASS (`200`, final URL `/ar/claim`) |
| C5 | Browser-level: customer cookie cannot open `/shop` | PASS (lands `/shop/login`, status 200, 0 console errors, screenshot captured) |
| C6 | Static split: `fakarni_customer` path `/` Lax, `fakarni_shop` path `/shop` Strict, `fakarni_shop_device` path `/shop`, separate audiences (`fakarni-customer` vs `fakarni-shop`) and secrets | PASS (`lib/auth/session.ts`) |
| C7 | claim route with a customer cookie sets neither a shop cookie nor a customer session (`fakarni_att`/`fakarni_ab` only) | PASS |

**Limitation:** a *valid* customer cookie and a *valid* staff cookie were not minted (doing so requires a real claim or staff PIN; the pass must not submit a claim). The negative-cookie tests above prove the boundary rejects cross-app/forged state; the positive path is covered by source + unit tests and should be re-proven by E2E with fixtures. `/shop/login` also never sets `fakarni_customer`.

---

## 3. Commands used

All from `D:\fakarni`.

```powershell
# 1. Health / redirect probes (no redirect following, then with following)
curl.exe -s -o NUL -w "%{http_code} %{redirect_url}" http://127.0.0.1:3000/api/health
curl.exe -s -o NUL -w "%{http_code} %{redirect_url}" http://127.0.0.1:3000/shop
curl.exe -s -o NUL -w "%{http_code} %{redirect_url}" http://127.0.0.1:3000/admin
curl.exe -s -o NUL -w "%{http_code} %{redirect_url}" http://127.0.0.1:3000/ar/admin
curl.exe -s -o NUL -w "%{http_code} %{redirect_url}" http://127.0.0.1:3000/ar/setup
curl.exe -s -o NUL -w "%{http_code} %{redirect_url}" http://127.0.0.1:3000/start   # chain ends /ar/claim

# 2. Manifests + SW headers + icons
curl.exe -s -D - -o NUL http://127.0.0.1:3000/shop/sw.js   # Service-Worker-Allowed
curl.exe -s http://127.0.0.1:3000/manifest.webmanifest
curl.exe -s http://127.0.0.1:3000/shop.webmanifest

# 3. Full read-only matrix: health/redirects/manifests/SW/cookies + 32 page runs + axe
node docs/audit/V2-1/evidence/qa-run-1.mjs

# 4. Focused axe detail (element, colors, ratio)
node docs/audit/V2-1/evidence/_axe-focus.mjs

# 5. Shop SW registration/scope probe against the live header
node docs/audit/V2-1/evidence/_sw-scope-test.mjs
```

Tooling: Node `v26.7.0`, Playwright `1.65.2` (`@playwright/test`), `@axe-core/playwright` `4.14.1`, Chromium + WebKit from the installed Playwright browser set. No new dependency was installed.

---

## 4. Top bugs

Status legend: ✅ resolved and re-verified · ⚪ intentional, not a defect · ⚠️ open.

| Bug | Severity | Status (post-fix recheck 09:20–09:24) |
| --- | --- | --- |
| B1 claim light-mode eyebrow contrast | P1 | ✅ resolved — eyebrow is now `text-muted-foreground` (no `/80`); 0 axe violations on 16/16 forced-variant claim runs |
| B2 dark-mode `--brand` link contrast | P1 | ✅ resolved — dark `--brand` is now `#7c9bff`; claim + shop-login dark axe-clean |
| B3 variant-A name label | — | ⚪ **not a defect** — A is the intentional frozen-v2 control arm (confirmed by E6); force `fakarni_ab=claim_v21.b` for new-checkout QA |
| B4 mirrored AR PIN keypad | P2 | ✅ resolved — live keypad order is `1 2 3 / 4 5 6 / 7 8 9 / 0` in both AR and FR |
| B5 `/shop/sw.js` scope header | P3 | ⚠️ **open** — `Service-Worker-Allowed: /shop` (no trailing slash); cache-header override is fixed; registration with scope `/shop/` works |
| B6 `/ar/start` origin leak | P3 | ✅ resolved — 307 now returns relative `location: /ar/claim` |

> Environment blocker (not a bug in the claim): **the shared dev server hydrates no client island at the time of this pass** (0 React fiber keys on claim/recover/privacy/shop-login; CSP blocks React dev `eval()`; Turbopack HMR WS fails). SSR and no-JS paths are valid; island interactions (value preservation, pending state, inline errors, sheets) are **not exercisable in this environment** and were not judged. Owned by E1/E8; see [§9.3](#93-hydration-probe-shared-dev-server).

### B1 — P1 — Claim light-mode eyebrow fails WCAG AA contrast (axe serious) — ✅ RESOLVED

- **Observed:** 8/8 light-mode claim runs (AR + FR, 320 + 390, Chromium + WebKit).
- **Element:** `<span class="shrink-0 text-caption font-medium text-muted-foreground/80">خطوة وحدة، 20 ثانية</span>` / `Une étape, 20 secondes` (the claim summary step label).
- **Measured:** foreground `#7b7d83` on background `#f3f3f1`, 12px normal → **3.7:1**; WCAG AA small text needs 4.5:1.
- **Why it matters:** D1 §12 gates the claim on **Axe 0 serious/critical**; this is the only violation on light claim and it is user-visible (faint eyebrow, screenshot above).
- **Likely fix:** drop the `/80` opacity (full `text-muted-foreground` is `#5d5f67` → ≈5.7:1 on `#f3f3f1`), or use a dedicated AA-passing subtle-foreground token.
- **Repro:** `node docs/audit/V2-1/evidence/_axe-focus.mjs`; or open `/ar/claim` light and run axe `color-contrast`.
- **Evidence:** `qa-run-1-results.json` (claim `*-light-*` runs), `axe-focus.json`, `screenshots/claim-ar-390-light-chromium.jpg`.

### B2 — P1 — Dark-mode `--brand` link text fails WCAG AA (claim + shop login) — ✅ RESOLVED

- **Observed:** 4/4 FR-dark claim runs (`.text-brand` recover link “Retrouver ma carte”, 13px) and 4/4 FR-dark shop-login runs (`.mt-7` “Code oublié ?” link, 15px).
- **Measured:** `--brand` `#2f55e8` on dark background `#0a0b0e` → **3.35:1** (needs 4.5:1).
- **Locale note:** AR dark runs were reported clean by axe, but the AR recover link computes the **same** `rgb(47,85,232)` on `rgb(10,11,14)` = 3.35:1; flipping FR page `dir` did not change axe’s verdict. Treat this as one token-level defect affecting both locales and both surfaces, not a locale CSS difference. Manual ratio is the evidence for AR.
- **Likely fix:** raise dark-mode brand lightness (or add a `--brand-on-background` token used for links) so small text hits 4.5:1; verify on claim recover, shop-login forgot link, and other `text-brand` links.
- **Repro:** `node docs/audit/V2-1/evidence/_dark-recheck.mjs`; or open `/fr/claim` dark + axe `color-contrast`.
- **Evidence:** `axe-focus.json`, results JSON (`claim-fr-*-dark-*`, `login-fr-*-dark-*`), screenshots `claim-fr-320-dark-chromium.jpg`, `login-fr-390-light-chromium.jpg` (light is clean; use dark shot for contrast).
- **Post-fix (09:20–09:24):** dark `--brand` is now `#7c9bff`, and axe is clean on FR and AR claim dark (forced A and B), plus shop-login light+dark — see §9.

### B3 — P2 — A/B variant A renders the name field label without “(optional)” marker — ⚪ INTENTIONAL (not a defect)

- **Observed:** claim runs are assigned `fakarni_ab=claim_v21.a|b`. Every variant-**A** run (7/16 claim runs: all light/dark 320/390 combinations that drew A) renders the name label as `الاسم` / `Nom`; every variant-**B** run renders `الاسم (اختياري)` / `Nom (facultatif)`.
- **Disposition (E6, 09:19):** variant A is the **frozen v2 control screen** (legacy form, name-first/required) and variant B is the new one-screen checkout; the label difference is intentional and A is the experiment control. Not a bug. **QA rule for future runs: force `Cookie: fakarni_ab=claim_v21.b` (or `CLAIM_V21_VARIANT=b`) before judging claim screenshots/copy/a11y so both arms are measured deliberately.** The original 7 render `labelsOk=false` cells are explained by this, not a regression.
- **Repro:** load `/ar/claim` with `fakarni_ab=claim_v21.a` vs `.b`; inspect `label[for=claim-name]`.
- **Evidence:** results JSON `pageRuns[*].variant` vs `.detail.nameLabel`; `qa-run-1-postfix-recheck.json` (forced variants).

### B4 — P2 — Arabic PIN keypad renders mirrored (3-2-1 / 6-5-4 / 9-8-7) — ✅ RESOLVED

- **Observed:** `/shop/login` in AR/RTL (screenshot `login-ar-390-light-chromium.jpg`, also cookie-boundary screenshot) showed the numeric keypad mirrored; FR/LTR showed the conventional `1 2 3 / 4 5 6 / 7 8 9`.
- **Impact (at the time):** counter staff work muscle-memory on numeric pads; a mirrored pad invites wrong-PIN entries and rate-limit lockouts (5 attempts → 15 min block is a real operational cost).
- **Fix applied by E3:** the live keypad grid is now LTR for digits in both languages — measured visual order `1 2 3 / 4 5 6 / 7 8 9 / 0` for AR and FR (09:22).
- **Repro:** open `/shop/login` with `fakarni_shop_lang=ar`; read digit-button positions.
- **Evidence:** `_layout-keypad-recheck.mjs`, `screenshots/recheck-login-ar-390-light.jpg` (post-fix), `screenshots/login-ar-390-light-chromium.jpg` (pre-fix).

### B5 — P3 — `/shop/sw.js` scope header deviates from spec — ⚠️ OPEN (cache-header part fixed)

- **Observed:** `Service-Worker-Allowed: /shop` (no trailing slash) is still returned at 09:20, while spec 05 §6 and the `next.config.ts` comment say `/shop/`. `next.config.ts` was modified at 08:58:48 and 09:10:51 during the pass.
- **Functional check (Chromium 1255, live server):** manual `navigator.serviceWorker.register("/shop/sw.js", {scope:"/shop/"})` **succeeded** → no registration break observed; scope `/shop` also succeeded. So this is a defence-in-depth/config-documentation deviation, not a current PWA outage.
- **Resolved part:** the shop-SW cache header is now the intended `Cache-Control: no-cache, no-store, must-revalidate` (the `/shop/:path*` precedence override was fixed at 09:10).
- **Remaining fix:** restore `Service-Worker-Allowed: /shop/` (trailing slash) and assert it in the E2E SW check.
- **Repro:** `curl -sD - -o NUL http://127.0.0.1:3000/shop/sw.js | findstr Service-Worker-Allowed`; `node docs/audit/V2-1/evidence/_sw-scope-test.mjs`.
- **Evidence:** `_sw-scope-test.mjs` output, `qa-run-1-postfix-recheck.json`, `next.config.ts` header rules.

### B6 — P3 — `/ar/start` redirect leaked the dev origin (`localhost`), not the requested host — ✅ RESOLVED

- **Observed (pre-fix):** `http://127.0.0.1:3000/ar/start` returned `307` with `Location: http://localhost:3000/ar/claim` (route handler built the redirect from `new URL(request.url).origin`); `/fr/start` (Next config redirect) kept the requested host.
- **Impact (at the time):** host-switching hop in dev/E2E (different cookie origin: `127.0.0.1` vs `localhost`).
- **Post-fix (09:20):** `/ar/start` now answers `307` with **relative** `location: /ar/claim`; no cross-origin hop.
- **Evidence:** `curl -sI http://127.0.0.1:3000/ar/start` (post-fix), H22 detail in results JSON (pre-fix).

---

## 5. Observed blocker (transient, resolved during the pass)

**P1 at the time — whole app tree 500 for ~4 minutes (08:42:12–08:45:50).**

Every React route (`/ar/claim`, `/fr/claim`, `/shop`, `/shop/login`, `/start`, both manifests) returned `500` with a Turbopack compile error:

```
./lib/actions/claim.ts:62:1
Error: Only async functions are allowed to be exported in a "use server" file.
> 62 | export const CLAIM_PHONE_LIMIT = 3;
```

Next requires every export of a `"use server"` module to be an async function; the constants were only used inside that module. `/api/health` stayed 200 (schema check has no dependency on claim UI), which is why the server looked healthy while every page was down. `e6-customer` fixed it at 08:45:50 and the measured pass ran clean. **Recommendation:** keep `pnpm build` (or at least a route-compile smoke) in CI for `"use server"` modules — this class of error passes `tsc` and only fails at bundle/build time.

---

## 6. Other observations (non-blocking)

1. **Dev-only console noise (excluded from gated counts).** Raw runs logged: Next dev client `eval() is not supported … CSP` (React dev-only; production build does not use eval), Turbopack HMR WebSocket handshake failures under headless automation, and WebKit “Viewport argument key `interactive-widget` not recognized”. None reproduce in a production build; keep them in the harness filter but do not treat as app bugs. If automated browsers are ever pointed at the CSP, consider `script-src 'self' 'unsafe-inline' 'unsafe-eval'` for dev only.
2. **Client islands do not hydrate on this shared dev server (environment, E1/E8).** Probe across `/ar/claim`, `/ar/recover`, `/ar/privacy`, `/shop/login`: **0 React fiber keys** on any form/input/button, body and root; 23–25 client script tags are present but React dev aborts on the CSP `eval()` block and the Turbopack HMR WebSocket never connects. SSR and the no-JS form path are valid (E6 verified a no-JS multipart POST → `303 /ar/card/<token>?welcome=1`, idempotent on repeat), but **island behaviours are not exercisable in this environment**: pending state, value preservation, inline errors, install sheets, auto-lock timers. Do not log island-code P1s from this dev server; verify on a production build (`pnpm build && pnpm start`) or a client runtime with the CSP dev exception. Evidence: `_hydration-probe.mjs` output, `qa-run-1-postfix-recheck.json` (`fiberKeys: 0` on every claim run).
3. **Duplicated label/placeholder in variant B (cosmetic, E6).** The optional-name field still renders the same string as label *and* placeholder (`الاسم (اختياري)` twice; `Nom (facultatif)` twice). Screen readers may announce it twice; prefer a distinct placeholder example.
4. **Shop language preference behaves as designed.** Fresh `fr` browser without `fakarni_shop_lang` renders the shop in AR (Arabic default). With `fakarni_shop_lang=fr` it renders FR (`Accès équipe`, `Code oublié ?`). Spec 05/02 put the language toggle in `/shop/more`, not on the PIN wall, so this is **by design**, recorded only so E2E knows to set the cookie.
5. **Manifest/PWA metadata** all correct: two identities, no owner shortcuts in customer manifest, no customer shortcuts/icons in shop manifest, shop manifest `X-Robots-Tag: noindex`. Customer claim ships `theme-color`, apple title `MyLife VIP`.
6. **No third-party requests** were observed during the runs (requests failed/console list empty after filter); fonts/scripts all same-origin.
7. **Post-fix claim layout matches D1 and E6’s numbers** (variant B, 09:22): 0 px horizontal overflow at 320 and 390, phone field top at y=321 (AR) / 337 (FR), sticky CTA bottom flush at 836 px (390×844) and 560 px (320×568).

---

## 7. Evidence index

Exact directory: **`D:\fakarni\docs\audit\V2-1\evidence\`** (~2.3 MB, 72 files)

| File | Contents |
| --- | --- |
| `qa-run-1.mjs` | the rerunnable read-only harness (health/redirects/PWA/cookies × 32 Playwright runs × axe; screenshots; JSON output) |
| `qa-run-1-results.json` | all 142 checks with pass/fail/detail, 32 page-run objects (status, lang, dir, labels, variant, axe nodes, errors, overflow, screenshot path), cookie results, HEAD + dirty-file snapshot |
| `qa-run-1-console.log` | full console output of the measured pass |
| `axe-focus.json` | focused axe element/color/ratio detail for B1/B2 (pre-fix) |
| `qa-run-1-postfix-recheck.json` | post-fix forced-variant axe matrix (A and B, AR/FR, light/dark, Chromium+WebKit), eyebrow/brand computed styles, `fiberKeys`, layout evidence |
| `_postfix-recheck.mjs` | post-fix forced-variant axe runner |
| `_hydration-probe.mjs` | React-fiber/hydration probe across claim/recover/privacy/shop-login |
| `_layout-keypad-recheck.mjs` | 320/390 overflow + phone/CTA positions + AR-vs-FR keypad visual order |
| `_brand-token-check.mjs` | post-fix dark `--brand` computed value (`#7c9bff`) |
| `_axe-detail.mjs`, `_axe-focus.mjs`, `_axe-incomplete.mjs`, `_axe-rtl-test.mjs`, `_axe-ar-dark.mjs`, `_dark-recheck.mjs` | contrast/RTL diagnostics behind B1/B2 and the AR-vs-FR axe anomaly (pre-fix) |
| `_sw-scope-test.mjs` | live registration test for `/shop/sw.js` scope (B5) |
| `screenshots/*.jpg` | 32 page screenshots (claim/login × AR/FR × 320/390 × light/dark × Chromium/WebKit) + `cookie-customer-cookie-on-shop.jpg` + `recheck-*` post-fix shots (claim variants, AR/FR shop login) |
| `screenshots/*.html` | 8 rendered-HTML snapshots (390 light, per page/locale/engine) |

---

## 8. Moving-tree caveats (read before quoting counts)

- **Tree is not frozen:** HEAD `7578df3` plus 145 modified tracked files at first count; `e3-auth`, `e5-filters`, `e6-customer`, `e7-owner`, `e9-performance` were editing files during this QA pass (`lib/actions/claim.ts` 08:59:56, `next.config.ts` 08:58:48 + 09:10:51, `claim-form.tsx` 09:14:23, shop login 08:56:17). The measured counts are the 08:59–09:00 snapshot; the §9 recheck is the 09:20–09:24 snapshot. Neither is a frozen release verdict — re-run after the E tasks stop writing.
- **Dev build + no hydration:** this was a dev-server pass. Lighthouse budgets (≥95 mobile, LCP/CLS/INP), production bundle sizes and production SW registration were **not** measured (require `pnpm build` + `pnpm start`, E9’s scope), and client islands do not hydrate on this shared dev server (§9.3), so interaction-level QA is deferred; SSR/no-JS/axe/screenshots are valid.
- **No valid sessions:** customer/staff positive sessions were not created (no claim submitted, no PIN known); cookie boundary was proven with forged/absent cookies plus source assertions (C1–C7).
- **Recommended re-run trigger:** after E3/E5/E6/E7/E9 mark their tasks complete, rerun `node docs/audit/V2-1/evidence/qa-run-1.mjs` and compare counts. Post-fix expected state: **0 axe critical/serious on claim/login** (verify forced variant B), all 32 render cells pass (force `fakarni_ab=claim_v21.b`), and only B5 (`Service-Worker-Allowed` trailing slash) remains open.

---

## 9. Post-fix recheck (09:20–09:24)

Triggered by E6’s 09:19 message: the `"use server"` compile error is fixed (`CLAIM_*` constants moved to `lib/domain/claim.ts`), variant A is the intentional frozen-v2 control, the shared dev server does not hydrate island, and E6’s own post-fix axe was clean. Re-verified here on the live server.

Commands:

```powershell
node docs/audit/V2-1/evidence/_postfix-recheck.mjs     # forced A/B × AR/FR × light/dark × Chromium/WebKit + shop login
node docs/audit/V2-1/evidence/_hydration-probe.mjs     # React fiber / hydration probe
node docs/audit/V2-1/evidence/_layout-keypad-recheck.mjs  # 320/390 layout + keypad order
node docs/audit/V2-1/evidence/_brand-token-check.mjs   # dark --brand computed value
```

### 9.1 Axe after fix — 18/18 clean

| Surface | Runs | Critical | Serious |
| --- | --- | --- | --- |
| Claim, forced variant **B** (new checkout), AR+FR × light/dark × Chromium+WebKit | 8 | 0 | **0** |
| Claim, forced variant **A** (control), same 8 cells | 8 | 0 | **0** |
| Shop login FR, light+dark | 2 | 0 | **0** |

- B1 fixed: eyebrow span class is now `shrink-0 text-caption font-medium text-muted-foreground` (no `/80`); 12px `#5d5f67` on `#f3f3f1` ≈ 5.7:1.
- B2 fixed: dark `--brand` is now `#7c9bff`; axe clean on claim dark (both variants, both locales) and shop-login dark.
- E6’s independent post-fix claim/pass axe (0 violations light+dark) is consistent with this recheck.
- Full data: `qa-run-1-postfix-recheck.json`; post-fix screenshots `screenshots/recheck-*`.

### 9.2 Redirect + headers after fix

- **B6 resolved:** `GET /ar/start` → `307`, `location: /ar/claim` (relative; no `localhost` leak). `/fr/start` unchanged.
- **B5 partially resolved:** `/shop/sw.js` now returns the intended `Cache-Control: no-cache, no-store, must-revalidate`; `Service-Worker-Allowed` is still `/shop` (spec says `/shop/`). Registration with scope `/shop/` still succeeds, so functional risk remains low.
- SSR error states respond 200 as E6 reported: `/ar/claim?error=invalid_phone&phone=empty`, `/ar/claim?error=gift_used`, `/fr/claim?error=rate_limited`, `/ar/claim?src=poster`.

### 9.3 Hydration probe (shared dev server)

| Page | React fiber keys (form/main/root) | Client scripts | Console |
| --- | --- | --- | --- |
| `/ar/claim` | **0** | 24 | CSP blocks React dev `eval()`; HMR WS handshake fails |
| `/ar/recover` | **0** | 23 | same |
| `/ar/privacy` | **0** | 23 | same |
| `/shop/login` | **0** | 25 | same |

**Conclusion:** no client island hydrates on this dev server — an **environment** issue (CSP without dev `unsafe-eval` + Turbopack HMR socket), not island code. SSR and the no-JS form path are valid (E6 verified a no-JS multipart POST → `303 /ar/card/<token>?welcome=1`, idempotent on repeat). Island interaction behaviours (pending/error/value preservation/install sheets/auto-lock) are **not testable here** and were not judged; they need a production build or a dev CSP exception. Do not file these as claim P1s. Evidence: `_hydration-probe.mjs`, and `fiberKeys: 0` on every row of `qa-run-1-postfix-recheck.json`.

### 9.4 Layout + keypad after fix

- Claim variant B, both locales, light+dark, 390 and 320: **0 px horizontal overflow**; phone field top y=321 (AR) / 337 (FR); sticky CTA bottom flush at **836 px** (390×844) and **560 px** (320×568) — matches D1 §3 and E6’s measurements.
- **B4 resolved:** live pin-pad visual order is `1 2 3 / 4 5 6 / 7 8 9 / 0` in **both** AR and FR (post-fix screenshot `screenshots/recheck-login-ar-390-light.jpg`). The pre-fix mirrored keypad shot remains as historical evidence.
- Cosmetic note (unchanged): variant B still duplicates the optional-name string as label *and* placeholder.

### 9.5 Post-fix status summary

| Bug | Pre-fix | Post-fix |
| --- | --- | --- |
| B1 claim light eyebrow contrast | P1, 8/8 light runs failing | ✅ fixed, 0 violations |
| B2 dark `--brand` link contrast | P1, 8 dark runs failing | ✅ fixed (token `#7c9bff`) |
| B3 variant-A label | P2, 7/16 claim cells | ⚪ intentional control arm — force variant B |
| B4 AR keypad mirrored | P2 | ✅ fixed, `1 2 3` both languages |
| B5 shop SW header | P3 (cache override + missing slash) | ⚠️ cache part fixed; header slash open |
| B6 `/ar/start` origin leak | P3 | ✅ fixed (relative redirect) |
| Dev hydration | — | ⚠️ environment blocker (E1/E8), interaction QA deferred |
| Transient 500 (`"use server"` exports) | P1, 08:42–08:45 | ✅ fixed 08:45:50 |

**Net after recheck:** original measured snapshot 115 pass / 25 fail / 2 info → all 25 fail reasons are either fixed (B1, B2, B4, B6, H22, P6b), intentional (B3), or reduced to the single open P3 (B5). No open product-code P1/P2 was found by this foundation pass that is not already attributed to another owner.

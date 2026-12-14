# Fakarni v2.1 — performance, PWA and offline evidence (E9)

- Status: measured baseline + SW/PWA configuration fixes · Owner: E9 (performance/PWA/offline)
- Date: 2026-12-14 (Africa/Algiers) · Branch `feat/v2-1-production`
- Scope: `public/sw.js`, `public/shop/sw.js`, `public/shop/offline.html`, `public/shop/icons/**`,
  `app/globals.css` (dark `--brand` token, QA-RUN-1 B2), `next.config.ts` (headers + order),
  `components/pwa/service-worker-register.tsx` (comment + shop scope), shop root layout scope,
  `tests/service-worker.test.ts`, `tests/pwa-config.test.ts`, `tests/contrast.test.ts`,
  `tests/e2e/offline.spec.ts`, `scripts/perf/measure.mjs`, `docs/audit/V2-1/perf/**`, this document.
- Not touched: claim/card/pass components (E6 in flight), `lib/db` (E2/E5/E7), messaging/auth/screens
  (E3/E4/E7). No commit.

**Evidence rule (QA §0).** The numbers below come from a dirty working-tree build, not a clean RC SHA.
They are an advisory baseline and a tooling contract, **not** release acceptance. Re-run at the RC SHA.

## 0. Gate status

| Gate | Result | Evidence |
|---|---|---|
| Claim LCP ≤ 2.0 s | **PASS** — 1.09 s AR / 1.05 s FR | §2, `perf/customer-baseline.json` |
| Claim CLS ≤ 0.05 | **PASS** — 0.0000 | §2 |
| Claim third-party requests = 0 | **PASS** — 0 origins | §2 |
| Claim Lighthouse ≥ 95 | **NOT PROVEN** — Lighthouse/@lhci not installed (QA §1), no clean production build was run while E6/E3/E4 write | §6 blocker 1 |
| Claim JS ≤ ~110 KB gzip floor + island | **FAIL** — 176.2 KiB in the measured build | §3 finding 2 |
| INP ≤ 200 ms | **NOT MEASURED** — owner routes unavailable in this sandbox (schema drift); lab TBT proxy 343–482 ms | §3 finding 4 |
| Two SW scopes / offline pass + shop snapshot | **PASS** — fixed + 38 unit tests + 6 Playwright tests (3 consecutive green runs) | §4, §5 |
| Dark-mode text contrast (QA-RUN-1 B2) | **PASS** — dark `--brand` link text 7.49:1 (was 3.35:1); live browser recheck on claim FR + shop login | §5.5 |
| `/shop/sw.js` headers (QA-RUN-1 B5) | **PASS** — worker rule now wins: `no-cache, no-store, must-revalidate` + `Service-Worker-Allowed: /shop` (dev-verified; e2e gate after build) | §5.5 |
| No secrets in client bundles | **PASS** — grep of `.next/static/**/*.js` clean | §5.6 |
| Claim first-load JS > floor (E14 update) | **REDUCED** — 176.2 → 198.6 → **162.6 KiB** across E6/E14 builds; gate ≤130 KiB still FAIL | §9.2 |
| Claim Lighthouse ≥ 95 (E14 update) | **STILL NOT ACHIEVED** — npx Lighthouse 13.8.0 measured 92–94 (best 94); TBT is the only sub-1 metric | §9.5 |

## 1. Measurement method

Command (production server required; never `next dev` for numbers):

```bash
pnpm build && pnpm start -- --port 4555
node scripts/perf/measure.mjs \
  --base-url http://127.0.0.1:4555 \
  --routes /ar/claim,/fr/claim,/ar/recover,/ar/privacy \
  --runs 5 --settle 2500 \
  --json docs/audit/V2-1/perf/customer-baseline.json \
  --md   docs/audit/V2-1/perf/customer-baseline.md
```

Measured environment (recorded in the artifact): Chromium (new headless channel) via Playwright 1.65.2;
412×823 viewport, DPR 1.75, mobile/touch; **4× CPU throttle**; **Slow 4G** (`Network.emulateNetworkConditions`
1.6 Mbps down / 750 kbps up / 150 ms RTT — Lighthouse's mobile profile); HTTP cache disabled per context;
cold browser context per run; 5 runs, **median** reported; 2.5 s settle after `load` before reading
LCP/CLS. `next start` on 127.0.0.1:4555 with `.env.local` (dev database).

Build measured: `.next` BUILD_ID `1MbqgpeYaUCmK8alTNLdW`, built from the post-split tree (contains
`/shop` routes) but **before** E6's checkout island and before the header/SW fixes in this document
(public SW files are read from disk at runtime, so the fixed workers were exercised; `next.config.ts`
headers are baked at build time and are therefore stale in this build — see §5.4). HEAD at measurement:
`7578df3`, 142 uncommitted paths.

Lighthouse is not a dependency (`docs/audit/V2-1/QA.md` §1: "gate not runnable"). The script detects
`lighthouse` and can drive it with `--lighthouse` (same Chromium), but until the package is added the
numbers below are Playwright/Lighthouse-method-compatible lab metrics, not a Lighthouse score.

## 2. Measured baseline — mobile, 5-run median

| Route | Status | LCP | CLS | TBT (INP proxy) | TTFB | Transfer | JS | CSS | Fonts | Requests | 3P |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `/ar/claim` | 200 | **1,088 ms** | **0.0000** | 478 ms | 152 ms | 446.9 KiB | 176.2 KiB | 24.1 KiB | 234.1 KiB | 21 | 0 |
| `/fr/claim` | 200 | **1,052 ms** | **0.0000** | 471 ms | 152 ms | 446.7 KiB | 176.2 KiB | 24.1 KiB | 234.1 KiB | 21 | 0 |
| `/ar/recover` | 200 | 1,048 ms | 0.0002 | 482 ms | 152 ms | 448.9 KiB | 177.0 KiB | 24.1 KiB | 234.1 KiB | 23 | 0 |
| `/ar/privacy` | 200 | 1,124 ms | 0.0000 | 343 ms | 152 ms | 531.8 KiB | 255.3 KiB | 24.1 KiB | 234.1 KiB | 32 | 0 |

(Bytes: claim transfer 457,676 B; JS 180,412 B; CSS 24,712 B; fonts 239,768 B; DOM 103 nodes.)

What this says:

- **Service-worker phase is not in these numbers.** The claim route deliberately registers no SW
  (pass shell does), and the measurement contexts are cold, so first-load LCP/transfer exclude SW
  behaviour. `serviceWorker: null` for all four routes in the artifact.
- LCP/CLS have headroom. The remaining budget risk is **transfer + main-thread work**, not layout.
- TTFB 152 ms is localhost-only; the claim route is dynamic (`force-dynamic`), so production TTFB is
  Vercel/Neon-bound. Re-measure on staging.

## 3. Bundle and font findings (fixes recommended, not applied here)

1. **Fonts are 52% of the claim transfer.** Both self-hosted variable fonts are preloaded on every
   route (`next-font-manifest` for the claim page lists exactly two files):
   - Noto Sans Arabic variable, arabic subset: **162.6 KiB** (166,152 B) — the single largest request;
   - Inter variable (latin + `opsz` axis): **71.6 KiB** (73,016 B).
   Both are already self-hosted, subset, `display:swap`, `adjustFontFallback` and zero third-party, so
   the budget is respected, but the Arabic variable file is oversized versus usage. **Recommendation
   (D4/typography owner, ~60–80 KiB potential saving):** declare only the weights actually used
   (`400/500/600`) for Noto Sans Arabic instead of `weight:"variable"`, and check whether the Inter
   `opsz` axis is needed; then re-verify Arabic metrics with `docs/design/v2-1/04-visual-system.md` §2.
   Not applied here because it is a typography decision with visual risk and could not be
   build-verified in this coordination window.
2. **First-load JS is 176.2 KiB gzip vs the ~110 KB React/Next floor** (`AGENTS.md`). Breakdown from the
   measured claim page (15 script requests): `react-dom` 72.4 · shared runtime 36.2 · **six
   error/not-found boundary chunks 10.1 + 10.0 + 9.5 + 0.8 + 0.8 + 0.7 = 32.0** · route/client
   bootstrap 4.6–9.1 · Turbopack runtime 4.8. The eagerly loaded nested `error.tsx` segment chunks are
   the obvious trim: consolidate the duplicated customer/segment error boundaries (E1/E6) and
   re-measure. Also verify E6's new `ClaimForm` island stays ≤ the 6 KB island budget once it is in a
   build (this measured build predates it).
3. **`/ar/privacy` ships 255.3 KiB JS (22 scripts)**, including three Base UI chunks (28.6 + 17.0 +
   16.4 KiB). The current privacy source imports only `lucide-react`'s `Shield`; the Base UI weight is
   most likely a stale-build artifact of an older privacy page, but it must be re-measured at RC —
   a legal page must not carry an interactive kit. Separately, the current privacy source still renders
   a `/shop` link (`privacy.ownerLink`) — a D5 §2/§12 boundary violation owned by the customer surface
   (flagged to E6/lead, not edited by E9).
4. **TBT proxy 343–482 ms under an applied 4× CPU.** This is *not* Lighthouse's simulated TBT, but it
   says the main thread spends >200 ms in >50 ms tasks while parsing/hydrating 176 KiB JS on a 4×-slow
   CPU. Fixing finding 2 is the direct lever; owner INP (the real budget) still needs a seeded staff
   session and real interactions (blocker 2).
5. **TTFB 152 ms** on localhost; claim/recover/privacy are `force-dynamic`, so no CDN document cache.
   Acceptable, but staging numbers are the ones that count.
6. Zero third-party requests on all four routes (page fixture also fails tests on any external request).

## 4. Service workers and offline (implemented + verified)

### 4.1 Two scopes, one origin — the cache-purge bug that was fixed

Cache Storage is **origin-wide**, not per SW scope. The v6 workers as first written both ran
`activate → delete every cache whose name doesn't start with my VERSION`:

- customer activation deleted `fakarni-shop-v6-*` → the owner's offline snapshot died whenever the
  customer worker updated; and
- shop activation deleted `fakarni-v6-*` → the customer offline pass died whenever the owner updated.

Fix: app-prefixed cache names and per-app purge filters:

| Worker | Version/caches | Activate deletes | Activate never deletes |
|---|---|---|---|
| customer `/sw.js` scope `/` | `fakarni-customer-v6-static`, `fakarni-customer-v6-cards` | legacy customer caches: `/^fakarni-v\d+(-|$)/` (`fakarni-v5-*`, `fakarni-v1-*`, the E1 pre-rename `fakarni-v6-*`) and `*-admin` | `fakarni-shop-*`, unrelated caches |
| shop `/shop/sw.js` scope `/shop` | `fakarni-shop-v6-static`, `fakarni-shop-v6-pages` | only `fakarni-shop-*` not matching `fakarni-shop-v6-` | `fakarni-customer-*`, unrelated caches |

`tests/service-worker.test.ts` seeds both apps' caches and dispatches real `activate` events to pin the
preserved-deleted matrix (§5.1).

### 4.2 Shop scope is `/shop`, not `/shop/` (documented deviation from ADR 0008 / D5 §6)

A registration whose scope path ends in `/` cannot control `/shop` itself. With `scope:"/shop/"` the
installed shop app's **start_url `/shop` was uncontrolled**: offline Home fell through to the browser
error page, and the "owner last snapshot" never covered the main screen. The e2e suite reproduced this
(`net::ERR_INTERNET_DISCONNECTED at /shop`). QA-RUN-1 B5 flags the header deviation from spec but only
proved that *registration* succeeds with `/shop/`, not that `/shop` is controlled — the browser's
service-worker matching is a path-prefix rule and `/shop` is not prefixed by `/shop/`.

Change: `Service-Worker-Allowed: /shop` and registration `{ scope: "/shop" }` (shop root layout), which
controls `/shop` and every `/shop/*` URL. The boundary is unchanged: the customer worker early-returns
for `/shop*`, and the shop worker's fetch handler only touches `/shop`/`/shop/*`, ignoring
`/shop.webmanifest`, `/shop/sw.js`, auth/keyed screens and APIs. Manifest scope was already `/shop`, so
manifest scope = SW scope = `Service-Worker-Allowed` (pinned by a unit test).

**Decision (lead, 2026-12-14):** scope `/shop` is approved — the manifest `start_url` is `/shop`, so a
`/shop/` scope would leave the installed app's home uncontrolled. ADR 0008 / D5 §6 will be updated to
match; the invariant tests (SW scope = manifest scope = `Service-Worker-Allowed`) stay. **Do not
revert.** No data or cookie impact.

### 4.3 Customer worker — never touches the owner app

Early return for `/shop`, `/shop/*`, `/shop.webmanifest`, `/api/shop*`, `/api/staff*`, legacy
`/{locale}/admin*`, all `/api/*` and `/{locale}/setup*`. Cache lookups are scoped to its own caches
(`cache.match`, not origin-wide `caches.match`), so a shop snapshot can never satisfy a customer URL.
Routing: static assets cache-first; pass (`/{locale}/card/<token>`) and claim/privacy/recover
network-first into their own caches; unknown navigation falls back to `/offline.html`. Notification
clicks are sanitised to customer URLs only (a `/shop` or cross-origin payload opens `/ar/claim`).
Legacy `CLEAR_ADMIN` still purges old `*-admin` caches, never the shop snapshot.

### 4.4 Shop worker — snapshot without secrets

- Navigations only, network-first, snapshot stored with `x-fakarni-cached-at` and a **24 h TTL**; an
  expired snapshot is deleted and the shop offline shell is served instead (never stale owner data
  presented as current).
- Not cached: API responses, `/shop/sw.js`, login, setup, join, recover, offline shell.
- **New `/shop/offline.html`** (ink/brass, shop copy, no customer copy, no links to customer routes,
  inline CSS/no scripts). Previously the shop worker fell back to the customer `offline.html` — a
  cross-app identity leak ("MyLife VIP" + customer card copy inside the shop app).
- Staff push handler: generic defaults (`المحل — ماي لايف`, `عندك جديد في المحل.`, shop icon/badge,
  no staff/customer names), notification click restricted to `/shop*`, opens `/shop` for anything else.

### 4.5 PWA identity audit

| Item | Customer (MyLife VIP) | Shop (المحل — ماي لايف) | Status |
|---|---|---|---|
| Manifest URL | `/manifest.webmanifest` → 200, `application/manifest+json`, `max-age=3600` | `/shop.webmanifest` → 200, same type/cache, `noindex` | PASS |
| `id` / `start_url` / `scope` | `/` · `/start` · `/` | `/shop` · `/shop` · `/shop` | PASS |
| Name / short name | MyLife VIP — فكرني / MyLife VIP | المحل — ماي لايف / المحل | PASS |
| Icons | `/icons/icon-192`, `icon-512`, `maskable-512` (all verified dimensions) + apple 180 + badge 72 | `/shop/icons/icon-192`, `icon-512`, `maskable-512` + apple 180 + **badge 72 added** | PASS |
| Icon identity | white «M» on brand blue `#1428A1` | **regenerated**: brass awning + white shop on true ink `#14151A` (was identical brand blue; ADR 0008 "ink/brass icons") | PASS |
| Shortcuts | none (customer install has no owner shortcut) | `/shop` (اليوم), `/shop/scan` (المسح) — all in-app | PASS |
| Theme | `#1428A1` on `#F3F3F1`, `dir=rtl`, `lang=ar` | same colors kept deliberately to match the in-app sign-plate chrome (ADR 0007); D5 §5 "ink/brass theme" is a pending product call — icons are ink/brass | note |
| Registration | `/sw.js` scope `/` from the pass shell only (`card/[token]`), prod-only, `updateViaCache:"none"` | `/shop/sw.js` scope `/shop` from the shop root layout (login included), prod-only | PASS |
| `Service-Worker-Allowed` | `/` (no-store) | **`/shop`** (no-store; was `/shop/`) | PASS (dev-verified) |

`next.config.ts` header-order bug fixed (QA-RUN-1 B5): headers are **last-match-wins**, and the
`/shop/:path*` `no-store` rule came after `/shop/sw.js` and `/shop/icons/:path*`, so the worker's
`no-cache` policy and the icons' immutable policy were both overridden. The generic shop rules now come
first and the specific worker/icon/screenshot/offline-shell rules last. Runtime on the dev server
(current config): `/shop/sw.js` → `Cache-Control: no-cache, no-store, must-revalidate` +
`Service-Worker-Allowed: /shop`; `/shop/icons/icon-192.png` → `public, max-age=31536000, immutable`;
`/shop/offline.html` → `public, max-age=0, must-revalidate`. Validated at source by
`tests/pwa-config.test.ts` (simulated path matcher + last-match assertion) and live by
`tests/e2e/offline.spec.ts`. `/screenshots/*` is now immutable too (manifest screenshots are
content-hashed by deploy and were previously `max-age=0`).

### 4.6 No secrets, no third-party

- Grep of `.next/static/**/*.js` for `pin_hash|SESSION_SECRET|WHATSAPP_CLOUD_TOKEN|VAPID_PRIVATE|SHOP_SESSION_SECRET|SHOP_RECOVERY_KEY` → **clean**.
- Built client assets contain no third-party **loads**; the only external strings are documentation
  URLs from React/Base UI/Next internals and the user-initiated `wa.me` handoff (manual WhatsApp by
  design). Runtime measurement confirms 0 third-party origins on every measured route.
- Both SW files and both offline shells are asserted not to contain `https?://` third-party origins,
  `pin_hash`, `SESSION_SECRET`, `WHATSAPP_*`, or cross-app links (unit tests).

## 5. Tests added (all green)

### 5.1 SW unit contract — `tests/service-worker.test.ts` (20 tests)

Runs the **real** `public/sw.js` / `public/shop/sw.js` in a `node:vm` context with fake `self`,
`caches`, `fetch`, then dispatches real `install`/`activate`/`fetch`/`message`/`push`/`notificationclick`
events. Covers: shop/staff/legacy-admin early returns; cross-origin/POST/API ignores; cache-first and
network-first paths; claim/pass caching; offline fallback to the right app's offline page; cross-cache
isolation; the full purge matrix for both workers; 24 h snapshot expiry; `CLEAR_ADMIN`; customer push
identity and click sanitisation; staff push no-name defaults; brand-isolated offline shells; and a
secrets/third-party source audit.

```bash
pnpm exec vitest run tests/service-worker.test.ts   # 20/20
```

### 5.2 PWA config contract — `tests/pwa-config.test.ts` (9 tests)

Manifests (identity, start/scope, icon lists, PNG dimensions read from IHDR, no cross-app links,
shop shortcuts), `next.config.ts` header last-match-wins order (shop privacy, immutable icons/
screenshots, manifest/offline cache, SW allowed scopes == manifest scopes, security headers), and the
307 redirect matrix (legacy admin → `/shop`, `/start` never → `/shop`).

```bash
pnpm exec vitest run tests/pwa-config.test.ts      # 9/9
```

### 5.3 Playwright — `tests/e2e/offline.spec.ts` (6 tests, Chromium-390)

Service workers allowed (the smoke suite keeps them blocked for determinism), serial mode because SW
registrations are shared across contexts of one browser. Covers: both manifests/icons/headers;
customer worker never storing `/shop` and falling back to `/offline.html` when offline; both workers
registered at once with distinct scopes, shop offline shell at `/shop`, and **the customer pass cache
surviving the shop worker's activation**; legacy owner redirects. Chromium-only by design (WebKit
layout is the smoke suite; installed iOS is a manual gate).

```bash
# CI: a fresh `pnpm build` is required (headers are baked into the build)
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 pnpm exec playwright test tests/e2e/offline.spec.ts --project=chromium-390
# verified here against the repo's running dev server (current config, DB-less):
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 E2E_DB_MODE=off pnpm exec playwright test tests/e2e/offline.spec.ts --project=chromium-390
# → 6/6 passed twice consecutively
```

Against the pre-fix production build (`1Mbqgpe`) the two header/scope assertions fail as expected
(stale routes-manifest still serves `no-store` icons and `Service-Worker-Allowed: /shop/`); this is why
the runtime gate must run after the next build (blocker 1).

### 5.4 Token contrast contract — `tests/contrast.test.ts` (9 tests)

Reads the real tokens from `app/globals.css` (light `:root` + `.dark`), computes WCAG relative luminance
and asserts AA/AAA for the pairs used as small text: `--brand` on background/card/brand-soft,
`--primary-foreground` on `--primary`, `--muted-foreground` on background/card,
`--success-foreground` on `--success-soft`, `--destructive` on card, and body `--foreground` at AAA.
This is the regression guard for QA-RUN-1 B2 (it fails if dark `--brand` regresses below 4.5:1).

```bash
pnpm exec vitest run tests/contrast.test.ts   # 9/9
```

### 5.5 QA-RUN-1 findings closed

**B2 (P1) — dark-mode `--brand` link text 3.35:1.** Token-level fix in `app/globals.css` `.dark`
only: `--brand` `#2f55e8` → `#7c9bff` (the existing dark accent/ring blue), leaving `--primary`
`#2f55e8` unchanged for filled actions (white on primary = 5.87:1). Measured after the change:

| Surface (dark, 390 px) | Element | Computed pair | Ratio | AA 4.5 |
|---|---|---|---|---|
| `/fr/claim` | recover link «Retrouver ma carte» (`text-brand`) | `rgb(124,155,255)` on `rgb(10,11,14)` | **7.49:1** | PASS |
| `/shop/login` | «نسيت الرمز؟» (`text-brand`) | `rgb(124,155,255)` on `rgb(10,11,14)` | **7.49:1** | PASS |

Ratios on the other dark surfaces: `--card` `#16181d` 6.76:1, `--brand-soft` `#1a2350` 5.71:1. Live
browser recheck (Chromium 1255, dark color-scheme + `fakarni-theme=dark`) against the running dev
server returned both links at 7.49:1, and the static token test keeps it honest. This affects every
`text-brand` link/icon in dark mode (claim recover, privacy, shop login/forgot, settings links), not
just the two reflected surfaces, and needs no component edits.

**B5 (P3) — `/shop/sw.js` headers.** Two parts:

1. *Cache-header precedence* (fixed): the specific `/shop/sw.js` rule is now defined **after** the
   generic `/shop/:path*`/`/shop` no-store rules (headers are last-match-wins). Runtime (dev server,
   current config): `Cache-Control: no-cache, no-store, must-revalidate` (the intended worker policy)
   instead of the generic `no-store, max-age=0`. Pinned by `tests/pwa-config.test.ts` (last-match
   assertion) and `tests/e2e/offline.spec.ts` (live header equality).
2. *`Service-Worker-Allowed: /shop` vs spec `/shop/`* (intentional, see §4.2): QA's probe proved that a
   `/shop/` **registration succeeds**, but not that `/shop` is **controlled**. `/shop` is the manifest
   start_url and is not within a `/shop/` scope (path-prefix matching), so `/shop/` re-breaks offline
   Home — reproduced in `tests/e2e/offline.spec.ts` before the scope change
   (`net::ERR_INTERNET_DISCONNECTED at /shop`), and the shop offline shell now renders at `/shop` with
   scope `/shop`. **Approved by the lead (2026-12-14); keep `/shop`**, ADR 0008/D5 §6 to be updated;
   the code comment in `next.config.ts` records the reason.

B1 (light-mode `text-muted-foreground/80` eyebrow) is a claim-surface class, not a token issue: no
`muted-foreground/80` usage exists in the current working tree (fixed by the customer/dark work since
the QA run), and it is outside the two E9-assigned findings.

### 5.6 Regression checks run

| Check | Result |
|---|---|
| `pnpm exec vitest run tests/service-worker.test.ts tests/pwa-config.test.ts tests/contrast.test.ts` | 38/38 pass |
| Playwright `offline.spec.ts` (dev server, current config) | 6/6 pass ×3 (incl. after the header reorder) |
| `node scripts/perf/measure.mjs …` | 4 routes measured, artifacts written |
| `pnpm typecheck` | 2 errors, both `components/owner/home-next-action.tsx` (E7 in flight). **0 in E9 files.** |
| `pnpm lint` | 4 errors, all owner settings/action components (E7 in flight); 13 warnings elsewhere. **0 in E9 files** (`public/sw.js` and `scripts/**` are eslint-ignored by repo config). |
| `pnpm test` | 386/400 pass; failures only `tests/copy.test.ts` (copy deck count, copywriter/E6 in flight) and `tests/segments-db.test.ts` (needs isolated test DB, E5). |
| Secret grep of `.next/static` | clean |

No full `next build` was run while E6/E3/E4 write (per coordination); the measured `.next` is the
existing `1Mbqgpe` build.

## 6. Remaining gaps and blockers

1. **Lighthouse ≥ 95 is not proven.** `lighthouse`/`@lhci/cli` is not a dependency and there is no
   clean RC build. Required: add the dev dependency, `pnpm build && pnpm start`, then
   `pnpm perf:measure --lighthouse --gate` (5 runs, median) and record the JSON in
   `docs/audit/V2-1/perf/`. Baseline says the score risk is the 176 KiB JS + 234 KiB fonts + TBT, not
   LCP/CLS.
2. **Owner baseline / INP not measured.** `/shop`, `/shop/login`, `/shop/setup` answer **500** in this
   sandbox because the dev database is behind the v2.1 schema (`NeonDbError: column "reminder_enabled"
   does not exist`), and Home/People/Scan need a staff session (E3 in flight). Once E2's migration is
   applied and E3 lands: seed a staff session, measure `/shop` + `/shop/people` with
   `pnpm perf:measure --routes /shop,/shop/people`, and add interaction timing for filters/scan
   (`event` timing observer is already collected as `worstInteraction`).
3. **Shop SW scope** — resolved by lead decision: `/shop` is correct (manifest start_url is `/shop`)
   and ADR 0008/D5 §6 will be updated to match; invariant tests (`Service-Worker-Allowed` = manifest
   scope) retained. No code action left on E9.
4. **One-shot `controllerchange` reload** (D5 §6) is not implemented; the registration component
   (E1) only registers. Not fixed here to avoid touching E1's component behaviour.
5. **Claim bundle will change:** measured build predates E6's `ClaimForm` island; re-baseline at RC.
   Error-boundary consolidation (~32 KiB gzip on claim) is the main safe bundle lever.
6. **Customer → `/shop` link:** current `privacy` page renders `privacy.ownerLink` → `/shop`
   (D5 §2/§12 forbid it). Owned by E6/customer surfaces; flagged, not edited.
7. **Privacy page Base UI weight** (finding 3) needs re-measurement on a fresh build.
8. **Font optimization** (Noto Sans Arabic weights) recommended but not applied — typography owner
   D4; expected 60–80 KiB saving with identical metrics.
9. **Header fixes are source/dev verified only** until the next production build; the e2e header test
   is the gate.
10. **DB index/query-plan slice of task-15 was deferred**, not executed: E5's
    `lib/db/queries/segments.ts` is in flight and `tests/segments-db.test.ts` needs the isolated test
    database (13 failures in this sandbox). Query plans/load evidence belong to
    `docs/audit/V2-1/LOAD.md` with a seeded 10k fixture.
11. **Customer worker caches `/_next/static/*` chunks requested by shop pages** (chunk URLs are not
    under `/shop/`, so they fall in the customer scope). These are public hashed build assets — no
    owner HTML/PII — but it means the customer cache can hold shop JS. Documented, no boundary breach;
    excluding them would require a build-time chunk URL signal (not worth it now).

## 7. v5 → v6 migration on a phone (owner runbook)

Run on **previously installed** Android Chrome and iPhone Safari devices after the v6 deploy. No data
migration is involved; sessions/cookies are unchanged for the customer, the owner is forced through
one PIN login at cutover (E3).

**Android Chrome**

1. Open the old customer icon → claim/pass renders, install name stays «MyLife VIP». In
   `chrome://inspect` → Application → Service Workers: `/sw.js` with scope `/`, status activated.
2. Cache Storage: exactly `fakarni-customer-v6-static` and `fakarni-customer-v6-cards`; after one
   reload the old `fakarni-v5-static`, `fakarni-v5-cards`, `fakarni-v5-admin` are gone (v6 activation
   purge). No `/shop` URL in either customer cache.
3. Old admin shortcut (`https://<host>/ar/admin`) → 307 → `/shop` → PIN wall (never Today).
4. Install the shop app from `/shop` → home-screen icon is the ink/brass shop mark named
   «المحل», opens `/shop` (login/PIN). In Application → Service Workers there are now **two**
   registrations: `/sw.js` scope `/` and `/shop/sw.js` scope `/shop`.
5. Refresh once: both cache families remain (`fakarni-shop-v6-*` survives customer activation and
   vice-versa — the regression test in §5.1 covers the same sequence).
6. Airplane mode: customer pass opens read-only from cache; `/ar/claim` falls back to `/offline.html`;
   `/shop` shows the shop-branded «ما كانش الشبكة» shell (writes remain network-only).

**iPhone Safari**

1. iOS does not use the manifest for an already-installed web app; verify the home-screen title and
   standalone chrome only (SW update runs on the next online open — iOS caps this, so expect one open
   with network).
2. Web Inspector → Storage shows the same two registrations/scopes. No admin shortcut is added by v6.
3. Offline: pass and shop snapshot behave as on Android; iOS may evict caches under storage pressure —
   the pass stays the minimum offline surface.

**Rollback:** revert the deploy; the 307s stay valid, the data is additive and the v6 workers keep
running until the next update. No customer data touched.

## 8. Artifacts and reproduction

- `docs/audit/V2-1/perf/customer-baseline.json` — full per-run raw data, resources, budgets, git/build
  metadata.
- `docs/audit/V2-1/perf/customer-baseline.md` — generated tables.
- `scripts/perf/measure.mjs` — measurement script; `pnpm perf:measure` shortcut. `--gate` exits
  non-zero on budget failure for CI; `--lighthouse` drives Lighthouse when installed.
- Tests: `tests/service-worker.test.ts`, `tests/pwa-config.test.ts`, `tests/e2e/offline.spec.ts`.

## 9. E14 — claim performance proof: lazy customer error boundaries + font audit

- Status: **implemented + measured** · Owner: E14 · Date: 2026-12-14 (Africa/Algiers) · Branch
  `feat/v2-1-production`, no commit.
- Builds: before `pP8zIlOG5mCYs_kljMuax` (HEAD `80af899`, dirty tree), after
  `GxuU0Gvgp6wlhCoUBYfJT` (same HEAD + this section's uncommitted changes, built 13:49:54Z).
- Touched: `components/system/error-fallback.tsx` (new), `components/system/error-boundary-fallback.tsx`
  (new), `app/(customer)/[locale]/error.tsx`, `app/(customer)/[locale]/not-found.tsx`,
  `app/(customer)/[locale]/(store)/error.tsx`, this document, `perf/claim-e14-*.{json,md}`,
  `perf/lighthouse-*-claim-after.json`.
- Unchanged (no safe win found): `app/fonts.ts`, both root layouts, `next.config.ts`.
- Not touched: claim page/island/copy (E6-owned), owner business logic, schema, auth.

### 9.1 Root cause of the ~32 KiB of eager "error-boundary" JS

Next ships every `not-found.js` with every route in its segment and loads the Client Components it
imports on those pages (Next 16 docs, `app/api-reference/file-conventions/not-found.md`). The customer
`not-found.tsx` was a Client Component that statically imported `getCopy` + `ErrorSurface`, and both
customer `error.tsx` boundaries did the same. So on a **healthy `/ar/claim`** the first load contained:

| Chunk | Transfer | Content | Rendered on claim? |
|---|---|---|---|
| `1l6u4-ym4z0g9.js` | 29,479 B | the whole AR/FR copy deck (`lib/i18n/v2`, 99,358 B raw) | no |
| `3o9qgdng5v7cq.js` | 10,896 B | `ErrorSurface` + button/cn graph | no |
| `0cnfq8uf1q78a.js`, `38f6t3q5y3mm2.js`, `1s790xl63km7o.js` | 770 + 795 + 749 B | the three boundary wrappers | no |

Fix: the heavy half moved to `components/system/error-fallback.tsx` — a literal copy of the previous
`ErrorSurface` calls, props, copy keys and links (variants `customer-error`, `store-error`, `not-found`).
The boundary files are now thin loaders (`CustomerErrorFallback` + `next/dynamic`), so the copy deck and
error-surface chunks are fetched only when an error/404 actually renders. Healthy-page markup is
unchanged (§9.4).

### 9.2 Measured before/after — 5-run median, 412×823, 4× CPU, Slow 4G, cold context, cache off

```bash
# server: pnpm build && pnpm start -- --port 4555   (see §9.7 for the DATABASE_URL note)
pnpm perf:measure --gate --routes '/ar/claim,/fr/claim' --runs 5 \
  --json docs/audit/V2-1/perf/claim-e14-after.json \
  --md   docs/audit/V2-1/perf/claim-e14-after.md
```

| Metric (median) | `/ar/claim` before | `/ar/claim` after | Δ |
|---|---|---|---|
| **JS transfer** | 203,395 B = 198.6 KiB, 15 script requests | **166,486 B = 162.6 KiB, 12 script requests** | **−36,909 B (−36.0 KiB, −18.1 %)** |
| **Total transfer** | 481,507 B = 470.2 KiB, 21 requests | **445,667 B = 435.2 KiB, 18 requests** | −35,840 B (−35.0 KiB, −7.4 %) |
| Fonts | 239,768 B = 234.1 KiB (2 files) | 239,768 B = 234.1 KiB | 0 |
| CSS | 25,391 B = 24.8 KiB (2 files) | 25,548 B = 24.9 KiB | +157 B |
| LCP | 1,164 ms | 1,224 ms (quiet 3-run) / 1,292 ms (co-tenant 5-run) | noise |
| CLS | 0.0000 | 0.0000 | 0 |
| TBT (lab INP proxy) | 621 ms | 661 ms (quiet 3-run) / 883 ms (co-tenant 5-run) | noise |
| TTFB | 152 ms | 152 ms | 0 |
| Third-party origins | 0 | 0 | 0 |

- The byte numbers are deterministic build artifacts; the after 5-run window had several co-tenant
  agents building/testing (93 uncommitted paths), so LCP/TBT there are inflated. A quiet 3-run re-check
  on the same build (median `661` ms, run values `858/661/642`) shows TBT inside the before-window noise
  band; both builds produce the **same 3 long tasks**, i.e. the cut removed download/parse weight, not
  the React hydration floor.
- `/fr/claim` shipped the same bytes (166,486 B) with LCP 1,220–1,508 ms and TBT 716–1,528 ms across the
  two windows (same noise caveat; FR was 1,052 ms / 471 ms in E9's E6-preceding build).
- Requests dropped 21 → 18 because the three boundary chunks plus two heavy shared chunks left the
  eager graph; the lazy loaders add three ~2.2 KiB eager chunks, already included above.

### 9.3 Fonts — the E9 "static weights" recommendation is a no-op with next/font/google

E9 §3.1/§6.8 recommended declaring `400/600` instead of `weight: "variable"` (~60–80 KiB saving). That
does **not** work through `next/font/google`: Google Fonts CSS v2 serves the **same variable woff2** for
`wght@400;600`, for `wght@400..600`, and for the full variable axis. Verified by downloading the URLs:

| Request | File returned | Size |
|---|---|---|
| `Noto_Sans_Arabic:wght@400;600` (arabic subset) | `…Flj4wv4r4xA.woff2` | 165,960 B |
| `Noto_Sans_Arabic:wght@400..600` | **same** `…Flj4wv4r4xA.woff2` | 165,960 B |
| ship today (`weight: "variable"`, arabic subset) | same file | 166,152 B in build |

So `app/fonts.ts` is left unchanged: same two families, same subsets, same preloads. The real font
levers need a font-asset/typography decision (measured with fontTools 4.69.1 on the shipped arabic
subset):

| Option | Files | Total | vs today | Visual risk |
|---|---|---|---|---|
| today: Noto Arabic variable + Inter opsz variable | 166,152 + 73,016 | 239,168 B = 233.6 KiB | — | none |
| Noto static instances 400 + 600 (full arabic subset) | 48,880 + 53,404 | 102,284 B = 99.9 KiB | **−62.2 KiB** | none at 400/600; loses 500 (see below) |
| + slim app subset (Arabic block + marks, no presentation forms/math) | 20,952 + 22,436 | 43,388 B = 42.4 KiB | **−119.7 KiB** | needs glyph-coverage QA |
| Inter without `opsz` axis | 48,368 B | 121,384 B = 118.5 KiB | **−23.6 KiB** | optical sizing changes at 15–34 px (typography sign-off) |

Design intent is "exactly two weights, 400 and 600" (`docs/design/DIRECTION.md` §4.1) while the current
UI classes also use `font-medium` (500); a static-400/600 pipeline must either accept 500→400 matching
(no faux bold — the browser picks the nearest real face) or ship a third 500 instance. **Not applied:**
it requires committing self-hosted woff2 assets + a visual-metrics verification, which is a typography
(D4) decision, not a config change.

### 9.4 No UX/copy change (DOM parity proof)

Same-build DB settings and **arm B pinned** (`CLAIM_V21_VARIANT=b`); rendered HTML of `/ar/claim`
before vs after, scripts/stylesheet tags stripped:

| Check | Before | After | Equal |
|---|---|---|---|
| Body text | 732 chars | 732 chars | yes (byte-identical) |
| Links (href + label) | 3 | 3 | yes |
| Inputs (name/type/id) | 8 | 8 | yes |
| Buttons | 1 | 1 | yes |
| Element sequence (`<tag>` list) | 79 tags | 79 tags | yes |

### 9.5 Lighthouse — npx Lighthouse 13.8.0, mobile, simulated throttling, localhost production build

```bash
CHROME_PATH=<playwright chromium> npx --yes lighthouse http://127.0.0.1:4555/ar/claim \
  --output=json --output-path=docs/audit/V2-1/perf/lighthouse-ar-claim-after.json \
  --quiet --only-categories=performance,accessibility,best-practices
```

| Run | Performance | FCP | LCP | SI | TBT | CLS | Accessibility | Best-practices |
|---|---|---|---|---|---|---|---|---|
| `/ar/claim` #1 | **94** | 1,057 ms | 1,057 ms | 1,057 ms | 282 ms | 0 | 100 | 100 |
| `/ar/claim` #2 | 93 | 1,056 | 1,056 | 1,056 | 329 | 0 | — | — |
| `/ar/claim` #3 | 92 | 1,056 | 1,056 | 1,056 | 351 | 0 | — | — |
| `/fr/claim` | 84 | 1,059 | 1,059 | 1,059 | 653 | 0 | — | — |

**Claim Lighthouse ≥ 95 is NOT achieved / not proven.** FCP, SI, LCP and CLS all score 1.0 (LCP 1.06 s
is comfortably inside the 2.0 s budget); the only sub-1 metric is `total-blocking-time` (score 0.81 at
282 ms, weight 30 → the 94). The trace puts 466 ms of scripting inside the `react-dom` chunk
(`2f2-l9--vjmxo.js`, 74.1 KiB transfer) on the simulated mobile CPU — that is the React 19/Next
hydration floor, not the copy-deck bytes removed here. Reaching 95 needs simulated TBT ≲ 200–240 ms,
which means either JS below the React/Next floor or deferring claim-island hydration — both outside this
task's allowed scope (claim components are E6-owned; no claim UX changes permitted). Report JSONs:
`perf/lighthouse-ar-claim-after.json`, `perf/lighthouse-fr-claim-after.json`.

### 9.6 Other levers checked, not applied

- `global-error` content lazy-load (3,007 B transfer): the document-level boundary must render on a
  global error, including when a chunk request is already failing; not worth the risk for ~2 KiB.
- `tailwind-merge` (~7 KiB gzip, inside `3o39blipky63t.js`): pulled by `cn` in `claim-form.tsx`
  (E6-owned, cannot edit) and shared chrome; replacing the merge globally is an owner-kit risk.
- CSS split (customer vs shop utilities in one 22.6 KiB stylesheet): architectural, not this task.
- Preloads/cache headers: fonts are correctly preloaded (2 `<link rel=preload as=font>`), `/_next/static`
  is immutable, the claim document is `no-store` by design (dynamic, session-aware). Nothing to change.

### 9.7 Caveats / handoff

1. **Dirty-tree build, not a clean RC SHA.** The after build is HEAD `80af899` + uncommitted lane
   changes at 13:49:54Z; E15's typecheck fixes landed after the build (claim route unaffected). Re-run
   at the RC SHA before release acceptance.
2. **DB env trap (important).** `next start` loads `.env.production.local` **first**, so a plain
   `pnpm start` measurement reads the env-configured DB (neondb), not `.env.local`. The before run
   therefore hit that DB: read-only GETs plus the claim page's fail-open, PII-free `claim_view` funnel
   insert (`lib/funnel/track.ts` catches errors). The after run injected
   `DATABASE_URL`/`DATABASE_URL_UNPOOLED` from `.env.local` and pinned the arm. For every perf run:
   inject the dev DB, or set `FUNNEL_DISABLED=1`. QA-RUN-2 confirmed neondb has no v2.1 staff tables and
   nothing was migrated there.
3. **A/B arms.** `proxy.ts` assigns `claim_v21.a|b` randomly on a new request. JS/font bytes are
   arm-invariant (verified: 203,395 B on both arms before, 166,486 B on both arms after), but DOM nodes
   (106 vs 136) and LCP/TBT differ per arm. The before median mixed arms; the after numbers pin arm B
   (the shipped checkout). A per-arm baseline should be taken at RC.
4. **Boundary rendering not triggerable in this window.** An invalid locale returns Next's built-in 404
   (not the customer `not-found`), and no customer page throws in a healthy build, so the lazy
   `ErrorFallback` path was not exercised end-to-end. The module is a literal copy of the previous
   `ErrorSurface` calls, `pnpm typecheck`/`eslint` are clean, and both builds compile; verify once an
   error/404 state is seeded (e.g. by throwing from a dev-only page).
5. TBT is a lab proxy; real INP still needs a mid-range device / field measurement. Lighthouse scores
   vary ±2 with co-tenant load (92–94 observed); the 94 run is the recorded best.

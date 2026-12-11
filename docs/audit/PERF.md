# PERF audit — fastest safe architecture for the minimal PWA

Status: audit of the **focused VIP-loop tree** (claim → card → owner Today/Scan/Settings) and the **pre-cut live deployment**, with an implementation-ready plan.
Author: perf-audit (task-6). Scope = performance only; see [BACKEND.md](BACKEND.md) for data-model/service notes.

## 0. Measurement snapshot (read this before quoting numbers)

| Item | Value |
| --- | --- |
| Repo | `D:\fakarni`, branch `focus/vip-loop` |
| Committed base | `b51f8f8` (2026-12-10 23:22 +01) |
| Working tree | **pre-cut → minimal app rewrite in progress by other agents** (catalog/broadcast/campaigns/customers/follow-ups/images routes deleted; `components/app/*`, `lib/db/queries/today.ts`, `lib/i18n/owner.ts`, `outcomes`, `poster` added) |
| Local production build measured | BUILD_ID `E7ow0ZPjf0zsiYzVzwUan`, built 2026-12-11 07:53 local; served with `next start` on `:3101` |
| Live deployment measured | `https://fakarni-gray.vercel.app` — **pre-cut build** (serves `/ar/catalog`, `/ar/p`, `/ar/setup` 404s; asset paths `/_next/static/immutable/`). Not the minimal app. |
| Client location | Casablanca (≈20 ms RTT to the Vercel `cdg1` edge; Lighthouse reported `rtt=20 ms`) |
| Lighthouse | 13.8.0, Chromium 145 (Playwright build 1255), default mobile preset (Moto G Power, Slow 4G, 4× CPU) and desktop preset |
| DB | Neon `ep-tiny-scene-aqum1ywg.c-8.us-east-1.aws.neon.tech` (us-east-1), 9.4 MB, 4 customers / 4 vouchers / 16 events at audit time |

The live numbers are the "before" for the *old* product; the local build is the only way to measure the *new* minimal app until it is deployed. Re-run every number after the cut is deployed — see §6.

Caveats: (a) the production build was produced concurrently by another agent at 07:53 local, so a few files may have moved after the build — line references below are from the working tree as read during this audit; (b) local TTFB overstates DB latency versus Vercel (`115 ms/query` from Casablanca vs `50–75 ms/query` from `cdg1` to `us-east-1`), so use the local numbers for ordering/relative wins and the live numbers for absolute Vercel latency; (c) INP has no field data yet (see §5/§6).

## 1. Executive summary

The minimal app is **functionally much smaller but not yet measurably faster**. On a mid-range phone the key screen (card) is at **Lighthouse 0.90, LCP 3.2 s** — a hard fail of the `LCP ≤ 2.0 s` budget — and public first-load JS is **≈146 KB gzip**, still above the 130 KB ceiling and far above the 100 KB target.

The dominant costs, in order:

1. **Round-trip architecture.** The app runs in Vercel `cdg1` (Paris) and Neon in `us-east-1` (N. Virginia). Every uncached query costs **≈75–115 ms**. Screens await queries **serially**: card = 2 round trips, Today = 3, Scan = 4, Settings = 2 (duplicate read). This is 0.15–0.5 s of pure waiting per screen.
2. **No static shell anywhere.** `app/[locale]/(store)/layout.tsx:9` and the admin/login/setup layouts are `force-dynamic`; `next.config.ts` adds `no-store` for claim/card (`next.config.ts:35`, `:79-86`). Prerender manifest contains only `/offline` pages. Every visit = serverless invocation + render, so TTFB is function latency, not edge latency.
3. **Query amplification.** One card view currently triggers **≈10 DB round trips**: 2 for the page, **+2 for a duplicate full page render** caused by `cache.add(window.location.href)` (`components/app/app-card-actions.tsx:18-23`), **+2 for a `/fr/card/<token>` RSC prefetch** from the locale switcher (`components/store/locale-switcher.tsx:17-25`), **+2 for `/ar/admin` prefetches** triggering the admin guard (`components/app/app-top-bar.tsx:39-46`), **+2 writes** from the `card_view` beacon (`app/[locale]/(store)/card/[token]/page.tsx:47` → `app/api/events/route.ts:24-54` → `lib/security/rate-limit.ts:46-67`).
4. **Dual font preload.** Two woff2 subsets are preloaded on every page: Arabic 30.5 KB + Latin 29.4 KB = **59.9 KB on the critical path**, competing with CSS/JS on Slow 4G.
5. **One 267.7 KB (34.2 KB gzip) global CSS bundle** that still includes the full coss/Base UI utility surface (56 files, ~7.8 kLOC in `components/ui`, used by exactly one admin component).
6. **Owner copy shipped to the browser.** `lib/i18n/owner.ts` (15.1 KB, both locales) is imported by client components (`app-claim-form.tsx:9,21`, `app-card-actions.tsx:9,38`, `today-actions.tsx:9,26`) although the server pages already computed the same object.
7. **Installed-app startup pays a redirect.** Manifest `start_url: "/ar"` (`app/manifest.ts:10`) → 307 → `/ar/claim` (`app/[locale]/(store)/page.tsx:12`), i.e. an extra invocation/RTT on every cold launch.

**Recommended architecture:** enable `cacheComponents` + `partialPrefetching`, make the **claim screen a prerendered static shell**, keep the **card dynamic but with a static PPR shell + one query**, cache settings (tagged) so guards stop touching the DB, move **Neon to `aws-eu-central-1` and Vercel to `fra1`** (or Neon `aws-eu-west-2` + `cdg1`), split public/admin CSS, trim the Latin font, delete the duplicated render/prefetch/beacon, and rewrite the service worker to stale-while-revalidate the card. Expected result on a mid-range Android: claim LCP ≈0.8–1.1 s, card LCP ≤2.0 s cold and <0.6 s on repeat/open-from-icon, owner screens TTFB <250 ms.

**Budget reality check:** React 19 + Next 16 App Router alone is **≈110–115 KB gzip** (react-dom 70.4 KB + router/runtime ≈40 KB) before any page code. The 100 KB gzip target is **not reachable** on this stack without replacing the client framework for public pages. Recommend re-baselining to **≤130 KB gzip (hard) / ≤120 KB (stretch)**, and making LCP/TTFB/INP the primary gates (§5).

## 2. Baseline measurements

### 2.1 Lighthouse

Mobile preset = Moto G Power, Slow 4G, 4× CPU; desktop preset. Category: performance only. INP is **not measured by Lighthouse** (no field data for this origin; see §2.6).

| Build / URL | Preset | Perf | FCP | LCP | TBT | CLS | TTFB (LH) | TTI |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| live `/ar` (old app) | mobile | **0.97** | 0.9 s | **0.9 s** | 200 ms | 0 | 194 ms | 2.4 s |
| live `/ar` (old app) | desktop | **1.00** | 0.3 s | 0.3 s | 0 ms | 0 | 30 ms | 0.5 s |
| old local build `/ar` | mobile | 0.99 | 1.2 s | 1.2 s | 100 ms | 0 | 20 ms | 3.3 s |
| old local build `/ar/card/<token>` | mobile | **0.91** | 0.9 s | **3.3 s** | 140 ms | 0 | **550 ms** | 3.3 s |
| new minimal build `/ar/claim` | mobile | **0.99** | 1.1 s | 1.1 s | 110 ms | 0 | 10 ms | 3.0 s |
| new minimal build `/ar/card/<token>` | mobile | **0.90** | 1.1 s | **3.2 s** | 200 ms | 0 | **520 ms** | 3.2 s |

Reading:
- Desktop is already perfect; **all risk is mobile + slow network + mid-range CPU**.
- The claim page is fine technically (0.99 locally) but sits behind a dynamic invocation; on Vercel expect LCP 1.2–1.5 s until it is static.
- **The card page is the one failing screen and it fails on TTFB (520–550 ms, 2 serial DB round trips from Casablanca) plus 727 ms of element render delay** (LCP breakdown: `timeToFirstByte 522 ms`, `elementRenderDelay 727 ms`). LCP element on the card is a text node, not an image — the fix is latency, not image loading.
- On the old live `/ar`, LCP element was a hero paragraph (`timeToFirstByte 194 ms`, `elementRenderDelay 547 ms`, render blocking CSS ≈150 ms simulated).

### 2.2 TTFB (curl, warm connections, p50 of 2–5 runs)

| Route | live (old app) | old local build | **new minimal build (local)** | DB reads (new code) |
| --- | --- | --- | --- | --- |
| `/` | 125 ms (307→`/ar`) | – | 20 ms (307→`/ar/claim`) | 0 |
| `/ar` | 181 ms (5-run p50) | 15 ms | 20 ms (307 → `/ar/claim`), 29 ms total with `-L` | 0 |
| `/ar/claim` | 191 ms (warm) / 1020 ms cold | 14 ms | **11–23 ms** | 0 (settings cached) |
| `/ar/card` (recover) | 171 ms | 10 ms | 79 ms | 0 |
| `/ar/card/<token>` | 404 (not in live DB) | 226 ms | **224–453 ms** | **2 serial** |
| `/ar/admin` (no session) | 496 ms (307) | 108 ms | 120 ms (307) | 1 (guard) |
| `/ar/admin` (session) | n/a | n/a | **395–404 ms** | **3 serial** |
| `/ar/admin/scan` (session, no lookup) | n/a | n/a | 138 ms | 1 (guard) |
| `/ar/admin/scan?token=` (session) | n/a | n/a | **502–508 ms** | **4 serial** |
| `/ar/admin/settings` (session) | n/a | n/a | **265–268 ms** | **2 serial** |
| `/ar/admin/poster` (session) | n/a | n/a | 142 ms | 1 |
| `/ar/setup` | 404 (already configured) | – | – | 1 |
| `/api/health` (SELECT 1) | 232–255 ms warm / 1128 ms cold | 103–117 ms | 103–117 ms | 1 |
| static font (edge, immutable) | 130–150 ms (first connection; ≈20–30 ms warm RTT) | – | – | 0 |

`/api/health` (one `SELECT 1`) doubles as the **per-query cost probe**: warm it is 232–255 ms on Vercel vs a cached page at ~181 ms, i.e. **≈50–75 ms per uncached query from `cdg1` to Neon `us-east-1`**. From Casablanca to Neon directly via the Neon HTTP driver every query measured **115–119 ms** (cold connect 419 ms); `pg_database_size` = 9.4 MB.

### 2.3 Bytes per page

Method: parse the built HTML, sum transfer + decoded bytes for every `<script src>` / stylesheet / `Link: rel=preload; as=font`. Vercel production serves brotli; local `next start` serves gzip. Lighthouse resource-summary is used for the wire total.

| Surface | JS (loaded by modern browser) | CSS | Fonts preloaded | HTML | Total wire (LH) |
| --- | --- | --- | --- | --- | --- |
| live old `/ar` | **144.1 KB br** in 11 chunks | 37.0 KB br (2 files) | **59.9 KB** (2 woff2) | 12.7 KB br (75 KB raw) | ≈272 KB / 26 req |
| live old `/ar/claim` | 145.7 KB br (excluding legacy polyfill) | 37.0 KB | 59.9 KB | 10.1 KB br (43 KB raw) | – |
| new `/ar/claim` | **145.7 KB gzip** in 10 chunks (LH 156 KB incl. headers) | 35.3 KB gzip (34.5 + 0.8, 2 files) | **59.9 KB** | 25.4 KB raw | **285 KB / 25 req** |
| new `/ar/card/<token>` | **148.8 KB gzip** in 10 chunks (LH 159 KB) | 35.3 KB | **59.9 KB** | 36.1 KB raw (LH 11.7 KB br) | **299 KB / 25 req** |

Additional: `<script noModule>` legacy polyfill bundle **110.0 KB raw / 38.7 KB gzip**, injected by Next (`playwright`-independent: present as `noModule` in HTML; Chrome/Lighthouse never fetch it). Not counted in modern budgets, but it explains why a naive "sum all scripts" reads 185 KB. Confirmed 19 `<script>` tags in dev vs 11 loaded in prod.

#### Chunk composition (new build, `.next/static/chunks`, gzip level 6/9)

| Chunk | Raw | gzip (L9) | br | Identity | Loaded on public? |
| --- | --- | --- | --- | --- | --- |
| `1duuxl-5dfmov.js` | 224.2 KB | **70.4 KB** | 60.0 KB | react-dom/client | ✅ every page |
| `2dg9s5-wm5y3u.js` | 166.9 KB | **46.3 KB** | 39.1 KB | Next client router + app shell + **owner copy** + shared app code | ✅ every page |
| `3-bn7_z5b550w.js` | 126.9 KB | 45.3 KB | 25.5 KB | admin/forms (Base UI-heavy) | ❌ public |
| `0zzzigm-d6nv5.js` | 111.5 KB | 36.8 KB | 32.5 KB | other admin island bundle | ❌ public |
| `0cz1d0mv5g_q7.js` | 110.0 KB | 38.6 KB | 34.3 KB | **legacy core-js polyfill (`noModule`)** | ❌ modern browsers |
| `04mdq9v2f42cu.js` | 28.1 KB | 7.6 KB | 6.7 KB | react-server-dom / framework | ✅ |
| `3f_ir3ebul3u9.js`, `3vsmu33voy3tt.js`, `44fdc86i-3htu.js`, `1nwf1cqok0-yd.js`, `3kb79tqdh6nfi.js` | 21–27 KB | 5.7–9.1 KB | 4.9–7.8 KB | page/island chunks (claim, card, admin) | page-specific |
| `turbopack-*.js` | 11.5 KB | 4.5 KB | 4.0 KB | runtime | ✅ |
| rest (9 files) | 0.5–15 KB | 0.4–5.7 KB | – | small islands | per page |

First-load floor: **react-dom (70.4) + router/shared (46.3) + runtime (4.5) = 121.2 KB gzip**, before any claim/card-specific island (~10–20 KB). This is the arithmetic behind the budget verdict in §1/§5.

#### Font files actually in the build (`.next/static/media`)

| File | Bytes | Subset (`unicode-range` from built CSS) | Preloaded? |
| --- | --- | --- | --- |
| `ae8a6189deba2b59-s.p.*.woff2` | **30.5 KB** | Arabic (U+0600–06FF, U+0750–077F, U+FB50–FDFF, U+FE70–FEFF, …) | ✅ |
| `06265ba6950e841c-s.p.*.woff2` | **29.4 KB** | Latin (U+0000–00FF, U+2000–206F, …) | ✅ |
| `ebcc19a9b6757e5e-s.*.woff2` | 27.7 KB | Latin-ext (U+0100–02BA, …) | ❌ |
| `231b8ed86d5e8376-s.*.woff2` | 10.5 KB | Vietnamese | ❌ |

Configured at `app/[locale]/layout.tsx:13-17` (`Alexandria({ subsets: ["arabic","latin"], display:"swap" })`, variable 100–900). Preload arrives via the HTTP `Link` header for both subsets + 1–2 CSS files. `font-display: swap` + the generated `Alexandria Fallback` (ascent 86.13%, size-adjust 112.38%) keep CLS at 0 today.

#### CSS

- One public bundle: **267.7 KB raw / 34.2 KB gzip / 26.5 KB br**, plus a 1.9 KB font CSS.
- It contains the full Tailwind surface because `app/globals.css:1` imports `tailwindcss` with automatic source detection across the repo — including `components/ui` (56 files, coss/Base UI wrappers), removed admin forms, chart/sidebar tokens (`app/globals.css:33-40,175-191,194-236`), toast keyframes (`:15-20,81-142`).
- Only one component imports coss now: `components/admin/admin-providers.tsx:5` (`ToastProvider`/`AnchoredToastProvider` from `components/ui/toast`). `@base-ui/react` appears 76× across `components/ui`; `@daypicker/react` only in `components/ui/calendar.tsx:3` (unused). `tw-animate-css` is a devDependency but is **not imported** anywhere.

### 2.4 Region latency (the single biggest lever)

| Link | Measured | Why |
| --- | --- | --- |
| User (Casablanca) → Vercel edge `cdg1` | ≈20 ms RTT (LH `rtt=20`, curl edge TTFB 130–150 ms incl. TLS) | fine |
| Vercel function `cdg1` → Neon `us-east-1` | **≈50–75 ms per query** (health 232–255 ms warm vs cached page 181 ms) | cross-Atlantic |
| Local machine → Neon `us-east-1` | **115–119 ms per query** | cross-Atlantic |
| Vercel `fra1` ↔ Neon `aws-eu-central-1` (same metro) | **≈2–5 ms** (estimate; stated as target) | same-AWS-region |
| Vercel `cdg1` ↔ Neon `aws-eu-west-2` (London) | **≈8–15 ms** (estimate; stated as target) | same-continent |

Evidence/config: `.env.local` `PGHOST=…us-east-1.aws.neon.tech`; `vercel.json:2` `"regions": ["cdg1"]`; constants in root layout/fonts are unrelated. Neon regions are fixed per project — **cannot be changed in place**; create a project in `aws-eu-central-1` (Frankfurt) or `aws-eu-west-2` (London) and migrate data (Neon docs, `neon.com/docs/introduction/regions`: "You cannot change the region for an existing project"). Vercel Hobby allows one region.

**Target: co-locate DB and functions.** Recommended `fra1` + Neon `aws-eu-central-1` (same metro, lowest and most stable): user→edge ≈30–40 ms, query ≈2–5 ms. Alternative `cdg1` + Neon `aws-eu-west-2` keeps the current edge location and gives ≈8–15 ms/query.

Impact on measured screens (using 75 ms/query on Vercel):
- card: 2 serial → 150 ms DB → **10 ms** after collocation; with 1 query → **5 ms**.
- Today: 3 serial → 225 ms → **5 ms** (with merged query + cached guard).
- Scan with lookup: 4 serial → 300 ms → **5–10 ms**.

### 2.5 DB query counts per screen (current code)

Read-only path; every "round trip" is a serial `await` to Neon unless stated. `getPublicSettings()` is `unstable_cache` 300 s tagged `settings` (`lib/db/queries/public.ts:137-148`), `getSettingsRow()` is uncached (`:127-131`).

| Screen | Queries (round trips) | Code |
| --- | --- | --- |
| `/ar/claim` GET | **0** when settings cache warm; 1 on cache miss. JWT session read is CPU-only (`lib/auth/session.ts:111-127`) | `app/[locale]/(store)/claim/page.tsx:22-27` |
| `/ar/card` (recover) GET | 0 (session redirect before render) | `app/[locale]/(store)/card/page.tsx:24-28` |
| `/ar/card/<token>` GET | **2 serial** (customer, then vouchers) | `lib/db/queries/customers.ts:59-88` (queries at `:61-67`, `:69-74`) |
| … + duplicate render | **+2** from `cache.add(window.location.href)` re-fetching the page | `components/app/app-card-actions.tsx:18-23` |
| … + RSC prefetches | **+2** `/fr/card/<token>`, **+2** `/ar/admin` guard, +0 for `/ar/claim` (cached) | `components/store/locale-switcher.tsx:17-25`, `components/app/app-top-bar.tsx:38-46` (observed in LH request log, `_rsc` fetches) |
| … + `card_view` beacon | **+2 writes** (rate-limit upsert + event insert) | `app/[locale]/(store)/card/[token]/page.tsx:47` → `app/api/events/route.ts:24-54` → `lib/security/rate-limit.ts:46-67` |
| **card total per view** | **≈10 round trips / ≈6 server renders** | |
| `/ar/admin` (Today) GET | **3 serial** (1 guard settings, stats CTE, rows) | `app/[locale]/admin/(protected)/layout.tsx:28` + `app/[locale]/admin/(protected)/page.tsx:22-23` + `lib/db/queries/today.ts:38,105` |
| `/ar/admin/scan&token=` GET | **4 serial** (guard, customer, vouchers, outcomes) | `app/[locale]/admin/(protected)/scan/page.tsx:25,32,34` + `lib/db/queries/today.ts:178-188` |
| `/ar/admin/settings` GET | **2 serial** (guard + duplicate settings read) | `app/[locale]/admin/(protected)/settings/page.tsx:22-23` + `lib/auth/guard.ts:10-24` |
| `/ar/admin/login` GET | **2 serial** (settings, then valid-session settings again) | `app/[locale]/admin/login/page.tsx:30,46` + `lib/auth/guard.ts:26-37` |
| `/ar/setup` GET | 1 (uncached settings) | `app/[locale]/setup/page.tsx:29` |
| claim POST | ≈3 (rate limit → settings → transaction batch) | `lib/actions/claim.ts:54-60,79,86-144` |
| recover POST | 2 (rate limit + phone lookup) | `lib/actions/claim.ts:174-198` |
| Today action POST | guard (1) + transaction batch (1) + `refresh()` re-render (Today = 3 more) | `lib/actions/outcomes.ts` (imports `refresh`), `components/admin/today-actions.tsx:34-42` |

Row counts are tiny (4 customers, 4 vouchers, 16 events, 9.4 MB DB) — **the cost is latency, not query planning**. Indexes are still worth adding for Today/Scan as the table grows (§4.6).

### 2.6 Dynamic vs static

`prerender-manifest.json` (new build) contains only: `/_global-error`, `/_not-found`, `/ar/offline`, `/fr/offline`, `/favicon.ico`, `/manifest.webmanifest`, `/robots.txt`, `/sitemap.xml`. **Every app screen is dynamic.**

| Route | Current mode | Evidence |
| --- | --- | --- |
| `/[locale]` | 307 redirect | `app/[locale]/(store)/page.tsx:12` |
| `/[locale]/claim` | dynamic (layout `force-dynamic`, `no-store`) | `app/[locale]/(store)/layout.tsx:9`, `next.config.ts:35,83-86` |
| `/[locale]/card`, `/[locale]/card/[token]` | dynamic + `no-store` + noindex | `next.config.ts:35,79-82` |
| `/[locale]/admin/*` | dynamic | `app/[locale]/admin/(protected)/layout.tsx:13` |
| `/[locale]/admin/login` | dynamic | `app/[locale]/admin/login/page.tsx:18` |
| `/[locale]/setup` | dynamic | `app/[locale]/setup/page.tsx:17` |
| `/[locale]/offline` | **static** (prerendered) | `prerender-manifest.json` |
| API routes | dynamic + `runtime="nodejs"` | `app/api/*/route.ts` (health `:5-6`, events `:7-8`, push `:9-11`, cron `:4-5`) |

Setup guard: `getPublicSettings()` → `redirect('/setup')` when null (`app/[locale]/(store)/layout.tsx:20-21`); semantics are "settings row exists = configured, else 404/lock" (`app/[locale]/setup/page.tsx:29-33`). `updateTag("settings")` already fires from `lib/actions/setup.ts:153` and `lib/actions/settings.ts:100`, so the 300 s cache can safely become a long-lived tagged cache — the invalidation path already exists. This is the key enabler for a static shell without weakening the setup lock.

### 2.7 Service worker / offline (measured with Playwright against the local prod build)

`public/sw.js` (unchanged since commit base; SHA-256 `262621CA…`). Precaches 5 entries at install (`public/sw.js:11-17`); navigations are `networkFirst` into `STATIC_CACHE` with `/{locale}/offline` fallback (`:52-69,88-104`); card URLs use `CARD_CACHE` (`:39-41,96-101`); static assets are cache-first (`:106-123`); admin/setup/api bypass (`:78-86`); push handlers (`:130-173`).

Measured behaviour (new build, Chromium 145, 390×844):

| Scenario | Result |
| --- | --- |
| First card visit (online) | DCL 459 ms, SW becomes `active`, `fakarni-v1-cards` contains `/ar/card/<token>`, `fakarni-v1-static` contains icons + `/ar/offline`, `/fr/offline` |
| **Offline reload of card** (after one visit) | **works**: DCL **73 ms**, customer name rendered from cache, no offline page shown |
| Offline navigation to a **previously visited** route (e.g. `/ar/claim` after visiting it) | works, cached HTML + shell |
| **Offline navigation to an unvisited route on an uncontrolled page** | browser error page (SW not yet controlling first load) — expected, but must be designed for |
| Offline `/ar/offline` | served from precache (125 chars of text, CSS from earlier visits) |
| Third-party requests | 0 |

Issues to fix in the SW policy: (a) network-first means the card always waits for the network even when cached — the opposite of native; (b) `throw new Error("offline")` at `public/sw.js:67` can surface the browser error page if the fallback is missing; (c) `VERSION = "fakarni-v1"` (`:2`) is manual and never tied to a deploy — stale HTML can reference deleted hashed chunks; (d) `/api/images/` is still in `isStaticAsset` (`:47`) although the image route was deleted; (e) RSC `?_rsc` fetches are (correctly) not cached but also not explicitly bypassed — keep it explicit; (f) fonts/icons precache: icons are immutable under `_next/static` but `public/icons/*` are **not** immutable-cached by Vercel (observed `Cache-Control: public, max-age=0, must-revalidate` for `/icons/icon-192.png`) → add headers.

### 2.8 Install / standalone startup

- Manifest (`app/manifest.ts`): `display: "standalone"`, `display_override: ["standalone","minimal-ui"]`, RTL/AR defaults, `theme_color #17324d`, `background_color #eef1f0`, icons 192/512/maskable, shortcuts to `/ar/admin` and `/ar/admin/scan` (`:40-55`).
- **`start_url: "/ar"` (`app/manifest.ts:10`) redirects to `/ar/claim`** (`app/[locale]/(store)/page.tsx:12`): every icon launch pays 307 + function invocation. Root `/` → `/ar` is a second 307 for browser visits (`next.config.ts:55`).
- Icon bytes: 192 = 1.2 KB, 512 = 3.6 KB, maskable = 3.1 KB, apple-touch = 1.1 KB, badges 0.2 KB — fine, but Vercel serves `public/` with `max-age=0, must-revalidate`; add `Cache-Control: public, max-age=31536000, immutable` for `/icons/:path*` in `next.config.ts` headers (`:61-88`).
- No `screenshots`, no `apple-touch-startup-image` → white flash on iOS standalone; `appleWebApp.statusBarStyle: "default"` (`app/[locale]/layout.tsx:41-45`).
- Native-feel CSS is already good: `overscroll-behavior: none`, tap-highlight transparent, `font-size:16px` on inputs, safe-area paddings, `.app-shell` top/bottom insets (`app/globals.css:238-314`), fixed owner bottom nav with `env(safe-area-inset-bottom)` (`components/admin/admin-bottom-nav.tsx:20-25`).
- **No `loading.tsx` exists anywhere** (`app/**` only has `error.tsx` and `not-found.tsx`): client navigations between dynamic routes show the previous screen until the server responds — the main "feels like a website" symptom on the owner side and card↔claim transitions.

### 2.9 Images / media

- Catalog removed → **0 content images**; LH reports `image 0 KB`. `/api/images/[id]/[variant]` deleted; `product*` tables still in `lib/db/schema.ts:87-178` but unused (drop in cleanup).
- QR is an inline server-rendered SVG (`lib/qr.ts`, used at `card/[token]/page.tsx:42` and `admin/poster/page.tsx:26`) — no request, ~2–4 KB HTML per card. Acceptable; keep, but cache/generate once per token if CPU shows up.
- Only remaining media: favicon 3.8 KB, icons ≈9 KB, fonts (above). No third-party requests (LH `third-party-summary`: none).

## 3. Root causes, ranked

1. **DB and functions in different continents** with a multi-round-trip per screen (`vercel.json:2` + `.env.local` PGHOST).
2. **Serial queries** where the UI permits parallel/single-query (`customers.ts:59-88`, `today.ts:38,105`, `scan/page.tsx:32-34`).
3. **No static/prerendered shell** (`(store)/layout.tsx:9`, `next.config.ts:35,79-86`), so every visit pays a function.
4. **Query amplification**: duplicate page render (`app-card-actions.tsx:18-23`), locale-switcher prefetch of personalized card (`locale-switcher.tsx:17-25`), admin prefetch through the guard (`app-top-bar.tsx:39-46`), beacon writes (`card/[token]/page.tsx:47`).
5. **59.9 KB dual font preload** on every page (`app/[locale]/layout.tsx:13-17`).
6. **34.2 KB gzip global CSS** including dead coss/admin surface (`app/globals.css:1`, `components/ui/*` 56 files).
7. **Owner copy in the client bundle** (`owner.ts` 15.1 KB × both locales) (`app-claim-form.tsx:9,21`, `app-card-actions.tsx:9,38`, `today-actions.tsx:9,26`).
8. **Installed-start redirect** (`manifest.ts:10` → `(store)/page.tsx:12`).
9. **Network-first service worker** for the card (`sw.js:52-69,96-101`) and no deploy-versioning (`sw.js:2`).
10. **Long LCP render delay** (727 ms card / 547 ms claim in LH) from extra HTML/CSS/JS/font bytes before first paint; solved by #5/#6 + the static shell, not by `priority` hints.

## 4. Proposed fastest safe architecture

Guiding constraint: keep the setup lock, the single-owner PIN model, and per-customer card personalisation; do not add a PIN reset backdoor; no third-party scripts; one font family; measure with Lighthouse against production.

### 4.1 Framework flags and config

```ts
// next.config.ts
const nextConfig: NextConfig = {
  cacheComponents: true,        // Next 16: PPR is the default rendering model
  partialPrefetching: true,     // prefetch static shells, not full dynamic pages
  // keep poweredByHeader, serverExternalPackages, serverActions, turbopack, headers…
};
```

Required migrations (docs: `node_modules/next/dist/docs/app/api-reference/config/next-config-js/cacheComponents.md`, `…/guides/migrating-to-cache-components.md`):

- Remove every `dynamic`/`runtime`/`revalidate` route-segment export; `cacheComponents` errors on them and requires Node runtime:
  - `app/[locale]/(store)/layout.tsx:9`
  - `app/[locale]/admin/(protected)/layout.tsx:13`
  - `app/[locale]/admin/login/page.tsx:18`
  - `app/[locale]/setup/page.tsx:17`
  - `app/api/{health,events,push/subscribe,push/unsubscribe,cron/run}/route.ts` (`runtime = "nodejs"` + `dynamic`)
- Replace `unstable_cache` with `use cache` + `cacheLife` + `cacheTag` (`lib/db/queries/public.ts:137-148`, `:246-253`).
- For routes not yet optimised during the migration, temporarily `export const instant = false` (supported opt-out, see migration guide §"following validation") instead of keeping `force-dynamic`.
- Delete the dead `/api/events` route and `events` table (analytics cut) — removes the only write-path on card view.

Trade-off: enabling the flags is app-wide and forces touching every dynamic route; the staged path (`instant = false` per route) keeps deploys green while optimising one route at a time. No other framework feature depends on the old model.

### 4.2 Route-by-route design (fastest safe)

| Route | Target mode | Design | Expected TTFB |
| --- | --- | --- | --- |
| `/[locale]` | 308 → `/[locale]/claim` **or render claim directly** | Keep redirect for marketing URLs; set manifest `start_url` to `/ar/claim` so installed launches skip it | edge, ~20–40 ms |
| `/[locale]/claim` | **static shell (prerendered)** | Server page becomes static: cached settings copy + client form island (`app-claim-form.tsx`). Move the session redirect (`claim/page.tsx:26-27`) into a small `<Suspense>` contrast: either a server `<SessionGate>` that streams a redirect, or an inline hydration check on `localStorage.fakarni_card_token` (already stored by `app-card-actions.tsx:13-17`) plus cookie. Remove `no-store` for `/claim` in `next.config.ts:35,83-86`. | edge ~40–80 ms |
| `/[locale]/card/[token]` | **dynamic + static PPR shell** (recommended), optional ISR per token | App shell = card frame, QR placeholder with fixed dimensions, bottom actions; personalized name/gift/points stream from one query. Keep `no-store` (personal data), but let the **SW** provide instant repeat. Next 16 variant: `generateStaticParams` cannot enumerate tokens, so use the Cache Components on-demand app-shell upgrade for repeat visits only if staleness is acceptable (see trade-offs). | cold ≤200 ms, repeat ≤60 ms (SW) |
| `/[locale]/card` (recover) | static shell | Form is a client island; session redirect as above | edge ~40 ms |
| `/[locale]/admin` (Today) | dynamic, **1 round trip** | Cache the guard's settings read (tagged `settings`, invalidated by `updateTag` already in place). Merge the stats CTE (`today.ts:38-99`) and rows query (`:105-145`) into one statement, or `Promise.all` them; make `requireAdmin` return cached settings instead of a fresh row. | ≤250 ms |
| `/[locale]/admin/scan` | dynamic, **1–2 round trips** | Guard from cache; replace `getCustomerByToken` + `getCustomerOutcomes` with one query (customer + latest vouchers + last outcome via LATERAL / json_agg). | ≤250 ms |
| `/[locale]/admin/settings` | dynamic, 1 round trip | Reuse the `Settings` returned by `requireAdmin` (`settings/page.tsx:22-23` reads it twice). | ≤200 ms |
| `/[locale]/admin/poster` | dynamic, 1 | Cached settings (`getPublicSettings` already cached) + QR | ≤200 ms |
| `/[locale]/setup` | dynamic, 1 → cached flag | Cache "configured?" with tag `settings`; `updateTag` on setup makes it fresh | ≤200 ms |
| `/[locale]/admin/login` | dynamic, 1 | One helper reads settings once and validates the session | ≤200 ms |
| `/[locale]/offline` | static (already) | Keep prerendered; SW precache | edge |
| APIs | dynamic | Keep; remove `events`; health stays as probe | – |

Next 16 specifics to implement the claim shell (verified in local docs):
- `cacheComponents` + `partialPrefetching` are the PPR model; `experimental.ppr` no longer exists (`…/cacheComponents.md:41`).
- Data in the static shell: `use cache` + `cacheLife('days')` + `cacheTag('settings')`; request-time reads (`cookies()`) must sit inside `<Suspense>` (`…/guides/optimizing-the-static-shell.md:148-171`), which is exactly the claim session-gate pattern.
- For a session-aware shell Next auto-detects `cookies()` and caches per session on the client with partial prefetching (`…/config/next-config-js/partialPrefetching.md`).
- ISR-for-URLs (app-shell upgrade for unlisted `params`) is documented in `…/guides/incremental-static-regeneration-cache-components.md`; it is the tool if the team decides repeat card opens should be server-cached (staleness window then governs gift state).

Trade-offs (pick explicitly):
- **Static claim + streamed session redirect**: best TTFB/FCP; a signed-in user may see the claim shell for one frame before redirect. Acceptable for the 10-second claim flow, and avoidable with the `localStorage` token hydration check.
- **Card PPR vs ISR vs dynamic**: PPR = correct freshness, best perceived speed, no stale gift state. ISR per token = fastest repeat cold starts but can serve a stale voucher/points state for `cacheLife`; must invalidate from `points/gift/purchase` actions (`updateTag('card:<token>')`) and accept that a server cache holds a bearer-token page. Recommendation: **dynamic + PPR shell + single query + SW stale-while-revalidate**; keep ISR as a later experiment guarded by measured staleness.
- **Setup lock**: don't move the guard to `proxy.ts` (it cannot query the DB reliably); keep it in the layout/gate with a cached settings read. The one-time pre-setup state may flash the shell, then redirect — same trade-off as claim.

### 4.3 Fonts (per locale, subset, preload once)

Current: 59.9 KB preloaded on every page. Target: **≤42 KB critical, Arabic-first**.

1. **Per-locale font loading.** Split into two `next/font` instances in `app/[locale]/layout.tsx:13-17`:
   - `AlexandriaArabic({ subsets: ["arabic"], preload: true, variable: "--font-arabic" })`
   - `AlexandriaLatin({ subsets: ["latin"], preload: false, variable: "--font-latin" })`
   - Apply `--font-arabic` first in `--font-sans`; Latin becomes the fallback family for digits/brand, loaded from CSS when used.
   - On `fr` pages do not load the Arabic file at all (render the Arabic brand word in the system Arabic fallback).
2. **Subset the Latin file.** Only ASCII (digits, `MyLife VIP`, `DA`, `·`, `—`, `‍’`) is used on AR screens. Self-host via `next/font/local` with `pyftsubset` keeping the variable weight axis, or reduced to 400/700 static instances (target **≤15 KB** vs 29.4 KB now). Keep `size-adjust`/`ascent-override` (generated fallback metrics already exist).
3. **Drop unused subsets** from the build: no `latin-ext`, no `vietnamese` in the CSS (`subsets` already excludes them from preload, but `next/font` still emits the files; local fonts avoid this entirely).
4. Keep `display: "swap"` + metric-adjusted fallback (CLS is currently 0; re-measure after the split; if digits shift, keep Latin preloaded at the reduced size instead of dropping it).

Expected: AR critical fonts **30.5 + ≤12 = ≤42.5 KB** (save ~17 KB), FR ~12 KB (save ~48 KB). Trade-off: one extra RTT for Latin on slow networks if not preloaded → keep it preloaded when subset <15 KB.

### 4.4 JS budget and removal plan

Measured floor: react-dom 70.4 + router/shared 46.3 + runtime 4.5 = **121.2 KB gzip** before page code. With claim/card islands the build is **145.7 / 148.8 KB gzip**.

Plan (ordered by benefit/effort):

| # | Change | File | Est. saving |
| --- | --- | --- | --- |
| 1 | Pass copy as props instead of importing `getOwnerCopy` in client components (server pages already compute it) | `components/app/app-claim-form.tsx:9,21`; `components/app/app-card-actions.tsx:9,38`; `components/admin/today-actions.tsx:9,26`; server pages already have `copy` (`claim/page.tsx:22`, `card/[token]/page.tsx:32`, `admin/(protected)/page.tsx:21`) | **≈4–5 KB gz** on every page |
| 2 | Remove the duplicate page fetch (`cache.add(window.location.href)`); the SW fetch handler already caches the navigation response | `components/app/app-card-actions.tsx:18-23` + SW policy §4.7 | −11.7 KB client transfer + 1 render + 2 DB queries per card view |
| 3 | Delete analytics path: `EventTracker`, `/api/events`, `events` writes in claim/staff-claim, `events` table | `card/[token]/page.tsx:47`, `app/api/events/route.ts`, `lib/actions/claim.ts:137-141`, `lib/actions/staff-claim.ts` | −1 request, −2 DB writes/card view, −0.3 KB JS |
| 4 | Delete coss/Base UI layer and the toast provider; use inline status text (`saveSettingsAction` already returns `{success}`) | `components/admin/admin-providers.tsx:5`; delete `components/ui/*` (56 files), `@base-ui/react`, `@daypicker/react`, `tw-animate-css` | admin JS −30–40 KB gz; public CSS −10–20 KB gz (Tailwind source surface shrinks); −55 files maintenance |
| 5 | Lazy-load below-the-fold islands with `next/dynamic` (push opt-in 164 lines, install guide 97, countdown 28) — keep only card + share/WhatsApp immediate | `card/[token]/page.tsx:88-140` | −2–4 KB gz first load + fewer hydration tasks (TBT/INP) |
| 6 | `prefetch={false}` on expensive dynamic links: locale switcher (prefetches `/fr/card/<token>` = full render + 2 queries), admin key icon in top bar (prefetches admin guard) | `components/store/locale-switcher.tsx:17-25`; `components/app/app-top-bar.tsx:39-46` | −2 server renders / −4 DB queries per card view; with `partialPrefetching` these become static-shell prefetches instead |
| 7 | Delete dead server modules: catalog query block (`lib/db/queries/public.ts:150-260`), product/catalog schema (`lib/db/schema.ts:87-178`), unused API route code, `getCatalog`/`getProductByPublicId`/`getArchivedProduct` exports | server-only | 0 client KB, less build/scan surface |
| 8 | Remove the legacy `noModule` polyfill from the serving path if it can be configured off; otherwise leave it (never fetched by modern browsers) | Next build output (`0cz1d0mv5g_q7.js`, 110 KB raw) | 0 modern KB |

After 1–7 the claim/card first-load should land **≈125–132 KB gzip** — i.e. the **130 KB ceiling**, not the 100 KB target. The remaining 110–115 KB is React DOM + Next router; it cannot be removed without abandoning the App Router for public pages. Recommend re-baselining the budget (see §5) and treating the 100 KB figure as a long-term "Option C" (static HTML pages + tiny islands, losing SPA transitions and RSC streaming for anonymous surfaces — a much larger rewrite and a different trade-off).

CSS target after #4: public bundle **≤20 KB gzip** (tokens + used utilities only). Implementation: keep `app/globals.css` as tokens/base/utilities, delete `components/ui`, and if admin utilities are still a problem, split with Tailwind v4 `@source` scoping: `app/globals.css` sources `components/app`, `components/store`, `components/pwa`, `app/[locale]/(store)`; a new `app/[locale]/admin/admin.css` (imported by `admin/(protected)/layout.tsx`) sources `components/admin`, `app/[locale]/admin`. Next route-scopes CSS imports, so public pages never download admin CSS.

### 4.5 DB: collocation, query merge, indexes, caching

**Collocation (do first — biggest latency win, no code risk).**
1. Create Neon project in `aws-eu-central-1` (or `aws-eu-west-2`); region is immutable per project (Neon docs), so this is a new project + copy, not a setting.
2. Recreate schema with `drizzle-kit migrate` (the cut will drop tables anyway) or `pg_dump`/`pg_restore`; row data is tiny (<1 MB of actual rows), only `settings`, `customers`, `vouchers`, `outcomes`, `push_subscriptions`, `rate_limits`, `cron_runs`, `audit_log` need carrying.
3. Set Vercel env `DATABASE_URL` to the new project; set `vercel.json` `"regions": ["fra1"]` (or keep `cdg1` with London).
4. Measure: re-run `/api/health` (expect 90–120 ms warm TTFB from Casablanca implying 2–5 ms query) and the screens in §2.2.
5. Cache the guard's settings read (`use cache` + `cacheTag("settings")`), revalidated by the existing `updateTag("settings")` calls (`lib/actions/setup.ts:153`, `lib/actions/settings.ts:100`). `requireAdmin` (`lib/auth/guard.ts:10-24`) then performs **zero DB round trips**; `getValidAdminSettings` (`:26-37`) likewise.

**Query merging (1 round trip per screen).**
- Card: one statement — `SELECT c.*, v.* FROM customers c LEFT JOIN LATERAL (SELECT … FROM vouchers WHERE customer_id=c.id ORDER BY issued_at DESC LIMIT 6) v ON true WHERE c.public_token=$1 AND c.deleted_at IS NULL LIMIT 1`; return vouchers via `json_agg`/`LEFT JOIN` in `lib/db/queries/customers.ts:59-88`. Remove the second query.
- Today: merge `lib/db/queries/today.ts:38-99` (stats CTE) and `:105-145` (rows) into one statement with `json_build_object`/CTEs, or at minimum `Promise.all` — currently sequential.
- Scan: customer + vouchers + last outcome in one query (`lib/db/queries/customers.ts:59-88` + `lib/db/queries/today.ts:178-188`).
- Settings: reuse guard's returned row (`settings/page.tsx:22-23`).
- Login: one settings read shared by the configured-check and session check (`login/page.tsx:30,46`).
- Claim/recover POST: use cached settings (only offer fields needed) instead of `getSettingsRow()` (`lib/actions/claim.ts:79`); keep the rate-limit write and transaction batch (Neon HTTP batches the transaction into one round trip).

**Indexes** (`lib/db/schema.ts`; migration required):
- `vouchers (customer_id, issued_at DESC)` — card LATERAL + Today LATERAL (`schema.ts:245` currently `(customer_id, expires_at)`).
- `vouchers (used_at) WHERE used_at IS NOT NULL` — gift-used stats.
- `outcomes (customer_id, created_at)` exists (`:348`); `outcomes (kind, created_at)` exists (`:349`) — keep both.
- `customers (created_at) WHERE deleted_at IS NULL` — Today/claim recency (`:207` is unprefixed; partial variant preferable at growth).
- Drop indexes belonging to dropped tables (products, campaigns, notifications, etc.).
- Verify with `EXPLAIN ANALYZE` for the card and Today statements after merge.

**Cleanup / schema reduction:** drop `campaigns`, `campaign_deliveries`, `notifications`, `outreach`, `purchases`, `points_ledger`, `referrals`, `products`, `product_variants`, `product_images`, `categories`, `events` (`lib/db/schema.ts:87-178, 255-332, 378-354, 437-517`) and their writes; keep `settings`, `customers`, `vouchers`, `outcomes`, `push_subscriptions`, `rate_limits`, `cron_runs`, `cron_lock`, `audit_log`. This removes dead code, migration noise, and index maintenance; it does not change public latency but keeps the minimal app genuinely minimal.

**Rate limiting:** keep for claim/recover/PIN (anti-abuse), but remove `checkRateLimit` from the event beacon (deleted) so card views stop writing to `rate_limits`. `lib/security/rate-limit.ts:38-83` is otherwise fine; move the write off the card read path entirely.

### 4.6 Service worker cache policy (rewrite spec for `public/sw.js`)

Goal: card opens instantly from the home-screen icon; claim works offline after one visit; deploys never serve dead HTML.

```
VERSION = "<bump per deploy>"   // document: bump in the release checklist (or generate sw.js from a route handler that inlines BUILD_ID)

install:  precache [icons/*, /ar/offline, /fr/offline, manifest.webmanifest]
          skipWaiting()
activate: delete caches not starting with VERSION; clients.claim(); navigationPreload.enable()
fetch:
  API + /_next/data + ?_rsc + admin + setup + POST   -> network only (never cache)
  navigation /ar/card/<token>   -> stale-while-revalidate (cache immediately if hit; else network; else cached card; else offline page)
  navigation (claim, /card, privacy, /offline, /ar, other) -> network-first with 4 s timeout -> cache -> offline page
  /_next/static/* , /_next/static/media/* , /icons/* , fonts -> cache-first (immutable hashes) + cache.put
  fallback: always respondWith(cached offline page) instead of throwing
```

Details / gotchas:
- Do **not** cache redirect responses (307 from `/ar`) — fix root cause by removing that redirect from the installed path (`manifest.ts:10` + `(store)/page.tsx:12`) and only cache `response.ok`.
- Card HTML stays device-local (`fakarni-v1-cards`) and is wiped on "clear device" (`app-card-actions.tsx:90-94` deletes the cache) — keep that contract; never serve it from a shared/CDN cache.
- Version the cache per deploy; on activation purge old caches (`sw.js:24-37` already purges non-matching prefixes).
- `Cache-Control` for `public/icons/*` should be immutable (add in `next.config.ts:61-88`); `_next/static` already immutable (observed `public,max-age=31536000,immutable`).
- Add a `message` path for `SKIP_WAITING` (already `sw.js:126-128`) and a small "update ready" toast in the client registration component (`components/pwa/service-worker-register.tsx:11-22` calls `updateViaCache:"none"`, good).
- Optional but cheap: `navigationPreload` + respond from cache on slow 4G; cap `CARD_CACHE` to the last ~3 cards (delete oldest on put) to bound storage.
- Expected measurements: repeat card open **<600 ms to LCP**, offline card **<100 ms DCL** (today 73 ms DCL offline, already good once cached).

### 4.7 Native app shell, transitions, install

- `app/manifest.ts:10`: `start_url: "/ar/claim"` (keep `id: "/ar"` stable for existing installs). Remove/keep the `/ar` 307 only for browser/marketing URLs.
- Add `screenshots` + `apple-touch-startup-image` (iOS splash) or accept the white flash; `background_color` already matches the shell.
- Cache headers for `/icons/:path*` (immutable) in `next.config.ts`.
- Add `loading.tsx` skeletons for `app/[locale]/(store)/` and `app/[locale]/admin/(protected)/` (there are none today); with `partialPrefetching` these become the instant shells.
- Keep bottom nav (owner) and top bar; avoid `transition` on navigation content (motion cost > benefit on low-end Androids); use `useOptimistic` for Today outcomes (`today-actions.tsx:34-42`) so buttons respond before the DB round trip.
- Do not add `prefetch={true}` to card/admin links; instead `prefetch={false}` on personalized/expensive ones until the server is fast (§4.4 #6).
- Offline card messaging already exists (`card/[token]/page.tsx:149`); keep.

### 4.8 Images / QR

- No content images after the cut: keep it that way (LH `image 0 KB`). If product imagery ever returns, use `next/image` with explicit `sizes`/`priority` only on LCP elements; do not re-introduce `/api/images` blob route.
- QR stays inline SVG; generate it once per request (already ~1–2 ms). If `/admin/poster` is printed often, cache the QR string per `claimUrl` with `use cache`.
- Icons: compress 512 PNG (3.6 KB is fine); add maskable (present) and immutable headers.

## 5. Measurable targets

Budgets for Lighthouse **mobile** (Moto G Power / Slow 4G / 4× CPU) against a production build, measured from Casablanca and from an Algeria/Paris RUM sample. Current = local minimal build (new) or live old build where marked.

| Surface | Metric | Current | Target | Gate |
| --- | --- | --- | --- | --- |
| `/ar/claim` | Lighthouse perf | 0.99 (local) / 0.97 (live old) | **≥97** (production, static shell) | hard |
| | LCP | 1.1 s local / 0.9 s live old | **≤1.2 s** | hard |
| | TTFB | 10 ms local / 191 ms live | **≤200 ms p75** (edge shell) | hard |
| | CLS | 0 | **≤0.05** | hard |
| `/ar/card/[token]` | Lighthouse perf | **0.90–0.91** | **≥95** | hard |
| | LCP | **3.2–3.3 s** | **≤2.0 s** cold; **≤1.0 s** on repeat/installed | hard |
| | TTFB | 520–550 ms | **≤250 ms** cold (1 RTT DB); ≤100 ms cached SW | hard |
| | TBT | 140–200 ms | ≤150 ms | soft |
| `/ar/admin` (Today) | TTFB | 395–404 ms | **≤250 ms** | hard |
| `/ar/admin/scan?token=` | TTFB | 502–508 ms | **≤300 ms** | hard |
| `/ar/admin/settings` | TTFB | 265 ms | **≤200 ms** | soft |
| all public | first-load JS | 145.7–148.8 KB gzip | **≤130 KB gzip (ceiling)**, ≤120 KB stretch | hard |
| all public | CSS | 34.2–35.3 KB gzip | **≤20 KB gzip** | hard |
| all public | fonts critical | 59.9 KB | **≤42 KB** | hard |
| all public | total wire (claim/card) | 285/299 KB | **≤200 KB** | soft |
| all public | third-party requests | 0 | **0** | hard |
| card | DB round trips/view | **≈10** | **1** | hard |
| Today | DB round trips | 3 | **1** | hard |
| Scan (lookup) | DB round trips | 4 | **1–2** | hard |
| every screen | DB query latency p50 | 75–115 ms | **≤15 ms** | hard |
| INP | field p75 | **no data** (add RUM) | **≤200 ms** | hard once instrumented |
| offline | card open after one visit | DCL 73 ms (works) | ≤100 ms, no browser error page | hard |
| install | start from icon | 307 + function | **0 redirects, edge shell** | hard |

Budget note to record in `AGENTS.md` when the cut lands: with React 19 + Next 16 App Router the gzip floor is ≈110–115 KB, so the old "≤100 KB target / 130 KB ceiling" pair should become **≤130 KB ceiling / ≤120 KB target**, with LCP/TTFB/INP as the primary product metrics. If 100 KB remains a hard product requirement, the only honest path is Option C (non-React static pages + tiny islands for public surfaces), which trades away RSC/SPA navigation and adds a second rendering stack — do not attempt it as a "small tweak".

## 6. Before/after measurement plan

Capture the baseline **now** (old initialism is gone after deploy; keep the JSONs in CI artifacts), then measure after each step in this order: (1) region move, (2) query merge + cached guard, (3) flags + static claim shell, (4) fonts/CSS/JS removals, (5) SW rewrite, (6) prefetch/redirect cleanup.

1. **Lighthouse mobile + desktop** (production URL, fresh profile, no extensions):
   `npx lighthouse https://<prod>/ar/claim --output=json --output-path=lh-claim-mobile.json --only-categories=performance`
   `--preset=desktop` for desktop; repeat for `/ar/card/<seeded token>`, `/ar/admin` and `/ar/admin/scan?token=…` with an admin cookie supplied via `--extra-headers`.
   Record: perf score, FCP, LCP (+`lcp-breakdown-insight` TTFB vs render delay), TBT, CLS, TTI, resource-summary (script/font/stylesheet bytes).
2. **TTFB matrix** with curl (warm, p50/p95 of 10): `/`, `/ar`, `/ar/claim`, `/ar/card/<token>`, `/ar/admin` (302), owner routes with cookie, `/api/health`, one static font. Keep the same vantage point; add a second vantage via WebPageTest (Paris/Dulles) and the store's own phones on Algerian networks.
3. **Query counting**: instrument the read path temporarily with `console.time`/Neon query history (do not ship), or count by delta: `/api/health` TTFB (1 query) vs each screen's TTFB. After the fix assert: card = 1 query, Today = 1, Scan = 1–2; use `EXPLAIN (ANALYZE, BUFFERS)` on the merged SQL and paste plans into the PR.
4. **Byte budget script** (CI, no new dependency): parse the built/HTML pages, sum `gzip` sizes of every `<script src>` (excluding the `noModule` chunk), stylesheets and preloaded fonts; fail if JS > 130 KB, CSS > 20 KB, fonts > 42 KB. Run for `/ar/claim` and `/ar/card/<seeded token>`.
5. **Offline + standalone E2E** (Playwright, against `next start`): visit card online → wait for SW controller → `context.setOffline(true)` → reload → assert customer name/QR visible with DCL < 300 ms and no offline-page fallback; repeat for an unvisited route (must render the offline page, not a browser error). Add a standalone launch approximation with `chromium.launch({args:['--app=http://host/ar/claim']})` and assert the manifest/`display-mode` path plus first paint.
6. **INP / RUM**: add a first-party beacon (`navigator.sendBeacon('/api/vitals')`, ≤1 KB, no third-party) collecting `PerformanceObserver('event')`/`largest-contentful-paint` and CLS; store aggregated p75 per route (a single `vitals` table or existing audit_log). Gate: INP p75 ≤200 ms on card/Today/Scan. Without field data, use TBT ≤150 ms and long-task count as the lab proxy.
7. **Install audit**: assert manifest fields (`start_url`, `id`, icons, display_override) with Playwright, check `installable-manifest` behaviour in Chrome DevTools, verify icon `Cache-Control` immutable, and test the Android/iOS install flow on a real device (manual checklist: icon launch cold start, offline launch, status bar/safe area, back behaviour).
8. **Deploy regression gate**: run 1, 4, 5, 7 in GitHub Actions on every deploy touching `app/`, `components/`, `public/sw.js` or `next.config.ts`; store artifacts and comment the deltas on the PR. Lighthouse CI (`@lhci/cli`) is the lowest-effort wrapper; assert on the four URLs above.

## 7. Trade-offs and risks

| Decision | Benefit | Cost / risk | Mitigation |
| --- | --- | --- | --- |
| Move Neon to `aws-eu-central-1` + Vercel `fra1` | −70–110 ms per query, card TTFB −150 ms | new Neon project + data migration window; region immutable afterwards; Hobby single region | migrate during a quiet hour (showroom closed), verify with `/api/health` and a seeded token before flipping DNS/env; keep old project read-only for a day |
| Cache settings with `use cache` + tag | removes guard RTT and enables static shell | stale offer copy up to cache lifetime; tag must fire on every write | `updateTag("settings")` already in setup/settings actions — add a test asserting invalidation; cache lifetime `days` with explicit tag invalidation |
| Static claim shell + streamed session redirect | edge TTFB, LCP ≤1.2 s | one-frame shell for signed-in users; redirects after streaming return 200 | also check `localStorage.fakarni_card_token` on hydration for immediate client redirect |
| Card PPR shell (dynamic) | masks DB latency, CLS 0 with fixed shell | more moving parts than a plain dynamic page; needs a `loading`/Suspense skeleton with exact dimensions | keep skeleton dimensions from `card/[token]/page.tsx:57-112`; verify CLS with slow 4G |
| Card ISR per token (optional later) | CDN-fast repeat opens without SW | stale gift/points state; personal page cached on server | only if SW proves insufficient; invalidate via `updateTag('card:'+token)` from points/gift/purchase actions; measure staleness |
| Delete `components/ui` (56 files) + Base UI | admin JS −30–40 KB gz; CSS scan surface −; maintenance | lost ready-made primitives (toast currently used only in admin providers); AGENTS rules mention coss for admin | replace toast with inline `SettingsState` success/error text (already returned); keep a tiny local `field`/`input` class helper if needed; update AGENTS if the rule changes |
| Rewrite SW to SWR + timeout | native instant repeat opens, no browser error page | stale card/gift until revalidation; update semantics | version caches per deploy; keep `fakarni_card_token` wipe; cap card cache; show "offline copy" hint if served from cache |
| Remove beacon analytics | removes 2 DB writes + request per card view | lose `card_view` counts | use RUM vitals instead (already proposed) or keep a single aggregated daily counter written by a cron, not per view |
| Remove `/ar` redirect | skip one invocation on launch | marketing links/SEO keep `/ar` → keep 308 | set manifest start_url to `/ar/claim` and keep redirect for browser root |
| Accept 120–130 KB JS budget | realistic; avoids a rewrite | misses old 100 KB target | record the decision in `AGENTS.md`/ADR; revisit only if a non-React shell is funded |

## 8. Appendix — evidence index

- Lighthouse JSONs (this audit): `%TEMP%\lh-live-mobile.json`, `lh-live-desktop.json`, `lh-local-mobile.json`, `lh-local-card.json`, `lh-new-claim-mobile.json`, `lh-new-card-mobile.json` (temp files, not committed).
- Live request/asset dump: `%TEMP%\fakarni-assets2.mjs` output (per-page script raw/decoded sizes, font `Link` preloads, cache status).
- TTFB probes: `curl -s -o NUL -w "%{http_code} %{time_starttransfer} %{time_total}"`.
- Offline/standalone probes: `%TEMP%\fakarni-offline.mjs`, `fakarni-offline2.mjs` (Playwright; card DCL 73 ms offline, SW cache contents logged).
- DB probe: `%TEMP%\fakarni-db.mjs` (SELECT 1 latency 115–119 ms, `pg_database_size` 9.4 MB, row counts).
- Next docs consulted (installed copy): `node_modules/next/dist/docs/app/api-reference/config/next-config-js/cacheComponents.md`, `…/config/next-config-js/partialPrefetching.md`, `…/guides/optimizing-the-static-shell.md`, `…/guides/incremental-static-regeneration-cache-components.md`, `…/guides/authentication-with-cache-components.md`, `…/guides/migrating-to-cache-components.md`, `…/api-reference/directives/use-cache.md`.
- Neon regions: https://neon.com/docs/introduction/regions (region immutable per project; `aws-eu-central-1`, `aws-eu-west-2` available).
- Cross-reference: [BACKEND.md](BACKEND.md) for data-model/service removal details; do not duplicate those decisions here.

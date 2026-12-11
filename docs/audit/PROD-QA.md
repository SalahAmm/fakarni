# Live production QA — `fakarni-gray.vercel.app`

Task: `task-11`. Author: `prod-qa`. Date: **2026-12-11** (UTC). Mode: **read-only production audit**.

- **Target:** <https://fakarni-gray.vercel.app> (Vercel `cdg1`, server `Vercel`, production deployment).
- **Scope:** public GET routes + `/ar|fr/admin/login` (page render only). No login attempt, no Server Action POST, no customer created, no production data mutated (the only DB-touching request was the public `GET /api/health`).
- **Owner PIN is unknown**, so every authenticated surface (`Today`, scan, outcomes, settings, CSV export, delete, setup key) was **not tested**. That is a stated limitation, not a pass.
- **Tooling:** Playwright 1.65.2 + Chromium (`CHROME_PATH=C:\Users\Fool\AppData\Local\ms-playwright\chromium-1248\...`), axe-core 4.14.1 via `@axe-core/playwright`, Lighthouse 13.8.0 (Chromium 1255), curl.exe. Client location Casablanca (~20 ms to `cdg1`), 2026-12-11 08:00–08:17 UTC.
- **Repo state caveat:** the working tree was being edited by other agents during this audit; `HEAD` moved to `5e8aee8` mid-run. All findings below are **observed on the live deployment**, with source citations from committed app code. The uncommitted tree under repair was **not** used as evidence.
- Evidence screenshots: [`docs/screenshots/prod-qa/`](../screenshots/prod-qa/). Raw measurements were captured in the agent workspace and are summarised here.

**Top line:** the public customer surface is in good shape — redirects, setup lock, security headers, secret hygiene, claim form (AR/FR, 320/390/1440), PWA manifest and the core Lighthouse metrics all pass. **No P0/P1 was provable from the public surface.** The production-readiness risks are four **P2** defects: the expired/unknown card token returns **HTTP 200** (soft 404), the **offline fallback is unreliable** (one route shows a generic error boundary; an uncached card URL shows Chrome’s `ERR_FAILED`), the **root 404 is unstyled and has no `lang`/`title`** (axe "serious"), and the **login form still accepts a 4-digit PIN** against the documented 6-digit rule. The previously reported admin-page failure could not be verified and remains an explicit gap.

---

## Required checks — pass/fail

| Check | Result | Evidence |
| --- | --- | --- |
| `/` → `/ar` → `/ar/claim`, `/ar`/`/fr` → claim (307) | **PASS** | `307 Location: /ar`, `307 Location: /ar/claim`, `307 Location: /fr/claim` |
| `/ar/claim`, `/fr/claim` 200 | **PASS** | 200, `lang=ar/fr`, `dir=rtl/ltr`, focused claim UI |
| `/ar/admin` → login 307; `/ar|fr/admin/login` 200 | **PASS** | `307 → /ar/admin/login`; both login pages 200, no 500 |
| Setup lock: `/setup` → `/ar/setup` → 404 | **PASS** | `307 → /ar/setup` then **404** (`/fr/setup` also 404) |
| Removed routes 404 | **PASS** | `/ar/catalog`, `/ar/p/ABC123`, `/ar/admin/{customers,follow-ups,broadcast,catalog,posters}`, `/api/{events,images,export/backup}` → 404 |
| Manifest 200 with shortcuts | **PASS** | 200 `application/manifest+json`; 2 shortcuts; 3 icons 200 |
| `/api/health` 200 | **PASS** | `200 {"ok":true,"service":"fakarni"}` |
| CSP, HSTS, X-Frame-Options, Permissions-Policy present | **PASS** | see header matrix below (all routes, incl. 404/redirects) |
| Cache-Control sane; no secrets in public payloads/bundles | **PASS** | claim/admin/card `no-store`; brand immutable; 0 secret hits in 7 HTML pages + 19 fetched assets |
| Claim: 320/390/1440, AR/FR, labels, consent required, `inputmode=tel`, no overflow | **PASS** | matrix below; no `scrollWidth > innerWidth`; labels tied via `htmlFor`; consent/name/phone `required` |
| No console errors on public pages | **PASS** | 0 errors / 0 pageerrors on claim + login (AR/FR, all widths); no CSP violations |
| LCP element, CLS | **PASS (lab)** | LCP = `storefront-strip.webp` hero `<img>` (348–524 ms lab); CLS 0 |
| PWA: standalone, `start_url /ar/claim`, shortcuts `/ar/admin` + `/ar/admin/scan`, icons | **PASS** | manifest exact; icons 192/512/512 verified; shortcuts resolve `307 → login` |
| Offline claim/card fallback | **PARTIAL** | cached claim works offline; uncached-card fallback and some offline navigations fail — see **P2-2** |
| Expired/unknown card token returns 404 | **FAIL** | **HTTP 200** with 404 UI — see **P2-1** |
| Invalid locale, trailing slash, query error, 404 page | **PARTIAL** | 404/308/alert behave; root 404 is unstyled and lacks `lang`/`title` — see **P2-3**; reflected `?error=` text — **P3-1** |
| Admin error gone? | **NOT VERIFIABLE** | no auth; `/ar/admin` 307 and `/api/health` 200 only prove the app/DB respond, not that `outcomes`/Today render |

---

## Severity scale

- **P0** — ship-blocking: data loss, security compromise, broken core loop/outage.
- **P1** — high: silent wrong behavior in a retained feature, realistic auth weakness, data-integrity defect.
- **P2** — medium: production-readiness defect or a11y/SEO/offline failure with a workaround.
- **P3** — low: polish, i18n, caching, documentation or measurement drift.

---

## Findings

### P0 — none observed on the public surface

No unauthenticated route produced a 5xx, no secret material was exposed, and the claim/login/redirect/setup/health checks all hold. The P0 from the backend audit (missing `outcomes` migration) is **not observable** without the owner PIN; see [Limitations](#limitations--not-tested).

### P1 — none proven from the public surface

The two strongest candidates are the offline card/fallback path (P2-2) and the soft-404 (P2-1). Neither was raised to P1 because a cached card page (the promise the copy makes — “بطاقتك المحفوظة تخدم”) could not be exercised without a real token, and the fallback failures are edge-shaped. If a real card is cached and its client chunks are cached, the saved-card offline path is expected to work; that remains unverified.

### P2-1. Unknown/expired card token returns HTTP 200 (soft 404)

- **Evidence (live):** `GET /ar/card/AAAAAAAAAAAAAAAA` (also `/fr/card/AAAAAAAAAAAAAAAA`, `/ar/card/zzz`, `/ar/card/123`) → **200 OK**, `Content-Type: text/html`, `X-Robots-Tag: noindex, nofollow`, body renders the locale 404 page (“الصفحة ما لقيناهاش”, title still `Carte VIP | MyLife VIP`). Screenshot: [`card-unknown-fr-390.png`](../screenshots/prod-qa/card-unknown-fr-390.png).
- **Why:** the card page performs its DB lookup and then calls `notFound()` (`app/[locale]/(store)/card/[token]/page.tsx:32-33`), but `app/[locale]/(store)/loading.tsx` creates a Suspense boundary, so the response shell/headers are already flushed when the boundary renders the 404 UI; status stays 200. `/ar/setup` (no streaming boundary) correctly returns 404, which confirms the diagnosis.
- **Impact:** monitoring and analytics count missing/expired card links as successful pages; the service worker’s `networkFirst` caches this 200 response in the card cache with no expiry, so a stale/rotated card URL can keep serving the 404 UI offline; link previews/health checks treat it as valid. Customer-facing text is right, status is wrong.
- **Repro:** `curl -sS -o /dev/null -w '%{http_code}\n' https://fakarni-gray.vercel.app/ar/card/AAAAAAAAAAAAAAAA` → `200`.
- **Fix:** return a real 404 for an unknown token — e.g. move the not-found decision before streaming (dedicated non-streaming route boundary / `notFound()` in a route that is not under the loading boundary), or render an explicit 404 route with `status(404)`. Add an integration test asserting the status code, not just the body. Also consider keeping not-found card responses out of the SW cache (`response.ok` is true today).
- **Status: FAIL.**

### P2-2. Offline fallback is unreliable; uncached card URL offline shows Chrome’s error page

Two distinct defects, both proven on the live SW (`/sw.js`, `fakarni-v2`):

1. **Wrong cache for the card fallback.** The navigation fallback opens `CARD_CACHE` and looks up `/ar/offline` **in that same cache**, but `/ar/offline` is only ever stored in `STATIC_CACHE` by `install` (`/sw.js:54-71, 98-103`). With an empty card cache, `networkFirst` finds neither the request nor the fallback and throws.
   - **Repro:** fresh profile → open `/ar/claim` online → wait for SW active → go offline → navigate to `/ar/card/ZZZZZZZZZZZZZZZZ`.
   - **Observed:** navigation fails with `net::ERR_FAILED` and Chrome shows “This site can’t be reached / ERR_FAILED” — not the offline page. Reproduced in two independent runs. Screenshot: [`offline-card-fallback2-ar-390.png`](../screenshots/prod-qa/offline-card-fallback2-ar-390.png).
   - **Fix:** look up the fallback in `STATIC_CACHE` (or check both caches); add an offline E2E for an uncached card URL.
2. **Offline fallback can hydration-fail into the generic error boundary instead of the offline page.** The install cache stores only the offline HTML (`/ar/offline`, `/fr/offline`), not the route’s JS chunks. When an uncached navigation falls back to the offline page, a missing chunk throws `ChunkLoadError: Failed to load chunk /_next/static/immutable/chunks/2orfax1temp4_.js` and the `[locale]` error boundary replaces the page with “وقع خطأ غير متوقع / Une erreur est survenue”.
   - **Repro:** fresh profile → `/ar/claim` online → SW active → offline → navigate `/ar` (root) or, in one run, `/fr/claim` (never visited online). The same run also rendered the correct “Vous êtes hors ligne” page for a *different* uncached route, so the failure depends on which route chunks happen to be cached — i.e. intermittent.
   - **Observed:** `/ar` → error boundary + ChunkLoadError; `/fr/offline` cold → error boundary + ChunkLoadError; `/fr/claim` once → error boundary, once → correct offline page. Screenshots: [`offline-fallback-root-cold-390.png`](../screenshots/prod-qa/offline-fallback-root-cold-390.png), [`offline-claim-fr-390.png`](../screenshots/prod-qa/offline-claim-fr-390.png), cached working case [`offline-fallback-fr-claim-cold-390.png`](../screenshots/prod-qa/offline-fallback-fr-claim-cold-390.png).
   - **Fix:** make the offline fallback self-contained (inline critical CSS, no client chunks / plain static HTML), or precache the fallback routes’ JS/CSS chunks at install and revalidate; add an automated offline matrix test (cold + warm for `/ar`, `/fr/claim`, `/ar/offline`, `/ar/card/<token>`).
- **Impact:** the PWA promise is inconsistent exactly when the network is down; users can see a developer-ish generic error instead of the offline guide. The primary saved-card offline path itself was **not** testable without a real card token — see Limitations.
- **Status: PARTIAL/FAIL** (fallback broken; cached claim and cached offline doc pass).

### P2-3. Unmatched routes render an unstyled root 404 with no `lang`, `dir`, `title`, or CSS

- **Evidence:** `GET /ar/nope` and `/fr/nope` → 404, body is the root `app/not-found.tsx`, delivered without any stylesheet: `<html>` has **no `lang`**, **no `dir`**, `<title>` is empty, theme-color/manifest metadata are missing, and the French URL gets the **Arabic-only** CTA “بطاقة VIP” pointing to `/ar/claim`. Screenshot: [`notfound-fr-390.png`](../screenshots/prod-qa/notfound-fr-390.png). `/de/claim`, `/xx`, `/AR/claim` hit the same document (invalid locale → `notFound()` in the root layout). Axe on both `/ar/nope` and `/fr/nope`: **2 serious violations** — `document-title`, `html-has-lang`.
- **Contrast:** explicit `notFound()` inside a locale page (`/ar/setup`, `/fr/setup`) renders the **styled** locale 404, but `/fr/setup` still shows Arabic copy, mixed French (“Page introuvable. ارجع للرئيسية أو شوف التشكيلة.”), and stale copy referencing the removed catalogue (“شوف التشكيلة”), with `/ar` + `/fr` buttons. [`setup-404-fr-390.png`](../screenshots/prod-qa/setup-404-fr-390.png)
- **Why:** the app has no root `app/layout.tsx`; `app/[locale]/layout.tsx` supplies `<html lang dir>`, CSS and metadata, so the root not-found document bypasses all of it.
- **Fix:** add a root layout (or a dedicated global not-found document) that sets `lang`, `dir`, `title`, theme color and global CSS; localise both 404s and remove catalogue/care copy; after any 404 change, assert HTTP status + `html[lang]` + `<title>` for `/ar/nope`, `/fr/nope`, `/de/claim`, `/fr/setup`, unknown card token.
- **Status: FAIL** (status code correct, page accessibility/branding wrong).

### P2-4. Login form accepts a 4-digit PIN (pattern `[0-9]{4,6}`)

- **Evidence (live DOM):** `/ar/admin/login` and `/fr/admin/login` render `#owner-pin` as `type=password`, `inputMode=numeric`, `maxLength=6`, **`pattern="[0-9]{4,6}"`** (`components/admin/app-login-form.tsx:42`; server accepts `/^\d{4,6}$/` in `lib/auth/pin.ts`). AGENTS.md requires “6-digit new PIN”; the backend audit already records this as **P0-3** (`docs/audit/BACKEND.md`) because 4 digits + per-IP-only limits make the only credential brute-forceable.
- **Impact:** a newly set/recovered 4-digit PIN remains valid; this is a live, visible auth-policy mismatch even though no login/rate-limit was attempted in this audit.
- **Fix:** require 6 digits in form + Zod + stored hash path; add a shop-global limiter/audit row (see BACKEND P0-3). Not re-tested here because rate-limit tests would mutate production.
- **Status: PASS for page render, FAIL for the documented PIN policy.** Screenshot: [`login-ar-390.png`](../screenshots/prod-qa/login-ar-390.png).

### P3 — low / polish (evidence → fix)

| # | Finding | Evidence | Fix |
| --- | --- | --- | --- |
| P3-1 | `?error=` is reflected verbatim as the `role="alert"` text (HTML-escaped, no XSS) | `/ar/claim?error=PAY_NOW%20%3Cb%3Ebold%3C%2Fb%3E` renders `PAY_NOW <b>bold</b>` as escaped text; unknown codes also render raw; `claim_failed` maps to the localised message. Screenshot: [`claim-error-query-ar-390.png`](../screenshots/prod-qa/claim-error-query-ar-390.png) | Whitelist known error codes; render a generic message for anything else |
| P3-2 | Locale 404 copy is Arabic-only on `/fr`, mixed-language, and references removed catalogue (“شوف التشكيلة”) | `/fr/setup` 404, unknown card token 404 | Localise by `[locale]`; rewrite copy to the focused product; drop `/ar`/`/fr` hardcoded buttons |
| P3-3 | Arabic pages use French-only page titles: claim/card `Carte VIP | MyLife VIP`, login `Espace équipe | MyLife VIP` | `<title>` on `/ar/claim`, `/ar/admin/login`, unknown card | Localise metadata / use brand term in both scripts |
| P3-4 | `/ar/CLAIM` returns 200 and serves the claim page (case-insensitive route); `/AR/claim` is 404 | `curl` matrix; screenshot [`claim-uppercase-path-ar-390.png`](../screenshots/prod-qa/claim-uppercase-path-ar-390.png) | Enforce canonical lowercase (proxy/redirect) or accept as Next/Vercel behaviour — noindex already mitigates |
| P3-5 | `/api/health` is DB-backed but sends `Cache-Control: public, max-age=0, must-revalidate` | header probe | `no-store` for health |
| P3-6 | Static icons are served `max-age=0, must-revalidate` while brand images are immutable | `/icons/*` vs `/brand/*` headers | Long-cache + versioned icon URLs |
| P3-7 | Manifest `theme_color` `#17324d` differs from document `theme-color` `#1428a1` | manifest vs claim/login `<meta>` | Align one brand color (installed toolbar vs browser toolbar) |
| P3-8 | Performance is at/around budget, with run-to-run variance: Lighthouse AR **94 / 96 / 99**, FR **99**; LCP **1.2–1.3 s**, CLS **0**, TBT **110 / 240 / 280 / 120 ms**; first-load JS **146.8 KB** transfer, fonts 97.4 KB, total ~300 KB, 0 third-party | Lighthouse 13.8.0 mobile runs (lab, Casablanca). One AR run below the ≥95 target; TBT exceeded the documented ≤200 ms in 2 of 4 runs; JS still above the documented ~110 KB floor (PERF audit records ≈146 KB) | Re-baseline JS ceiling or cut client JS; keep LCP/CLS/TBT gates; re-measure after the next deploy |
| P3-9 | Root `/` takes two redirects (`/` → `/ar` → `/ar/claim`); installed app avoids this only because `start_url` is direct | curl matrix | Redirect `/` straight to `/ar/claim` (and keep old paths working) |

---

## Passed checks — detail

### Redirects / status matrix (curl, 2026-12-11)

| Path | Status | Location / body |
| --- | --- | --- |
| `/` | 307 | `/ar` |
| `/ar` | 307 | `/ar/claim` |
| `/fr` | 307 | `/fr/claim` |
| `/ar/claim`, `/fr/claim` | 200 | claim page (`lang=ar/fr`) |
| `/ar/admin`, `/fr/admin` | 307 | `/ar|fr/admin/login` |
| `/ar|fr/admin/login` | 200 | login page |
| `/setup` | 307 → `/ar/setup` → 404 | setup lock holds |
| `/ar/setup`, `/fr/setup` | 404 | styled locale 404 (Arabic copy even on FR) |
| `/ar/admin/{scan,settings,new,poster}` | 307 | login (retained protected routes) |
| `/ar/catalog`, `/fr/catalog`, `/ar/p/ABC123` | 404 | removed |
| `/ar/admin/{customers,follow-ups,broadcast,catalog,posters}`, `/ar/admin/customers/abc` | 404 | removed |
| `/api/events`, `/api/images/1/thumb`, `/api/export/backup` | 404 | removed |
| `/api/export/contacts` (no cookie) | 401 | auth guard works; export itself untested |
| `/manifest.webmanifest`, `/api/health`, `/robots.txt`, `/sitemap.xml`, `/sw.js`, `/ar/privacy`, `/ar/offline`, `/ar/card` | 200 | — |
| `/ar/claim/`, `/ar/admin/`, `/ar/setup/` | 308 | canonical no-slash URL |
| `/de/claim`, `/xx`, `/AR/claim`, `/ar/nope`, `/nope` | 404 | root 404 — see P2-3 |
| `/ar/CLAIM` | 200 | duplicate URL — P3-4 |
| `/ar/card/AAAAAAAAAAAAAAAA` | **200** | soft 404 — P2-1 |

### Security headers (all key routes)

`Content-Security-Policy` (`default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; manifest-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'`), `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, `X-Content-Type-Options: nosniff`; no `X-Powered-By`, no `Set-Cookie` on public GETs, no CSP violations reported by the browser on claim/login (AR/FR).

`Cache-Control`: claim + login + card + setup = `private, no-cache, no-store, max-age=0, must-revalidate`; `/sw.js` = `no-cache, no-store, must-revalidate` + `Service-Worker-Allowed: /`; `/brand/*` = `public, max-age=31536000, immutable`; manifest/offline/health/404 = `public, max-age=0, must-revalidate`. `X-Robots-Tag: noindex, nofollow` on admin, card, setup; claim/card also `meta robots noindex`.

### Claim page matrix (Playwright, production)

| Viewport | Locale | Overflow | CLS | LCP element | LCP (lab) | Console errors |
| --- | --- | --- | --- | --- | --- | --- |
| 320×568 | ar | none | 0 | hero `storefront-strip.webp` | 372 ms | 0 |
| 320×568 | fr | none | 0 | hero image | 412 ms | 0 |
| 390×844 | ar | none | 0 | hero image | 524 ms | 0 |
| 390×844 | fr | none | 0 | hero image | 384 ms | 0 |
| 1440×900 | ar/fr | none | 0 | hero image | 392/348 ms | 0 |

- Labels: `claim-name` ↔ “الاسم/Nom”, `claim-phone` ↔ “رقم الهاتف/Téléphone”; consent label wraps its own checkbox. All three controls are `required`; submit is a 56 px-high button. Phone is `type=tel`, `inputMode=tel`, `dir=ltr`, `autoComplete=tel`, placeholder `05 55 12 34 56`, helper text is wired via `aria-describedby`.
- Empty submit is blocked by native validation (fields report “Please fill out this field.” — browser language, not app copy). No data was submitted, so success/error server paths were not exercised.
- axe (WCAG 2 A/AA subset): **0 violations** on claim AR and FR, 26 passes; login AR/FR: **0 violations**, 22 passes. No horizontal overflow at any tested width; document `lang`/`dir` correct (`ar/rtl`, `fr/ltr`).
- Requests: 551/551 same-origin (zero third-party); fonts are the four self-hosted IBM Plex Sans Arabic woff2 files; JS transfer ≈147 KB, CSS ≈10 KB.

### Login page

- AR and FR render, no overflow, axe 0 violations, submit 56 px. `next` hidden field = `/<locale>/admin`; remember checkbox defaults checked; PIN input `type=password` `inputMode=numeric` `autofocus` `maxLength=6`. **PIN pattern 4–6 digits — P2-4.**
- No login POST was attempted (unknown PIN + no mutation).

### PWA manifest / service worker

- Manifest 200 (`application/manifest+json`), `name "MyLife VIP — فكرني"`, `start_url "/ar/claim"`, `id "/ar"`, `scope "/"`, `display "standalone"` + `display_override ["standalone","minimal-ui"]`, `dir/rtl`, `lang/ar`, theme/background, categories.
- Icons all 200 and actual dimensions verified: `icon-192` 192×192, `icon-512` 512×512, `maskable-512` 512×512; apple-touch 180×180; badge 72×72.
- Shortcuts: `/ar/admin` and `/ar/admin/scan`, each with icon; both resolve 307 → login (auth-protected, expected). Screenshot: [`login-fr-390.png`](../screenshots/prod-qa/login-fr-390.png).
- SW registers at scope `/` with `updateViaCache: none`, becomes `activated`, controls the page after reload; static cache holds `/ar/offline`, `/fr/offline`, icons/brand; **admin routes are not cached** (verified no `/admin` entry) and offline `/ar/admin` fails at the network layer (SW deliberately bypasses admin — acceptable but means admin requires connectivity).
- CDP installability: only `in-incognito` (automation context); `manifestErrors: []`. Real install prompt not testable headless.

### Offline

| Scenario | Result |
| --- | --- |
| Cached `/ar/claim` offline reload | ✅ cached claim page renders (form visible, no offline banner; submitting offline untested) — [`offline-claim-cached-ar-390.png`](../screenshots/prod-qa/offline-claim-cached-ar-390.png) |
| Uncached `/fr/claim` offline (cold) | ✅ offline page in one run (“Vous êtes hors ligne”) — [`offline-fallback-fr-claim-cold-390.png`](../screenshots/prod-qa/offline-fallback-fr-claim-cold-390.png); ❌ error boundary in another run — [`offline-claim-fr-390.png`](../screenshots/prod-qa/offline-claim-fr-390.png) |
| `/ar` root offline (cold) | ❌ generic error boundary + `ChunkLoadError` — [`offline-fallback-root-cold-390.png`](../screenshots/prod-qa/offline-fallback-root-cold-390.png) |
| `/ar/offline` cold / `/fr/offline` cold | ✅ offline page in one context; ❌ error boundary + ChunkLoadError in another — P2-2 |
| Uncached card URL offline | ❌ Chrome `ERR_FAILED` (fallback looked up in wrong cache) — [`offline-card-fallback2-ar-390.png`](../screenshots/prod-qa/offline-card-fallback2-ar-390.png) |
| `/ar/admin` offline | Network error (SW bypass) — expected |

### Secrets

Fetched 7 public HTML documents (`/ar/claim`, `/fr/claim`, `/ar/admin/login`, `/fr/card`, `/ar/privacy`, `/ar/offline`, `/ar/card`) plus the 19 JS/CSS/font assets they reference, and scanned for:
- exact values of 34 non-public production env vars (`DATABASE_URL*`, `SESSION_SECRET`, `CRON_SECRET`, `SETUP_KEY`, AWS keys, `VAPID_PRIVATE_KEY`, Neon tokens, etc.) → **0 matches**;
- sensitive identifiers/patterns (`pin_hash`, `pinHash`, `sessionVersion`, `postgres://`, `neon.tech`, `AWS_SECRET_ACCESS_KEY`, …) → **0 hits**;
- public claim HTML contains none of the settings-field names or secret fields; `/api/health` returns only `{ok,service}`; `/api/export/contacts` → 401; no `Set-Cookie` on public GETs.

### Edge cases observed (even if P3)

- Invalid locale `/de/claim` → 404 (root 404 document).
- Trailing slash → 308 canonical.
- `/ar/claim?error=claim_failed` → 200 with localised `role="alert"`; unknown codes render raw text (P3-1); `?src=poster` accepted.
- `/fr/nope` 404 page is Arabic/mixed with an Arabic-only CTA to `/ar/claim`; `/fr/setup` 404 Arabic-only, stale catalogue copy.
- Removed routes all 404; retained protected routes all 307 to login (not confused as removed).
- Setup lock: no setup page is reachable (404), setup key not tested.

### Performance (Lighthouse 13.8.0 mobile, production, lab)

| Run | Perf | LCP | TBT | CLS | FCP |
| --- | ---: | ---: | ---: | ---: | ---: |
| AR #1 | 94 | 1.2 s | 280 ms | 0 | 0.8 s |
| AR #2 | 96 | 1.2 s | 240 ms | 0 | 0.8 s |
| AR #3 | 99 | 1.3 s | 110 ms | 0 | 0.9 s |
| FR #1 | 99 | 1.3 s | 120 ms | 0 | 0.8 s |

Accessibility 100, Best-practices 100; SEO 66 because the claim page is deliberately `noindex` (not a defect). Total transfer ~300 KiB: JS ≈146.8 KB, fonts ≈97.4 KB, CSS ≈10.1 KB, image 27.8 KB, document 8.4 KB; zero third-party requests. LCP/CLS pass the documented budgets; Lighthouse ≥95 passes in 3/4 runs and TBT breaches the ≤200 ms target intermittently — see P3-8.

---

## Screenshots (evidence index)

All under [`docs/screenshots/prod-qa/`](../screenshots/prod-qa/):

- Claim AR 320/390/1440: [`claim-ar-320.png`](../screenshots/prod-qa/claim-ar-320.png), [`claim-ar-390.png`](../screenshots/prod-qa/claim-ar-390.png), [`claim-ar-1440.png`](../screenshots/prod-qa/claim-ar-1440.png)
- Claim FR 320/390/1440: [`claim-fr-320.png`](../screenshots/prod-qa/claim-fr-320.png), [`claim-fr-390.png`](../screenshots/prod-qa/claim-fr-390.png), [`claim-fr-1440.png`](../screenshots/prod-qa/claim-fr-1440.png)
- Login AR/FR: [`login-ar-390.png`](../screenshots/prod-qa/login-ar-390.png), [`login-fr-390.png`](../screenshots/prod-qa/login-fr-390.png)
- 404/soft-404: [`notfound-ar-390.png`](../screenshots/prod-qa/notfound-ar-390.png), [`notfound-fr-390.png`](../screenshots/prod-qa/notfound-fr-390.png), [`invalid-locale-390.png`](../screenshots/prod-qa/invalid-locale-390.png), [`card-unknown-ar-390.png`](../screenshots/prod-qa/card-unknown-ar-390.png), [`card-unknown-fr-390.png`](../screenshots/prod-qa/card-unknown-fr-390.png), [`setup-404-ar-390.png`](../screenshots/prod-qa/setup-404-ar-390.png), [`setup-404-fr-390.png`](../screenshots/prod-qa/setup-404-fr-390.png)
- Query error reflection: [`claim-error-query-ar-390.png`](../screenshots/prod-qa/claim-error-query-ar-390.png)
- Case-variant URL: [`claim-uppercase-path-ar-390.png`](../screenshots/prod-qa/claim-uppercase-path-ar-390.png)
- Offline: [`offline-claim-cached-ar-390.png`](../screenshots/prod-qa/offline-claim-cached-ar-390.png), [`offline-claim-fr-390.png`](../screenshots/prod-qa/offline-claim-fr-390.png), [`offline-fallback-fr-claim-cold-390.png`](../screenshots/prod-qa/offline-fallback-fr-claim-cold-390.png), [`offline-fallback-root-cold-390.png`](../screenshots/prod-qa/offline-fallback-root-cold-390.png), [`offline-page-cold-ar-390.png`](../screenshots/prod-qa/offline-page-cold-ar-390.png), [`offline-card-uncached-ar-390.png`](../screenshots/prod-qa/offline-card-uncached-ar-390.png), [`offline-card-fallback2-ar-390.png`](../screenshots/prod-qa/offline-card-fallback2-ar-390.png)

## Limitations / not tested

1. **Admin/Today/scan/outcomes/settings/login POST**: owner PIN unknown; **no login attempted**. The previously reported admin 500 (missing `outcomes` migration) **cannot be confirmed as fixed from outside**. `/ar/admin` 307→login and `/api/health` 200 only prove the app routes and the DB accept queries; direct DB inspection was deliberately not performed.
2. **No mutations:** claim submit, recover, login rate limits, shared-phone behavior, consent persistence, outcome transitions, CSV export with admin cookie, delete, PIN change — all untested (no production customers created, no writes).
3. **No valid card token:** saved-card offline rendering, expired-but-valid card state, card actions, QR, push subscribe/unsubscribe, and the install guide (rendered only on the card page) are **not verified**.
4. **No real device:** iOS Safari standalone/safe areas, Android install prompt, camera scanner, WhatsApp deep link, Web Push delivery, 200% text zoom and real INP are not measured.
5. **Lighthouse/axe are lab measurements** from one client location/time (Casablanca → `cdg1`), not field data. Installability was only checkable in an incognito automation context (`in-incognito` is the only CDP error).
6. **Repo concurrency:** the shared working tree was being modified by other agents during the audit; `HEAD` moved to `5e8aee8` at 07:58 UTC. Findings describe the **live deployment**; source line references are advisory and from committed app code, not the dirty repair tree.

---

## Suggested next QA gates (before calling production ready)

1. Fix **P2-1** (real 404 for unknown/expired tokens) and assert status codes in CI.
2. Fix **P2-2** (same-cache fallback + self-contained/precached offline page) and add an offline E2E matrix: cached claim, uncached claim, card cached, card uncached, `/ar` root, both locales.
3. Fix **P2-3** (root not-found layout + localised copy) and assert `html[lang]`, `<title>`, status for 404/soft-404/localized invalid locale.
4. Enforce the **6-digit PIN** (P2-4) and re-run the BACKEND P0-3 auth limits test in a **staging** DB.
5. With the owner PIN available in staging: verify Today renders (outcomes migration), claim→card→outcome loop, shared-phone behavior, CSV export, delete, offline card from a real token, install guide.

# QA baseline — one loop, two features

> **Status:** executable QA plan, reconciled with the cut landing in the working tree. No app code and no tests were changed by this task.
> **Baseline commit:** `focus/vip-loop` @ `b51f8f8` (pre-cut). **Target snapshot:** the uncommitted cut read on 2026-12-11 (see §1.2). **Date:** 2026-12-11 (Africa/Algiers).
> **Owner:** QA (task-7) · **Write scope:** this file only.
> **Relationship to other QA records:** `docs/QA.md` is the record of what was run. This file is the plan and the frozen acceptance contract. After execution, update `docs/QA.md`; do not rewrite history in this file.

---

## 0. Purpose and how to use this document

The product is one loop with two features:

1. **Walk-in VIP Pass** — poster QR → claim (name, phone, consent) → 48-hour gift card.
2. **Owner Today + Follow-Up/Redemption** — Today list, one-tap WhatsApp, scan/phone lookup, outcomes (gift used / returned / bought / lost), expiry reminder, owner login with remembered session + lock, 2-step setup, one poster.

This document defines what QA will prove:

- exactly what to capture (screenshot matrix),
- exactly what data to run against (test-DB fixtures),
- exactly what to click and what must happen (core-loop E2E),
- what must not be possible (security checklist),
- what must be checked on real devices (PWA checklist),
- the visual/a11y/performance lines that block release,
- the CI and test-DB requirements that make the above repeatable.

**Rules of engagement**

- This is a plan, not evidence. Nothing is "passed" until a run produces an artifact and a linked result.
- Assert through the stable hooks in §1.4 and roles/labels; do not couple tests to CSS classes or raw copy. Copy assertions read the frozen dictionary.
- Every scenario names its fixture dataset, locale, viewport, clock and expected DB end-state.
- Do not run destructive fixtures against production or any shared DB. Do not use `pnpm db:seed` (demo-only, destructive, PIN `123456`). See §4.1 and §9.
- The current cut is **not** assumed correct. §1.2 records what it actually does today; §1.3 records where that differs from the product contract and §11 records what must be fixed or decided before QA can sign off.

---

## 1. Baseline and target snapshot

### 1.1 Verified baseline (pre-cut commit `b51f8f8`)

| Check | Command | Result |
| --- | --- | --- |
| Unit tests | `pnpm test` | **22/22 pass**, 1 file (`tests/domain.test.ts`), 598 ms |
| Typecheck | `pnpm typecheck` | **pass** (no output) |
| Lint | `pnpm lint` | **0 errors, 8 warnings** |
| E2E harness | `playwright.config.ts` | **missing**; `pnpm test:e2e` has a script but no config; **0** `*.spec.ts` files outside `node_modules` |
| Screenshots | `scripts/screenshots.mjs` | manual doc script; no matrix, no assertions, no axe/perf |
| Ad-hoc QA | `scripts/focus-qa.mjs`, `scripts/focus-qa2.mjs` | scratch scripts hit `localhost:3000` and use demo PIN `123456`; **not** a harness and not a safe CI artifact |
| CI | `.github/workflows/ci.yml` | install → typecheck → lint → test → build; **no DB, e2e, screenshots, axe or Lighthouse** |
| Test DB | `.env.test` | git-ignored, points at a shared Neon database, not wired to CI |
| Performance/QA docs | `docs/PERFORMANCE.md`, `docs/QA.md` | historical full-app claims; must be re-measured after the cut and never inherited |

### 1.2 Target snapshot observed in the working tree (2026-12-11)

The cut was being written concurrently while this plan was produced. The rows below are the actual contracts read from the uncommitted files; QA must freeze the build commit before execution and re-read if the implementation moves.

| Surface | Snapshot contract (actual) | Files read | QA consequence |
| --- | --- | --- | --- |
| Routing | `/` redirects to `/{locale}/claim`; kept routes: claim, recover (`/{locale}/card`), card, admin Today (`/{locale}/admin`), scan, settings, poster (`/{locale}/admin/poster`), login, setup, offline, privacy. Catalog/product/broadcast/customers/follow-up pages and export/image APIs are deleted. | `app/[locale]/(store)/page.tsx`, `app/[locale]/admin/(protected)/page.tsx`, `poster/page.tsx`, `next.config.ts` | CORE-24 crawl must prove no dead links; screenshot URLs fixed in §1.5 |
| Claim | Form = name + phone + consent; no birthday/referral. Server action Zod validates, rate-limits 60/h/IP, normalizes phone, creates customer + one visitor voucher with `settings.voucherHours` (default 48), event `type=claim`, `meta.source="qr"` hard-coded. Existing phone returns the same card without creating a voucher; a soft-deleted row is resurrected with `deletedAt=null` and the same token. | `components/app/app-claim-form.tsx`, `lib/actions/claim.ts`, `app/[locale]/(store)/claim/page.tsx` | CORE-01/02/03/25; poster `?src=poster` is currently ignored (risk R4) |
| Card | Latest voucher only; active (PassTape/countdown), used, expired or no-gift state; QR to the card URL; push opt-in and install guide; no points/referral. QR is `cardUrl` (absolute). | `app/[locale]/(store)/card/[token]/page.tsx`, `components/app/app-card-actions.tsx` | CORE-04; screenshot G1-02/G2-05/06/07/08/10 |
| Today | `/admin`: five stat cards (`capturedToday`, `openVisitors`, `expiringSoon`, `giftUsedToday`, `returnedToday`), a return-rate card (`returned30/captured30`), links to poster/settings, and up to **100** open-visitor rows. Rows = customers with a voucher and **no** outcome in (`returned`,`bought`,`lost`); latest voucher joined; ordered active/unexpired first by `expires_at` asc, then the rest by expiry asc; ties by `created_at` desc. Each row has WhatsApp/contacted, gift-used, returned, bought, lost actions. | `app/[locale]/admin/(protected)/page.tsx`, `lib/db/queries/today.ts`, `components/admin/today-actions.tsx` | CORE-05/06/07/08/16; A4 and fixture stats/order in §4 |
| One-tap WhatsApp | Opens `wa.me` with a prefilled message built from name/gift/expiry; also inserts an outcome `contacted` (no outreach/notification row, no message persistence). `window.open` fallback navigates the same tab. | `components/admin/today-actions.tsx` | CORE-07; consent guard tested; duplicate-tap/idempotency risk R2 |
| Scan/panel | Camera or phone lookup; panel shows customer, latest voucher, outcome history, WhatsApp/open-card; outcome buttons gift_used/returned/bought/lost. | `app/[locale]/admin/(protected)/scan/page.tsx`, `components/admin/counter-customer.tsx` | CORE-09/10/11/12..15 |
| Outcomes | New `outcomes` table: `kind in ('contacted','returned','bought','lost','gift_used')`, free text note, timestamps; append-only, **no unique terminal constraint and no idempotency**. `gift_used` and `bought` mark the first voucher with `used_at is null` as used; `bought` also sets stage buyer. `returned`/`lost` do not modify the voucher. Multiple outcomes per customer are allowed. | `lib/db/schema.ts:334-355`, `drizzle/0001_green_callisto.sql`, `lib/actions/outcomes.ts` | CORE-12..15, SEC-13; risks R3/R5/R6 |
| Expiry reminder | Cron only creates the 24h expiry notification now (nudge/birthday/care/campaign jobs removed); one notification per voucher via `subject_key='expiry:<voucherId>'`; quiet hours 21–09; dispatch falls back to `queued_whatsapp`/`skipped` statuses, but **no Follow-Up queue UI consumes those statuses**. | `lib/automation/cron.ts`, `lib/notifications/deliver.ts`, `app/api/cron/run/route.ts` | CORE-16; "Follow-Up" is Today's row list, not a notification queue |
| Owner login | PIN form with a **remember checkbox default checked**; session cookie max age **30 days when remembered / 12 hours when unchecked**; lock = logout; rate limit 5/15 min/IP; login supports a `next` param and falls back to the referer pathname. | `lib/auth/session.ts:14-15`, `components/admin/app-login-form.tsx`, `lib/actions/auth.ts`, `app/[locale]/admin/login/page.tsx` | CORE-17/18; A7 changed from 7 days to 30 d/12 h |
| `next` | `safeAdminNext(raw, locale)` accepts only strings starting with `/{locale}/admin`, rejects `//`, `://` and `\`, otherwise falls back to `/{locale}/admin`. | `lib/auth/next.ts` | CORE-18 |
| Setup | Two **client-side** steps in one `<form>`: step 1 shop identity + PIN/confirm; step 2 offer/gift/hours + finish. Hidden fields: locale + setupKey. Server action validates key with `timingSafeEqual`, singleton insert, hashes PIN, creates a 30 d session, redirects to `/admin?welcome=1`; `/setup` 404 after settings exist. | `components/admin/app-setup-form.tsx`, `lib/actions/setup.ts`, `app/[locale]/setup/page.tsx` | CORE-19/20; **risk R1**: step-1 inputs are unmounted on step 2, so final submit may omit shop/PIN |
| Poster | One A4 sheet at `/{locale}/admin/poster`; QR is `claimUrl(locale,"poster")` → `/{locale}/claim?src=poster`; content: shop, offer title/subtitle, QR, CTA/body, address/phone; print CSS A4, admin chrome hidden. No A5/product tags. | `app/[locale]/admin/(protected)/poster/page.tsx`, `lib/domain/urls.ts` | CORE-21; claim currently ignores `src` (R4) |
| Offline/PWA | `public/sw.js` unchanged: network-first cached card for 16-char card paths, offline fallback, excludes `/api`, `/admin`, `/setup`; production-only registration; manifest standalone; offline page kept. | `public/sw.js`, `app/manifest.ts`, `app/[locale]/offline/page.tsx` | CORE-22/23 |
| Settings | Shop identity, offer/gift/hours, PIN change; no export/delete UI. | `app/[locale]/admin/(protected)/settings/page.tsx`, `lib/actions/settings.ts`, `lib/actions/auth.ts:63` | CORE-24/25; AGENTS data-rights gap (R7) |
| Push | Card opt-in via `/api/push/subscribe|unsubscribe` bound to the card token; VAPID optional; no real delivery in tests. | `components/store/push-opt-in.tsx`, `app/api/push/*` | CORE-16, SEC-16/17 |

### 1.3 Product contract assumptions and observed risks

These must be frozen (or explicitly accepted) before the harness is written. A1-A8 reflect the target snapshot above; R1-R8 are **risks observed in the snapshot**, not fixes.

| ID | Item | Working contract for QA | Impact |
| --- | --- | --- | --- |
| A1 | Outcome vocabulary | `contacted`, `gift_used`, `returned`, `bought`, `lost`. Exactly **one terminal outcome** (`returned`/`bought`/`lost`) should close the follow-up; `contacted` and `gift_used` are progress, not terminal. `contacted` = outreach happened; `gift_used` = gift handed over; `bought` = purchase (implies gift used + buyer); `returned` = the visitor came back to the shop (walk-in return), **not** the physical gift being returned, so it must not silently void the gift; `lost` = no-show/closed. Gift handover is recorded by `gift_used`/`bought`, not inferred from `returned`. | Fixtures, Today inclusion, CORE-12..15, §4.6; semantics need product sign-off |
| A2 | Consent | Claim succeeds with consent off; consent gates outreach. QA expects no WhatsApp/push action for a consent-off customer; current Today actions do not check consent (R2). | CORE-03/07, SEC-15 |
| A3 | Routes | As §1.5. There is **no separate Follow-Up page**; Today is the list and one-tap WhatsApp is the follow-up action. | Screenshot matrix, crawl |
| A4 | Today semantics | List = open visitors: non-deleted customer, has ≥1 voucher, no terminal outcome (`returned`/`bought`/`lost`); latest voucher joined; limit 100; order active/unexpired first by `expires_at` asc, then remaining by expiry asc; tie `created_at` desc. Stats per §4.4. | CORE-05/06 |
| A5 | Cut list | Kept: claim, recover, card, Today (incl. follow-up/outcomes), scan/panel, settings, poster, login/lock, 2-step setup, offline, privacy. Removed: catalog/product pages, broadcast, catalog CRUD, customers directory, separate follow-up page, exports/images API, points/referral/care/birthday UI. Data rights must still be satisfied or explicitly excepted (R7). | CORE-24, bundle budget |
| A6 | Setup model | Two visible steps, one submit at the end; **no settings row until finish**; step-1 values and PIN must survive into the final submit; back/forward must not silently reset them. | CORE-19, R1 |
| A7 | Remembered session | Remember checkbox default checked → 30-day cookie; unchecked → 12-hour cookie; lock clears the cookie; PIN change invalidates sessions via `pin_version`/`session_version`. | CORE-17, SEC-08/09/30 |
| A8 | `next` redirect | Only same-locale admin paths (`/{locale}/admin...`) are accepted; external/absolute/backslash/`//` fall back to Today; referer pathname is a fallback. | CORE-18, SEC-11 |
| A9 | Expiry reminder | Push-only automated channel; no nudge/care/birthday/campaign jobs; Today's open list is the manual fallback; quiet hours still apply; one notification per voucher. | CORE-16 |
| A10 | Poster | One A4 shop poster, AR/FR by locale, QR to `/{locale}/claim?src=poster`; claim should record the poster source (currently hard-coded `qr`, R4). | CORE-21 |
| A11 | Card content | Gift + 48h countdown + QR only; no points/referral in the cut. | G1/G2 card rows |
| A12 | Gift duration | `voucher_hours` from settings, default 48, range 1–168. | CORE-01/04 |
| A13 | Deterministic clock | No `FAKARNI_NOW` seam exists. Needed for expiry/countdown/quiet-hour assertions and stable screenshots; otherwise use relative fixtures and mask dynamic values. | CORE-04/16, §3.6 |
| A14 | Test hooks | No `data-testid` contract exists yet. `claim-name`, `claim-phone`, `owner-pin` IDs exist; other screens need hooks for deterministic state assertions. | All E2E |
| A15 | Test DB engine | App uses Neon HTTP/WebSocket drivers; a plain CI Postgres is not automatically usable. A Neon branch per run is the recommended QA DB. | §9.3 |
| A16 | Data rights | AGENTS.md requires customer data to be exportable and deletable by the owner; the snapshot has no export/delete route. Either reinstate the minimum rights surface or record a written exception; QA cannot waive it silently. | CORE-25, SEC-19/20, gate G8 |
| R1 | Setup data loss | In `app-setup-form.tsx`, step 1 unmounts when step 2 renders; if the operator completes step 2 and submits, the shop/PIN inputs are not in the form and the server falls back to `SHOP_DEFAULTS`/empty values. Expected: step-1 values/PIN persist in the form model and are submitted. Test as P0. | CORE-19 |
| R2 | Consent bypass | Today/Counter WhatsApp actions appear for consent-off customers and insert `contacted`; no consent check in the action or UI. Expected: no outreach action (or an explicit verification step) for consent-off; SEC-15. | CORE-07, SEC-15 |
| R3 | Outcome terminality | `markOutcomeAction` is append-only: terminal outcomes can be repeated (no unique/idempotency guard); `gift_used`/`bought` mark the first voucher with `used_at is null` with no ordering/expiry/stage check, so they can consume an old/expired/wrong gift. `returned`/`lost` intentionally do not void the voucher under A1, but the UI must not imply the gift was returned. Expected: one terminal state per follow-up, deterministic active-voucher resolution, duplicate submit idempotent, no contradictory copy. | CORE-08/12..15, SEC-13 |
| R4 | Poster attribution | Poster builds `?src=poster`, but the claim action records `meta.source="qr"` and the claim page ignores `src`; poster campaigns cannot be attributed. Expected: preserve `p`/`src` through claim and store it. | CORE-01/21 |
| R5 | Internal vocab leak | Owner UI renders raw outcome kinds (`contacted`, `gift_used`, etc.) in the outcome history and Today "last outcome"; they are not localized. Expected: localized labels in AR/FR. | G2-12, a11y/copy gate |
| R6 | No confirmation/undo | Terminal outcome buttons in Today/panel act on one tap; no confirm/undo. Expected: destructive outcomes require confirmation or a short undo, or the product explicitly accepts one-tap. | CORE-08/12..15 |
| R7 | Data-rights gap | No owner export or delete in the cut. Required by AGENTS, or an explicit written exception/ADR. | CORE-25, SEC-19/20, G8 |
| R8 | Deleted-customer resurrection | `claimAction` finds an existing phone without filtering `deleted_at`, re-enables `deletedAt=null`, returns the same token and leaves existing vouchers intact. Expected: deletion is respected; re-claim creates a new card/token and never restores the old gift. | CORE-02/25, SEC-20 |

### 1.4 Required test-hook contract

Prefer roles/labels; add these hooks so state and identity are not copy-coupled. `data-state` values are canonical and were introduced in the snapshot only partly.

| Area | Required hooks |
| --- | --- |
| Global | `[data-shot-ready="true"]` on the page root after fonts/hydration settle; `[data-screen="<screen-id>"]`; `data-locale="ar|fr"`; `data-pwa-display="browser|standalone"` |
| Claim | `claim-form`, `claim-name`, `claim-phone`, `claim-consent`, `claim-submit`, `claim-error[data-error-for]` |
| Recover | `recover-form`, `recover-phone`, `recover-submit`, `recover-error` |
| Card | `card-screen`, `card-name`, `card-stage`, `card-gift`, `card-gift-state="active|used|expired|none"`, `card-countdown`, `card-qr`, `card-push`, `card-install` |
| Today | `today-screen`, `today-stats` (stat cards with `data-stat`), `today-return-rate`, `today-list`, `today-item` (`data-customer-token`, `data-state`), `today-empty`, `today-total`/`data-stat="open"`, `today-item-whatsapp`, `today-item-gift-used`, `today-item-returned`, `today-item-bought`, `today-item-lost`, `today-item-last-outcome` |
| Scan/panel | `scan-screen`, `scan-start`, `scan-video`, `scan-denied`, `scan-invalid`, `scan-manual`, `scan-phone`, `scan-submit`, `scan-error`, `scan-result`, `customer-panel`, `customer-name`, `customer-phone`, `customer-gift`, `customer-outcome` |
| Outcomes | `outcome-option="contacted|gift_used|returned|bought|lost"`, `outcome-history`, `outcome-success`, `outcome-error`; a confirmation/undo hook if R6 is resolved |
| Settings | `settings-screen`, `settings-offer`, `settings-gift`, `settings-save`, `settings-saved`, `settings-error`, `settings-pin`, `settings-lock` |
| Login | `login-screen`, `login-pin`, `login-remember`, `login-submit`, `login-error`, `login-next-hint`, `login-locked` |
| Setup | `setup-step1`, `setup-step2`, `setup-next`, `setup-back`, `setup-pin`, `setup-pin-confirm`, `setup-finish`, `setup-error`, `setup-key-error` |
| Poster | `poster-screen`, `poster-sheet`, `poster-qr`, `poster-print` |
| Offline | `offline-screen`, `offline-card`, `offline-retry` |
| Admin shell | `admin-shell`, `admin-today-link`, `admin-scan-link`, `admin-settings-link`, `admin-lock` |

Rules: icon-only buttons need accessible names; camera video needs `aria-label`; QR needs an accessible name; outcome confirmations/sheets trap focus and restore it; success/errors need `aria-live`; don't render raw enum strings (R5).

### 1.5 Route map used by the harness

| Logical ID | Expected route | Notes |
| --- | --- | --- |
| `claim` | `/{locale}/claim` | `?src=poster`/`p=poster` currently ignored; poster attribution is R4 |
| `recover` | `/{locale}/card` | phone-only recovery (ADR 0002) |
| `card` | `/{locale}/card/{token}` | 16-char uppercase token; noindex/no-store |
| `offline` | `/{locale}/offline` | SW-cached |
| `privacy` | `/{locale}/privacy` | linked from claim; verify content still matches the cut |
| `login` | `/{locale}/admin/login?next=…` | `next` safe-relative (A8) |
| `today` | `/{locale}/admin` | stats + open visitor rows; poster/settings links |
| `scan` | `/{locale}/admin/scan?token=…|phone=…` | camera or manual lookup |
| `poster` | `/{locale}/admin/poster` | one A4 poster, AR/FR by locale |
| `settings` | `/{locale}/admin/settings` | offer/gift/PIN; no exports |
| `setup` | `/{locale}/setup?key=…` | 2-step client wizard, 404 after lock |
| `health` | `/api/health` | read-only smoke |

---

## 2. Surface and state inventory

### 2.1 Logical screens

| Screen ID | Surface | Audience | Auth | Entry points | Required states |
| --- | --- | --- | --- | --- | --- |
| `S-CLAIM` | Claim | walk-in visitor | public | poster QR, direct link, home redirect | empty, filled, field errors, consent off, rate-limited, submitting, slow 4G, offline |
| `S-RECOVER` | Phone recovery | returning visitor | public | card link / claim link | empty, known phone, unknown phone, invalid phone, rate-limited |
| `S-CARD` | 48h gift card | visitor/buyer | token possession (+ optional cookie) | claim/recover redirect, owner "open card" | active, used, expired, no gift, buyer, long name, push states, offline cached, deleted/rotated token 404 |
| `S-TODAY` | Owner Today + follow-up/redemption | owner/staff | admin | login/remembered session, bottom nav | empty, populated, many/cap, stats, active/expired/used badges, consent-off rows, last outcome, slow 4G, error |
| `S-SCAN` | Scan + phone lookup | owner/staff | admin | Today/scan link, bottom nav | idle, starting/live, denied, unavailable, invalid QR, not found, customer found |
| `S-PANEL` | Customer/redemption panel | owner/staff | admin | scan/lookup, Today item open | active/used/expired/no gift, buyer, outcome history, outcome options |
| `S-SETTINGS` | Settings | owner | admin | Today/settings, bottom nav | default, saved, validation error, PIN change success/wrong/rate-limited |
| `S-LOGIN` | Owner login | owner/staff | public | admin deep link, lock, expiry | fresh, remember checked/unchecked, wrong PIN, rate-limited, remembered auto-entry, locked notice |
| `S-SETUP` | 2-step setup | operator/owner once | setup key | one-time URL | step 1, step 2, step-1 errors, PIN mismatch, back/forward, invalid key, already configured 404, finish error |
| `S-POSTER` | One A4 poster | owner | admin | Today/settings | AR preview, FR preview, print preview |
| `S-OFFLINE` | Offline page + cached card | visitor | public | uncached navigation offline | offline page, cached card, retry/reconnect |
| `S-ERROR` | 404 / error boundary | all | public | bad token/route, server error | 404, recoverable error, no PII |

### 2.2 Global state matrix

| State | Produced by | Screens exercised |
| --- | --- | --- |
| Empty | FD-EMPTY (settings only) | Today stats/empty, card no-gift, settings defaults |
| Populated | FD-CORE | Today 12 rows, scan panel, outcomes |
| Many/expensive | FD-MANY (120 open visitors + 30 buyers) | Today cap 100 + true total, slow 4G |
| Boundary | T0 fixtures §4.3 | card countdown/expiry, expiry reminder window, quiet hours, 48h |
| Error | invalid input / forced failure | claim, recover, login, setup, scan, outcome |
| Rate-limited | repeat requests | claim, recover, login, change PIN, push |
| Offline | context offline after SW install | card cache, offline page, admin/API must not use stale cache |
| Standalone | installed PWA / display-mode emulation | card, Today, claim, offline |
| RTL/LTR | AR/FR | all; phone/QR/countdown isolated LTR |
| Slow 4G | network+CPU throttle | claim, card, Today, scan |
| Keyboard open | reduced visual viewport | claim, Today search, login, setup PIN, outcome confirm |
| Zoom 200% | browser zoom / 320 reflow | claim, card, Today, settings, poster |
| Reduced motion | `prefers-reduced-motion` | card countdown, Today, claim submit, outcome sheet |

### 2.3 Cut-surface checks

1. No kept screen links to removed routes/APIs; home redirects to claim.
2. Removed routes return 404 (not a half-dead page): catalog, product, broadcast, catalog admin, customers, follow-ups, old posters multi-page, exports, image API.
3. No removed-feature API returns 200 with data.
4. Public JS no longer ships removed feature chunks; record before/after.
5. `robots`/sitemap mention only kept public routes; admin/card/setup/claim noindex.
6. AR/FR owner copy contains no removed-feature promises; poster copy is gift-only.
7. Admin nav has exactly Today/Scan/Settings; poster/settings links work; no orphan tabs.

---

## 3. Screenshot matrix

### 3.1 Modifier definitions

| Modifier | Definition |
| --- | --- |
| 320 | smallest CSS viewport; no horizontal scroll |
| 390 | canonical phone; primary review width |
| 768 | tablet portrait |
| 1440 | desktop/counter laptop |
| AR | `locale=ar-DZ`, `dir=rtl`, Arabic copy |
| FR | `locale=fr-FR`, `dir=ltr`, French copy |
| Browser | normal tab |
| Standalone | installed PWA / emulated `display-mode: standalone`, no chrome, safe areas |
| Slow 4G | 400 ms RTT, 400 kbps down/up, 4× CPU throttle (record exact values) |
| Keyboard | 390 × ~420 visual viewport with focused field; no covered CTA |
| Zoom | 200% browser zoom; no clipped content/horizontal scroll |
| Reduced motion | no non-essential transitions/animations; countdown text still updates |
| RTL/LTR | root dir matches; phone/QR/countdown LTR-isolated |

### 3.2 Grid G1 — canonical responsive grid (required)

Each row: **4 widths (320/390/768/1440) × 2 locales (AR/FR)**, normal browser, named fixture, fonts loaded, `data-shot-ready`. Total **16 × 8 = 128 screenshots**.

| ID | Screen | State | Fixture | Expected content |
| --- | --- | --- | --- | --- |
| G1-01 | Claim | default empty | FD-CORE unused phone | offer strip, 48h, form, unchecked consent, CTA, terms/privacy/recover links |
| G1-02 | Card | active gift | F01 | name, visitor badge, QR, active gift, countdown 47–48h |
| G1-03 | Today | empty | FD-EMPTY | five stats zero, return rate 0%, empty copy, poster/scan action |
| G1-04 | Today | populated | FD-CORE | stats 2/12/2/3/2, return rate 13% (2/16), 12 rows in §4.4 order, action buttons |
| G1-05 | Scan | idle | FD-CORE | camera off, start, manual phone lookup |
| G1-06 | Scan | camera denied | FD-CORE | denied copy, manual fallback usable |
| G1-07 | Scan | customer found | F01 | panel: name, phone, active gift, outcome history, outcome buttons |
| G1-08 | Outcome success | after `gift_used` on F01 via panel | F01 | gift used state, outcome recorded, card consistent |
| G1-09 | Settings | default | FD-CORE | shop/offer/gift/hours, PIN section, poster link |
| G1-10 | Login | unremembered (fresh) | fresh context | PIN field, **remember checked**, no admin content |
| G1-11 | Login | remembered | valid 30d cookie open `/admin` | auto-entry to Today; no login prompt |
| G1-12 | Setup | step 1 | FD-SETUP | shop identity + PIN/confirm, next control, key present |
| G1-13 | Setup | step 2 | FD-SETUP | offer/gift/hours, back/finish, no settings row yet |
| G1-14 | Poster | A4 preview | FD-CORE | one A4 sheet, offer, QR, CTA/body, address/phone |
| G1-15 | Offline | offline page | offline, uncached route | offline copy, back/retry, no PII |
| G1-16 | Offline | cached card | offline after F01 visit | card + QR from SW cache, clear offline cue |

### 3.3 Grid G2 — state variants (review set)

Captured at **390 AR + 390 FR**, plus **1440 AR** where layout-critical.

| ID | States | Fixture | Purpose |
| --- | --- | --- | --- |
| G2-01 | Claim filled, consent on | unused phone | field layout, input font ≥16px, no iOS zoom |
| G2-02 | Claim errors: name, landline phone, empty phone | invalid inputs | adjacent errors, focus, `aria-invalid` |
| G2-03 | Claim rate-limited | 61 claims/h | `rate_limited`, no rows |
| G2-04 | Claim consent off | valid phone, unchecked | card created, `whatsapp_opt_in=false`; no follow-up action (R2 expectation) |
| G2-05 | Recover: default, unknown, invalid, rate-limited | F01/unknown/landline | generic not-found, no enumeration |
| G2-06 | Card: no gift, used, expired, buyer | F11/F06/F09/F07 | correct copy, no stale active gift |
| G2-07 | Card: long AR / long FR / XSS name | F12/F13/F14 | wrap/escape, no overlap/execution |
| G2-08 | Card push: available, enabled, denied, unsupported/no VAPID, iOS install | permissions/fake VAPID | user-gesture-only prompt, correct state |
| G2-09 | Card install guide open/closed | iOS UA | readable guide, focus restore |
| G2-10 | Card 404: deleted token, rotated old token, malformed | F15 / QAOLD00000000001 / `abc` | 404, no PII |
| G2-11 | Today many/cap | FD-MANY | cap 100, true open count, stable order |
| G2-12 | Today rows: used badge, expired badge, last outcome, consent off | F06/F09/F02/F05/F18 | correct state copy; **raw enum must not leak** (R5) |
| G2-13 | Today slow 4G loading | FD-MANY + throttle | stable layout, LCP/CLS budget |
| G2-14 | Today error boundary / DB failure | forced read failure | recoverable, no blank/retry storm |
| G2-15 | Today actions: contacted / gift_used / returned / bought / lost | F01/F06... | correct DB effect, list/stats update, confirmation policy |
| G2-16 | Today duplicate terminal action / stale tab | double click | one terminal outcome expected (R3) |
| G2-17 | Scan: starting/live | fake camera | video, stop, no black rectangle |
| G2-18 | Scan: invalid QR, non-card QR, deleted customer | fake frames/tokens | invalid/not-found, camera stops, manual fallback |
| G2-19 | Scan: no camera API / permission error | patched API | graceful error, manual path |
| G2-20 | Panel: active/used/expired/no gift/buyer | F01/F06/F09/F11/F07 | correct gift + available options |
| G2-21 | Panel outcomes: contacted/gift_used/returned/bought/lost + history | F01/F09 | correct effect, localized labels |
| G2-22 | Panel duplicate/stale submit; wrong customerId | double submit/tampered form | one terminal outcome, generic error, no cross-customer write |
| G2-23 | Settings: saved, validation error, PIN changed, wrong PIN, rate-limited | FD-CORE | persistence, errors, session invalidation |
| G2-24 | Login: wrong PIN, rate-limited, remember off | fresh context | generic wrong_pin, 12h cookie when off, no admin data |
| G2-25 | Login next / lock / back | deep link + lock | return to requested page; lock hides admin from Back |
| G2-26 | Setup: absent/wrong/short key, step-1 errors, step-2, back, PIN mismatch, finish error, configured 404 | FD-SETUP | key gate, no partial row, R1 persistence |
| G2-27 | Poster FR + print preview | FD-CORE | LTR/RTL, one A4 page, QR |
| G2-28 | Global 404/error boundary | bad route | no admin/PII leak |

### 3.4 Grid G3 — PWA/standalone

| ID | Capture | How | Locales | Widths |
| --- | --- | --- | --- | --- |
| G3-01 | Installed launch | real device + display-mode CSS emulation | AR/FR | 390/768 |
| G3-02 | Standalone card | installed PWA, cached/online card | AR/FR | 390/768 |
| G3-03 | Standalone Today | installed PWA, remembered session | AR/FR | 390/768 |
| G3-04 | Standalone offline card | airplane mode after first visit | AR/FR | 390 |
| G3-05 | Install guide / iOS share instructions | iOS Safari non-standalone | AR/FR | 390 |
| G3-06 | Safe areas/status bar/notch | real device | AR/FR | device |

### 3.5 Grid G4 — keyboard, zoom, reduced motion, slow 4G

| ID | Modifier | Screens | How |
| --- | --- | --- | --- |
| G4-01 | Keyboard open | Claim phone, Today lookup, login PIN, setup PIN, outcome confirm | 390×420 viewport + real device; focused field and CTA visible; input ≥16px |
| G4-02 | 200% zoom | Claim, card, Today, settings, poster | browser zoom / 320 reflow; no horizontal scroll; print unaffected |
| G4-03 | Reduced motion | Card countdown, Today, claim submit, outcome sheet | `page.emulateMedia({reducedMotion:"reduce"})`; no essential motion lost |
| G4-04 | Slow 4G | Claim, card, Today populated, scan | custom throttle; loading + final; record LCP/CLS/TBT |
| G4-05 | Dark scheme | All G1 rows | app is light-only; no broken colors when phone is dark |

### 3.6 Capture protocol

1. **Build:** production build (`pnpm build && pnpm start`), QA DB, `NODE_ENV=production`, fixed clock seam if available (A13), test VAPID, push stub, outbound network blocked except app origin.
2. **State:** load the frozen fixture dataset; no hand edits during capture.
3. **Context:** fresh context per row/batch; `locale=ar-DZ|fr-FR`, `timezoneId=Africa/Algiers`, light scheme, DPR 2 for 320/390 and 1 for 768/1440, mobile/touch for phone sizes.
4. **Settle:** DOM ready → `document.fonts.ready` → `[data-shot-ready="true"]` → 150 ms; not a blind timeout.
5. **Freeze:** disable animations/transitions (capture-only injection), hide caret, mask only dynamic values that cannot be frozen (relative times/countdown/render stamps). Fixture QR is stable and must not be masked.
6. **Hold:** capture the confirmed state, not a transient toast.
7. **Assert during capture:** console/page errors fail; third-party requests fail; horizontal overflow fails; wrong root `dir` fails.
8. **Record:** PNG + manifest JSON (screen, state, route, fixture, locale, width, mode, modifiers, git SHA, fixture version, LCP/CLS, axe result, console errors, timestamp).
9. **Re-run:** any code/copy/schema change invalidates affected captures.

### 3.7 Screenshot acceptance criteria

- Correct screen/state/fixture; no spinner in a final shot.
- No horizontal scroll at 320–1440 (`scrollWidth ≤ innerWidth + 1`).
- No clipped/overlapping text; long names wrap/truncate with full value available to AT.
- AR fully RTL (nav, chevrons, sheet origin); FR fully LTR; phone/QR/countdown LTR-isolated.
- No untranslated strings beyond brands/phones; outcome labels localized (R5).
- 44 px targets minimum (48 px primary); focus visible in keyboard variants.
- WCAG AA contrast; axe color-contrast clean.
- No console/page errors; zero third-party requests.
- Poster: one A4 sheet, crisp QR, no admin chrome in print.
- Dynamic data masked/frozen; manifest says which.

### 3.8 Naming, storage, visual regression

- Name: `qa-<screen-id>-<state>-<locale>-<width>-<mode>[-<modifier>].png`, e.g. `qa-card-active-ar-390-browser.png`, `qa-today-populated-ar-390-standalone.png`.
- Run output: `test-results/qa/screenshots/<run-id>/` + `manifest.json` (git-ignored).
- Approved baselines: committed **32 mobile reference images** (16 screens × AR/FR at 390) only; desktop/tablet reviewed per release from the artifact. Store elsewhere if repo size is a concern, but the approval must name the run ID.
- Diff rule: fail on structural/state/text changes; mask countdown/timestamps; tolerate ≤0.1% anti-aliasing noise only after reviewer confirmation.
- Each approved run records reviewer, date, SHA, fixture version and artifact link in `docs/QA.md`.

---

## 4. Test DB fixture plan

### 4.1 Principles and safety guards

1. **Synthetic only.** No production names/phones/tokens/messages; valid-shape fictional numbers.
2. **One isolated DB per run** (Neon branch or equivalent); no shared mutable DB across jobs; truncate between datasets.
3. **Guarded loader.** Refuses unless DB name/host matches the QA allowlist and `QA_ALLOW_DB=1`; never imports `scripts/seed-demo.ts`.
4. **No `pnpm db:seed`.** It truncates and uses the demo PIN `123456`.
5. **Deterministic IDs.** Tokens `[A-Z0-9]{16}`, fixed UUIDs, T0-relative timestamps; query by token/phone, never row order.
6. **Serial stateful tests.** Settings, rate limits, cron lock, Today ordering: `workers: 1` unless each worker gets its own DB.
7. **Reset between scenarios.** FK-safe truncate: `notifications, outcomes, push_subscriptions, points_ledger, referrals, purchases, vouchers, events, audit_log, rate_limits, cron_runs, cron_lock, customers, product_images, product_variants, products, categories, settings`.
8. **No real side effects.** Push transport stub; WhatsApp intercepted; no external calls.
9. **Clock.** All fixtures relative to T0; loader receives `T0`/`FAKARNI_NOW`; never `new Date()` inside fixture data.
10. **Cleanup.** Drop DB/branch even on failure; never log connection strings.

### 4.2 Datasets

| Dataset | Contents | Used by |
| --- | --- | --- |
| `FD-EMPTY` | settings only, zero customers/vouchers | Today empty/stats zero, no-visitors, card 404 |
| `FD-CORE` | settings + 18 personas §4.4 + outcome history + one synthetic push sub (F17) | most E2E, G1/G2 |
| `FD-MANY` | settings + 120 open visitors + 30 buyers (terminal `bought`) | Today cap/order, slow 4G, stats |
| `FD-SETUP` | **no settings row**, empty everything | setup 2-step, key gate, unconfigured redirect |
| `FD-LOCKED` | configured settings + QA PIN | login/remembered/lock, setup 404 |
| `FD-PUSH` | subset of FD-CORE with a synthetic subscription for F03/F17 and a gone/410 endpoint | expiry reminder status/cleanup |
| `FD-TIME` | boundary vouchers: expiry at T0+2h, T0+23h59m, T0+24h01m, T0, T0−1m | countdown/reminder boundaries |
| `FD-XSS` | long names, bidi controls, `<script>`, apostrophes, emoji, 80-char names | escaping/layout |

Settings variants: `CFG-DEFAULT` (voucher 48, quiet 21–09, no VAPID public key), `CFG-LONG` (max-length names/offer), `CFG-QUIET` (21–09), `CFG-VAPID` (test public key for push UI).

### 4.3 Time anchors and boundaries

**T0 = 2026-12-11 09:30 Africa/Algiers** (08:30 UTC; Algeria is UTC+1 year-round).

| Anchor | Meaning | Expected |
| --- | --- | --- |
| T0 | claim/issue | voucher expires T0+48h (or configured) |
| T0+2h / T0+18h / T0+28h | fixtures inside ≤24h reminder window | expiry due only for ≤24h |
| T0+24h | reminder threshold | due at ≤24h and >0 |
| T0+24h01m remaining | outside window | not due |
| T0+48h | gift expiry | active before, expired at/after, never resets |
| 21:00 / 08:59 | quiet hours | cron returns quiet, no sends |
| 09:00 | quiet end | cron runs |
| 20:59 | outside quiet | cron runs normally |
| 23:59 / 00:01 Algiers | date boundary | Today/stat day bucket uses Africa/Algiers |

### 4.4 `FD-CORE` personas and exact expectations

`T0` is frozen; "created" is customer `created_at`. Phones are unique valid Algerian mobiles. Tokens follow `QA<ROLE><11 digits>` (16 chars).

| Key | Name | Phone | Created | Stage | Consent | Push | Voucher issued→expires / usedAt | Outcomes | Card state | In Today? |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F01 | أمينة بن علي | +213555123456 | T0−1h | visitor | on | none | T0−1h → T0+47h | none | active, 47h | yes (#8) |
| F02 | ياسمين بن عبد الرحمن الحسيني | +213661234567 | T0−20h | visitor | on | none | T0−20h → T0+28h | contacted T0−1h | active | yes (#3) |
| F03 | مراد | +213770001122 | T0−46h | visitor | on | none | T0−46h → T0+2h | contacted T0−2h | active, expiring | yes (#1) |
| F04 | سفيان | +213550001234 | T0−4h | visitor | on | none | T0−4h → T0+44h | none | active | yes (#7) |
| F05 | Léa | +213660009988 | T0−30h | visitor | **off** | none | T0−30h → T0+18h | none | active | yes (#2); **no outreach expected** |
| F06 | Karim | +213770009900 | T0−30h | visitor | on | none | T0−30h → T0+18h, used T0−2h | gift_used T0−2h | used | yes (#12) |
| F07 | نادية | +213550009911 | T0−40h | buyer | on | none | T0−40h → T0+8h, used T0−2h | bought T0−2h | buyer, used | **no** (terminal) |
| F08 | Yacine | +213660007788 | T0−52h | visitor | on | none | T0−52h → T0−4h | lost T0−3h | expired | **no** (terminal) |
| F09 | سمير | +213770006677 | T0−50h | visitor | on | none | T0−50h → T0−2h | none | expired | yes (#10) |
| F10 | Amine | +213550005566 | T0−30h | visitor | on | none | T0−30h → T0+18h, used T0−1h | returned T0−1h | used | **no** (terminal); card shows used (R3) |
| F11 | Zohra | +213555000111 | T0−60h | visitor | on | none | **no voucher** | none | no gift | no |
| F12 | فاطمة الزهراء بن عبد القادر الحسيني الطيب | +213661112233 | T0−22h | visitor | on | none | T0−22h → T0+28h | none | active, 80-char name | yes (#4) |
| F13 | Marie-Charlotte d’Arc O’Connor-Benali | +213771112244 | T0−100d | buyer | on | none | used at T0−100d | bought T0−100d | buyer, used | no (old/terminal) |
| F14 | `<script>alert(1)</script>` + bidi sample (loader-encoded) | +213555550000 | T0−10h | visitor | on | none | T0−10h → T0+38h | none | active, escaped | yes (#6) |
| F15 | عميل محذوف | +213666660000 | T0−1d | visitor | off | none | T0−24h → T0+24h, `deletedAt=T0−1h` | none | 404 | no (deleted) |
| F16 | عميل ببطاقة مجددة | +213555660000 | T0−25h | visitor | on | none | T0−25h → T0+30h; current token `QAROT00000000001`, old token `QAOLD00000000001` absent | none | active | yes (#5) |
| F17 | هدى | +213777770000 | T0−24h | visitor | on | **synthetic** | T0−24h → T0+28h | none | active | yes (#4 tie, after F02/F12) |
| F18 | نور | +213550000222 | T0−54h | visitor | **off** | none | T0−54h → T0−6h | none | expired | yes (#9); **no outreach expected** |

**Expected Today (actual query)** — 12 rows, limit 100:
`F03 → F05 → F02 → F12 → F17 → F16 → F14 → F04 → F01 → F18 → F09 → F06`
(tie at T0+28h broken by `created_at DESC`: F02 T0−20h, F12 T0−22h, F17 T0−24h; used/expired group by expiry asc: F18, F09, F06.)

**Expected Today stats at T0**:

| Stat | Value | Reason |
| --- | --- | --- |
| `capturedToday` | **2** | F01 (T0−1h) and F04 (T0−4h) created after Algiers day start |
| `openVisitors` | **12** | open, non-deleted customers with a voucher and no terminal outcome (F01-F06, F09, F12, F14, F16-F18) |
| `expiringSoon` | **2** | unused vouchers expiring ≤24h: F03 (T0+2h), F05 (T0+18h) |
| `giftUsedToday` | **3** | vouchers used today: F06, F07, F10 |
| `returnedToday` | **2** | terminal `bought`/`returned` outcomes today: F07, F10 |
| `captured30` / `returned30` | **16 / 2** | F13 is 100 d old and excluded; F15 deleted excluded |
| return rate | **13%** | `Math.round(2 / 16 × 100)` |

**Fixture invariants:** F05/F18 consent off but appear in Today (query has no consent filter); the WhatsApp action for them must be blocked/hidden (R2). F15 must be soft-deleted with a voucher to test resurrection on claim (R8). F10 is a returned+used fixture: `returned` is terminal for the follow-up while the gift handover is recorded independently; the returned-only active case (CORE-13) verifies that `returned` does not silently void the gift (A1/R3). F02/F03 contacted outcomes exercise the raw-enum leak (R5).

### 4.5 `FD-MANY`

- 120 open visitors with active/expired gifts, no terminal outcomes; all created before today; 30 buyers with `bought` outcomes and used vouchers.
- Consents alternate; push on 20; 40 vouchers expiring ≤24h.
- Expected: `openVisitors=120`, rendered rows = 100 (cap), `capturedToday=0`, `returnedToday=0`, `returnRate = round(30/150×100) = 20%`, `expiringSoon=40`, `giftUsedToday=0`; ordering follows A4; first paint within slow-4G budget; customer #101+ remains findable by scan/phone.
- Tokens `QAMNY00000000001`…, phones `+213555100001`…; no collision.

### 4.6 Schema requirements for outcomes and fixtures

The cut introduces `outcomes`:

```
id, customer_id (FK cascade), kind IN ('contacted','returned','bought','lost','gift_used'), note, created_at
```

QA requires (fix or explicitly accept the risk):

- one **terminal** outcome per customer/follow-up (`returned`/`bought`/`lost`); repeats are idempotent or rejected;
- ownership/customer existence check at write time;
- `gift_used`/`bought` resolve the correct active voucher (not an expired/used/older one) and are idempotent;
- `returned`/`lost` close the follow-up without silently mutating the gift (A1); gift state changes only via `gift_used`/`bought`, and UI copy must not claim a physical gift return unless product defines it;
- an audit trail or enough fields to attribute the staff action and time;
- localized labels for kinds (R5);
- tests can read outcomes deterministically (fixed UUIDs in fixtures).

Also required for deterministic tests: `FAKARNI_NOW` clock seam (A13), push-transport stub, and fixture hooks (A14).

### 4.7 Fixture loader contract (to build with the harness)

- `pnpm qa:fixtures --dataset=core|empty|many|setup|push|time|xss --now=2026-12-11T08:30:00Z`.
- Direct `pg` connection; guard DB host/name; truncate; insert settings/customers/vouchers/outcomes/push rows; write manifest with dataset version, T0, key→token/phone/UUID map, row counts.
- Idempotent; fail closed before any write; no random IDs without recording.
- Tests import the manifest; never rely on row order or literal SQL IDs.

### 4.8 Prohibited fixtures

- Real customer data from exports/screenshots/phone.
- Production tokens/PINs/secrets; demo PIN `123456` in QA reports.
- Real VAPID private key/session/cron/setup secrets.
- Impossible rows outside a dedicated negative dataset (used+active for same gift, two terminal outcomes, terminal outcome missing its voucher effect).
- Screenshots with full real phone numbers; use +213 5xx synthetic numbers.

---

## 5. Core-loop E2E scenarios

### 5.0 Universal preconditions

- Production build on `http://127.0.0.1:3100`, `NODE_ENV=production`, named fixture dataset, `FAKARNI_NOW=T0` if available, test VAPID, push stub, network blocked except origin.
- Context: 390×844, `locale=ar-DZ` (FR repeats with `fr-FR`), timezone `Africa/Algiers`, DPR 2, mobile/touch, light, no reduced motion unless stated.
- `loginOwner()`: open `/{locale}/admin`, expect login, fill `owner-pin` with the per-run QA PIN (never `123456`), submit, wait for Today.
- DB helper against QA only; query by token/phone; exact counts unless stated.
- Copy helper resolves frozen copy; WhatsApp/camera helpers intercept/stub; each scenario writes JUnit + manifest assertions.

### 5.1 Customer loop

#### CORE-01 — New walk-in claims and receives the 48h gift (P0)

**Fixture:** FD-CORE minus the target phone (use `0555444555`). **Locale:** AR + FR smoke. **Clock:** T0.

**Steps**

1. Open `/{locale}/claim?src=poster`.
2. Assert the offer strip, 48h marker, name/phone fields, **unchecked** consent, no birthday/referral fields.
3. Fill name `أمينة بن علي`, phone `0555 44 45 55`, check consent.
4. Submit once; read card fields; reload.
5. (R4 check) inspect the claim event source after a poster visit.

**Expected**

- Settles on `/{locale}/card/[A-Z0-9]{16}` within 2 s locally; cookie `fakarni_customer`: HttpOnly, Secure (prod), SameSite=Lax, Path=/, Max-Age=15552000; no admin cookie.
- DB: exactly 1 customer, phone `+213555444555`, visitor, `consent_at` set, `whatsapp_opt_in=true`; exactly 1 voucher `kind=visitor`, `issued_at≈T0`, `expires_at≈T0+48h` (±2 s), unused, no outcome; exactly 1 claim event whose `meta` records the poster source (`poster`/`src`), not always `qr`.
- Card: name, active gift, countdown 47–48h, QR to `https://<app>/{locale}/card/<token>`, no phone in QR.
- Reload: same token/voucher; no reset; no duplicate.
- No console/page errors; zero non-origin requests; `src` is not trusted for redirects/HTML.

#### CORE-02 — Existing phone, recovery and deleted-row behaviour (P0)

**Fixture:** F01 (active), F15 (soft-deleted, has voucher), unknown phone, landline.

**Steps**

1. Fresh context → claim with F01 name/phone; submit.
2. Fresh context → recover `/{locale}/card` with F01 phone (formatted `05 55 12 34 56`).
3. Recover with `0555999999` and `0212345678`.
4. Claim with F15's phone in a fresh context; inspect redirect/card/DB.
5. Inspect DB counts/rows for all steps.

**Expected**

- 1: lands on F01's existing token card; counts unchanged; no new voucher; consent preserved; no second gift.
- 2: same F01 card; customer cookie set; no duplicate.
- 3: generic `card_not_found` for unknown; `invalid_phone` for landline; no rows created; no enumeration beyond generic.
- 4 (**R8**): deletion is respected. Expected: no resurrection of the old token/voucher; either a new card/token with no old gift, or an explicit refusal. Current snapshot returns the old card with its voucher — this is a P0 defect if reproduced.
- 5: after deleted-customer handling, Today/export/card all exclude or consistently represent the state; no orphan PII.

#### CORE-03 — Claim validation, consent and hostile input (P0)

**Fixture:** FD-CORE (unused phones).

**Steps**

1. Submit empty; submit 1-char name + landline.
2. Submit valid name/phone with consent unchecked.
3. Submit 80-char name with valid 05 phone.
4. Submit `<script>alert('qa')</script>` name with a distinct valid phone.
5. Double-click submit; reload card.
6. Repeat with a PHONE containing spaces/`+213`/`00213` prefixes.

**Expected**

- Empty: errors adjacent to name/phone, focus/`aria-invalid`, no rows.
- 1-char/landline: validation errors, no rows.
- Consent off (A2): card created, `whatsapp_opt_in=false`, `consent_at=null`; card/gift work; no outreach action for the customer (R2); if product makes consent mandatory instead, a blocking consent error and no rows.
- 80-char: accepted; layout wraps without overflow.
- Script string: stored as text, rendered escaped everywhere (card Today/panel); no dialog/execution.
- Double-click: exactly one customer/voucher.
- Phone variants: normalize to `+213555...`; no duplicates.

#### CORE-04 — Card states and 48h clock (P0)

**Fixture:** F01 active, F06 used, F09 expired, F11 no gift, F07 buyer. **Clock:** T0.

**Steps**

1. Open each card; read gift/countdown/stage.
2. Reload F09 twice; advance client clock 60 s on F01; re-read.
3. Restart at T0+49h (or clock seam) and open F01.

**Expected**

- F01 active/47–48h/QR; F06 used (no active gift); F09 expired (no negative countdown); F11 no-gift copy/no broken layout; F07 buyer/used.
- Countdown updates once per minute, never resets upward; reload preserves.
- At T0+49h: expired/no gift; voucher still one row with original expiry; no new voucher.
- No points/referral blocks (A11); QR decodes to card URL.

### 5.2 Owner Today and follow-up

#### CORE-05 — Today empty state (P1)

**Fixture:** FD-EMPTY; login.

**Steps**

1. `loginOwner()` → Today.
2. Read all stat cards, return rate, row count, empty copy.

**Expected**

- Stats all 0; return rate `0%` with `0/0`; empty message with poster/scan action; no chart/table from the old dashboard; no console errors; ≤2 s locally; FR mirrors copy.

#### CORE-06 — Today populated, ordered, capped and consent-aware (P0)

**Fixture:** FD-CORE, then FD-MANY.

**Steps**

1. Login → Today; record stat values and row tokens in DOM order.
2. Compare with §4.4 exact stats/order.
3. Assert F07/F08/F10/F13 absent (terminal), F11 absent (no voucher), F15 absent (deleted).
4. Assert F05/F18 consent-off rows and their action state (R2).
5. Load FD-MANY: total/rendered/cap/order/first-paint.
6. FR repeat.

**Expected**

- FD-CORE stats `2 / 12 / 2 / 3 / 2`, return rate `13% (2/16)`; rows exactly the 12 keys in the §4.4 order; one row per customer; latest voucher shown; used/expired badges correct.
- Terminal customers absent; no-voucher/deleted absent; no duplicate.
- Consent-off rows must not expose an active WhatsApp action (expected); if they do, fail SEC-15/R2 and record as P0.
- Raw outcome kinds must not appear as the visible label (R5).
- FD-MANY: `openVisitors=120`, rendered 100, true count not equal to rendered; order matches A4; LCP/CLS within budget on slow 4G; customer 101 findable via scan.
- FR: same set/order, LTR, translated.

#### CORE-07 — One-tap WhatsApp logs `contacted` exactly once per deliberate tap (P0)

**Fixture:** F02/F03 (consent on), F05/F18 (consent off). **Locale:** AR.

**Steps**

1. Login → Today; intercept `wa.me`; click WhatsApp on F03.
2. Inspect opened URL, popup/tab, DB outcomes/last-outcome, Today row.
3. Reload; assert `contacted` recorded and visible/localized.
4. Fresh scenario: double-click fast.
5. Fresh scenario: `window.open` returns null.
6. Click WhatsApp on F05 (consent off).

**Expected**

- URL `https://wa.me/213770001122?text=<encoded>`; decoded text includes name/gift/expiry and no extra PII/secrets; same-origin rule unaffected.
- DB: one `contacted` outcome for F03 at ≈now; no outreach/notification row required; no other customer changes.
- Row shows a localized contacted/last-contact state, remains in Today (contacted is non-terminal), and stats do not count it as returned.
- Double-click: at most one `contacted` per tap; duplicate taps must not corrupt or double-count terminal stats. Define and test idempotency.
- Popup blocked: same-tab fallback or clear instruction; the click is still recorded once; no exception.
- Consent off: **no WhatsApp action** (or a deliberate, verified alternative) and no `contacted` write; current snapshot exposes it — P0 privacy fail.

#### CORE-08 — Today outcome actions: terminal effects, stats and removal (P0)

**Fixture:** F01 (active/consent on), F09 (expired), F06 (used). **Locale:** AR.

**Steps**

1. Login → Today; on F01 click `gift_used`; read row/stats/card.
2. On F09 click `returned`; on F01 click `lost` (from a fresh dataset) in separate scenarios.
3. On F06/F01 click `bought`; read stats/stage/card.
4. Reload; inspect DB outcomes + vouchers + Today.
5. Repeat a terminal action (double click / second tab).

**Expected**

- `gift_used`: one outcome; voucher marked used; card shows used; row remains with used badge (non-terminal); `giftUsedToday` increments.
- `returned`: one terminal outcome; row disappears; `returnedToday` increments; the gift is **not** silently voided under A1 (unless `gift_used`/`bought` was also recorded); UI must not claim the gift was returned; no reminder later.
- `lost`: terminal; row disappears; expired/no active gift or current state unchanged (A1); not counted as returned; no reminder.
- `bought`: terminal; voucher used; stage buyer; card buyer; `returnedToday` increments; row disappears.
- Stats change exactly as defined; no double counting on reload.
- Repeated terminal action: one terminal outcome expected (or explicit idempotent message); no second card/stat mutation.
- Terminal actions require confirmation/undo per R6 decision; if one-tap is accepted, the copy must make that clear; if `returned` is meant to mean "gift returned", the product must define and display that separately (A1).

### 5.3 Scan and lookup

#### CORE-09 — QR scan resolves to the customer (P0)

**Fixture:** F01; fake camera frame(s): card URL and bare token.

**Steps**

1. Login → Scan; grant camera; start; wait for video.
2. Feed card-URL QR; repeat bare-token in a fresh scenario.
3. Inspect URL/panel/DB.

**Expected**

- Camera starts only after gesture; stop releases the stream.
- Within 5 s of a decodable frame, navigate to `?token=<F01 token>`; panel: name/phone/stage/active gift/outcomes.
- Bare 16-char token accepted; non-card QR/path rejected with invalid copy; camera stopped/freed; no arbitrary navigation.
- Panel data matches F01; no other customer data.

#### CORE-10 — Camera denied + manual lookup fallback (P0)

**Fixture:** F01, unknown, landline.

**Steps**

1. Deny camera (or patch `getUserMedia`); login → Scan → start.
2. Assert denied copy/manual form usable.
3. Lookup F01 with `0555123456`, `00213555123456`, `+213 555 12 34 56`.
4. Lookup unknown/landline/empty.

**Expected**

- One clear denied message; no repeated prompt loop; stream stopped; manual works.
- All F01 formats resolve to the same panel; no duplicate creation.
- Unknown: `scan.notFound`; landline/empty: invalid phone; no panel/leak; editable field.
- FR copy; keyboard usable; camera alternative discoverable.

#### CORE-11 — Scan/panel security and outcome ownership (P0)

**Fixture:** F15 deleted, F16 old/current token, random token, malformed tokens, F01/F02.

**Steps**

1. Unauthenticated `/admin/scan?token=F01` → login redirect.
2. Login; try random 16-char/deleted/old/15-char/17-char/encoded tokens.
3. Open F01 panel; submit outcomes with F01 customerId but a tampered voucher/hidden field; submit F02 customerId while looking at F01.
4. Rotate token if the feature remains; test old token and old cookie.
5. Directly POST outcome with missing/invalid UUIDs/kind.

**Expected**

- No admin content without auth; redirect to login (`next` optional).
- Invalid/deleted/old tokens: not found/404, no customer data, no stack traces.
- Outcome writes require `requireAdmin` and validate customerId/kind; tampering cannot write another customer or invalid kind; generic error; no partial row.
- Old token/session after rotation does not resolve to another customer; stale customer-session redirects must not leak.
- Duplicate terminal outcome from panel follows the single-terminal policy; contact repeat policy documented.

### 5.4 Outcomes from the panel

> A1/R3/R6 must be frozen before final expectations. All writes require admin + ownership.

#### CORE-12 — `gift_used` (P0)

**Steps:** login → scan F01 → panel → `gift_used` → reload → card/Today.
**Expected:** one outcome `gift_used`; correct active voucher marked used (not an expired one); card used; Today row remains with used badge; `giftUsedToday` reflects; no buyer transition; duplicate submit idempotent.

#### CORE-13 — `returned` (P0)

**Steps:** active F02/F01 → `returned`; repeat on used F06; reload card/Today.
**Expected:** one terminal returned; Today removes; `returnedToday` increments; under A1 the gift is not silently voided (if the visitor also took the gift, record `gift_used`/`bought`; F10 is a returned+used fixture); no reminder; duplicate idempotent. If product defines `returned` as "gift returned", fail the copy/state and require a separate action/confirmation.

#### CORE-14 — `lost` (P1)

**Steps:** expired F09 → `lost`; active F01 → attempt `lost`; reload.
**Expected:** allowed for expired/unreachable (product rule); terminal; Today removes; card stays expired (or unchanged if the gift was still active); no reminder; no silent gift mutation under A1; active-gift lost is rejected or requires confirmation; duplicate idempotent.

#### CORE-15 — `bought` (P0)

**Steps:** F01/F02 panel → `bought`; read stage/card/Today; resubmit.
**Expected:** one terminal bought; voucher used; stage buyer; card buyer/used; Today removes; `returnedToday` increments; no duplicate; if purchase/money is intentionally out of scope, no purchase row is invented.

### 5.5 Expiry reminder

#### CORE-16 — One push reminder per expiring gift, quiet hours, auth (P0)

**Fixture:** FD-TIME/FD-PUSH; F03/F05 expiring; F01 far; F09 expired. **Clock:** controlled.

**Steps**

1. Reset `cron_lock`/`rate_limits`; set 21:00; call cron with bearer.
2. Set 08:59; call. Set 09:00; call.
3. Call immediately again; set 20:59; call.
4. Inspect notifications/statuses; simulate push 410; call again.
5. Call without/wrong bearer; GET and POST.

**Expected**

- Quiet: `stats.quiet=1`, zero notifications; no Today changes.
- 09:00: exactly one `expiry` notification per voucher in (0,24h]: F03 and F05; none for F01 (far) or F09 (expired); subject key unique; title/body from settings/template.
- Repeat: zero new rows; one reminder per voucher; no duplicate.
- Statuses: push subscription → sent; no push + consent on → queued_whatsapp (even if no queue UI); no push + consent off → skipped; 410 removes subscription and falls back only with consent.
- Auth: 401 no/wrong bearer; 503 unconfigured; no secrets/PII in response; GET/POST same.
- No nudge/birthday/care/campaign jobs exist; no duplicate Today rows.

### 5.6 Owner auth and setup

#### CORE-17 — Remembered session, lock, wrong PIN, invalidation (P0)

**Fixture:** FD-LOCKED. **Locale:** AR+FR.

**Steps**

1. Fresh context → `/admin` → login form; assert remember **checked**.
2. Wrong PIN 5 times, then 6th; inspect DB rate limits.
3. Reset rate-limit row; login with remember checked.
4. Close/open new context with same cookies → `/admin`.
5. Lock; Back/Forward; reopen `/admin`.
6. Login again; change PIN; old PIN/cookie.
7. Decode cookie payload; tamper signature; test remember unchecked.

**Expected**

- Fresh: login only; remember checked; no admin data; no-store/noindex.
- First five wrong attempts `wrong_pin`; sixth `rate_limited`; no cookie; hashed rate key.
- Login: cookie HttpOnly/Secure/SameSite=Lax/Path=/; Max-Age **2592000** with remember, **43200** without; new token (no fixation); no PIN in HTML/JS.
- Remembered launch → Today; lock clears cookie → login; Back cannot expose Today; Forward same.
- PIN change invalidates all sessions (`pin_version`/`session_version`); old cookie rejected.
- Tampered/expired token rejected.
- Shared-counter note: 30-day default is a risk to document/test (SEC-30).

#### CORE-18 — `next` redirect safety (P0)

**Fixture:** FD-LOCKED.

**Steps**

1. Unauthenticated `/{locale}/admin/settings` → login with `next`; log in → settings.
2. For each value open `?next=…`, log in, record landing: `https://evil.example`, `//evil.example`, `/\\evil.example`, `%2F%2Fevil.example`, `javascript:alert(1)`, `https://<app>/ar/admin`, `/fr/admin/settings`, `/ar/admin/scan?x=1#f`, 2 KB path, CRLF/encoded newline, `/%2e%2e/%2e%2e/`.
3. Repeat in FR and after lock.

**Expected**

- Valid `/{locale}/admin...` paths (with safe query) land there after login.
- External/absolute/`//`/backslash/scheme/control variants fall back to `/{locale}/admin`; no external Location/header injection; browser never leaves origin.
- No `next` to public/setup/non-admin paths; PIN never sent to the next target.
- Referer pathname fallback works only for same-origin admin paths.

#### CORE-19 — 2-step setup, auto-login, singleton (P0)

**Fixture:** FD-SETUP, key from QA env.

**Steps**

1. `/setup` no key / wrong key / short key.
2. Correct key: step 1 defaults; submit invalid name/phone/PIN format. Fill shop identity + valid 6-digit PIN + confirm; click next.
3. Step 2: fill offer/gift/hours; check back/forward and refresh.
4. Finish; assert redirect, auto-login, DB row, Today, poster.
5. Two tabs finish simultaneously; replay/back submit; reopen `/setup?key=correct`.

**Expected**

- Key required before the wizard; wrong key gate; no settings row.
- Step 1 errors adjacent; PIN format/mismatch specific; no DB row before finish.
- **R1:** the final submit must include all step-1 values and the PIN; shop/PIN must not be defaults or empty. Back/forward preserves entered values; hidden key present.
- Finish: exactly one settings row, scrypt hash (not plaintext), `setup_complete_at≈T0`, offer/gift/hours correct; auto session (30 d) → Today; Today empty; poster available; PIN absent from HTML.
- Two tabs: one row; second `setup_locked`/generic; no partial rows; `/setup` 404 after success even with key; no reset route.

#### CORE-20 — Setup lock/no backdoor (P0)

**Steps**

1. GET `/setup` and `/setup?key=correct` after success.
2. Enumerate reset paths (`/setup/reset`, `/admin/reset`, `/api/setup`, `/api/reset`) and inspect routes/build for a reset action.
3. Inspect setup/PIN HTML/JS/source maps for the key/PIN/hash.
4. Replay setup action after success if addressable.
5. Production missing `SETUP_KEY` behavior.

**Expected**

- 404/gate before setup; 404 after even with correct key.
- No reset/forgot-PIN endpoint; 404/405; no backdoor (ADR 0004).
- Setup key/PIN/hash never in client output; referrer policy; no-store.
- Replay rejects `setup_locked`; no write/session.
- Production without key closes setup; dev convenience only.

### 5.7 Poster, offline, PWA

#### CORE-21 — One poster renders, prints and scans (P0)

**Fixture:** FD-CORE, CFG-DEFAULT/CFG-LONG.

**Steps**

1. Login → poster; assert one A4 sheet, AR content, QR.
2. Switch locale to FR; assert LTR content.
3. PDF (`format A4`) → exactly 1 page.
4. Decode the QR from screenshot/PDF; assert URL `…/{locale}/claim?src=poster`; follow it and inspect the claim event.
5. Assert print preview hides admin chrome; no product tags/A5.
6. Device: print at 100%, scan (DEV-10).

**Expected**

- Exactly one A4 page per locale; no clipping/overlap; long settings text wraps.
- QR decodes to the claim URL with the poster source; no phone/token; scanning opens claim with the source preserved (R4 — currently hard-coded `qr`).
- Print hides nav/buttons; copy matches the frozen offer/claims register: no discount, no fake urgency.
- One poster only.

#### CORE-22 — Offline card and offline page (P0)

**Fixture:** F01 card visited online.

**Steps**

1. Visit card; wait for SW activated/cache.
2. Offline; reload card; navigate claim/admin.
3. Reconnect; reload; test clear-device if present.

**Expected**

- Cached card renders with fixture name/gift/QR; no browser error page; expired cache not shown as active.
- Claim offline: offline page/clear message, no hang/phantom row.
- Admin/API not served from cache; no stale admin data.
- Reconnect refreshes (network-first); SW excludes `/api`,`/admin`,`/setup`; clear device removes card/cache.

#### CORE-23 — Installable PWA smoke (P1)

**Steps:** fetch manifest; verify SW registration production-only/scope; iOS UA install guide; Android/desktop install affordance; standalone CSS emulation; device refs DEV-01/07.

**Expected:** manifest fields/icons/start URL/standalone/RTL; same-origin assets; deterministic cache version; no third-party; guide AR/FR complete; safe areas on device.

### 5.8 Cut, data rights

#### CORE-24 — Killed features gone, no dead ends (P0)

**Steps:** crawl kept screens; request removed routes/APIs (catalog, product, broadcast, catalog admin, customers, follow-ups, exports, image API); inspect public JS for removed chunks/strings; nav; robots/sitemap; dictionaries/poster; SW precache.

**Expected:** no dead links on kept screens; removed routes 404/410 with no data; APIs absent; no removed feature code/copy; nav exactly Today/Scan/Settings (plus poster/settings links); sitemap only kept public routes; SW doesn't precache removed routes.

#### CORE-25 — Customer data rights (P1, required by AGENTS)

**Fixture:** FD-CORE.

**Steps**

1. Look for owner export/delete surface (settings/Today/panel).
2. If present: export contacts/backup; assert auth, `no-store`, no `pin_hash`/`pin_version`/`session_version`, CSV formula escaping; delete F01; assert card 404/Today absent/audit; re-claim F01.
3. If absent: record P0 gap (R7) and require an explicit decision/ADR before launch.

**Expected:** data is exportable and deletable per AGENTS; deletion removes card/voucher/outcome/purchase children and blocks old token; re-claim after deletion yields a new card/token with no old gift (also fixes R8); no secrets in exports; `noindex`/`no-store`.

---

## 6. Security checklist

Priority: **P0** blocks release; **P1** fix or explicit written owner acceptance; **P2** tracked follow-up.

| ID | Pri | Control / threat | Test method | Expected |
| --- | --- | --- | --- | --- |
| SEC-01 | P0 | Setup key gate | No/wrong/correct key in production. | Gate/invalid without key; wizard only with key; production missing key closes setup. |
| SEC-02 | P0 | Setup singleton/lock | Two tabs, replay, post-success GET, DB. | Exactly one settings row; second `setup_locked`; 404 after; no partial rows; PIN only from authenticated settings. |
| SEC-03 | P0 | No PIN reset backdoor | Enumerate reset/forgot paths + routes/build. | No reset endpoint/button; 404/405; operator recovery documented. |
| SEC-04 | P0 | Setup key secrecy | HTML/JS/source maps/referrer/history/logs. | Key absent client-side; strict referrer; no-store/noindex; not logged. |
| SEC-05 | P0 | PIN confidentiality | DB/HTML/backup/errors. | Only scrypt hash; PIN never in HTML/JSON/logs/backup; 4–6 digits; no default PIN. |
| SEC-06 | P0 | Login brute force | Wrong attempts; XFF variance if origin reachable; DB. | First five `wrong_pin`, sixth `rate_limited`; hashed key; no indefinite lockout; visible rate message. |
| SEC-07 | P0 | Auth on every admin page/action/API | All admin routes/actions + Server Actions; expired/tampered cookie. | Redirect/login or 401; no data render; action guarded before data access. |
| SEC-08 | P0 | Cookie hardening/fixation | Set-Cookie/JWT/tamper/two logins. | HttpOnly/Secure/SameSite=Lax/Path=/; 30 d remember or 12 h; signature verified; new token per login; no session in URL. |
| SEC-09 | P0 | Session invalidation | PIN change/logout/lock. | Old sessions rejected; lock clears; Back cannot expose cached admin. |
| SEC-10 | P0 | Remembered-session theft | Replay copied cookie after logout/lock/PIN change. | Only valid until expiry/PIN bump; document shared-counter risk; no indefinite session. |
| SEC-11 | P0 | `next` open redirect/header injection | CORE-18 values. | Only same-locale admin paths; else fallback; no external Location/CRLF. |
| SEC-12 | P0 | Card token IDOR/enumeration | Guess/deleted/rotated/malformed tokens. | Opaque 80-bit tokens; invalid 404 no data; no sequential IDs; QR no phone; rotation invalidates. |
| SEC-13 | P0 | Outcome/IDOR/terminal integrity | Tampered customerId/kind; duplicate terminal; wrong voucher; other customer. | Admin + ownership checks; one terminal effect; correct voucher; generic error; no cross-customer write; duplicate idempotent/blocked. |
| SEC-14 | P0 | Claim/recover abuse/enumeration | 61 claims/31 recovers per IP; existent vs not; spoofed XFF. | 60/h, 30/h enforced; generic responses; hashed key; document trusted-proxy assumption. |
| SEC-15 | P0 | Consent/contact legality | Claim consent off; Today actions; push; opt-in/out. | No WhatsApp/push/marketing without consent; consent timestamp; no outreach action for consent-off (R2); privacy copy matches. |
| SEC-16 | P1 | Push subscription binding | Subscribe synthetic endpoint to F01 token; unsubscribe; deleted customer. | Valid token only; URL validation; rate limit; deleted rejects; document token-possession privacy risk (fix or accept). |
| SEC-17 | P0 | Push payload/secrets | Inspect payload/URL/logs/VAPID. | No PIN/session/secret/phone in payload; same-origin URL; private key server-only; 404/410 cleanup. |
| SEC-18 | P0 | Cron auth/idempotency | No/wrong bearer; GET/POST; replay; quiet; lock. | 401/503 correctly; one reminder per voucher; lock prevents double-run; no secrets/PII in response. |
| SEC-19 | P0 | Data rights (export/delete) | Inspect settings/panel/API; attempt export/delete. | Owner can export/delete customer data, or an explicit written AGENTS exception/ADR exists; no secrets in export; `no-store`. Snapshot has no surface — **R7**. |
| SEC-20 | P0 | Delete/resurrection integrity | Delete/soft-delete then reclaim; old token; card/Today. | Deletion respected; old token 404; re-claim does not restore old gift/token (R8). |
| SEC-21 | P0 | Headers/clickjacking/sniffing | `curl -I` public/admin/setup/card. | CSP, HSTS (prod), XFO/frame-ancestors, nosniff, referrer, permissions policy; zero third-party origins. |
| SEC-22 | P0 | PII cache/noindex | Headers, browser back, CDN, robots. | Admin/card/setup/claim no-store; noindex; no shared cache of customer data; offline cache is device-local. |
| SEC-23 | P0 | Service-worker scope | Inspect cached URLs after admin/customer use. | No `/api`,`/admin`,`/setup` caching; card paths only; clear-device wipes. |
| SEC-24 | P0 | Env/secrets hygiene | Build/env/committed files/CI logs. | Only public VAPID/app URL client-side; `SESSION_SECRET` ≥32; setup/cron server-only; `.env*` ignored; no secrets in artifacts. |
| SEC-25 | P0 | Test/production separation | Run fixtures against prod host; CI vars. | Guard rejects non-QA DB; CI QA only; production smoke read-only. |
| SEC-26 | P0 | XSS/injection/copy | F14 inputs; CSV/vCard if present; WhatsApp message; query params. | Escaped text; no execution; no template injection; no unsafe HTML from user data. |
| SEC-27 | P0 | CSRF | Cross-site form/fetch to admin actions/push/events. | SameSite=Lax + same-origin enforcement; GET never mutates except bearer cron; prove framework behavior. |
| SEC-28 | P0 | Error leakage | Force DB/action failures. | Generic recoverable errors; no stack/SQL/secrets/other-customer data; logs redact. |
| SEC-29 | P1 | Rate-limit robustness | Concurrency, cleanup, DB outage. | Limits hold under burst; cleanup safe; DB outage fails closed or clear service error. |
| SEC-30 | P1 | Shared-counter device | Leave admin open, lock, Back, another person, remember default. | Lock is one tap and effective; no admin after lock/back; 30-day default documented; runbook says lock. |

---

## 7. Device and PWA manual checklist

Real hardware only; attach evidence (device, OS/browser, date, screenshot/video).

| ID | Device | Check | Expected |
| --- | --- | --- | --- |
| DEV-01 | iPhone iOS 16.4+ and current | Install (Share → Add to Home Screen), launch. | Icon/name; standalone chrome-less; start URL; safe areas. |
| DEV-02 | iPhone | Standalone card/Today: status bar, notch, back gesture. | No content under notch/home indicator; no horizontal scroll; gestures work. |
| DEV-03 | iPhone | Push after install: opt-in, receive expiry reminder, tap. | Prompt on gesture; reminder arrives; tap opens correct card; iOS install guide when not standalone. |
| DEV-04 | iPhone | Camera scan in standalone. | Rear camera over HTTPS; QR decodes; denied path help; printed poster works. |
| DEV-05 | iPhone | Offline card after first visit, airplane mode. | Card+QR from cache; offline cue; no phantom write; reconnect refresh. |
| DEV-06 | iPhone | Keyboard: claim phone, Today, PIN, outcome confirm. | No zoom on focus (≥16px); focused field/CTA visible; no covered controls. |
| DEV-07 | Android Chrome (Pixel/Samsung) | Install, standalone, push, camera, offline, back button. | All work; launch/back correct; card offline. |
| DEV-08 | Android | Camera permission ask/denied/blocked; manual fallback. | Clear error, no prompt loop, manual works, allow-later works. |
| DEV-09 | iPhone/Android | WhatsApp one-tap (AR/FR), installed and not installed. | Prefilled message; web fallback; recorded once; no consent-off send. |
| DEV-10 | Printer+phones | Print one A4 poster at 100% (AR/FR); scan from 30–50 cm. | One page, QR ≥3 cm, legible, opens claim with poster source. |
| DEV-11 | iPhone/Android | Today with FD-MANY: scroll, sticky/nav overlap, one-handed actions. | Smooth, no clipped rows, bottom nav safe-area, actions reachable. |
| DEV-12 | Low-end Android + slow 4G | Claim→card, Today first paint. | No blank >2 s; LCP/CLS/INP-proxy within budget; responsive. |
| DEV-13 | VoiceOver/TalkBack | Claim, card, Today, scan, outcomes, login, setup. | Names/labels, focus order, error/success announcements, modal focus, no icon-only unlabeled. |
| DEV-14 | Desktop Chrome/Safari/Firefox | Claim/card/Today/scan/setup/poster; keyboard only. | Same behavior; no layout break; print works; camera fallback explained. |
| DEV-15 | Shared counter | Login remembered, walk away, Back, lock, next staff. | Lock one tap/effective; no admin after lock; 30-day default understood. |

---

## 8. Gates: visual, accessibility, performance

### 8.1 Visual gates (blocking)

| ID | Gate | Threshold/evidence |
| --- | --- | --- |
| V-01 | G1 matrix complete | 128 canonical captures present, correct fixture/state, manifest valid. |
| V-02 | G2 variants reviewed | All §3.3 rows captured/reviewed AR+FR (+1440 AR where listed); no P0/P1. |
| V-03 | No overflow/overlap | No horizontal scroll 320–1440; long-name/state fixtures wrap/truncate; no clipped CTA/countdown/actions. |
| V-04 | RTL/LTR | Root dir, mirrored nav, LTR phone/QR/countdown; bidi clean. |
| V-05 | Copy completeness | No untranslated/removed-feature strings; outcome labels localized (R5); both dictionaries same shape; claims register respected. |
| V-06 | State fidelity | Empty/used/expired/no-gift/denied/rate-limited/terminal states correct; no stale active gift. |
| V-07 | Visual regression | Approved baselines diff within policy §3.8; structural diffs fail. |
| V-08 | Print fidelity | Poster preview = print; one A4 page; QR crisp; AR/FR. |

### 8.2 Accessibility gates (blocking)

| ID | Gate | Threshold/evidence |
| --- | --- | --- |
| A-01 | axe | Zero critical/serious on claim, card, Today, scan/panel, outcome, settings, login, setup, poster; WCAG 2.0/2.1/2.2 A+AA tags. |
| A-02 | Contrast | WCAG AA body 4.5:1, large/UI 3:1; color-contrast clean. |
| A-03 | Keyboard | Claim, login, Today item/actions, scan fallback, outcomes, setup, lock; visible focus; logical order; no trap except modal. |
| A-04 | Screen reader | VoiceOver/TalkBack on claim/card/Today/scan/outcome/login/setup; icon names; camera/QR labels; live errors/success. |
| A-05 | Zoom/reflow | 200%/320px: no horizontal scroll, no lost content/function. |
| A-06 | Reduced motion | No essential motion; countdown text update without motion. |
| A-07 | Touch targets | ≥44 px (48 px primary); spacing; no overlap. |
| A-08 | Semantics/forms | Labels wired; `aria-invalid`/described-by; one main; heading order; language/direction. |

### 8.3 Performance gates (re-baseline after cut)

| ID | Gate | Budget |
| --- | --- | --- |
| P-01 | Lighthouse mobile Performance | **≥95** |
| P-02 | Lighthouse Accessibility | **≥95** (target 100) |
| P-03 | Best Practices | **≥95**; zero third-party requests |
| P-04 | LCP (Slow 4G) | **≤2.0 s** |
| P-05 | CLS | **≤0.05** |
| P-06 | INP / lab proxy | **INP ≤200 ms** field; **TBT ≤200 ms** lab proxy + real-device tap check |
| P-07 | Public first-load JS | **≤100 KB gzip target; 130 KB hard ceiling** on claim/card |
| P-08 | Owner bundle | Recorded baseline on Today/scan/settings; no >10% regression without sign-off |
| P-09 | Fonts/requests | One self-hosted family; no external font/CDN; zero third-party |
| P-10 | Server latency | Claim action p95 ≤1.5 s from target region; Today query/render p95 ≤800 ms locally/CDG; record TTFB (freeze with PERF.md) |
| P-11 | Offline | Cached card <500 ms; SW doesn't block first paint; one registration |
| P-12 | Query/network | No request storm on Today; bounded queries; no N+1; no images/posters on public routes |

Command shape:

```bash
pnpm build
FAKARNI_NOW=2026-12-11T08:30:00Z pnpm start -- -p 3100
CHROME_PATH=<chromium> npx lighthouse http://127.0.0.1:3100/ar/claim \
  --only-categories=performance,accessibility,best-practices \
  --chrome-flags="--headless=new --no-sandbox" --output=json \
  --output-path=test-results/lh/claim.json
```

Run each core route 3× and take the median; fail via an assertion script. Slow-4G runs record exact throttle values and never compare to unthrottled numbers.

---

## 9. CI and test-DB requirements

### 9.1 Current gaps

1. CI has no DB/e2e/screenshots/axe/Lighthouse.
2. No `playwright.config.ts`; `pnpm test:e2e` cannot run.
3. No fixture loader, time seam, push/camera stub, or test hooks.
4. `.env.test` is shared/unused by CI; nothing prevents production DB use.
5. `scripts/screenshots.mjs`/`focus-qa*.mjs` are not regression harnesses (and `focus-qa` uses demo PIN `123456`).
6. No integration tests for claim/auth/Today/outcomes/reminders.
7. No artifact/flake/report standard.

### 9.2 Required CI jobs

| Job | Runs | Blocking |
| --- | --- | --- |
| `static` | install, typecheck, lint (0 errors), unit tests, production build | yes |
| `db-migrate` | start QA DB/branch, migrate from scratch, verify schema | yes |
| `integration` | DB-backed claim/session/outcomes/reminders/cron tests | yes |
| `e2e-smoke` | P0 scenarios tagged `@smoke` | yes on PR |
| `e2e-full` | all CORE scenarios + G1/G2 + axe; serial stateful groups | yes on main/nightly |
| `visual` | G1-G4 captures + baseline diff | yes on release |
| `a11y` | axe + manual keyboard/SR evidence link | yes on release |
| `perf` | Lighthouse claim/card/Today, JS budget, third-party check | yes on release |
| `webkit` | core smoke in WebKit | yes on release |
| `security-smoke` | §6 header/API/auth checks | yes on release |
| `prod-readonly-smoke` | health/claim 200, admin redirect, setup 404, headers; no writes | yes on deploy |

### 9.3 Test DB strategy (decision required)

The app uses Neon serverless drivers for reads/writes (`lib/db/read.ts:9`, `lib/db/write.ts:10-14`); a plain CI Postgres will not work without a driver/proxy change. Recommended: a dedicated Neon QA project/branch per run (`neonctl branches create`), migrations + fixtures + app run against it, drop the branch afterwards (including on failure). Alternatives: a Neon-compatible local proxy, or a reviewed test-only driver abstraction. One DB per run; no shared DB; no production credentials; guard in the fixture loader.

### 9.4 Environment contract (QA/CI only)

```dotenv
DATABASE_URL=<qa-pooled-url>
DATABASE_URL_UNPOOLED=<qa-unpooled-url>
SESSION_SECRET=<random 32+ chars, per run>
CRON_SECRET=<random, per run>
SETUP_KEY=<random 16+ chars, per run>
NEXT_PUBLIC_APP_URL=http://127.0.0.1:3100
NEXT_PUBLIC_VAPID_PUBLIC_KEY=<test public key>
VAPID_PRIVATE_KEY=<test private key>
VAPID_SUBJECT=mailto:qa@example.invalid
SHOP_TIMEZONE=Africa/Algiers
FAKARNI_NOW=2026-12-11T08:30:00Z   # A13; omit if unavailable
QA_PUSH_TRANSPORT=stub
QA_ALLOW_DB=1
```

Never use production secrets/DB. Generate fresh per run; don't print them.

### 9.5 Determinism and flake policy

- Stateful suites (`setup`, `login`, rate limits, cron, outcomes, Today ordering) run `workers: 1` with a fresh dataset per scenario; read-only screenshots can shard.
- Retries: 0 locally; max 1 on CI for navigation only; a retry-only pass is a flake and blocks the gate.
- Timeouts: test 30 s; navigation 15 s; action 10 s; DB setup hard-limited.
- Block all non-origin requests; fail on any external request. Push/WhatsApp stubbed; camera faked.
- Pin browser versions with the lockfile; cache Playwright browsers.
- Freeze clock or mask dynamic values; fixed fixtures/fonts/DPR/port.
- Cleanup DB/branch and app even on failure; artifacts contain no secrets/raw DB dumps.

### 9.6 Artifacts and reporting

- JUnit, Playwright HTML report, traces/videos on failure, screenshots + manifest, axe JSON, Lighthouse JSON, security output.
- 14-day raw retention; release evidence pack kept with the release tag.
- One `qa-summary.md` per run: gate pass/fail, counts, budgets, flakes, artifact links, SHA, fixture version.
- No screenshots with real phone numbers/secrets.

### 9.7 Local commands (target harness)

```bash
pnpm install
pnpm exec playwright install chromium webkit
pnpm db:migrate
pnpm qa:fixtures --dataset=core --now=2026-12-11T08:30:00Z
pnpm build
FAKARNI_NOW=2026-12-11T08:30:00Z pnpm start -- -p 3100
pnpm exec playwright test --project=chromium-mobile --grep @smoke
pnpm qa:e2e
pnpm qa:shots
pnpm qa:a11y
pnpm qa:perf
```

These scripts are the next QA-harness task, not this plan; this is their acceptance contract.

### 9.8 Execution sequence

1. Static + build + migration on a fresh QA DB.
2. Smoke: claim/card/Today/WhatsApp/scan/outcomes/cron/login/setup/poster/offline.
3. Full E2E + security (setup lock, `next`, IDOR, consent, rate limits).
4. Screenshot matrix + axe + keyboard/zoom/reduced motion.
5. Lighthouse + JS budget + slow-4G numbers.
6. Device/PWA: iPhone/Android, push, camera, offline, print/scan, WhatsApp.
7. Re-run affected suites; freeze artifact pack; update `docs/QA.md`.

---

## 10. Release gates, severity and evidence

### 10.1 Severity

| Severity | Definition | Examples |
| --- | --- | --- |
| **P0** | Data loss, security takeover, broken core loop, wrong gift/outcome state, owner locked out | Claim creates no card; setup loses step-1 data; deleted customer resurrects old gift; consent-off contacted; outcome repeat corrupts state; auth bypass; open redirect |
| **P1** | Loop blocked/degraded for a subset, auth weakness needing conditions, a11y blocker, budget breach | Raw enum labels; no confirmation/undo; stale token session; no data export; LCP >2 s; keyboard trap |
| **P2** | Visual/copy/minor behavior with workaround | Long name clipped; wrong empty copy; missing spinner |
| **P3** | Polish/nit | Spacing/wording preference |

### 10.2 Gates

| Gate | Requirement | Evidence |
| --- | --- | --- |
| G0 Build | typecheck, lint 0 errors, unit tests, production build, clean migration | CI logs |
| G1 Core loop | All P0 E2E pass in AR + FR smoke | JUnit/traces |
| G2 Security | All P0 security checks pass; no unresolved P1 without written acceptance | security-smoke + checklist |
| G3 Visual | G1 matrix complete/approved; no P0/P1; long-name/state variants | manifest + reviewer sign-off |
| G4 A11y | axe zero critical/serious + keyboard/SR manual pass | axe JSON + device evidence |
| G5 Perf | Lighthouse ≥95, LCP ≤2.0, CLS ≤0.05, TBT/INP ≤200, JS budget, zero third-party | Lighthouse/bundle report |
| G6 Devices | iPhone+Android install/push/camera/offline/poster pass | device checklist |
| G7 Cut | Killed features/APIs/copy gone; no dead links; budgets reflect removal | crawl + bundle diff |
| G8 Ops/data | CI green, `docs/QA.md` updated, runbook current, read-only prod smoke passes, data-rights requirement satisfied or exception recorded | QA record + CI + smoke + decision |

**Launch condition:** G0-G8 pass, **zero open P0**, and **zero P1 without explicit written owner acceptance** (risk, workaround, date, owner recorded in `docs/QA.md`). R1/R2/R3/R7/R8 must be resolved or explicitly accepted before sign-off.

### 10.3 Evidence pack

- git SHA, fixture dataset version, T0, browser/device versions.
- JUnit/Playwright report, traces for failures.
- screenshot manifest + approved diffs.
- axe report + manual a11y notes.
- Lighthouse JSON + bundle table + slow-4G numbers.
- security checklist pass/fail/acceptance per row.
- device/PWA evidence.
- `docs/QA.md` updated; open defects with issue links/severity.

---

## 11. Prerequisites before execution

| # | Prerequisite | Owner | Why |
| --- | --- | --- | --- |
| 1 | Freeze: routes, outcomes semantics (A1/R3), consent rule (A2/R2), setup persistence (A6/R1), poster attribution (A10/R4), data-rights decision (A16/R7) | Product/build/lead | tests cannot encode two truths |
| 2 | Test hooks §1.4 | build | stable selectors |
| 3 | Fixture loader + datasets + DB guard §4.7 | QA harness | deterministic data |
| 4 | Clock seam (A13) or accepted weaker alternative | build | boundary/reminder/screenshot determinism |
| 5 | Push stub + fake camera + external network block | harness | no real side effects |
| 6 | Outcome integrity (terminal/idempotent/consistent) | build | CORE-08/12..15 |
| 7 | Playwright config/projects, screenshots/axe/Lighthouse scripts, CI e2e job, QA DB strategy §9 | harness/CI | repeatability |
| 8 | Copy/direction freeze (`docs/design/COPY.md`, `DIRECTION.md`) | design | copy/visual truth |
| 9 | Per-run QA DB/branch + secrets | lead | isolation |
| 10 | Data-rights surface or explicit exception (R7) | product | AGENTS requirement |

**Resolved by the snapshot:** A3 routes, A6/A7/A8 (with risks R1/R3), A9 push-only, A10 poster, A11 card scope. **Still open:** A13 clock, A14 hooks, A15 DB, R1/R2/R3/R4/R5/R6/R7/R8.

---

## 12. References

- `AGENTS.md` — repo rules, budgets, data-rights requirement.
- `docs/QA.md` — executed records; update after each run.
- `docs/PERFORMANCE.md` — historical Lighthouse; re-baseline after the cut.
- `GLOSSARY.md` — Visitor, VIP card, Gift, Follow-Up, Outcome, Setup lock, Owner PIN.
- `docs/COPY.md` — offer language, claims register, forbidden language.
- `docs/runbook.md` — owner ops, PIN recovery, push, exports (needs update for the cut/R7).
- `docs/adr/0001` dual-channel notifications · `0002` phone-only recovery · `0003` cron · `0004` setup lock · `0005` bonuses over discounts.
- Snapshot files: `lib/actions/claim.ts`, `lib/auth/session.ts`, `lib/auth/next.ts`, `lib/db/queries/today.ts`, `lib/actions/outcomes.ts`, `components/admin/today-actions.tsx`, `components/admin/counter-customer.tsx`, `components/admin/app-setup-form.tsx`, `app/[locale]/admin/(protected)/poster/page.tsx`, `drizzle/0001_green_callisto.sql`.
- `tests/domain.test.ts` — current unit baseline (22 tests).
- `.github/workflows/ci.yml` — extend per §9.2.

**Revision:** v2 (2026-12-11), reconciled with the uncommitted cut landing in the working tree; supersedes the pre-cut v1 draft. No app code or tests changed by this task. Re-verify §1.2 against the frozen build commit before executing, and record results in `docs/QA.md`, not here.

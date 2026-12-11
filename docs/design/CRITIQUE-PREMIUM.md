# CRITIQUE-PREMIUM — MyLife VIP / Fakarni

**Reviewer:** senior product-design critique, counter-side and customer-side
**Date:** 2026-12-11 (Africa/Algiers)
**Scope:** customer claim + pass + promise, owner sign-in, Today, Promises, Visitors, Scan, Settings, poster print, error/offline states, mobile/native feel.
**Constraint honoured:** no application code was changed. This document is the only output (with `PREMIUM-SPEC.md`).

## 0. Evidence, provenance, and what this review can prove

**Live ground truth** — `https://fakarni-gray.vercel.app` was exercised on 2026-12-11 between 09:00 and 09:12 UTC, on a 390×844 viewport and a 1440×900 viewport, Arabic locale. The deployment serves **HEAD `f4f9188`** (`docs: production error-state audit`). Where a page needs the owner PIN, the live check stops at the real redirect to `/ar/admin/login`; no PIN was supplied and none was guessed.

**Shipped screenshots used as evidence** (current generation):

| ID | File | Shows |
|---|---|---|
| E1 | [final-today-390.png](../screenshots/final-today-390.png) | shipped Today: counters, 4 rows, clipped last row, stray horizontal scrollbar, 3-tab nav |
| E2 | [final-scan-390.png](../screenshots/final-scan-390.png) | shipped scan result: duplicated headings, action grid, delete link |
| E3 | [final-card-390.png](../screenshots/final-card-390.png), [final-card-320.png](../screenshots/final-card-320.png), [final-card-fr-390.png](../screenshots/final-card-fr-390.png) | shipped pass at 390/320 and French |
| E4 | [final-claim-390.png](../screenshots/final-claim-390.png), [final-claim-320.png](../screenshots/final-claim-320.png), [final-claim-1440.png](../screenshots/final-claim-1440.png) | shipped claim at 390/320/1440 |
| E5 | [live-login-390.png](../screenshots/live-login-390.png) | shipped PIN screen: pre-checked 30-day remember, six-dot placeholder, no keypad |
| E6 | [prod-qa/claim-error-query-ar-390.png](../screenshots/prod-qa/claim-error-query-ar-390.png) | claim failure state: empty fields, generic banner |
| E7 | [prod-qa/claim-ar-320.png](../screenshots/prod-qa/claim-ar-320.png), [prod-qa/claim-fr-390.png](../screenshots/prod-qa/claim-fr-390.png) | claim at 320 and French |
| E8 | [prod-qa/offline-card-uncached-ar-390.png](../screenshots/prod-qa/offline-card-uncached-ar-390.png), [prod-offline-fallback-390.png](../screenshots/prod-offline-fallback-390.png) | offline failure and fallback |
| E9 | [prod-qa/notfound-ar-390.png](../screenshots/prod-qa/notfound-ar-390.png), [prod-qa/invalid-locale-390.png](../screenshots/prod-qa/invalid-locale-390.png) | **stale**: 404 surface before `f4f9188`; used only as history |
| E10 | [prod-qa/login-ar-390.png](../screenshots/prod-qa/login-ar-390.png) | same as E5 at 2× DPR |

**Working-tree screenshots reviewed separately, tagged `[WIP]`** (created after the shipped build; not deployed at review time): [poster-fixed-390.png](../screenshots/poster-fixed-390.png), [settings-fixed-390.png](../screenshots/settings-fixed-390.png), [promise-today-390.png](../screenshots/promise-today-390.png), [promise-page-390.png](../screenshots/promise-page-390.png), [promise-card-after-390.png](../screenshots/promise-card-after-390.png), [promise-card-before-390.png](../screenshots/promise-card-before-390.png).

**Stale evidence that must never be used in a premium review:** [admin-dashboard-ar.png](../screenshots/admin-dashboard-ar.png), [setup-live.png](../screenshots/setup-live.png), [card-ar-mobile.png](../screenshots/card-ar-mobile.png), [home-ar-mobile.png](../screenshots/home-ar-mobile.png), [product-ar-mobile.png](../screenshots/product-ar-mobile.png), and `docs/design/evidence/live-*` are from earlier products/design languages. They show a dashboard, catalog and rounded card kit that no longer exist. Their continued presence at the top of `docs/screenshots` is itself a process failure (G10).

**Not captured, proven from source and arithmetic:** the owner Settings screen and the poster as the user saw them. There is **no Settings or poster screenshot in the named evidence set**. For those two complaints the owner's report is confirmed against the shipped source at `f4f9188`:
- poster: `git show f4f9188:'app/[locale]/admin/(protected)/poster/page.tsx'` lines 25, 29, 38, 47;
- settings: `git show f4f9188:'app/[locale]/admin/(protected)/layout.tsx'` line 31, `.../settings/page.tsx` lines 60–76, `components/admin/admin-bottom-nav.tsx` lines 21–25.
The arithmetic is in B1–B3 and C9; it matches both complaints exactly.

**Severity**

| Level | Meaning |
|---|---|
| **P0** | Ship blocker. Loses money, leaks data, prints unusable collateral, or makes the daily loop impossible. |
| **P1** | Fails the premium claim for a real user in a real session. Must be fixed before the word “premium” is used. |
| **P2** | Visible quality/consistency/accessibility defect; compounds into slop if left. |
| **P3** | Polish; only worth doing after P0/P1 are closed. |

---

## 1. Verdict

The loop is right. The product is not premium.

What exists is a coherent paper motif around a good business idea (48-hour gift, one QR, one follow-up queue), executed like a prototype that was never taken into the shop and used for a full week. Three failures define it:

1. **The counter phone is not a controlled device.** One PIN, ticked “remember for 30 days” by default, with no auto-lock in the shipped build. The owner hands a phone to a customer, a cousin, a delivery man; whoever holds it can read and export every customer, mark money outcomes, or delete records. The user's complaint “no PIN prompt in daily use” is literal and reproducible (A1).
2. **The owner cannot run a day from it.** Today is a mislabelled infinite list with three numbers that do not mean what they say, no search, no filters, no detail, no promises screen, no directory, and irreversible one-tap actions with no undo. Only three destinations exist in the shipped build. The owner's own words — “no filters, no path, no search” — are architectural, not cosmetic (C1–C6).
3. **The printed object — the product's only physical interface — is broken.** In the shipped code the QR SVG is 320 px wide inside a 196 px content box: 124 px of overflow straight across the CTA and body. The sheet is constrained to the 480 px admin column and printed together with the admin header and bottom tabs, so it is not an A4 poster at all (B1–B3). A printed poster cannot be patched after the fact; this is the highest-cost defect in the product.

The working tree shows a serious repair in progress (poster preview with cqw geometry, five-tab nav, promises, visitors, filters, search, auto-lock, safe-area padding). That work is acknowledged and reviewed, but it is **not live**, it is still visually and semantically rough in the ways listed D1–D10 and G1–G9, and none of it closes the product-truth failures in H1–H3.

### Slop scorecard (0–10; 5 = acceptable for a paid product, 8 = premium)

| Dimension | Score | Why |
|---|---:|---|
| Product truth / honesty | 3 | Promise copy, recovery, privacy text and return-rate labels do not match the actual behaviour |
| Owner daily utility | 2 | No path, no search, no filters, no history, no undo in the shipped build |
| Print | 1 | QR overlaps copy; app chrome prints; A4 not A4 |
| Account security | 2 | 30-day remembered PIN by default; no auto-lock shipped; cached PII survives |
| Visual system | 4 | The paper idea is real, but three design languages and off-system radii/shadows/tracking remain |
| Copy / Arabic | 3 | Dialect/register mixing, typos, French metadata on Arabic pages, bilingual sentences in one line |
| Resilience / offline | 3 | Inconsistent 404s, Chrome error page on cold offline, admin cache without staleness |
| Accessibility | 3 | Small targets, missing focus rings, no focus-trapped sheet, contrast failures on 11–12 px meta |
| Native feel | 4 | Standalone PWA, safe areas attempted, but 10 px labels and server-page reloads feel like a website |
| **Overall** | **2.8** | A promising prototype, not a company-level product |

### Ten blockers, in order

1. A1 — PIN bypass / no daily lock.
2. B1 — poster QR overlaps the poster copy.
3. B2 — poster prints app chrome and at ~118 mm, not A4.
4. C9 — Settings' last section sits under the bottom nav on notched iPhones.
5. E1 — a claim error wipes the name and phone.
6. C1/C2 — only three destinations; “Today” is not today and is silently capped at 100.
7. C4 — irreversible outcomes with no undo and native `confirm()`.
8. E3/C12 — an existing phone gets no new 48 h gift while the page promises one.
9. E5 — “48 hours” is hard-coded while `voucherHours` is editable 1–168.
10. F1/F3 — English default 404 for a bad locale; Chrome error page on a cold offline card.

---

## 2. Findings

### A. Lock, PIN and the shared counter phone

#### A1 — The phone stays signed in for 30 days; the PIN is effectively a one-time setup step. — **P0** `[LIVE]`
- **Evidence:** [live-login-390.png](../screenshots/live-login-390.png) and [prod-qa/login-ar-390.png](../screenshots/prod-qa/login-ar-390.png) show «ابقني داخلاً 30 يوم» pre-ticked. Live HTML contains `name="remember" checked`. Shipped source: `components/admin/app-login-form.tsx:50` (`defaultChecked`), `lib/auth/session.ts:15` (`ADMIN_REMEMBER_MAX_AGE = 60*60*24*30`), and no `AdminAutoLock` at `f4f9188` (it is a new untracked file).
- **Wrong:** after one successful PIN entry, a cold launch of the installed PWA within 30 days lands directly on Today. No PIN, no clock-out, no shift boundary. The server cookie is the only gate.
- **Hurts:** the owner — every customer record, the CSV export, outcome marking and delete are exposed to anyone who picks up the counter phone; a customer or staff member can silently mark «شرا» or «استعمل الهدية».
- **Fix:** see PREMIUM-SPEC §9. Delete the “remember” control. Require the PIN on every cold launch and after the configured lock interval (default 5 min in background), 12-hour server session maximum. The lock screen must be a real app state, not a cookie expiry. Do not add a reset path.

#### A2 — The empty PIN field renders six dots, so it looks pre-filled. — **P1** `[LIVE]`
- **Evidence:** [live-login-390.png](../screenshots/live-login-390.png): six grey dots in a 64 px field; `app-login-form.tsx:45` sets `placeholder="••••••"`.
- **Wrong:** the primary affordance shows the same glyph as an entered PIN. A user who taps «دخول» gets «رمز PIN غير صحيح» with no visible cause.
- **Hurts:** the owner at 08:30, first coffee, one hand; and the staff member who was told the PIN and presses the loudest button.
- **Fix:** empty state = six empty 48 px cells (or six underlines) with a blinking first cell; no dot until a digit is typed. Use a custom numeric keypad (PREMIUM-SPEC §9.3) with a visually hidden real input for autofill/a11y.

#### A3 — The lock policy is undefined; the `[WIP]` auto-lock is network-dependent and misses cold launch. — **P1** `[LIVE]`/`[WIP]`
- **Evidence:** new `components/admin/admin-auto-lock.tsx` locks after 5 min hidden or 15 min idle by calling `lockAdminAction()` (a Server Action); no local lock screen; no cold-launch check; the action fails without network. The shipped build has no lock at all.
- **Wrong:** “background for 5 minutes” is not a lock if the phone is closed and reopened an hour later; closing the PWA removes the timers. If the shop Wi-Fi is down, the server action cannot clear the session, so the shell stays unlocked with cached data on screen.
- **Hurts:** the owner; the customer whose name/phone/QR is visible over the counter; the staff member who accidentally leaves the app on the counter.
- **Fix:** two layers: (1) server session (12 h absolute, rotating), (2) client app-lock state persisted with `lockedAt` in `sessionStorage`/`localStorage` and checked on boot, visibility, and a 30 s heartbeat. Lock locally first (hide content with the lock screen), then ask the server to verify the PIN. Offline state must say «التحقق يحتاج شبكة» and stay locked — never show cached PII.

#### A4 — Lock/logout does not purge cached customer data at `f4f9188`; the `[WIP]` auto-lock path still bypasses the purge. — **P1** `[LIVE]`/`[WIP]`
- **Evidence:** `public/sw.js` caches admin navigations (network-first, 24 h TTL) after the `[WIP]` change; `f4f9188` had no admin cache but also no cache purge on logout. `components/admin/admin-lock-button.tsx` posts `CLEAR_ADMIN` only when that button is used; `AdminAutoLock` calls `lockAdminAction` directly and sends no message.
- **Wrong:** the most likely lock path (idle/background) leaves Today's HTML with names, phones, gift codes and outcomes in the Cache API.
- **Hurts:** the owner and every customer in the cache; a stolen/lost phone with the PWA installed.
- **Fix:** one `lockNow()` client function does all three in order: hide content, `postMessage("CLEAR_ADMIN")`, call the server action. On boot, `CACHE_CLEARED` must complete before the lock screen is removed. Also clear on `pagehide` when the lock timer is expired. Never cache admin pages longer than the current unlock window.

#### A5 — PIN change and PIN creation are hostile little forms. — **P1** `[LIVE]`
- **Evidence:** `components/admin/app-pin-form.tsx:26-39`: three password inputs in `grid-cols-3`, labels 10 px, no keypad, no show/hide, no success state. `changePinAction` requires exactly six digits (`lib/actions/auth.ts:111`) while login accepts 4–6 (`pattern="[0-9]{4,6}"`, `isValidPinFormat`). Setup (`app-setup-form.tsx:98-105`) requires six, shows a 12 px hint, and offers no acknowledgement that loss is permanent.
- **Wrong:** the owner changes the PIN once, mistypes, gets a generic error, and has no idea which of the three boxes is wrong. A 4-digit legacy PIN logs in but cannot be changed to another 4-digit PIN. The “no recovery” fact is a small grey line, not a moment.
- **Hurts:** the owner; the shop loses access to the app and therefore to the customer list and poster.
- **Fix:** PREMIUM-SPEC §9.4: a dedicated Security screen; current PIN → new PIN → confirm, all six digits, one keypad, explicit «ما كانش استرجاع» acknowledgement button, forced re-login, success state before navigating. Unify on six digits everywhere; reject trivial sequences (000000, 123456).

#### A6 — The owner's entry path is backwards. — **P2** `[LIVE]`
- **Evidence:** `app/manifest.ts:10` `start_url: "/ar/claim"` — the installed app always opens the customer claim page. The only way into the owner side is the unlabelled key icon in the customer top bar (`components/app/app-top-bar.tsx:35-43`). In the owner shell the header's «رجوع» goes to `/${locale}/claim` (`admin layout:45-50`).
- **Wrong:** the owner installs the app on the counter phone, taps the icon, lands on a customer form, then has to find a small key. The word «رجوع» in the owner's header takes them *out* of the owner app.
- **Hurts:** the owner first thing in the morning; staff who are told “the app is installed”.
- **Fix:** `/start` route: if a valid admin session exists → Today; else if a lock exists → lock screen; else claim. Keep the owner entry discoverable from the customer footer as a plain «فريق المتجر» text link, not a secret key. Owner header: remove «رجوع» from tab roots; back only on pushed screens.

#### A7 — PIN rate-limit feedback is a dead end. — **P2** `[LIVE]`
- **Evidence:** `loginAction` returns `rate_limited` after 5 attempts / 15 min per IP and 30 / 15 min globally; the form shows `errors.rate_limited` text only, no countdown, no “try again at 08:47”, no way to know whether it is the shop or the phone.
- **Wrong:** a staff member who forgets the PIN gets a vague sentence; the owner cannot tell whether the app is locked out or the PIN is wrong.
- **Hurts:** the counter at opening time.
- **Fix:** explicit lockout screen with a live `متبقي 12:31` countdown, the shop's WhatsApp support line, and a “this device only” explanation. Never suggest a reset.

#### A8 — The PIN screen is not branded and not state-aware. — **P2** `[LIVE]`
- **Evidence:** [live-login-390.png](../screenshots/live-login-390.png): a white 358 px card floating in 844 px of cream, no logo, no shop context beyond 11 px text, no indication of “locked after inactivity” vs “first sign-in”. Copy `رمز PIN متاع المتجر` uses the Tunisian «متاع»; the rest of the app uses Algerian Darija.
- **Wrong:** this is the most security-sensitive moment and it looks like a generic demo form. The user cannot tell whether they were locked out by the timer, logged out on purpose, or opened the wrong app.
- **Hurts:** the owner's confidence; any family member who picks up the phone.
- **Fix:** PREMIUM-SPEC §9.2: shop plaque, «قفل المتجر», the reason line («تقفل بعد 5 دقائق في الخلفية» / «قفلتها بيدك»), large keypad, one primary action, no marketing, no “remember 30 days”. Show the last successful unlock time on request.

---

### B. The poster and print

#### B1 — The QR SVG overflows its box and prints across the CTA/body copy. — **P0** `[SHIPPED]`
- **Evidence:** shipped `poster/page.tsx:47` renders the QR inside `size-56 ... p-3` (224 px box, 12 px padding, 2 px border → 196 px content box) with no `[&_svg]:size-full`. `lib/qr.ts:5-17` calls `QRCode.toString(..., { width: 320 })`; the returned SVG begins `<svg ... width="320" height="320" viewBox="0 0 35 35">`. Verified by running the installed `qrcode` package: `width="320" height="320"`.
- **Wrong:** the block is 196 px wide; the SVG paints 320 px. It overflows 124 px, centred by the parent's `text-center`, i.e. ~62 px on both sides and ~62 px above/below the box. The following CTA and body copy are in the same flow and are painted over. In print, 320 px = 84.7 mm inside a 56 mm box: 28.7 mm of QR lands on the copy. This is the owner's “poster QR overlaps text” complaint, exactly.
- **Hurts:** the shop's only physical acquisition surface. A poster printed like this cannot be handed to a print shop, and a customer cannot scan a QR that is glued to the claim copy.
- **Fix:** SVG must be `display:block; width:100%; height:100%` inside a box sized in mm (PREMIUM-SPEC §8). No browser-pixel width attribute may govern a print block. The `[WIP]` file already adds `[&_svg]:size-full`; keep it and add a regression test that measures the SVG rect equals the QR box rect at 390 px and in print emulation.

#### B2 — The poster prints the admin app, at roughly 118 mm wide, on an A4 sheet. — **P0** `[SHIPPED]`
- **Evidence:** shipped `poster/page.tsx:29` only hides `.no-print` (the page title, hint, print button, back link). The admin protected layout (`layout.tsx:31-64`) renders a header, a 480 px main column and a fixed bottom nav with no `print:hidden`. `poster/page.tsx:38` sets `max-w-[210mm]` on the sheet, but its parent `main` is `max-w-[480px] px-4` → 448 px = 118.5 mm. `aspect-[210/297]` then makes the sheet 633 px tall, not 297 mm.
- **Wrong:** printing produces a 118 mm × 167 mm white card at the top of an A4 page, surrounded by the app's «دخول المتجر / ماي لايف ماتريس» bar, a «رجوع/قفل» row and a bottom tab bar. The @page rule (`A4, margin:0`) only controls the paper.
- **Hurts:** owner pays for prints that cannot be used at the door; any customer sees an app UI printed on a shop poster.
- **Fix:** the poster must be its own print surface: either a route outside the admin layout (`/admin/poster/print`) or `print:hidden` on every shell chrome element plus `print:max-w-none print:p-0` on main; the sheet itself must be `width:210mm; height:297mm; margin:0; padding:0` with inner mm positions. `[WIP]` adds several of these (`print:hidden` on header/nav, `print:max-w-none`), but the print CSS must still be tested with a real PDF, not a screen preview.

#### B3 — The poster preview's fixed aspect ratio cannot contain its content at 390 px. — **P0** `[SHIPPED]`
- **Evidence:** shipped sheet at 390 px is 358 px wide (main 390−32) and 358×297/210 = **506 px** tall. Its middle section alone contains: 12 px eyebrow, 36 px offer title, 56 px subtitle, a 224 px QR + 24 px vertical margin, a 24 px CTA, a 48 px body, five 20 px flex gaps → ≈ 500 px, plus 64 px padding, a ~30 px header and a ~50 px footer → ≈ 640 px. `flex-col justify-between` cannot shrink that; children overflow the sheet, so the QR/footer collide on screen before a single print.
- **Wrong:** the preview lies about the print, which is why the defect was not caught: the screen shows the overflow as layout noise, and the print shows it as ink over ink.
- **Hurts:** the person who approves the poster (the owner) and the print shop that receives the file.
- **Fix:** PREMIUM-SPEC §8: all poster geometry in `mm` inside a `210×297mm` sheet; either `overflow:hidden` plus a measured type scale, or content that is guaranteed to fit; a preview that is scaled with CSS transform, not re-flowed; and a hard “preview = print” test at A4 and A5.

#### B4 — The `[WIP]` poster passes the overflow test but still has no fallback URL, no French line, no steps, no terms. — **P1** `[WIP]`
- **Evidence:** [poster-fixed-390.png](../screenshots/poster-fixed-390.png) is a clean A4-ish preview. It contains: shop name, wilaya, eyebrow, offer title, subtitle, QR, «امسح وسجل بطاقتك», body, address · phone. It does **not** contain the shop URL in Latin, a French line, the three steps (امسح / اكتب اسمك ورقمك / ورّي البطاقة), opening hours, or the offer terms. The code (`[WIP] poster/page.tsx`) has `poster-qr` sized in `cqw` and hides shell chrome, so the overlap is genuinely fixed.
- **Wrong:** a QR is a single point of failure: scratched print, bad phone camera, no data for a customer who does not know what the QR is. The poster is also Arabic-only, yet Chéraga storefront customers include French readers, and the design direction requires Arabic-first **with a French line**.
- **Hurts:** the customer standing at the door with a phone that will not focus; the owner who pays for a second print.
- **Fix:** add `fakarni-gray.vercel.app/ar` (or the production domain) in ≥4.5 mm Latin under the QR, a one-line French sentence, the three steps, and the terms line in ≤3 lines. The steps and URL must be legible from 1.5 m, which the QR itself will not be.

#### B5 — QR print engineering is guesswork: error correction M, margin 1, no quiet-zone proof, no scan test. — **P1** `[LIVE]`/`[WIP]`
- **Evidence:** `lib/qr.ts:11-16` uses `errorCorrectionLevel: "M"` and `margin: 1`. In the `[WIP]` poster the QR is 56 mm wide with 4 mm padding; with a ~35-module symbol one module is ~1.4 mm, so the 4 mm padding is ~2.8 modules — below the 4-module quiet zone printers expect. The shipped card QR (`size-[176px]`, `p-3`) has the same issue.
- **Wrong:** scan reliability is treated as an aesthetic outcome. There is no test matrix, no measured symbol size, no contrast check beyond “black on white”.
- **Hurts:** every customer at the counter; the owner who has to reprint.
- **Fix:** PREMIUM-SPEC §8.4: ECC **Q**, 4-module quiet zone built into the SVG (`margin: 4`), QR ≥56 mm on A4 (≥40 mm on A5), pure black `#000000` on `#FFFFFF`, no border closer than 4 modules, and a 10-scan test at 0.5/1.0/1.5 m with three phones under shop lighting before the file is approved.

#### B6 — There is no print workflow, just `window.print()` from inside a PWA. — **P1** `[LIVE]`
- **Evidence:** `components/admin/print-button.tsx:9-10` calls `window.print()`; the button is `rounded-xl` (off-system). No print instructions, no “open in Safari” fallback, no 100% scale warning, no A4/A5 choice in the shipped build, no test-scan checklist. iOS standalone PWAs do not expose the browser print dialog reliably.
- **Wrong:** the owner is expected to discover the print pipeline by themselves. If it fails, the product has no answer.
- **Hurts:** the non-technical shop owner; the print shop that receives a screenshot instead of a PDF.
- **Fix:** PREMIUM-SPEC §8.5: a print preview screen with A4 (default) / A5, a “how to print” 3-step note (browser / share → print / 100% scale / no headers), a “test the QR before laminating” checklist, and a fallback link to open the same URL in the phone's browser. Never promise “طبع بلا شبكة” — the page must load first.

#### B7 — Poster hierarchy is unbalanced and the brand is set in type. — **P2** `[WIP]`
- **Evidence:** [poster-fixed-390.png](../screenshots/poster-fixed-390.png) and the crop: 40 % of the sheet above the eyebrow is empty, the headline sits at ~35 % height, the QR at 50 %, the footer at 90 %; the logo never appears (only `settings.shopName` in 700-weight type); the A4/A5 control and blue «طباعة» button sit in a toolbar above the sheet.
- **Wrong:** a poster is a reading object at 1–3 m. The current composition reads as a centred web form pasted onto paper. It also re-sets the brand in a synthetic bold instead of using the real logo plaque that exists at `/brand/plaque.webp`.
- **Hurts:** the shop's perceived quality at the exact moment a stranger decides whether to scan.
- **Fix:** PREMIUM-SPEC §8.2: a top identity band with the plaque + Arabic/French name, a deliberate optical hierarchy (offer headline first, QR second), the logo (not text) at the top, and white space distributed as margin around a centred composition, not dumped above it. Test at A4 on a wall at 2 m.

---

### C. The owner's day: Today, navigation, outcomes, settings

#### C1 — Only three destinations ship: Today, Scan, Settings. — **P0** `[LIVE]`
- **Evidence:** `components/admin/admin-bottom-nav.tsx:14-17` (shipped) has three items and `grid-cols-3`; [final-today-390.png](../screenshots/final-today-390.png) shows «الإعدادات / المسح / اليوم».
- **Wrong:** there is no Promises screen, no Visitors directory, no search, no place to see more than the current queue. The owner's complaint is the information architecture, not a missing button: the product has one useful list and no way to interrogate it.
- **Hurts:** every owner on day 2. They cannot answer “what did I promise this customer?”, “who came last week?”, “did I already call this one?”, “where is that client from the poster?”.
- **Fix:** PREMIUM-SPEC §2: five destinations — اليوم، الوعود، المسح (centre key), الزوار، الإعدادات — with the owner shell, route table, and search/filter/detail patterns. The `[WIP]` five-tab nav is the right direction but must be re-cut to spec (labels, active states, hidden on pushed screens).

#### C2 — “Today” is not today, and it silently stops at 100 rows. — **P0** `[LIVE+WIP]`
- **Evidence:** `lib/db/queries/today.ts:158-169` selects **all** customers with a voucher that have no terminal outcome (`returned`/`bought`/`lost`), with no `created_at >= day_start`; `LIMIT 100`; no pagination, no “showing 100 of N” note. The page header says «اليوم» and [final-today-390.png](../screenshots/final-today-390.png) shows four such rows, one already marked «هدايا استُعملت».
- **Wrong:** old visitors are mixed with today's; the owner cannot finish a day, set the phone down, and open a clean list the next morning. If the shop has 150 open visitors, 50 vanish from view with no warning.
- **Hurts:** the owner's trust in the screen and their ability to plan the day; the customer who is never called.
- **Fix:** Today = today's captured visitors + today's promises + a separate «من الأيام اللي فاتو» backlog row that links to Visitors?filter=open. Server-side filtering and pagination (cursor) in Visitors; every list states its total and has “عرض المزيد”. No silent caps.

#### C3 — The numbers and labels lie. — **P1** `[LIVE+WIP]`
- **Evidence:** shipped and `[WIP]` Today show three counters whose labels do not match their queries: «زوار جدد» is `capturedToday` (all customers created today, including counter ones — not “new” in a loyalty sense); «ينتهي اليوم» is `expiringSoon` = expiry within 24 h, not today; «بلا متابعة» is `open_visitors` over **all time** (`today.ts:80-89`), not today. In the list, the same state is written «بانتظار المتابعة» in the row, «بلا متابعة» in the counter and filter, and «ما رجعوش» in the footer. The footer return rate counts `gift_used` as a return (`today.ts:59-69`).
- **Wrong:** four names for one state, and a number that looks like today's workload but is an all-time backlog.
- **Hurts:** the owner makes staffing and follow-up decisions from numbers they cannot reconcile; they stop trusting the screen.
- **Fix:** PREMIUM-SPEC §6.2: one vocabulary table. Today's metrics are explicitly scoped: «جاو اليوم»، «ينتهي في 24 ساعة»، «ما تواصلناش معاهم»، «وعود اليوم». The return rate is labelled with its window and definition («من آخر 30 زائر مكملين 48 ساعة: رجعو ولا شراو = X%»), and `gift_used` is not counted as a return.

#### C4 — Irreversible outcomes are one tap, with a browser `confirm()` and no undo. — **P1** `[LIVE]`
- **Evidence:** `components/admin/today-actions.tsx`: `send("gift_used")` is a single tap with no confirmation; `returned`, `bought`, `lost` use `window.confirm("هذا القرار نهائي. تأكد؟")`; no undo, no toast; outcome rows are inserted and `refresh()` runs. The same component is reused in the scan result and the visitor sheet.
- **Wrong:** a fat-finger «استعمل الهدية» consumes the voucher; «ما رجعش» permanently removes the visitor from Today; `window.confirm` is an unstyled browser dialog in a second language on many phones, and its copy does not name the customer or action.
- **Hurts:** the shop's gift accounting and the customer's 48 h gift; the owner's confidence in one-tap actions.
- **Fix:** PREMIUM-SPEC §4.5: outcome recording is a 56 px action sheet with the customer's name in the title, one primary “record” step, and a 4 s undo snackbar backed by a reversible mutation (soft-delete the outcome, restore voucher `used_at`, restore stage). `gift_used` asks first (“تستهلك هدية {name}؟”) because it moves money. Terminal outcomes are confirmed in-sheet, not with `window.confirm`.

#### C5 — Tapping WhatsApp marks the customer “contacted” before any message exists. — **P1** `[LIVE]`
- **Evidence:** `today-actions.tsx:64-72` opens the WhatsApp URL and immediately calls `send("contacted")`; repeated taps insert repeated `contacted` rows (`markOutcomeAction` has no dedupe for `contacted`). In the scan result (`counter-customer.tsx:90-99`) the `<a>` marks contacted on `onClick`.
- **Wrong:** the owner opens WhatsApp, gets distracted, never sends; the customer is marked contacted. Analytics and “last contact” become fiction. The next shift sees “تم التواصل” and skips the person.
- **Hurts:** the customer who is never actually called; the owner who relies on the list to know who is left.
- **Fix:** one outcome per contact attempt with an idempotency key; mark “contacted” only after returning to the app from WhatsApp (or ask in the sheet: «تواصلت؟ نعم/لا»). Show “last contact 18:40” from the latest unique event.

#### C6 — No row opens; there is no customer history in the shipped Today. — **P1** `[LIVE]`
- **Evidence:** [final-today-390.png](../screenshots/final-today-390.png): rows only expose «واتساب» and «سجّل النتيجة»; no chevron, no row link; `page.tsx` shipped renders `<article>` with no detail route. The `[WIP]` adds a chevron and `?visitor=` sheet, but the sheet has its own accessibility and hierarchy problems (D4).
- **Wrong:** the owner cannot answer the four questions that matter at the counter: what did we promise, when did we last talk, what was the outcome, did they buy. Actions without context are data entry, not follow-up.
- **Hurts:** owner and customer in the 60 seconds before a call; the shop's chance to sell the mattress.
- **Fix:** PREMIUM-SPEC §4.4/§3.6: every row opens a 90dvh detail sheet with identity, gift state, promise, timeline (created, contacted ×n, outcomes, promise, note), and the actions. The row itself is the 44 px+ target; the two inline actions remain as shortcuts.

#### C7 — Search and filters do not exist in the shipped owner app. — **P1** `[LIVE]`
- **Evidence:** shipped `page.tsx` has no search input, no chips, no query params. Phone lookup only exists in Scan and requires a full valid Algerian number (`normalizeAlgerianPhone`); there is no name search anywhere. The `[WIP]` adds search and chips but with the bugs in D2/D3.
- **Wrong:** the owner's stated complaint. The only retrieval path is: remember the phone, open Scan, type it exactly — or scroll a 100-row list.
- **Hurts:** the owner at the counter when a customer says “أنا سجلت البارح”; the staff member looking up a promise.
- **Fix:** PREMIUM-SPEC §4.1/§4.2: a persistent search field on Visitors (and a search action on Today that deep-links into Visitors), server-side matching on name and phone with Arabic normalization and suffix matching; filter chips for the states; URL-addressable state.

#### C8 — The vertical stack burns the first screen before the first row. — **P2** `[LIVE+WIP]`
- **Evidence:** [promise-today-390.png](../screenshots/promise-today-390.png): app header 56 + title/date 64 + counters 96 + promises card ~96 + search 48 + chips 44 + result count 20 = **~424 px** before the first customer; rows are ~150 px. On an 844 px viewport only ~2.8 rows are visible.
- **Wrong:** Today is a rush-hour tool; the queue should dominate the viewport. The header spends 170 px on identity and meta, and each row spends 60 px on inline actions.
- **Hurts:** the owner scanning the queue while a customer waits; more scrolling, more missed people.
- **Fix:** PREMIUM-SPEC §3.1: compress the header to one 56 px bar with the date inline; counters become a single 56 px strip; promises become a one-line “next promise” row; search/filters collapse behind a 44 px “بحث وفلترة” control when not in use. Two inline actions max per row; row target 88–96 px.

#### C9 — Settings' last section is under the bottom nav on notched iPhones, and the page is a 2,244 px form. — **P0/P1** `[LIVE]`
- **Evidence:** shipped `admin layout:31` uses `pb-20` (80 px) while `admin-bottom-nav` is a fixed 64 px bar **plus** `env(safe-area-inset-bottom)` (34 px on notched iPhones) = 98 px; the root also uses `.app-shell` whose own `padding-bottom: env(...)` competes with `pb-20` depending on utility order. At maximum scroll the last 18 px of the page — the bottom of the «بيانات الزوار» card and its CSV button — sit under the nav. `[WIP] settings-fixed-390.png` is **2,244 px tall**: shop + gift + security + data in one form, with the save button buried after the gift section.
- **Wrong:** the exact complaint the user made is a padding bug; the deeper problem is the information architecture: settings is an undifferentiated long form with the legally required export at the bottom. The `[WIP]` adds safe-area padding but keeps the 2.2 m page.
- **Hurts:** owner cannot reliably reach the export; a customer's data-deletion request needs the owner to find the data section after 2,000 px; on iPhone the last control is partially untappable.
- **Fix:** PREMIUM-SPEC §3.5: Settings becomes an index of seven rows → subpages with one save per page. For the layout bug: content bottom padding = `nav-height + env(safe-area-inset-bottom) + 16px` from one CSS variable; test at 320×568 and iPhone 14 with the home indicator; never ship `pb-20` against a 64+34 nav.

#### C10 — State semantics are undefined, so the list and the scan disagree. — **P1** `[LIVE]`
- **Evidence:** «استعمل الهدية» writes `gift_used` but is not terminal, so the visitor stays in Today with a used voucher (`today.ts:158-163` excludes only `returned/bought/lost`); the row shows «هدايا استُعملت» (plural) for one visitor ([final-today-390.png](../screenshots/final-today-390.png)). Scan's gift card adds «مستعملة» and still offers the four buttons (`[final-scan-390.png](../screenshots/final-scan-390.png)`). `gift_used` also sets `vouchers.used_at`, which makes the customer look expired/used in the card while Today still treats them as open.
- **Wrong:** one action sets two states in two places, and the labels disagree about whether the customer is done. The owner cannot tell “came, got the gift, maybe buying” from “still needs a call”.
- **Hurts:** follow-up accuracy and gift consumption; the customer gets called after receiving the gift.
- **Fix:** PREMIUM-SPEC §6: one state machine with one source of truth. `gift_used` is a terminal gift state but not a terminal customer state; Today excludes used gifts from the follow-up queue and shows them under «تمّت الزيارة / استعمل الهدية» only in Visitors. Use singular «استعمل الهدية» per row.

#### C11 — The 5-tab `[WIP]` nav is crowded and breaks the shell rules. — **P2** `[WIP]`
- **Evidence:** [promise-today-390.png](../screenshots/promise-today-390.png), [poster-fixed-390.png](../screenshots/poster-fixed-390.png): five labels at 10–11 px; the centre key is 56 px plus a 10 px label inside a 72 px bar; the active tab's 2 px rule sits at `inset-x-4`; the centre key has a shadow and a ring in `[WIP]`, two effects the design system bans; the bar is visible on pushed screens (Poster), where no tab is active.
- **Wrong:** too many effects for the most repeated UI element, and the label under the key makes the centre cell taller than its neighbours, so the nav does not read as one row.
- **Hurts:** one-handed thumb use; the owner's ability to hit «الزوار» or «الإعدادات» without looking.
- **Fix:** PREMIUM-SPEC §2.3: 64 px + safe; five equal cells; 24 px icons; 11/16 600 labels; scan key 44 px blue with a 14 px radius or no key at all (choose one, spec decides: no raised key); no shadow/ring; hide the bar on pushed screens (poster, setup, detail); active = blue icon + label + 2 px top rule.

#### C12 — The counter visitor with an existing phone silently gets an old card and no new gift. — **P1** `[LIVE]`
- **Evidence:** `lib/actions/staff-claim.ts:56-74`: if the phone exists, it only updates `deletedAt`/consent and returns the existing `publicToken`; no new voucher is issued. `claim.ts:96-134` does the same for the customer claim. Yet the new-visitor page says «البطاقة تولّد تلقائياً» and the claim page promises «الهدية محجوزة باسمك 48 ساعة». Redirect goes to `/admin/scan?token=…` and shows the old card.
- **Wrong:** the owner is told a new 48 h gift exists; the customer's old/expired/used card appears; nobody explains the “one gift per customer” rule at this moment. This is the worst kind of false promise: it is discovered in front of the customer.
- **Hurts:** the owner's credibility, the customer's trust, the shop's gift economics.
- **Fix:** PREMIUM-SPEC §10.4: resolve the phone first; if a customer exists, show a “welcome back” state before writing anything: gift state, promise, last visit; offer the honest next action (new card only if the shop chooses to re-issue; otherwise “الهدية واحدة لكل زائر”). For staff-created visitors, the form CTA must say «سجّل الزائر» not «احجز هديتي».

---

### D. Visitors, Promises, search and the detail sheet `[WIP]`

#### D1 — The Visitors directory is missing in shipped; `[WIP]` exists but is a 250-row client-filtered page. — **P1**
- **Evidence:** shipped has no `/admin/visitors`; `[WIP] app/[locale]/admin/(protected)/visitors/page.tsx` loads `getVisitorDirectory()` with `DIRECTORY_LIMIT = 250` (`visitor-data.ts:48`) into memory, then filters by query/filter in JS. The page itself admits «نعرضو آخر 250 زائر.»
- **Wrong:** the shop's customer book is a capped page. The 251st customer cannot be found; filtering is a full-page reload; the owner cannot search by name across the whole book.
- **Hurts:** a shop doing 10 visitors/day loses the first 20 days after 6 weeks; any customer asking “شوف ليا ملفي” can be un-findable.
- **Fix:** PREMIUM-SPEC §3.3/§3.4: server-side search with SQL `ILIKE`/normalized phone, cursor pagination (50), total count, and filters in the query string. The list must never say “only the last N”.

#### D2 — The `[WIP]` phone search is wrong for Algerian numbers with a leading zero. — **P1**
- **Evidence:** `visitors/page.tsx:131-136`, `page.tsx:111-116`, `promises/page.tsx:104-109`: `const digits = query.replace(/\D/g,""); return digits.length >= 2 && row.phone.includes(digits);` but stored phones are E.164 `+2135…` (`normalizeAlgerianPhone`). A user typing «0555» (the way the shop says the number) gets no match; only «555» matches. There is no Arabic normalization (`أ/ا`, `ة/ه`, tashkeel, Latin/French names) and no phone-suffix search.
- **Wrong:** the search field cannot find the most common input in the shop: the local number as printed on a customer's phone. It also cannot find «أمين» if the record is «امين».
- **Hurts:** the owner searching while the customer waits; the staff member who is told “the number starts with 05”.
- **Fix:** PREMIUM-SPEC §4.2: normalize both sides (strip leading 0, accept `+213`, local 10-digit, and last 6/4 digits), Arabic name folding (remove tashkeel, unify alef/ya/ta-marbuta/space variants), and a minimum-2-character rule with a result count. Test matrix: 05…, +2135…, 555…, last-4, Arabic with/without hamza.

#### D3 — Filter chips are clipped, jump the page, and change their own counts while you search. — **P1** `[WIP]`
- **Evidence:** [promise-today-390.png](../screenshots/promise-today-390.png): five chips in a `no-scrollbar overflow-x-auto` row; the last chip («رجعو/شراو») is cut at the 390 px edge, with no fade/arrow/scrollbar. Chips are `<Link>`s (`visitor-filter-chips.tsx:26-35`) → full navigation + scroll reset. `counts` are computed from `searched`, so typing a query rewrites every chip's number. Today's «رجعو/شراو» chip is a link to Visitors with `active: false` and no count (`page.tsx:163-171`).
- **Wrong:** the most useful filter is off-screen and undiscoverable; every filter costs a server round trip and a scroll-position loss; chip numbers are not stable counts of the shop, they are counts of the current query; a chip that is never active looks broken.
- **Hurts:** the owner who filters for “عندهم وعد” 30 times a day; the staff member who loses their place in a long list.
- **Fix:** PREMIUM-SPEC §4.1: one client filter bar with URL sync (`history.replaceState`) so state is shareable without reloading; keep scroll position; counts are global totals, shown once and not recomputed by the search string; active chip filled blue; edge affordance (a 24 px fade + “اسحب”) on 320–390; no cross-screen chip.

#### D4 — The `[WIP]` visitor sheet is a dialog in styling only: no focus trap, no Escape, no scroll lock, and a confusing delete flow. — **P1**
- **Evidence:** `components/admin/visitor-detail-sheet.tsx:118-131`: a fixed overlay + `role="dialog"` rendered server-side; close is a `<Link>`; there is no client JS, so Tab escapes into the page behind, Escape does nothing, the background scrolls, and focus is not restored. The delete flow is a `<details>` with a red summary, then a full-width «احذف نهائياً» button, then a caption underneath saying «أكّد الحذف» *after* the action (`:271-290`). The sheet uses an uppercase tracked eyebrow at 10 px and a heavy `shadow-[0_-12px_40px_…]` (`:138`, `:130`).
- **Wrong:** a modal that keyboard/screen-reader users cannot operate, a delete flow that asks for confirmation after the destructive button, and a visual language that belongs to the old rounded app.
- **Hurts:** accessibility, accidental data loss (customer data deletion is irreversible), and trust.
- **Fix:** PREMIUM-SPEC §4.4: one client sheet island with focus trap, initial focus on the title/close, Escape, scrim click, `inert`/`aria-hidden` on the shell, body scroll lock, history entry, focus restore. Delete: typed last-name or a second explicit confirmation screen with the customer's name and “this cannot be undone”, then a success/Undo only if the data can be restored. Remove the tracked eyebrow and the large shadow.

#### D5 — Promises are today-only, lack a customer-facing mental model, and the page's actions are rough. — **P1** `[WIP]`
- **Evidence:** [promise-page-390.png](../screenshots/promise-page-390.png): one row with three buttons «افتح الزائر / سجّل الوصول / ألغي الوعد», a red underlined cancel link, and the footnote «الوعود متاع غدوة تبان هنا نهار غدوة.» The page filters only today (`getPromiseDayData`), has metrics scheduled/arrived/no_show but no “upcoming” or “overdue” list; no detail sheet for a promise; no reminder status (`notifiedAt` exists in the DB). [promise-card-after-390.png](../screenshots/promise-card-after-390.png) shows the customer panel below the pass, with «وعدك … وعدك» duplicated and «إذا ما جيتش، الهدية تبقى 48 ساعة» — ambiguous about what the promise changes.
- **Wrong:** the owner cannot plan tomorrow (the shop owner's day is not 00:00–23:59); a promise that is not today is invisible until it becomes today; “ألغي الوعد” is an underlined red action next to a primary “record arrival” button; there is no way to see whether the customer got the 60-minute reminder.
- **Hurts:** the shop's no-show rate; the customer who made a promise and gets no reminder; the owner's ability to trust the day list.
- **Fix:** PREMIUM-SPEC §3.2/§10.5: a three-day promise ledger (اليوم / غدوة / بعد) with status filters, the next promise pinned on Today, a detail sheet with hold/reminder/cancel rules, and actions «وصل» / «ما جاش» (no-show allowed only after the slot) / «ألغي» in the sheet, not in the row. Customer copy: one promise card above the actions, one sentence per fact, and a real “what happens if I don't come” line.

#### D6 — The `[WIP]` customer promise panel sits after the pass and duplicates its own label. — **P2** `[WIP]`
- **Evidence:** [promise-card-after-390.png](../screenshots/promise-card-after-390.png): the pass ends, then a bordered card with a 3 px blue seam and «وعدك» then «وعدك اليوم على 5:00 م»، then WhatsApp at y≈730 and clear at y≈960. The panel is not visible in the first viewport; the pass itself has no promise state.
- **Wrong:** the customer's commitment is the second most important object on the card, but it is below the fold and uses a second “card” frame inside the page.
- **Hurts:** promise adoption (the shop's core retention mechanic) and the customer's memory.
- **Fix:** PREMIUM-SPEC §3.9: integrate the promise into the pass (a single 56 px row under the tape: «وعدك: اليوم 17:00 · بدّل/ألغي»), and use the panel only when no promise exists (the “book a promise” state). One card object, not two.

#### D7 — The promise copy ships two Algerian-French register breaks and a typo. — **P2** `[WIP]`
- **Evidence:** [promise-page-390.png](../screenshots/promise-page-390.png): «الوعود متاع غدوة تبان هنا نهار غدوة.» (`[WIP] promises/page.tsx:75-78`; «متاع» is Tunisian, the rest of the product uses «تاع»), and «مسح البحت» in the same block (`t.clear`). [promise-page-390.png] row uses «سجّل الوصول» where the database action is “arrived” and the sheet elsewhere says «وصل».
- **Wrong:** the product's voice changes between screens and between dialects, which is exactly what makes an app feel generated/translated.
- **Hurts:** comprehension for the shop owner and the customer; brand quality.
- **Fix:** PREMIUM-SPEC §11: one voice guide, one dialect (Algerian Darija, MSA for legal text only), one label per action. Add a CI check that no hard-coded owner string exists in page components; all copy goes through `owner.ts` (both locales).

#### D8 — The directory exposes legacy `points` and the detail sheet has no data-provenance. — **P2** `[WIP]`
- **Evidence:** `visitor-detail-sheet.tsx:168-172` renders `data.points`; `visitors/page.tsx:236-239` reads `customer.points`. The focused product has no points UI; the privacy page still promises points (H1). Rows show only “registered on a short date”, no `lastContact`/last outcome at row level in Visitors.
- **Wrong:** a legacy field leaks into a new product; the data shown is not the data needed (last contact, promise, gift state, source).
- **Hurts:** the owner gets a half-true profile; legal copy overstates data use.
- **Fix:** remove points from the focused UI and the privacy text (or keep it in the schema but do not display it). Replace with: first seen, last contact, last outcome, promise, gift state, source (QR/counter). PREMIUM-SPEC §3.6.

---

### E. Claim, recovery and the customer path

#### E1 — A claim error destroys the customer's input and offers no field-level error. — **P0** `[LIVE]`
- **Evidence:** [prod-qa/claim-error-query-ar-390.png](../screenshots/prod-qa/claim-error-query-ar-390.png) shows the generic banner «ما قدرناش نسجلو البطاقة. عاود.» with **empty name and phone**, after the user typed them. `lib/actions/claim.ts:195-205`: `claimFormAction` redirects to `/${locale}/claim?error=…`; the form (`app-claim-form.tsx:29`) does not read `fieldErrors`, and the server component page never repopulates values.
- **Wrong:** the most likely error at the counter (a typo in the phone, an unchecked consent, an expired rate window) throws the customer back to a blank form. On a 4G phone this is a 10-second loop that customers abandon.
- **Hurts:** conversion at the exact moment of capture; the customer's patience; the owner's trust that the QR works.
- **Fix:** PREMIUM-SPEC §10.1: validate client and server; return field errors and keep the entered values; inline error under the field with `aria-describedby`; focus the first invalid field; generic banner only for system failures; a retry must not lose data. No redirect-based form errors.

#### E2 — The claim submit has no pending state and no inline validation. — **P1** `[LIVE]`
- **Evidence:** `app-claim-form.tsx:75-80` is a plain submit button, never disabled, no «جاري الحجز…»; `required`/`minLength` are native only; the consent checkbox is `required` 16 px (`app-claim-form.tsx:72`). In [final-claim-390.png](../screenshots/final-claim-390.png) the button is a 56 px blue slab with no loading state.
- **Wrong:** double taps send twice (the phone-unique path usually absorbs it, but the UI does not know that); native validation bubbles appear in the browser language (French/English) and cannot be styled or read by the page's RTL layout.
- **Hurts:** nervous customer at a counter; staff who have to explain an English browser bubble.
- **Fix:** PREMIUM-SPEC §4.8: real client-side validation with Arabic messages, 20 px consent square, 48 px hit area, disabled + «جاري الحجز…» while pending, `aria-live` error summary. Never rely on the browser's bubble for the only form in the product.

#### E3 — A returning customer is promised a new 48 h gift and shown an old card. — **P1** `[LIVE]`
- **Evidence:** `lib/actions/claim.ts:96-134`: if the phone exists and is not deleted, the action updates consent and returns the existing `publicToken` with **no new voucher**; redirects to `/card/<existingToken>`. The claim page still says «الهدية محجوزة باسمك 48 ساعة» and the button «احجز هديتي». If the old voucher is used/expired, the card shows «انتهت الهدية» / «تم استعمال الهدية».
- **Wrong:** the customer fills the form, waits, and gets a dead card. The one-gift-per-customer rule is real and defensible, but it is never explained before the form.
- **Hurts:** returning customers (the most valuable ones) and the owner's reputation; the customer tells the shop “your QR is broken”.
- **Fix:** PREMIUM-SPEC §10.4: before writing, resolve the phone; render a “welcome back” state with the real gift state and one honest action (e.g. «هديتك السابقة انتهت — نحبسو ليك موعد جديد؟» only if the shop's rules allow). Never promise the same thing to new and returning visitors.

#### E4 — Recovery by phone alone hands the card and its QR to anyone with the number. — **P1** `[LIVE]`
- **Evidence:** `app/[locale]/(store)/card/page.tsx:32-61` + `recoverAction` (`claim.ts:210-241`): full valid phone → set customer session → redirect to the card. No second factor, no name check, no masked confirmation. Rate limit 30/h/IP. The card displays the name, phone and QR (the gift token).
- **Wrong:** knowing or guessing a phone number is enough to take over someone's gift card. In Algerian shops phone numbers are public (WhatsApp, delivery books). The trade-off is understandable, but it is undocumented and unprotected.
- **Hurts:** the customer whose gift is redeemed by someone else; the owner who has to arbitrate.
- **Fix:** PREMIUM-SPEC §10.6: a two-step recovery: full phone → masked confirmation of the name («الاسم المسجل: أ•••ة — هذا أنت؟») → name initial/last-4 of the phone; rate limit per phone and IP; show the card but not the voucher code until confirmed; log recovery events. No OTP, no reset backdoor.

#### E5 — “48 hours” is hard-coded while the owner can change the duration to 1–168 hours. — **P1** `[LIVE]`
- **Evidence:** `settings.voucherHours` is editable (`app-settings-form.tsx:120-122`, `type=number min=1 max=168`), but the customer copy is peppered with literal 48: `owner.ts claim.subtitle`, `offerSubtitle` defaults, claim footer «48h», `poster` body, `today` footer, `promise` copy, and the `48h` stamp in the claim card (`claim/page.tsx:91`). [final-claim-390.png](../screenshots/final-claim-390.png), [prod-qa/claim-fr-390.png](../screenshots/prod-qa/claim-fr-390.png).
- **Wrong:** an owner who sets 24 h or 72 h creates a legal contradiction on the same screen (“48 ساعة” vs a 72 h expiry) and a poster that lies. The promise counts as a 48 h reservation in the policy; the product can silently break it.
- **Hurts:** owner liability and disputes at the counter; customer trust.
- **Fix:** PREMIUM-SPEC §3.5/§10: make 48 h a product constant (`voucherHours` read-only, no editor) in v1, or replace every literal with the setting and recompute all copy. The spec picks fixed 48 h; a different duration is a product decision, not a settings field.

#### E6 — The pass QR is small, has an under-specified quiet zone, and the decorative “crop marks” read as a broken border. — **P1** `[LIVE]`
- **Evidence:** `card/[token]/page.tsx:79-85`: `size-[176px]` QR inside `p-3` white box plus four absolutely positioned 12 px corner spans at `-1px`. The QR is generated with `margin:1` (`lib/qr.ts`), so the quiet zone is ~1 module + 12 px ≈ 3.4 modules (at ~35 modules / 176 px, one module ≈ 5 px). In [final-card-390.png](../screenshots/final-card-390.png) the four corner marks are visually detached from the QR block and look like a rendering artifact.
- **Wrong:** the most important object on the customer's screen is treated as decoration. A 176 px code shown on a dim phone at the counter is at the edge of scanner reliability; the cornermarks add visual noise without adding scanning value.
- **Hurts:** the customer at the counter whose phone is at 20 % brightness; the staff member who has to ask them to zoom.
- **Fix:** PREMIUM-SPEC §10.7: QR block ≥220 px on 390, white field, 4-module quiet zone in the generator, ECC Q, no decorative corner marks (or a single 1 px frame 8 px outside), caption 12/20, and a “brightness” hint. The QR must be the largest single element on the pass after the name.

#### E7 — “مسح البطاقة من الجهاز” is a red underlined link tucked under “copy link”. — **P1** `[LIVE]`
- **Evidence:** `app-card-actions.tsx:54-81`: copy link 44 px, then a form whose submit is a 40 px red underlined text button directly below; clear confirmation is `window.confirm`; after clearing, `logoutCustomerAction` redirects to claim. The same screen shows the install guide above the actions.
- **Wrong:** a destructive action is a peer of a utility action and within thumb reach of “copy”. It has no explanation that the card can be recovered by phone, no recovery reminder, and no undo.
- **Hurts:** the customer who taps it by accident and believes the gift is gone; support load for the owner.
- **Fix:** PREMIUM-SPEC §10.8: move to a secondary “حسابي” area/sheet; label «إخفاء البطاقة من هذا الجهاز (ترجع برقمك)»; 44 px minimum; a two-step confirm with the phone number shown; success state. Never place it next to copy.

#### E8 — The customer has no path after the card: no shop, no address, no promise, no “what next”. — **P1** `[LIVE]`
- **Evidence:** the store layout has only a top bar (`(store)/layout.tsx:26-31`); the card ends with WhatsApp, copy link, clear link, offline note ([final-card-390.png](../screenshots/final-card-390.png)). There is no link to the shop address/map/hours, no “come back by …”, no promise entry point in the shipped build; the only cross-link is the staff key.
- **Wrong:** the customer's journey ends at a QR they already have. The loop the product sells — visit, gift, return — has no return instruction.
- **Hurts:** return conversion; the customer who wants to come back but does not know when/where; the owner who paid for the poster.
- **Fix:** PREMIUM-SPEC §10.9: add a compact “المتجر” block under the pass (address, hours, map link, WhatsApp) and the promise row; keep it one object, no catalog, no tabs. After claim, the pass must answer “what do I do now?” in one glance.

#### E9 — The “10 seconds” claim is not true at 320/390 and the consent/legal block is below the fold. — **P2** `[LIVE]`
- **Evidence:** [final-claim-320.png](../screenshots/final-claim-320.png), [prod-qa/claim-ar-320.png](../screenshots/prod-qa/claim-ar-320.png): the claim card is 762 px tall at 320; the CTA sits below 700 px in a 568–650 px browser viewport; the customer must scroll before they see the button. At 390 the card is 702 px ([measured live](../screenshots/final-claim-390.png) `main section` height 702), so on small phones the promise “10 ثواني” is at best 20.
- **Wrong:** the product advertises speed and hides the action. The hero band (132 px + benefit strip + headline) consumes the first viewport.
- **Hurts:** customers on small/older Android phones, exactly the walk-in audience.
- **Fix:** PREMIUM-SPEC §10.1: at 320×568, both fields and the CTA must be visible without scrolling (compact hero ≤96 px, tighten vertical rhythm, move the benefit strip to a single line). Measure with a real 320×568 browser, not a full-page capture.

#### E10 — Metadata and mixed fragments still speak the old product. — **P2** `[LIVE]`
- **Evidence:** live `/ar/claim` `<title>Carte VIP | MyLife VIP</title>` (French on an Arabic page) and the old marketing description («جرّبها في المعرض، شوف الطبقات…»). Card/claim titles hard-coded French (`claim/page.tsx:10`, `card/[token]/page.tsx:18`). The claim footer shows `48h` in Latin next to Arabic «48 ساعة»; the privacy page still describes points and purchase history (H1).
- **Wrong:** browser tabs, share previews and search results show the wrong language and the wrong product. The small mixed fragments read as translation leftovers.
- **Hurts:** trust and shareability; an Arabic-first product that shows French in the system chrome.
- **Fix:** locale-aware `generateMetadata` for every route, one language per line, `48 ساعة` in Arabic (with `48h` only on the physical poster/tape where it is a mark). See PREMIUM-SPEC §11.

---

### F. Errors, offline and PWA

#### F1 — A bad locale renders Next's default English 404. — **P1** `[LIVE]`
- **Evidence:** live `https://fakarni-gray.vercel.app/zz/claim` → 404, body «404 | This page could not be found.» in English. `/ar/does-not-exist` instead renders the custom `global-not-found`.
- **Wrong:** the app has two 404 systems and one of them is the framework default. A customer who mistypes a link (or an old poster URL with a different locale) sees an unrelated English page with no brand and no way back.
- **Hurts:** the shop's credibility at the exact moment a link is broken; older/less technical users.
- **Fix:** PREMIUM-SPEC §4.6: a single error surface, locale-resolved, with the shop name, «ما لقيناش الصفحة», one primary action (بطاقتي) and one secondary (المتجر), in the page's language. Ensure the root layout catches invalid locales without the default 404.

#### F2 — There are at least four competing 404/offline designs, one of which mixes Arabic and French in one sentence. — **P1** `[LIVE]`
- **Evidence:** live `/ar/does-not-exist` (centred, Arabic with the French sentence «Page introuvable. ارجع…» and a secondary «Carte VIP (français)»); live `/ar/card/AAAAAAAAAAAAAAAA` (the locale not-found, different copy and no French sentence); `/offline.html` (white sheet, blue bar, Arabic + French duplicated with two retry buttons); `/ar/offline` page (old rounded `text-3xl`/`rounded-xl` style, `tracking-[0.18em]`). [prod-qa/notfound-ar-390.png](../screenshots/prod-qa/notfound-ar-390.png) and [prod-qa/card-unknown-ar-390.png](../screenshots/prod-qa/card-unknown-ar-390.png) show a third, non-current design.
- **Wrong:** the app's worst moments are its least designed. A customer who hits a dead end sees a different product each time; the bilingual sentence is a bidi mess and a translation tell.
- **Hurts:** trust and recoverability; support calls.
- **Fix:** PREMIUM-SPEC §4.6: one `ErrorSurface` component (title, one factual sentence, one primary, one secondary, optional support WhatsApp), one `OfflineSurface`, used by the app error boundary, root 404, locale 404 and the service worker fallback. One language per surface; the locale comes from the URL; a French link is a separate line, never inline.

#### F3 — A cold offline navigation to an uncached card can fall through to Chrome's “This site can't be reached”. — **P1** `[LIVE]`
- **Evidence:** [prod-qa/offline-card-uncached-ar-390.png](../screenshots/prod-qa/offline-card-uncached-ar-390.png) shows exactly that English Chrome error for `/ar/card/ZZZZ…`, while [prod-qa/offline-fallback-fr-claim-cold-390.png](../screenshots/prod-qa/offline-fallback-fr-claim-cold-390.png) and [prod-offline-fallback-390.png](../screenshots/prod-offline-fallback-390.png) show the fallback working after prewarm. The shipped service worker fallback chain (`networkFirst`) throws if the fallback cache entry is missing and the SW was not yet activated.
- **Wrong:** offline is not a designed state; it is whatever the network stack does. A customer who installed the card and opens it in the shop basement gets a browser error in English.
- **Hurts:** the core promise “بطاقتك تخدم بلا شبكة”; the shop's confidence in the PWA.
- **Fix:** PREMIUM-SPEC §4.6/§12: precache `/offline.html` and a minimal app shell during install; if the fallback is missing, return a synthetic `Response` (never throw); cache each card page and its QR on every visit; show a `Cache-Control` age line when serving stale. Test: install, airplane mode, force-stop, cold open, at 320 and 390.

#### F4 — Admin pages are cached with PII for 24 h, without a staleness banner, and the cache survives the `[WIP]` auto-lock. — **P1** `[WIP]`
- **Evidence:** `[WIP] public/sw.js` adds `networkFirstAdmin` with `ADMIN_TTL_MS = 24*60*60*1000` and no UI indicator; `admin-auto-lock.tsx` calls `lockAdminAction()` only. The store layout gets an online/offline banner in `[WIP]`; the admin layout gets one too (`[WIP]`), but no “this data is from 09:12” line.
- **Wrong:** cached People/outcomes can be served to an unlocked screen, and after lock the HTML remains in the Cache API. The owner can act on 24-hour-old data believing it is live.
- **Hurts:** data protection and operational decisions (calling someone already handled).
- **Fix:** cache only a read-only “today snapshot” with a visible «آخر تحديث 09:12» line; never cache the visitor directory or exports; clear `ADMIN_CACHE` in the same `lockNow()` path; disable outcome/delete/export actions offline with an explicit «بلا شبكة — ما نسجلوش» state.

#### F5 — Error boundaries are duplicated and one mixes languages in a single sentence. — **P2** `[LIVE]`
- **Evidence:** `app/error.tsx:16` «Une erreur est survenue. عاود المحاولة.» — Arabic and French in one line; `app/[locale]/error.tsx`, `(store)/error.tsx` and `admin/(protected)/error.tsx` each have their own copy and slightly different actions (store error says «تعذر تحميل البطاقة» even on the claim page). None exposes an error digest/support reference.
- **Wrong:** four error experiences, one of which reads like a machine translation. There is no way to correlate a failure with a support request.
- **Hurts:** owner support calls; the brand at its worst moment.
- **Fix:** one error component with locale-aware copy, a short digest code (“المرجع: 8F2A”) for support, a primary retry and one way back, and no language mixing. Log the digest to the server; never show stack traces.

#### F6 — The static offline page is a bilingual duplicate with two competing CTAs and the wrong brand. — **P2** `[LIVE]`
- **Evidence:** live `/offline.html`: white sheet with a blue bar, «MyLife VIP» in 11 px, the Arabic block with «عاود المحاولة», a dashed divider, then the full French block with «Réessayer». The retry always goes to `/ar/claim` (or `/fr/claim`), not to the page the customer was on.
- **Wrong:** both languages are forced on every user; the brand is the platform, not «ماي لايف ماتريس»; the action can loop back to the same offline page.
- **Fix:** PREMIUM-SPEC §4.6: a single-locale offline page; the retry re-requests the current URL; a secondary «بطاقتي» link; the shop's name, not the platform's; no duplicate language block. The in-app offline banner is a single 36 px line, not a page.

#### F7 — The manifest makes the customer claim the owner's entry point. — **P2** `[LIVE]`
- **Evidence:** `app/manifest.ts:10` `start_url:"/ar/claim"`; name «MyLife VIP — فكرني» (platform + brand mixed); description mixes Arabic and French; shortcuts both open admin URLs for an app installed by customers.
- **Wrong:** a shared manifest for two very different users. The owner's launch path is a customer page; the customer's app icon is named after the platform.
- **Hurts:** daily owner habit; customer clarity.
- **Fix:** a `/start` resolver (session → admin Today; lock → PIN; else claim) and a manifest with the shop brand, a single language for the description, and shortcuts that match the install context (`?src=owner`). See PREMIUM-SPEC §12.

#### F8 — There is no update/offline action policy; server-action buttons look alive offline. — **P2** `[WIP]`
- **Evidence:** `sw.js` handles `SKIP_WAITING` and `CLEAR_ADMIN` messages but no UI sends `SKIP_WAITING`; outcome/delete/PIN buttons are regular submit buttons with no offline/disabled state; a failed server action has no visible feedback beyond the spinner ending.
- **Wrong:** the app can run an old shell for days; tapping «شرا» offline does nothing perceivable and may be repeated.
- **Fix:** PREMIUM-SPEC §4.6/§12: an update chip («نسخة جديدة — نحدّث?») with `skipWaiting`; server-action buttons disabled + explanatory line when `navigator.onLine === false`; a single retry path; a build/version stamp in Settings → حول.

---

### G. Design system, typography, accessibility, and slop

#### G1 — Three visual languages coexist in the live product. — **P1** `[LIVE]`
- **Evidence:** paper system in [final-claim](../screenshots/final-claim-390.png), [final-card](../screenshots/final-card-390.png), [final-today](../screenshots/final-today-390.png); but the recovery page uses `rounded-[1.5rem] shadow-sm` and a 10 px uppercase tracked eyebrow (`card/page.tsx:32-33`); `print-button.tsx:10` is `rounded-xl bg-primary`; the scan error is `rounded-xl` (`scan/page.tsx:103`); the gift/status pill on the scan result is `rounded-full` (`counter-customer.tsx:85`); the poster QR box is `rounded-2xl` (`poster/page.tsx:47`); the setup progress bars are `rounded-full` (`app-setup-form.tsx:52-53`); the `[WIP]` center key has a shadow and a ring.
- **Wrong:** the product reads as a collage of three generations. The paper concept only works if nothing else is allowed to be a rounded SaaS card.
- **Hurts:** the premium claim; every screen where a customer sees a different app.
- **Fix:** PREMIUM-SPEC §7.3: radius by material only — 4 px paper, 0 px controls, 12 px scan key (if any), 16 px sheet top, 2 px stamps; no other radius. No shadows except the sheet's 1 px top rule. Remove every old primitive by replacement, not by restyling.

#### G2 — Typography is the loudest slop signal. — **P1** `[LIVE]`
- **Evidence:** 10 px labels and 11 px meta throughout (`app-pin-form.tsx:28`, `today/page.tsx:37`, `visitor-detail-sheet.tsx:138`, footer meta); `font-bold` (700) is used while only 400/600 are loaded (`layout.tsx:13-19`), so the browser synthesises bold (recover h1, scan h1, poster h2, errors); `tracking-[0.12em]/[0.18em]` on Latin and on the `[WIP]` poster eyebrow; `font-mono` for voucher codes despite the design system banning it (`counter-customer.tsx:120`, `visitor-detail-sheet.tsx:207`).
- **Wrong:** fake bold, tracked uppercase eyebrows and monospace “data” are the three most recognisable generated-UI tells. Arabic with letter-spacing also breaks the joined script.
- **Hurts:** perceived quality; Arabic legibility.
- **Fix:** PREMIUM-SPEC §7.2: one family, weights 400/600 only (no `font-bold`), a fixed 9-step scale, no tracking on Arabic, no uppercase Latin eyebrows, tabular numerals for numbers, no monospace. Add an ESLint/tailwind check for `font-bold`, `tracking-`, `font-mono`, and arbitrary `text-[10px]`.

#### G3 — Some meta text fails contrast. — **P1** `[LIVE]`
- **Evidence:** `text-muted-foreground/80` is used for 11–12 px footers/hints (`today/page.tsx:149`, `admin/page.tsx`, `card` notes). `#5B5F6F` at 80 % over `#ECEDE8` computes to `#787B87` → **3.58:1**, below WCAG AA 4.5:1 for normal text. `#5B5F6F` on Chalk at 100 % is 5.39:1 (passes); on Paper 5.95:1.
- **Wrong:** exactly the smallest, least important-looking copy is the least readable — on a phone, in a shop, at 45+.
- **Hurts:** older owners and customers; accessibility compliance.
- **Fix:** never lower the alpha of already-muted text below 100 % for <18 px; use the full `muted-foreground` (5.39:1) or `foreground/75` (contrast measured ≥7). The minimum text size in the owner UI is 12 px; 11 px only for tabular metadata with full contrast. PREMIUM-SPEC §7.2.

#### G4 — Touch targets, focus states and ARIA are inconsistent. — **P1** `[LIVE]`
- **Evidence:** claim inputs `focus:ring-0` (only the bottom border changes; `app-claim-form.tsx:48,65`); Today actions are 44 px not 56; the clear-card link is 40 px (`app-card-actions.tsx:78`); the claim consent is a 16 px box; the outcome disclosure and four outcome buttons have no `focus-visible` class; many `aria-label`s are missing on icon-only controls outside the top bar; the `[WIP]` sheet has no focus trap/ESC (D4); no `aria-invalid`/`aria-describedby` because there are no inline errors.
- **Wrong:** a counter app used one-handed, often by someone who is not a power user, is the wrong place to be stingy with hit areas and keyboard affordances.
- **Hurts:** accessibility and error rate; staff with bigger fingers or older eyes.
- **Fix:** PREMIUM-SPEC §7.7: 56 px primary actions, 44 px minimum for every other control, 48 px inputs, 20 px consent; 2 px visible focus ring with 2 px offset on every control; `aria-invalid`, `aria-describedby`, `role="alert"` for errors; keyboard-operable sheets; test with a keyboard and a screen reader.

#### G5 — Dead theme tokens, dependencies and components remain. — **P2** `[LIVE]`
- **Evidence:** `app/globals.css` still defines a full `.dark` block, chart/sidebar/toast/caret/skeleton tokens and keyframes, two `--font-heading` declarations, while only the paper tokens are used; `package.json` carries `@base-ui/react`, `@daypicker/react`, `class-variance-authority`, `tw-animate-css`, `jsqr`, `qrcode` for a paper UI (some are legitimately used by admin, some are residue), and the old `components/ui` layer is gone.
- **Wrong:** every unused token is a temptation to use the old language again; every unused dependency is bundle and audit surface. This is what “vibe-coded” looks like in the codebase.
- **Fix:** delete unused tokens/keyframes and unused deps; keep only the paper tokens, one `--font-heading`; add a check that the production CSS contains no dark/chart/sidebar selectors. The design system is part of the product, not just the screens.

#### G6 — The copy voice is unstable and contains concrete typos. — **P1** `[LIVE]`
- **Evidence (exact strings):** live login «رمز PIN **متاع** المتجر» (Tunisian; the rest uses Algerian «تاع»); «ابقني داخلاً 30 يوم» (MSA amid Darija); UI «نوافق على تواصل المتجر معي بخصوص هديتي.» (MSA) next to «احجز هديتي» (Darija); `[WIP]` «مسح **البحت**» (promise filter clear label), «**تولّد** تلقائياً» (new-visitor subtitle; should be «تتولّد»), «الوعود **متاع غدوة** تبان هنا نهار **غدوة**» (Tunisian + dialect), «زوار **جدد**» vs the dictionary's «زوار اليوم», «هدايا استُعملت» vs singular «استعمل الهدية»; global 404 «Page introuvable. ارجع لبطاقتك…» (two languages in one sentence).
- **Wrong:** the app cannot decide whether it speaks MSA, Algerian Darija or Tunisian. Every switch is a reminder that the copy was not written by a person with a product voice.
- **Hurts:** comprehension and trust; the shop owner showing the app to a customer.
- **Fix:** PREMIUM-SPEC §11: one voice (Algerian Darija for actions/status; MSA only for legal/security), one label per state, a copy register with exact approved strings, and a CI check that page components do not hard-code owner copy. Fix every item above by replacing the string, not by translation.

#### G7 — Bilingual inputs and desktop grid break. — **P2** `[LIVE]`
- **Evidence:** [settings-fixed-390.png](../screenshots/settings-fixed-390.png): the French subtitle field shows «deau réservé 48 h, sans remise sur le prix» — the beginning of the value (`Votre ca…`) is clipped in the RTL layout, with no `dir="auto"`, no wrap, no tooltip. The same form uses `sm:grid-cols-2` inside a 480 px shell: at viewport ≥640 px each field becomes ~216 px inside a 448 px column, so long French names/addresses are clipped. `app-settings-form.tsx:52,86`.
- **Wrong:** bilingual content — the whole point of the shop — is placed in a layout that cannot display it. The owner cannot proof the French side of the poster/claim copy.
- **Fix:** inputs and textareas that carry bilingual content get `dir="auto"` and `text-start`; one column inside the 480 px shell regardless of viewport (drop `sm:grid-cols-2`); a “عرض كامل” / character counter for long bilingual fields; preview the customer-facing result next to the field.

#### G8 — The shell padding and safe area are accidental, not specified. — **P2** `[LIVE]`
- **Evidence:** two competing sources of bottom padding at `f4f9188`: `.app-shell` sets `padding-bottom: env(safe-area-inset-bottom)` while the layout also sets `pb-20`; the result depends on utility order. The nav is `h-16` (64 px) + safe area. In `[WIP]` the fix is hard-coded in the layout (`pb-[calc(5rem+env(safe-area-inset-bottom)+1.5rem)]`) while the new 5-tab bar is 72 px → the constant `5rem` no longer means the bar height.
- **Wrong:** a shell whose most important clearance (the bottom nav) is a magic number repeated in two places will break the next time the nav grows.
- **Fix:** PREMIUM-SPEC §7.3: one CSS variable `--owner-nav-h: 64px` (or 72), one rule `padding-bottom: calc(var(--owner-nav-h) + env(safe-area-inset-bottom) + var(--space-4))`, used by every owner screen and tested at 320, 390, iPhone notch. The nav height must be a token, not a Tailwind literal in the layout.

#### G9 — Motion is decorative in a utility app. — **P2** `[LIVE]`
- **Evidence:** `active:scale-[0.99]` on setup/scan/center-key buttons; `transition-[inset-inline-start] duration-500` in the pass tape (a layout property, 500 ms); the `[WIP]` center key adds `transition-transform active:scale-[0.97]`; global `animate-pulse` skeletons; no motion tokens.
- **Wrong:** scale-on-press and layout transitions are website gestures, not native utility behaviour; the tape animation makes the most factual object on the screen feel like a loading bar.
- **Hurts:** perceived speed and native feel; low-end phones where layout animation janks.
- **Fix:** PREMIUM-SPEC §7.5: no scale; press = background/colour at 90 ms, release 140 ms; the tape marker jumps, never animates; sheets 240 ms transform/opacity; route changes instant; the only orchestrated moment is claim → pass. Respect `prefers-reduced-motion`.

#### G10 — The evidence set mixes three products, so design regressions cannot be reviewed. — **P2** `[LIVE]`
- **Evidence:** `docs/screenshots/admin-dashboard-ar.png` (old dashboard with chart, KPIs and posters), `setup-live.png` (green/rounded old setup), `home-ar-mobile.png`/`product-ar-mobile.png` (old catalog) sit next to the current `final-*` and `prod-qa` files. Some `prod-qa` error captures predate `f4f9188` (the custom 404 they show no longer matches the live page). The new `[WIP]` captures (`poster-fixed`, `settings-fixed`, `promise-*`) are untracked.
- **Wrong:** a reviewer cannot tell what shipped, what is WIP and what is archaeology. This is how regressions get missed and how a premium review gets discredited.
- **Fix:** `docs/screenshots/README.md` with a generation column and capture date; move old sets to `archive/`; name files by route + state + viewport + build SHA; re-capture the shipped set after `f4f9188`; include poster and settings shots (the two the owner complained about) in the named evidence set.

#### G11 — Lists have no designed loading, error or empty states beyond one sentence. — **P2** `[LIVE+WIP]`
- **Evidence:** shipped Today has a skeleton only at the route level (`admin/(protected)/loading.tsx`, generic 4 bars, `animate-pulse`) and one empty state (`page.tsx:80-88`). There is no “error inside the list”, no “showing X of Y”, no “loading more”, no “offline snapshot” state. `[WIP]` adds `aria-live` and several empty states but no loading-more or error-per-list.
- **Wrong:** a premium operational screen tells you what it is doing and how fresh the data is. This one either shows data or nothing.
- **Fix:** PREMIUM-SPEC §4.6: every list has `loading` (reserved rows, not shimmer), `empty-no-data`, `empty-filter`, `empty-search`, `error-retry`, `offline-snapshot (age)`, `loading-more`, `end-of-list`. One component, exact copy, no full-screen skeleton.

#### G12 — There is no success/undo feedback for writes. — **P2** `[LIVE]`
- **Evidence:** `markOutcomeAction` calls `refresh()`; the row updates or disappears with no confirmation and no undo. Settings save swaps the button label only. Delete redirects. The `[WIP]` sheet uses a toast-less approach entirely.
- **Wrong:** when a tap deletes a row from the queue, the owner cannot tell whether it worked or vanished by accident; when it fails, nothing says so.
- **Fix:** PREMIUM-SPEC §4.5/§4.7: exactly one 4 s undo snackbar above the nav after any write; a 1-line success confirmation for settings (not a toast library); destructive actions show a success screen with what was deleted and, where possible, undo. No confetti, no stacked toasts.

---

### H. Product truth, privacy, and data

#### H1 — The privacy page describes a different product. — **P1** `[LIVE]`
- **Evidence:** live `/ar/privacy`: «نجمعو … تاريخ الميلاد اختياري»، «نعطيوك **نقاطك**»، «سجل الهدايا و**النقاط** و**المشتريات**»، «نحسبو **النقاط** وهدايا **الإحالة**»، «نصائح العناية والعروض الموسمية». These come from `lib/i18n/ar.ts:128,156-174,196-212`. The focused product has no points UI, no purchase history, no referral flow, no seasonal marketing, and no birthday collection in the claim form.
- **Wrong:** the shop publishes a privacy notice about data and processing it does not do, while omitting the data it does keep (source, consent, outcomes, promise). In a customer-facing legal page this is not a copy nit.
- **Hurts:** the shop's legal exposure; customer trust; the owner if a customer asks “what points?”.
- **Fix:** PREMIUM-SPEC §11.3: rewrite the privacy notice from the schema: name, phone, locale, consent, visit date, gift state, outcome log, promise; purpose; retention; deletion method; WhatsApp contact. Remove points/birthday/referrals or ship the features. Add a last-updated date and the shop's legal name.

#### H2 — Export and deletion are buried, raw, and without retention. — **P1** `[LIVE]`
- **Evidence:** the CSV export is the last section of a 2,244 px Settings form at `f4f9188` (`settings/page.tsx:60-76`), only reachable by scrolling; `api/export/contacts` returns every customer's name, phone, consent, stage, voucher code and outcome with `cache-control: no-store` but no password/expiry. Delete exists only in Scan/visitor sheet; there is no “delete all” and no retention statement.
- **Wrong:** the legally required actions are the hardest to reach and least explained; the export is an unencrypted file that lands in the phone's download folder.
- **Fix:** PREMIUM-SPEC §3.5 (Settings → البيانات): a dedicated page with “صدّر CSV” (file name includes date), a one-line explanation of what is included, retention (48 h gift, 180-day customer session, when data is deleted), and deletion instructions/flow per visitor. Consider a passphrase-zipped export only if the owner asks; at minimum warn that the file contains personal data.

#### H3 — Outcome semantics and the return metric are not defined for the owner. — **P1** `[LIVE]`
- **Evidence:** the UI offers «تم التواصل / رجع / شرا / ما رجعش / استعمل الهدية»; the DB stores `contacted`, `returned`, `bought`, `lost`, `gift_used`; the footer claims «آخر 30 زائر مكملين: X رجعو (Y%)» but counts `gift_used` as a return (`today.ts:59-69`). There is no definition anywhere in the UI or a help line.
- **Wrong:** the owner is asked to record data whose meaning is not defined, then shown a percentage computed with a different definition. In a shop where “returned” and “bought” are the money events, this is the difference between a useful tool and a toy.
- **Fix:** PREMIUM-SPEC §6.2: a one-line definition under the metric («رجع = زار مرة أخرى بعد أول زيارة؛ شرا = شراء مسجل») and in Settings → حول. Count only `returned`/`bought`; show `gift_used` separately. Never show a percentage below 10 completed visitors (show «نجمعو — 4/10»).

#### H4 — The owner cannot correct a mistake. — **P1** `[LIVE]`
- **Evidence:** terminal outcomes (`returned`, `bought`, `lost`) block further terminal writes (`lib/actions/outcomes.ts:48-58`) and there is no UI to remove/void an outcome; delete removes the whole customer; `gift_used` cannot be undone. The audit log exists (`auditLog`) but is not visible.
- **Wrong:** one mis-tap permanently changes the customer's state and the shop's numbers; the only correction is deleting the customer, which destroys history.
- **Fix:** PREMIUM-SPEC §4.5: every write returns an undo token; the visitor sheet shows the timeline with a «تراجع» on the last action (authored, time-stamped); a correction is a compensating event, never a delete. Show the actor/time on every row.

---

## 3. What is already right and must not be broken

Not compliments; these are the assets to protect while fixing the findings:

- The **paper object** idea (ticket, sewn label, ledger, tape) is distinctive and locally rooted; do not replace it with a generic SaaS kit.
- The **48-hour gift / one QR / one follow-up queue** loop is coherent and cut down; do not re-add the catalog, dashboard, points or campaigns.
- The **Chalk/Paper/Ticking Blue/Ticker Red/Brass** palette is measured and works; do not introduce gradients or dark mode.
- The **Arabic-first, French-toggle** decision and the single IBM Plex family are correct.
- The **480 px app column** is right for this product; do not build a desktop marketing layout.
- **Server Components by default**, Server Actions with Zod, and the small client islands are the right architecture; keep the client weight for fixes (sheet a11y, search) under control.
- The **no-OTP / no-PIN-reset** trade-off is a product decision; never add a reset backdoor to solve a support problem.

## 4. Fix order (the only sequence that works)

1. **Stop the data leak and the print loss:** A1, A3, A4, B1, B2, B3, C9.
2. **Make the loop safe:** C4, C6, E1, E3, C12, E5, E4.
3. **Make the owner's day:** C1, C2, C3, C7, D1–D5 (with the spec's patterns), G1, G2.
4. **Make the surfaces premium:** E2, E6–E9, F1–F7, G3–G12, H1–H4.
5. **Only then** consider P3 polish. Shipping a prettier poster before B1 is fixed is waste.

## 5. Acceptance gate for this critique

The product may call itself premium only when:

- all P0 findings are closed on the live URL, not in a branch;
- `PREMIUM-SPEC.md` §13 passes 20/20 on the production build at 320×568 and 390×844, Arabic and French;
- the poster has been printed on A4 at 100 %, tested with three phones at three distances, and signed off by the owner;
- an iPhone with a home indicator and a 3-year-old Android both go through: install → claim → pass → promise → lock → PIN → Today → search → detail → outcome → undo;
- a customer with a mistyped phone keeps their name and sees the error inline; a returning customer sees the truth; a customer without network sees a designed offline surface, never Chrome's error page.

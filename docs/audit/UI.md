# UI/UX audit — current app + coming minimal native shell

**Snapshot:** branch `focus/vip-loop`, HEAD `b51f8f8`, working tree **dirty with an in-flight rewrite** to the minimal app (`components/app/*`, `components/admin/app-*`, `lib/i18n/owner.ts`, `lib/db/queries/today.ts`, `lib/actions/outcomes.ts`, deletions of storefront/admin modules). Tree was changing while this audit ran: `git status` went from 23 to 87 entries between 07:48 and 07:55 Africa/Algiers (2026-12-11), and `drizzle/0001_green_callisto.sql` (outcomes table) appeared at 07:53. New-shell screenshots were captured at 07:55–07:56 (`docs/screenshots/focus-{claim,card,scan,today}-ar.png`) from a **dev server** (Next dev overlay "1 Issue" visible), so they are useful for layout evidence but not a production baseline. Findings were verified against the tree at **~07:55**; line numbers can drift, component/function names are the stable anchor. `pnpm typecheck` passed on this snapshot (exit 0), so nothing below is an obvious compile break.
**Scope:** no app code changed. Only this file written. Storefront/admin still present in `docs/screenshots/` and `docs/design/evidence/*.png` are from the **previous** build (HEAD / live `fakarni-gray.vercel.app`), not the WIP minimal shell; they are still used for a few cross-cutting/native-feel findings and for measured baselines. Every finding below marks its evidence type.
**Spec reference:** `docs/business/CORE.md` (the focused app: 2 admin screens, claim→card loop, kill list) and `docs/business/METRIC.md` (the one number: 48-hour return rate). These two documents are treated as the product truth for "coming minimal native app" severity decisions.
**Severity:** P0 = blocks ship or makes the core loop false; P1 = core-loop friction or spec violation users will hit; P2 = real usability/accessibility/state bug; P3 = polish/consistency. No code was executed on a device, so "Test" steps are the verification each fix needs.

---

## P0 summary

| ID | Finding | Evidence |
| --- | --- | --- |
| UI-01 | **Setup cannot be completed**: 2-step form unmounts step-1 fields, final submit sends no phone/PIN. | `components/admin/app-setup-form.tsx` (step state L42; step-1 fields only in `step === 1` branch L62–110; submit in step 2 L156), `lib/actions/setup.ts:67,83,88-92` |
| UI-02 | **Staff-keyed capture + "send card on WhatsApp" handoff is missing** — the CORE loop's steps 1–3 have no UI. | `app/[locale]/admin/(protected)/page.tsx` (Today has no add-visitor action), `lib/actions/claim.ts:162` (public claim creates a *customer* session on the phone that submits it), `docs/business/CORE.md:100-102,188` |
| UI-03 | **Owner data export/delete is gone from both UI and API**, contradicting the explicit "kept deliberately" list and `AGENTS.md`. | deleted `app/api/export/{backup,contacts}/route.ts`; new `app/[locale]/admin/(protected)/settings/page.tsx` has shop/offer/PIN only; `docs/business/CORE.md:178`; `AGENTS.md` Rules ("must be exportable and deletable") |
| UI-04 | **The Today number is not the agreed metric and ignores the no-% rules** — always shows a percentage, including 0% at n<10, which is named as owner-abandonment trigger #3. | `lib/db/queries/today.ts:165-175` (30-day window, `returned30/captured30`), `app/[locale]/admin/(protected)/page.tsx:56-62`, `docs/business/METRIC.md:11,17-23,63,190` |

> During the audit `drizzle/meta/_journal.json` + `drizzle/0001_green_callisto.sql` were added (07:53); before that the new `outcomes` table used by Today/Scan had **no migration**. Re-verify `pnpm db:migrate` on a clean database and open Today + Scan as the first pre-ship check.

### UI-01 · P0 · Setup cannot be completed
**Evidence:** [C] `components/admin/app-setup-form.tsx` (step state L42; step-1 fields, including phone/PIN, are only rendered in the `step === 1` branch L62–110; the only submit button is in the step-2 branch L156; step 1's "Save" is `type="button"` L107 and performs no validation) → `lib/actions/setup.ts:67` reads `phone`/`whatsapp` from FormData, `:83` returns generic `invalid_setup`, `:88-92` would return `invalid_phone`/`pin_format`.
**Wrong:** On the final submit the step-1 inputs are unmounted, so their values are not in the FormData. The action gets an empty phone (and empty PIN) and fails with "راجع الحقول" on step 2, with no field highlighted. Going back to step 1 also remounts uncontrolled inputs with `defaultValue` from server props, so typed edits are lost. First-run setup is blocked.
**Fix:** Keep both steps in the DOM (hidden) or lift draft values into a single `useState`/`FormData` snapshot, validate step 1 before advancing, and submit all fields once. Split into two server actions if the intent is "save step 1, then step 2", but then persist step 1 before navigating.
**Test:** Fresh DB → `/ar/setup?key=…` at 390×844: type shop/phone/PIN, Next, edit gift fields, submit → shop row created with the typed phone/PIN and `offerTitleAr`; go back after editing step 1 and verify values are retained; repeat in fr.

### UI-02 · P0 · Staff-keyed capture and card handoff are missing
**Evidence:** [C] `app/[locale]/admin/(protected)/page.tsx` (Today header has Scan/Print/Settings only — no "+ زائر"), `lib/actions/claim.ts:162` (public claim writes a **customer** session cookie on the submitting device via `createCustomerSession`), `app/[locale]/(store)/claim/page.tsx` (public form is the only capture UI); [SPEC] `docs/business/CORE.md:100-102` (staff ask name+phone at end of conversation; tap to send card on WhatsApp), `CORE.md:188` (capture >20 s on Saturday is the #1 abandonment trigger), `METRIC.md` unit = claim.
**Wrong:** The only way to create a visitor is the customer-facing claim page. On a shared counter phone this (a) requires handing the phone to the customer, (b) makes the counter phone hold the last customer's session (later `/claim` visits redirect straight back to that customer's card, and the next customer cannot claim without clearing it), and (c) has no "send the card link to this customer's WhatsApp" action. The CORE loop's primary path does not exist.
**Fix:** Add a staff "add visitor" flow on Today (name + phone + consent, `customerId` result), create the card without creating a customer browser session on the staff device, and show a one-tap "send card on WhatsApp" (`wa.me/<customer phone>?text=<card URL>`) with a visible "sent / not sent" state. Keep the public claim form as the customer/QR fallback.
**Test:** On one counter phone: add visitor A, send card to A's WhatsApp, then add visitor B — no redirect to A's card, no customer cookie on the device; A's card opens on A's phone; staff can repeat 5 captures in 2 minutes.

### UI-03 · P0 · Owner export/delete was deleted
**Evidence:** [C] deleted `app/api/export/backup/route.ts` + `app/api/export/contacts/route.ts`; new settings page (`app/[locale]/admin/(protected)/settings/page.tsx`) contains only shop/offer/PIN/poster; no delete-customer UI remains after `admin/customers/*` was deleted; [SPEC] `docs/business/CORE.md:178` lists "owner-only data export/delete (required by AGENTS.md)" as deliberately kept; `AGENTS.md` Rules ("Anything involving customer data must be exportable and deletable by the owner").
**Wrong:** The owner cannot export or delete customer data from the app, which is both a product-rule violation and the answer to the "my customers' numbers are on someone else's server" objection (`CORE.md:199`). Keeping the routes without UI would still be undiscoverable; deleting them is a data-rights regression.
**Fix:** Restore a minimal owner-only "البيانات" section in Settings: one JSON/CSV download of customers + outcomes + vouchers, and a delete action for a single customer (by scan/phone lookup, with confirm + type-name guard) plus "delete all data" behind PIN re-entry. Server actions must `requireAdmin` + rate-limit; no marketing `.vcf`.
**Test:** As owner: export → file contains only current customer fields; delete a customer → card/outcomes/vouchers gone, other rows intact; as unauthenticated user the endpoints 401/redirect; axe/keyboard pass on the delete confirm.

### UI-04 · P0 · The Today number is not the METRIC number and the no-% rule is ignored
**Evidence:** [C] `lib/db/queries/today.ts:47-59,85-90,165-175` — denominator = customers created in the last 30 **days**; numerator = `outcomes` rows with `returned|bought` for any customer in 30 days; no completed-48h cohort, no same-visit (<60 min) exclusion, no test-phone exclusion, `gift_used` not counted; `app/[locale]/admin/(protected)/page.tsx:56-62` always renders the percentage; [S] `docs/screenshots/focus-today-ar.png` shows **`0%` with `0/5`** under the KPI tiles; [SPEC] `docs/business/METRIC.md:11,17-23` (rolling last **30 completed claims**) and `:23,63,118,190` (no % below 10, "مؤقت" 10–29, hide the number under 10).
**Wrong:** The owner reads a 0% on day 2 (five test claims) — the exact signal named as abandonment trigger #3 ("shows a low number with no context, reads it daily, stops opening Today"). The definition also drifts from the promise, so a healthy 20% could never appear.
**Fix:** Implement the METRIC query literally: cohort = last 30 claims where `claim_time + 48h <= now`, exclude claims closed <60 min and the flagged test phone, numerator = `returned|bought|gift_used` recorded 60 min–48 h after claim; return `{r, n, pct, provisional, collecting}`. In the UI: counts only for n<10, count+`مؤقت`% for 10–29, headline for ≥30; never show 0% as a headline. Unit-test the SQL/JS with fixtures (n=0, 5, 10, 30, >100% attempt).
**Test:** Fixtures: n=5 → "0 رجعو من 5، نجمعو — باقي 5 زوار", no %; n=12 → count + "مؤقت"; n=35 → count + % muted at the bottom; a same-visit purchase within 60 min never enters the cohort; an outcome at 49 h does not count.

---

## A. Mobile 320/390, RTL/bidi, touch, focus, forms, error association, empty/loading/offline/expired

### UI-05 · P1 · Card "back" is a dead end / loop
**Evidence:** [C] `app/[locale]/(store)/card/[token]/page.tsx:49-51` (`back` → `/${locale}/claim`); `app/[locale]/(store)/claim/page.tsx` redirects to `/card/<token>` whenever a customer session exists (verified in the file: session check near the top of `ClaimPage`).
**Wrong:** Tapping "رجوع" on the card navigates claim → redirect → same card, with a page load, no visible change. There is no route for "back" once a customer is on their card.
**Fix:** Drop the back link on the card (replace with "نسخ رابط البطاقة"/shop WhatsApp), or point it at a real destination; if the intent is account switching, use the explicit "مسح البطاقة" action. Keep claim's auto-redirect only for entry from a QR/link.
**Test:** Open card, tap back: page must not reload onto itself; browser back stack must not trap.

### UI-06 · P1 · Consent can be skipped although the copy says it is an agreement
**Evidence:** [C] `components/app/app-claim-form.tsx:76` (checkbox has no `required`), `lib/actions/claim.ts:38` (`consent: z.boolean()`) and `:118` (`whatsappOptIn: data.consent`); [SPEC] `docs/business/CORE.md:90` (consent is a stored data point).
**Wrong:** Submit works with the box unticked; the card is created with no opt-in, while the label ("نوافق على تواصل المتجر معي…") reads like a required acceptance. This is a consent/legal inconsistency and it also affects the owner's WhatsApp script.
**Fix:** Make consent required (`required` on the input; `z.literal(true)` or `.refine(v => v)` server-side; inline error tied to the checkbox), or relabel it clearly as optional with per-choice consequences. Add the error message id + `aria-invalid` to the checkbox wrapper.
**Test:** Submit with consent unticked at 390×844: form must block with a visible, associated error and not create a customer; with consent ticked, DB `whatsappOptIn=true`, `consentAt` set.

### UI-07 · P1 · Outcome taps can be mis-hit and cannot be undone
**Evidence:** [C] `components/admin/today-actions.tsx:44-90` (five 40 px buttons in one wrapping row, all fire immediately), `components/admin/counter-customer.tsx:111-124`; [SPEC] `docs/business/METRIC.md:120` ("tapping a person is how outcomes are recorded", "no outcome is editable after 24h without the owner PIN") and `:38` (open-then-tap is the anti-gaming guard).
**Wrong:** `رجع/شرا/الهدية/ضاع` are one tap on Today rows without opening the person and without confirm/undo; `ضاع` and `استعمل الهدية` permanently mutate state (the gift is consumed). A thumb slip on a busy counter silently loses a visitor or a gift. Buttons are 40 px (<44 px minimum); five in a row wrap 3+2 on 390 px and 2+2+1 on 320 px.
**Fix:** Keep Today rows as summary + "افتح" (person screen); put outcomes on the person screen (matching CORE), make destructive outcomes confirmable/undoable for a short window, and give all controls ≥44 px with `min-h-11`. Add an "undo" toast or a 24h edit path gated by owner PIN.
**Test:** On a 320×568 device, tap each action with the side of the thumb; no accidental state change without a confirmation; after closing and reopening Today the state matches; undo works within the allowed window.

### UI-08 · P2 · Expired vouchers read "باقي انتهت" in the Today list
**Evidence:** [C] `app/[locale]/admin/(protected)/page.tsx` row renders `` `${copy.card.expires} ${expiresLabel}` `` where `expiresLabel = remainingHoursLabel(...)`; `lib/domain/time.ts:126-139` returns `"انتهت"` / `"Expiré"` for `remaining <= 0`; `copy.card.expires` is "باقي"/"Reste".
**Wrong:** Rows whose voucher expired show `باقي انتهت` ("remaining expired"), and the same prefix is injected into the prefilled WhatsApp text in `today-actions.tsx:31-32` ("محجوزة حتى انتهت").
**Fix:** Branch on state: `expiresLabel` must carry its own verb ("تنتهي بعد 3 ساعات" / "انتهت") and the row/WhatsApp copy must not prefix it. Add a unit test around the copy builder.
**Test:** Seed a voucher with `expiresAt` in the past; Today row and WhatsApp draft read naturally with no contradictory prefix.

### UI-09 · P2 · Today list is not "today" and grows without priority
**Evidence:** [C] `lib/db/queries/today.ts:134-144` filters only "voucher exists and no returned/bought/lost outcome", no time bound, `LIMIT 100`; sort is `used_at NULL / expires` then `created_at DESC`; [S] `docs/screenshots/focus-today-ar.png` shows rows titled "اليوم" with a 14-day birthday voucher (`باقي 231 ساعة`) and two test records (`اختبار عميل`); [SPEC] `docs/business/METRIC.md:119` ("only visitors who have not returned and whose 48h window is still live… sorted by remaining hours ascending").
**Wrong:** The screen is titled "اليوم" but lists months-old open visitors and expired vouchers, silently truncates at 100, has no "today's returns" block and no grouping (expiring vs. past-due vs. today's captures). The owner cannot see who is urgent within 10 seconds.
**Fix:** Filter to live window (or a separate "expired/needs action" bucket), sort by remaining hours ascending, group with section headers (due now / expiring today / today's captures / recorded returns today), and expose the total count and truncation ("عرض 100 من 240").
**Test:** Seed 120 open records with mixed ages/expiries; list shows correct groups/order/count, no stale records mixed into the urgent block.

### UI-10 · P2 · List and person screen leak raw machine values
**Evidence:** [C] `app/[locale]/admin/(protected)/page.tsx:100-104` (`{row.lastOutcome}` rendered raw), `components/admin/counter-customer.tsx:133-137` (`{outcome.kind}`); values are `contacted|returned|bought|lost|gift_used` (`lib/actions/outcomes.ts:15`).
**Wrong:** Arabic staff UI shows English enum strings; the person screen shows "مسجل/آخر تواصل" data without labels per spec.
**Fix:** Map kinds through `owner.ts` (`copy.today.contacted`, etc.) and render "آخر نتيجة: رجع · 10/12".
**Test:** Perform each outcome; list/person screen shows Darja/French labels only.

### UI-11 · P2 · Result metric can exceed 100% and double-counts outcomes
**Evidence:** [C] `lib/db/queries/today.ts:47-59,85-90,165-175` — numerator counts `outcomes` rows over 30 days for *any* customer; denominator counts *new customers* over 30 days, no 48h completion, no 60-min exclusion, `returned`+`bought` only (not gift used). `lib/actions/outcomes.ts` inserts a new row per tap with no idempotency.
**Wrong:** A 2-month-old customer returning today inflates the numerator above the denominator; a double tap on "شرا" counts twice. The displayed number is not the METRIC.md number (last 30 *completed* claims, return recorded 60 min–48 h after claim, gift-used included).
**Fix:** Implement the METRIC query literally (completed cohort, exclusions, window check), make outcome writes idempotent per customer/kind/day (or dedupe latest-state), and unit-test the rate function against fixtures (n=8, n=12, n=30, >100% case).
**Test:** Fixture: 31 claims, 10 completed, 3 returns within window → shows count first; no >100% possible; duplicate outcome tap does not change the count.

### UI-12 · P2 · No loading UI anywhere; server navigations look frozen
**Evidence:** [C] `app/**/{loading,error,not-found}.tsx` inventory: only `app/[locale]/error.tsx` and `app/[locale]/not-found.tsx` exist; no `loading.tsx` in admin or store. Today/Scan/Settings do server queries (raw SQL) before paint.
**Wrong:** On Slow 4G the bottom-nav tap gives no pending state; the old screen stays until the server render completes, which reads as a dead tap (INP perception). Bottom nav also gives no active pending indicator.
**Fix:** Add route-level `loading.tsx` skeletons for Today/Scan/Settings (and claim/card where useful); use `useLinkStatus`/pending styling on the bottom nav. Keep skeletons close to final layout to protect CLS.
**Test:** Throttle to Slow 4G + 4× CPU: every tab tap gives visible progress within 100 ms; CLS ≤0.05 on card/claim.

### UI-13 · P2 · Push and Install cards shift the card page after mount
**Evidence:** [C] `components/store/push-opt-in.tsx:121` (`return null` while `state === "loading"`), `components/store/install-guide.tsx:70` (`return null` until `beforeinstallprompt`/iOS detection).
**Wrong:** Both blocks appear asynchronously under the card and push the rest of the page down; the install block can even appear after a long delay. Budget is CLS ≤0.05.
**Fix:** Reserve a fixed slot/height, or render a stable "notifications" row that starts in a skeleton and swaps content; only render install when detected before first paint where possible.
**Test:** Lighthouse CLS on `/ar/card/<token>` (cold, slow 4G) ≤0.05; no jump while scrolling.

### UI-14 · P2 · Offline, 404 and error screens are mixed-language and outside the app shell
**Evidence:** [C] `app/[locale]/not-found.tsx:9-12` (Arabic heading + French body, hardcoded `/ar`/`/fr` links), `app/[locale]/error.tsx:13-15` ("وقع خطأ غير متوقع" + "Une erreur est survenue. عاود المحاولة."), `app/[locale]/offline/page.tsx` (hardcoded `locale === "ar" ? …` copy, no retry, no top bar/bottom nav).
**Wrong:** Any runtime error or a stale bookmarked/deleted URL shows two languages at once, with untranslated CTAs; offline is a dead end with no retry and no app chrome. These screens are now much more likely to be hit because catalog/product routes were deleted and printed product tags may still exist.
**Fix:** Move these three to `getOwnerCopy(locale)`/`getDictionary(locale)` with one language per locale; wrap offline in the shell or a minimal branded block; add a "retry" button (`location.reload()` / `router.refresh()`) and a WhatsApp fallback; make 404 link to claim/card.
**Test:** Visit `/ar/p/<oldPublicId>`, force a server error, and load offline at 320 px in ar and fr: single language, usable CTA, no horizontal scroll.

### UI-15 · P2 · Safe-area handling breaks for the sticky top bar
**Evidence:** [C] `app/globals.css:298-302` (`.app-shell { padding-top: env(safe-area-inset-top) }`), `components/app/app-top-bar.tsx:21` (`sticky top-0`).
**Wrong:** On an installed iPhone PWA (`viewport-fit=cover`), the wrapper gets the notch inset but the sticky header scrolls to viewport top 0 and slides under the status bar/notch. Bottom nav/safe areas are handled; the top is not.
**Fix:** Put the inset on the sticky element itself (`pt-[env(safe-area-inset-top)]` on `<header>`) or use `top: env(safe-area-inset-top)` in the stick rule; keep the wrapper padding only for non-sticky content.
**Test:** iPhone 13/15 standalone: scroll Today/card until the header sticks — title/icons remain below the status bar and tappable.

### UI-16 · P2 · Long names break the card's name/QR row
**Evidence:** [C] `app/[locale]/(store)/card/[token]/page.tsx:60-104` — flex row with `h1` (no clamp/truncate) and `shrink-0` QR; names accepted up to 80 chars (`lib/actions/claim.ts:36`), unbroken Latin or mixed names can overflow.
**Wrong:** A long name wraps 3–4 lines, pushes the phone/gift out of the card's visual block, and on 320 px can crowd the QR.
**Fix:** Clamp the display name (`line-clamp-2` + `truncate` at ~28 chars with full name in `title`/`aria-label`), keep the card grid stable (min-height), and test with 80-char Arabic/Latin/emoji names.
**Test:** Claim with an 80-character unbroken name at 320 px; card layout intact, no overflow, name still readable.

### UI-17 · P3 · Phone formatting is inconsistent and raw E.164 leaks into staff UI
**Evidence:** [C] `app/[locale]/(store)/card/[token]/page.tsx:66-68` — `customer.phone.replace("+213", "0")` yields `0672106320`; Today/person screens render raw `+213…` (`app/[locale]/admin/(protected)/page.tsx` row phone, `components/admin/counter-customer.tsx:64`); [S] `docs/screenshots/focus-card-ar.png` (`0672106320`), `focus-today-ar.png`/`focus-scan-ar.png` (`+213538928201`, `+213555123456`).
**Wrong:** Three formats for the same number (ungrouped local, raw E.164, and the old footer's `formatAlgerianPhoneLocal` "05 55 12 34 56"); staff read numbers aloud and WhatsApp them, so grouping matters.
**Fix:** Use `formatAlgerianPhoneLocal(customer.phone)` + `dir="ltr"`.
**Test:** Card shows grouped local number; bidi inspection in RTL keeps the leading 0 at the start.

### UI-18 · P3 · Claim form error association is partial
**Evidence:** [C] `components/app/app-claim-form.tsx:43-52` (name input has no `aria-invalid`/`aria-describedby`), `:26-37` + `:70-72` (invalid phone produces both a top alert and the same message as help text).
**Wrong:** Name validation errors are only announced as a generic alert at the top (server returns `invalid_claim` for all schema failures), and phone shows the identical message twice. Screen-reader users lose the field context.
**Fix:** Add `id` + `aria-describedby` for the name error, a shared error summary with links to fields, and when `fieldErrors.phone` exists show the message once (help text can carry format guidance).
**Test:** axe on `/ar/claim` + submit an invalid phone: one announced message, field marked invalid, focus moves to the first invalid field.

### UI-19 · P3 · 10–11 px type is load-bearing in the new shell
**Evidence:** [C] `components/app/app-top-bar.tsx:32` (10 px subline), `app/[locale]/admin/(protected)/page.tsx:52,57,59,101,107` (10 px KPI/status labels), `components/admin/today-actions.tsx` (12 px action labels).
**Wrong:** On a 320 px phone held at arm's length in a showroom, 10 px Arabic with `muted-foreground` is hard to read; these are labels that carry meaning (sample size, status, last contact).
**Fix:** Raise supporting text to 12 px minimum (13–14 px for Arabic), increase line-height for Arabic, and keep only truly decorative micro-copy below that.
**Test:** 320 px screenshot + 200% OS text size on Android: labels remain legible and do not truncate critical words.

### UI-20 · P3 · Focus-visible and long-press polish
**Evidence:** [C] new buttons in `components/app/app-claim-form.tsx:87-93`, `components/admin/today-actions.tsx`, `components/admin/admin-bottom-nav.tsx` have no `focus-visible` ring (browser default varies); `.no-select` utility exists (`app/globals.css:303-306`) but is unused; QR/link long-press can show text selection/callout.
**Wrong:** Keyboard/switch users lose a consistent focus indicator; long-press on the card/QR/link can pop the iOS selection menu, which reads as "a website".
**Fix:** One shared button class with `focus-visible:ring-2`, apply `select-none` (`no-select`) to QR container, action bars, bottom nav; keep copyable text selectable.
**Test:** Tab through claim/login/Today; focus visible at every stop. Long-press QR on iOS: no text-selection callout.

---

## B. Website chrome vs native PWA (headers/footers, horizontal nav, pull-to-refresh, input zoom, tap highlight, safe areas, standalone)

### UI-21 · P2 · Two different shells and copy systems are live at once
**Evidence:** [C] new shell `app/[locale]/(store)/layout.tsx` (`AppTopBar`, `max-w-2xl`, no footer) vs old pages still routed: `app/[locale]/(store)/card/page.tsx` (old recover screen with `dict.recover`, `RecoverForm`, `container-page py-10`), `app/[locale]/(store)/privacy/page.tsx` (`container-page`, old copy); `lib/i18n/{ar,fr}.ts` and `lib/i18n/owner.ts` both define claim/card/login copy (e.g. push title/card copy differ).
**Wrong:** Claim → "عندك بطاقة؟ استرجعها" drops the user into a 2026-marketing-style page with different radius/rhythm, double horizontal padding (`main` px-4 + `container-page` px-4 = 32 px each side at 390 px) and older wording. Two copy catalogs drift silently.
**Fix:** Migrate `/card` recover screen and `/privacy` into the minimal shell/owner copy (narrow single-column, same controls), delete `public-styles.ts` if nothing uses it, and mark `ar.ts`/`fr.ts` as legacy or remove the storefront sections no longer rendered.
**Test:** Walk claim → recover → privacy at 390 px: one visual system, one voice, no double gutters; grep shows one copy source per string.

### UI-22 · P2 · Manifest language/start is Arabic-only and shortcuts are hardcoded
**Evidence:** [C] `app/manifest.ts:9-18` (`id`/`start_url: "/ar"`, `lang: "ar"`, `dir: "rtl"`), `:40-55` (shortcuts `/ar/admin`, `/ar/admin/scan`).
**Wrong:** A French customer/owner who installs from `/fr` still launches into Arabic `/ar` (which redirects to the Arabic claim page); Android task switcher and shortcuts label the app in Arabic. Also `shortcuts` bypass the login `next` only via `safeAdminNext(referer)` — fine — but are always Arabic.
**Fix:** Serve per-locale manifests (route handler reading the locale cookie/path) or at minimum make `start_url` locale-agnostic and add locale-neutral shortcuts; set `lang`/`dir` per installed locale. Then add `apple-mobile-web-app-title` per locale.
**Test:** Install from `/fr` on Android: launch icon opens `/fr/claim`, UI in French; shortcuts open French admin.

### UI-23 · P2 · Theme/status bar and standalone chrome
**Evidence:** [C] `app/[locale]/layout.tsx:65-72` (`themeColor: "#17324d"`, `statusBarStyle: "default"`), `app/manifest.ts:15-16` (`background_color: "#eef1f0"`, `theme_color: "#17324d"`); login screen is a full dark `bg-primary` page (`app/[locale]/admin/login/page.tsx:50`).
**Wrong:** The status-bar treatment is fixed to "default" (dark text on a light bar) while several screens are dark navy; standalone launch flashes a grey/green background before the cream page; the app looks like a website that changed colors rather than one app.
**Fix:** Per-route theme-color is not supported by `export const viewport` without a client trick; either keep a uniform cream app and drop the dark login background, or use `black-translucent` and manage insets for dark screens. Align `background_color` with the first painted background.
**Test:** Kill and relaunch the installed app from the home screen in ar/fr: no color flash; status bar text is legible on Today, claim and login.

### UI-24 · P2 · Native-feel fixes that are already in place (keep them, don't regress)
**Evidence:** [C] `app/globals.css:242-264` (`overscroll-behavior: none` on html/body, `-webkit-tap-highlight-color: transparent`, 16 px form controls), `:298-313` (`.app-shell`, `.safe-bottom`, `.native-scroll`, `.no-select`); [M] production metrics showed `-webkit-tap-highlight-color` transparent and no horizontal overflow at 320/390 on home/claim/product/catalog.
**Wrong/why listed:** These fixes exist only in the uncommitted rewrite; a rebase/merge that drops `globals.css` reintroduces input zoom (old claim page inputs included 14 px), tap flash and browser pull-to-refresh.
**Fix:** Add a regression guard: one Playwright check that `input` computed font-size ≥16 px, `body` overscroll is `none`, tap highlight transparent, and `document.scrollWidth === innerWidth` on claim/card/Today at 320 px.
**Test:** The same check runs in CI on production build.

### UI-25 · P3 · Locale switcher is a 36 px target and drops query state
**Evidence:** [C] `components/store/locale-switcher.tsx:18-25` (`h-9`), uses `usePathname()` only.
**Wrong:** On the admin login page or any page with query params (`?token`, `?template` historically, admin `?next`), switching language loses the params; 36 px is below the 44 px touch minimum and sits right next to the 44 px team-access key icon.
**Fix:** `h-11`/`min-h-11`, preserve `useSearchParams()` when building the target, and show the current language as a checked state if converted to a menu later.
**Test:** Tap the switcher on `/ar/admin/login?next=/ar/admin/scan`: FR URL keeps `next`; target size ≥44 px.

### UI-26 · P3 · Pull-to-refresh/manual refresh is gone but no refresh affordance exists
**Evidence:** [C] `overscroll-behavior: none` (good) and no visible refresh control on Today/card; Today is server-rendered with `refresh()` only after outcomes.
**Wrong:** During a busy counter day the list can look stale after another staff phone captures a visitor; there is no "refresh" gesture or button, so staff may re-login or reload the app.
**Fix:** Add a small explicit refresh button in the Today header (and/or an in-page pull-to-refresh isolated to the list container), with `aria-label`.
**Test:** Capture on phone A; phone B taps refresh → new visitor appears within one tap.

---

## C. Admin login, owner access discoverability, remembered session/lock UI

### UI-27 · P0/P2 · "Lock" logs out; no lock screen and no auto-lock
**Evidence:** [C] `app/[locale]/admin/(protected)/layout.tsx:51-61` (`logoutAction` button labelled `copy.login.lock`, 40 px), `lib/actions/auth.ts:56-61` (clears session cookie), runbook still says "use Lock when leaving" (`docs/runbook.md`), CORE keeps "remembered session" (`docs/business/CORE.md:178`); [S] `docs/screenshots/focus-today-ar.png` (lock icon in header, no lock screen anywhere).
**Wrong:** The shared counter phone has a 30-day "remember" checked by default (`components/admin/app-login-form.tsx:49-52`). If the owner leaves without logging out, anyone can open Today; tapping the lock icon destroys the session (no quick PIN-to-resume), so staff on a shared phone tend to skip locking. There is no lock state at all.
**Fix:** Either (a) relabel to "خروج" and uncheck "remember" by default, or (b) add a real lock: keep the session, overlay a PIN gate on resume/app foreground, auto-lock after N minutes. Decide with the owner; both need a visible "قفل" confirmation.
**Test:** Lock → app hides admin behind PIN and returns to the same screen after re-entry; relaunch from home screen after 10+ minutes asks for PIN (auto-lock) but remembered sessions persist across normal browser restarts.

### UI-28 · P2 · Login can redirect-loop through its own referer
**Evidence:** [C] `app/[locale]/admin/login/page.tsx:33-47` (falls back to `referer` path), `lib/auth/next.ts:6-11` (accepts **any** path under `/${locale}/admin`, including `/${locale}/admin/login`), `:46-47` redirects when already valid.
**Wrong:** If the login page is refreshed (referer = login URL) and the owner then signs in, `next` = `/ar/admin/login`; the login page sees a valid session and redirects to itself — an endless redirect chain instead of Today.
**Fix:** `safeAdminNext` must reject `/${locale}/admin/login` and any non-GET-ish path; prefer explicit `next` from the protected page only.
**Test:** Open login, refresh, submit PIN → lands on `/ar/admin` (Today), never a redirect loop.

### UI-29 · P2 · PIN change gives no confirmation; success state is unreachable
**Evidence:** [C] `lib/actions/auth.ts:102` redirects to `/login?changed=1`; `app/[locale]/admin/login/page.tsx` never reads `changed`; `components/admin/app-pin-form.tsx:14-18,24` renders `state.success` but the action always redirects.
**Wrong:** After changing the PIN the owner is bounced to a bare login screen with no explanation that the PIN changed and all old sessions were closed; they may think the change failed.
**Fix:** Read `?changed=1` on login and show a success banner; or show an inline "PIN changed — sign in again" on the settings page before redirecting.
**Test:** Change PIN on settings → login screen shows confirmation; old PIN fails, new PIN works; other sessions are logged out.

### UI-30 · P2 · Login form accessibility/error details
**Evidence:** [C] `components/admin/app-login-form.tsx:34-47` (no `aria-invalid`/`aria-describedby`), errors are a single top alert (`:25-29`).
**Wrong:** Wrong PIN/rate-limit is announced once, but the PIN field is not marked invalid and focus is not moved; after 5 failures the message is generic ("محاولات كثيرة" is fine, but no retry countdown is shown).
**Fix:** Tie the error to the field, move focus to it, add `aria-live="polite"` on the alert; show remaining lockout time from `rate_limited` (extend `LoginState` with a `retryAfter`).
**Test:** Submit a wrong PIN with a screen reader: field announced invalid and error read; rate-limit message tells the user when to retry.

### UI-31 · P3 · Owner access discoverability vs. brute-force surface
**Evidence:** [C] `components/app/app-top-bar.tsx:39-46` (key icon on every claim/card page), `app/[locale]/admin/login/page.tsx:60-65` (back link to claim), no link to admin from login for "lost PIN" except copy; [S] key icon visible top-left on `docs/screenshots/focus-claim-ar.png` and `focus-card-ar.png`.
**Wrong:** The key icon makes admin discoverable (good) but it is on the *customer* surface with only an icon (title + aria-label; sighted customers see a key). PIN-only protection + 5 attempts/15 min/IP is the only guard; staff turnover and lost PIN are named abandonment triggers (`CORE.md:194`).
**Fix:** Keep the entry but hide it behind the card/settings area or a longer press? — product decision; at minimum ensure rate limits are per-owner-phone/IP and that the runbook's "PIN in the safe" is surfaced on the login screen (`copy.login.lost` already exists). Log this decision in an ADR.
**Test:** Customer view shows no admin affordance accidentally tappable; owner can find it in ≤2 taps from a QR scan; 5 wrong PINs from one IP are blocked with a clear message.

---

## D. Scanner (camera/manual fallback), person screen, outcome actions

### UI-32 · P2 · Manual phone fallback has no label and the camera has no start/loading/error state
**Evidence:** [C] `components/admin/card-scanner.tsx:161-178` (manual input has `placeholder` only, no `<label>`/`aria-label`, no `id`), `:135-143` (start button 40 px, no spinner; `getUserMedia` prompt can take seconds), `:144-158` (video overlay text looks tappable but is a div; error is a plain `<p class="text-xs">` with no `role=alert`/`aria-live`).
**Wrong:** The fallback the owner is told to use (`CORE.md:146`, runbook troubleshooting) is unlabeled for assistive tech and looks disabled-ish; a denied camera shows tiny red text only and does not move focus. The overlay "شغّل الكاميرا" looks like a second button.
**Fix:** Give the manual form a visible label or `aria-label` + `id`, make the start action a real button with a busy spinner and `aria-busy`, announce camera errors with `role="alert"`, and replace the overlay div with the same button (or remove it).
**Test:** axe on `/ar/admin/scan`; deny camera permission on a phone: an announced error + a clear manual path is visible; keyboard Tab order reaches both camera and manual controls.

### UI-33 · P2 · Scanner loses state on manual search and shows no result count
**Evidence:** [C] `components/admin/card-scanner.tsx:161` (`method="get"` form → full navigation), `app/[locale]/admin/(protected)/scan/page.tsx:97-101` (only "امسح واحد آخر" appears after a hit).
**Wrong:** Type-and-search reloads the whole admin page (losing camera state and scroll), and staff get no indication of what was searched or how many cards matched (phone is unique today, but typos just show "ما لقيناش بطاقة").
**Fix:** Submit via server action/client router with pending state and keep the last query visible; show "بحث عن 05 55… / نتيجة واحدة" or an explicit "not found" plus suggestions.
**Test:** Search a phone with a typo then a valid one: no full page flash, query remains visible, result or error announced.

### UI-34 · P2 · Person screen misses spec fields and logs "contacted" too eagerly
**Evidence:** [C] `components/admin/counter-customer.tsx:57-90` (no registered date/last contact per spec `METRIC.md:114`), `:71-80` (WhatsApp anchor `onClick={() => send("contacted")}` fires even if the user cancels WhatsApp), `:127-141` (raw outcome kinds); [S] `docs/screenshots/focus-scan-ar.png` person screen shows name/phone/gift/outcomes but no "مسجل {date}" or "آخر تواصل".
**Wrong:** Staff can't see "مسجل {date} · آخر تواصل" as specified; opening WhatsApp is logged as contacted even when no message is sent, polluting the companion metric and the person's history.
**Fix:** Add registered date + last contact to the header; log `contacted` only from an explicit confirm ("بعتّ الرسالة؟") or the Today follow-up action that already opened WhatsApp; map outcome kinds.
**Test:** Open the person screen: dates shown; cancel WhatsApp → no `contacted` row; confirm → row appears.

### UI-35 · P2 · Gift action may consume an expired/wrong voucher
**Evidence:** [C] `lib/actions/outcomes.ts:48-60` — for `gift_used`/`bought` selects the first voucher with `isNull(usedAt)`, no `expiresAt > now()` filter, no ID passed from the UI; `components/admin/counter-customer.tsx:39` displays the first **unused** voucher even if expired.
**Wrong:** An old, already expired voucher can be marked used and the "active gift" shown on the person screen can be expired; there is no guard that the gift exists in stock or matches what staff see.
**Fix:** Pass the displayed voucher id or select `usedAt IS NULL AND expiresAt > now()`; if none, show "لا توجد هدية نشطة" and disable the action; record `note="expired"` when staff deliberately use an expired gift.
**Test:** Seed one expired + one active voucher: person screen shows the active one; after use, action disables; DB `usedAt` set on the correct row.

### UI-36 · P3 · Scanner page copy/flow leftovers
**Evidence:** [C] `app/[locale]/admin/(protected)/scan/page.tsx:92-101` (header hint repeats `copy.scan.hint` that is also passed to `CardScanner` as `cameraHint`), `:113-127` maps `searching` to `copy.common.loading` ("جاري...").
**Wrong:** The same sentence appears twice on the screen (page subtitle + camera card), and the "searching" label is generic.
**Fix:** Keep the hint once (camera card only), add a specific `copy.scan.searching` string.
**Test:** 390 px scan page: one hint line, no duplicate copy; search button shows a specific searching label.

---

## E. Today list hierarchy, WhatsApp/outcome taps, result metric

### UI-37 · P1 · WhatsApp drafts use the admin UI language, not the customer's language
**Evidence:** [C] `components/admin/today-actions.tsx:29-32` and `components/admin/counter-customer.tsx:40-43` build the message from `locale` (the admin page locale); `lib/db/queries/today.ts` does **not** select `customers.locale`, so the component cannot do it right even if it wanted to; [SPEC] `docs/business/CORE.md:192` (per-person language) and `CORE.md:100-102` (prefilled editable message).
**Wrong:** An Arabic admin messaging a French customer gets. Arabic text (or the inverse), which is named abandonment trigger #5 ("the text comes out in the wrong language"). The message is also not editable before opening WhatsApp? — it is editable in WhatsApp, fine.
**Fix:** Select `locale` in `getTodayData`, pass it to the action components, and build the draft in `customer.locale`; keep the admin UI language for labels only.
**Test:** Seed one AR and one FR customer; open Today with the admin in AR: each WhatsApp draft matches the customer's language; run the same in FR.

### UI-38 · P1 · "Send on WhatsApp" navigates the current tab because `noopener` makes `window.open` return null
**Evidence:** [C] `components/admin/today-actions.tsx:48-52` — `const opened = window.open(href, "_blank", "noopener,noreferrer"); send("contacted"); if (!opened) window.location.href = href;`. Per spec, a window opened with `noopener` returns `null`; the fallback therefore **always** runs, navigating the admin app to `wa.me` in the same tab and losing the Today list.
**Wrong:** After tapping WhatsApp, the staff member returns to a WhatsApp page in the tab that used to be the app; back may restore it, but the admin session page state, scroll and filters are lost, and the outcome is logged before the message is sent.
**Fix:** Probe with a normal `window.open(href, "_blank")` (no opener feature) and then `opened.opener = null` before navigating it; or use a plain `<a target="_blank" rel="noopener noreferrer">` and log only on explicit confirm. Do not read the return value when `noopener` is passed.
**Test:** On Android Chrome and iOS PWA: tapping WhatsApp opens a new context and the admin tab stays on Today (screenshot before/after); no duplicate tabs on repeat taps.

### UI-39 · P2 · Today header does not match METRIC's three-count hierarchy
**Evidence:** [C] `app/[locale]/admin/(protected)/page.tsx:25-31,49-62` — five KPI tiles (captured, open, expiring, giftUsed, returned) + a prominent navy "return rate" card; [S] `docs/screenshots/focus-today-ar.png` (five tiles + dark `0%` card above the list); [SPEC] `docs/business/METRIC.md:86-100,106-114` — exactly three header lines, the rolling number muted at the bottom, companions only at n≥30.
**Wrong:** The screen an owner opens every morning leads with counters and a percentage card, not with "who do I message now"; the return rate is visually the most important element despite being a weekly, small-n read. Extra numbers compete with the list (explicitly called out as a kill-list reason, `CORE.md:170`).
**Fix:** Rebuild the header as three lines per METRIC strings; make the rolling number a muted footer (`آخر 30 زائر مكملين …`), gate percentage below n=10 and mark provisional at 10–29; move "expiring" to the list grouping rather than a KPI.
**Test:** At n=8 the page shows counts only (no %); at n=12 it shows a "مؤقت" label; the list is the first interactive block.

### UI-40 · P2 · Follow-up adoption is unmeasured; WhatsApp taps are raw outcomes
**Evidence:** [C] `lib/actions/outcomes.ts:12-17` includes `contacted` as an outcome, but nothing tracks "due follow-ups sent / due" (METRIC companion, `METRIC.md:134`), no `contacted_at` on visitors whose 24h passed; Today has no "due" concept.
**Wrong:** The only adoption number that tells whether the loop is alive cannot be computed from the current data; the owner sees raw `contacted` rows instead.
**Fix:** Record `contactedAt`/notification due state (the schema already has `outreach`/`notifications` — currently being deleted/kept inconsistently), derive the 7-day due/sent companion, display it only at n≥30.
**Test:** Seed visitors due at 24h; send from Today: companion "أرسلنا 3 من 4" appears; low rate visible without being the headline.

### UI-41 · P2 · Outcome writes have no failure/duplicate handling
**Evidence:** [C] `components/admin/today-actions.tsx:34-42` and `counter-customer.tsx:45-53` start a transition and await `markOutcomeAction` with no try/catch and no result; `lib/actions/outcomes.ts:29-35` silently returns on validation failure and `:69-73` inserts unconditionally.
**Wrong:** If the action fails (deploy mid-session, expired UUID, network), buttons just re-enable with no message; double taps create duplicate outcomes (skewing counts), and there is no optimistic state so the row looks unchanged until the server refresh lands.
**Fix:** Return a discriminated result from the action, show a toast/inline error, disable per-row buttons until the refresh completes, and dedupe by `(customerId, kind, day)` or update the latest row. Add a client `aria-live` confirmation.
**Test:** Airplane-mode tap on "شرا": visible error + retry, no duplicate row; rapid double tap yields one outcome.

### UI-42 · P3 · Today's "return rate" card is visually the hero and unlabeled for screen readers
**Evidence:** [C] `app/[locale]/admin/(protected)/page.tsx:56-62` — dark card says `{returnRate}%` with `{returned30}/{captured30}`; no accessible name describing the sample or the definition; color/position used as emphasis.
**Wrong:** VoiceOver reads "0 percent 0 slash 0" with no context; the owner cannot tell what "returned30/captured30" means.
**Fix:** Add a heading/aria-describedby with the METRIC sentence, and use the exact count-first label from METRIC (`آخر 30 زائر مكملين: 6 رجعو (20%)`).
**Test:** Screen reader: card announced with "آخر 30 زائر مكملين، 6 رجعو، 20 بالمئة، عينة مؤقتة".

---

## F. Claim/card first impression, QR dominance, install/push

### UI-43 · P2 · QR is small and cannot be enlarged
**Evidence:** [C] `app/[locale]/(store)/card/[token]/page.tsx:102-104` — QR rendered at `size-28` (112 px) inside a white rounded box, `sm:size-32`; no tap handler/dialog; [S] `docs/screenshots/focus-card-ar.png` (112 px QR on a 390 px screen, below a large name/gift block); [SPEC] `CORE.md:80,103` (card shows QR; staff scan it).
**Wrong:** The card's job in the shop is to be scanned by the staff camera; at 112 px, under showroom light and a screen protector, scanning takes longer and prompts the "can I see it?" fumble. There is no full-screen/tap-to-enlarge fallback.
**Fix:** Make the QR the dominant element on the card (≥160–180 px, centered or in a dedicated "show this" panel), add tap-to-enlarge (a coss Dialog or full-width sheet with a white 300 px QR and screen-brightness hint), keep the QR SVG high-contrast. Test scanning distance 20–40 cm on both cameras.
**Test:** Staff scans a customer's card in ≤2 s at arm's length in normal showroom light; tap QR opens a full-screen code; VoiceOver label "رمز بطاقتك".

### UI-44 · P2 · Claim page needs the fold to show the whole job
**Evidence:** [C] `app/[locale]/(store)/claim/page.tsx:31-68` — hero block with offer eyebrow/title/subtitle/hours/gift/terms, then the form card; [S] `docs/screenshots/focus-claim-ar.png` (full page 1084 px at 390: the submit button sits below the 844 px fold; two large headings "ليلة هنية VIP" + "خذ بطاقتك VIP في 10 ثواني" before the first field).
**Wrong:** A staff-keyed or customer self-capture has to scroll before the first field and again before submit; a hesitating visitor has no "talk to the shop" fallback (the old storefront had WhatsApp everywhere, now removed).
**Fix:** Compact the hero to 2 lines (offer title + "هدية X ساعة") with terms under `<details>`; put name/phone/consent + submit within the first 568 px; add a discreet "راسل المتجر على واتساب" link under the form.
**Test:** 320×568 and 390×844 first paint: name field visible without scrolling; after typing, submit visible in the same viewport (keyboard open counts); WhatsApp fallback works.

### UI-45 · P2 · Two identical WhatsApp buttons and card token in the message
**Evidence:** [C] `components/app/app-card-actions.tsx:54-62` (full-width "راسل المتجر" → `wa.me` with `copy.card.title · token`) and `:72-80` (second "راسل المتجر" share-icon button with the same href/message); copy-link button at `:64-71` is the only distinct action; [S] `docs/screenshots/focus-card-ar.png` shows the full-width button plus the duplicate side-by-side pair.
**Wrong:** Two visually different buttons do exactly the same thing; the prefilled message is the literal word "بطاقتك · <16-char token>", so the owner sees a cryptic code instead of the customer's name/phone; the token is put into a WhatsApp chat unnecessarily.
**Fix:** One WhatsApp action whose text is name + phone (safe identifiers staff already use), one "نسخ رابط البطاقة" action, and a native share (`navigator.share`) if available. Do not send the raw token.
**Test:** Tap each action: distinct destinations/drafts; WhatsApp draft identifies the customer by name/phone; copy-link copies the card URL.

### UI-46 · P2 · Push/install survive although CORE kills push and install is optional
**Evidence:** [C] card page still renders `PushOptIn` and `InstallGuide` (`app/[locale]/(store)/card/[token]/page.tsx:114-140`), `public/sw.js:130-173` keeps push handlers, `lib/automation/cron.ts` still queues/sends expiry notifications while `CORE.md:166` kills broadcasts/push/campaigns and `:178` keeps "service worker only for the card"; the card copy promises "إشعار واحد قبل الانتهاء" (`lib/i18n/owner.ts` pushTitle/pushBody).
**Wrong:** Either the push promise is real (then the killed-cron decision is violated and the owner must maintain VAPID/cron), or it is a false promise (then the card page should not ask). Today there is a middle state that will confuse the owner and the customer.
**Fix:** Decide once: remove PushOptIn/InstallGuide (keep an optional install note only), delete the push SW/API, and keep the "pin the WhatsApp chat" instruction instead (CORE §4 step 4). If push stays, keep cron and document it in CORE.
**Test:** Card page on Android/iOS shows the chosen set only; no permission prompt for a feature that never sends; runbook matches.

### UI-47 · P3 · Push/install state labels and dismissal
**Evidence:** [C] `components/store/push-opt-in.tsx:160-170` — when enabled the *button* label is `copy.pushEnabled` ("التذكير مفعّل"), so the only action is "disable" but the button says "enabled"; `:171-173` uses `pushDeniedHelp` (browser-block instructions) for a network error; `components/store/install-guide.tsx:54-61` stores dismissal forever with no way to re-show; [S] `docs/screenshots/focus-card-ar.png` ("الإشعارات ممنوعة من المتصفح" block shown on a fresh dev profile).
**Wrong:** Users cannot discover that tapping disables the reminder; network errors show the wrong instructions; install disappears permanently after one dismiss.
**Fix:** Separate enabled label from action ("إيقاف التذكير"), add a real error copy, and let install be re-opened from a settings link. Add `aria-live` on state change.
**Test:** Enable → button reads "إيقاف التذكير" and disables it; block network → error message is accurate; dismissed install can be re-opened.

### UI-48 · P3 · Expired/no-gift card is a dead end
**Evidence:** [C] card page gift block (`app/[locale]/(store)/card/[token]/page.tsx:75-100`) shows "انتهت الهدية"/"تم استعمال الهدية" or `noGift`, but no CTA ("خذ هدية جديدة" is impossible; "شوف التشكيلة" was deleted with the storefront).
**Wrong:** A returning customer whose gift expired sees a permanent "expired" card with only WhatsApp; no next step.
**Fix:** Give a single next action: "تعال للمعرض / راسل المتجر على واتساب" and a compact "بطاقتك صالحة" status; if a new claim is possible, offer it.
**Test:** Seed an expired voucher and a zero-voucher customer: card shows clear state + one action, no dead end.

---

## G. Consistency: coss vs native inputs, duplicate copy, unlocalized labels

### UI-49 · P2 · Admin uses no coss primitives at all
**Evidence:** [C] `grep "@/components/ui/"` in `components/admin` → only `admin-providers.tsx` (ToastProvider); every admin form/button is a native `<input>/<select>/<textarea>/<button>` with ad-hoc classes (`components/admin/app-settings-form.tsx:9-10,52-120`, `app-pin-form.tsx:9-10,25-37`, `today-actions.tsx`, `card-scanner.tsx:161-178`, `app-login-form.tsx:34-47`); `AdminProviders` mounts toasts that nothing uses; no Dialog/Drawer/AlertDialog/Pagination. `AGENTS.md` requires coss primitives in admin, and `DESIGN.md` mentions 44–48 px targets.
**Wrong:** Native selects/checkboxes/spinners look different from the design system, have no shared invalid/disabled/focus states, and the toast provider is dead weight. `window.confirm` is still used for the card wipe (`app-card-actions.tsx:82-101`).
**Fix:** Adopt `Input`, `Field`, `Button`, `AlertDialog`, `SegmentedControl`, `Empty`, `Skeleton` from `components/ui` in the new admin screens; remove or use the toast provider; keep one `inputClass` derived from coss. Add a lint/review check that admin code imports from `components/ui`.
**Test:** Visual regression at 320/390: same control height/radius/focus/invalid treatment across login, setup, settings and Today; no `window.confirm` remains.

### UI-50 · P2 · Duplicate copy in the current shell
**Evidence:** [C] claim page shows `settings.offerTerms` twice (`app/[locale]/(store)/claim/page.tsx` hero footer + `#terms` section near L70); setup page shows `copy.setup.title` as both eyebrow and `<h1>` (`app/[locale]/setup/page.tsx:51-54`); settings page shows poster links in both the page header and Today (`admin/settings/page.tsx:30-33`, `admin/page.tsx:66-73`, bottom nav); `copy.today.open` used both as KPI label and row badge.
**Wrong:** Repeating the same sentence in two places on a small screen wastes the fold and makes the UI feel machine-assembled; the terms duplicate is the worst (long text twice on claim).
**Fix:** Keep one instance per fact (tear-off/strip under the hero OR the `#terms` block, not both); remove duplicated titles; distinguish KPI label from row badge copy.
**Test:** Screenshot review at 390: no string appears twice on the same screen.

### UI-51 · P2 · Unlocalized labels and metadata
**Evidence:** [C] all page `metadata.title`s are French regardless of locale: `claim/page.tsx` "Carte VIP", `card/[token]/page.tsx` "Carte VIP", `admin/(protected)/page.tsx` "Aujourd’hui", `admin/(protected)/settings/page.tsx` "Réglages", `admin/login/page.tsx` "Espace équipe", `setup/page.tsx` "Installation", `poster/page.tsx` "Affiche"; Today person/outcome raw kinds (UI-10); old `dict` strings still leak through `dict.card.pushDeniedHelp`, `dict.card.iosStep*` in the new card (`card/[token]/page.tsx:123-128`).
**Wrong:** Arabic owners see French titles in the browser tab/task switcher (installed PWA task title), and the card mixes two copy systems. The remaining deleted-feature enum strings ("archived", "devices", "succeeded") vanish with the deleted routes, but the new outcome enums are the same mistake.
**Fix:** Use locale-aware `generateMetadata` for every route; replace all raw enums with owner copy; delete mixed `dict` imports from new components.
**Test:** Visit all customer/admin routes in ar and fr: tab title is in the page language; no raw English identifiers rendered in ar.

### UI-52 · P3 · Retained/removed feature residue confuses the code and the owner story
**Evidence:** [C] `lib/actions/claim.ts:116` still creates a `referralCode`; `birthMonth/birthDay` columns and `birthdayVoucherDays` still written by `lib/actions/setup.ts`; `app/api/events/route.ts` + `EventTracker` still fire `card_view`; `lib/actions/in` push/cron still active; deleted routes/components leave dead docs (`docs/runbook.md` still instructs "Overview / Follow-ups / Broadcast / Export", `docs/QA.md` claims catalog 38 products, `DESIGN.md` describes warm cream/olive/terracotta while `globals.css` is now cool teal/navy with `--primary #17324d`).
**Wrong:** Not user-visible in the narrow path, but it is the "inconsistencies" category: the owner runbook and QA record no longer describe the app, and the design system contradicts the tokens, so reviewers cannot tell a bug from a deliberate change. Residue also keeps privacy surface alive (extra tables/events) that CORE's kill list says is a liability.
**Fix:** Finish the kill list in code (drop columns/events/tables or explicitly keep them with an ADR), update `DESIGN.md` tokens and `runbook.md`/`QA.md` to the 2-screen app, and delete legacy copy catalogs or clearly split "owner copy" vs "legacy". A one-page mapping of deleted routes → gone is needed for the owner.
**Test:** `grep` for deleted route names in docs returns no living instructions; a new reviewer can derive every screen from `docs/business/CORE.md` + `owner.ts` without reading deleted code.

### UI-53 · P3 · Print output includes app chrome; iOS PWA printing unsupported
**Evidence:** [C] `app/[locale]/admin/(protected)/poster/page.tsx:29` print CSS only hides `.no-print`; `app/[locale]/admin/(protected)/layout.tsx` header and `components/admin/admin-bottom-nav.tsx` have no `no-print` class; `components/admin/print-button.tsx` calls `window.print()` from the installed PWA.
**Wrong:** Printing the A4 poster from the admin layout can include the fixed bottom nav/header on the sheet or every page; on iOS standalone, `window.print()` is unreliable/does nothing, so the owner may think the printer is broken.
**Fix:** In the print stylesheet hide `header, nav, [data-bottom-nav]` globally (or add `no-print` to layout chrome); show a hint for iOS: "افتح الصفحة في Safari واطبع من قائمة المشاركة". Make the print sheet the only visible node in print.
**Test:** Android Chrome print preview and iOS Safari (not standalone): output is only the poster, A4/A5 correct; iOS standalone shows the hint instead of a dead button.

### UI-54 · P3 · Poster footer phone has a bidi defect
**Evidence:** [C] `app/[locale]/admin/(protected)/poster/page.tsx:52` — `{settings.address[locale]} · {settings.phoneE164}` inside an RTL block; the raw `+213…` has no `dir="ltr"`/`<bdi>`.
**Wrong:** In RTL the leading "+" resolves to the paragraph direction and visually lands at the end of the number (the same defect that was visible in the old card page screenshot `docs/screenshots/card-ar-mobile.png`, where the shop number rendered as `213550668793+`). A printed poster with a malformed phone number is a permanent artifact.
**Fix:** Wrap the number in `<bdi dir="ltr">` (or use `formatAlgerianPhoneLocal` with `dir="ltr"`); do the same in any other RTL block that prints E.164 (`docs/screenshots` before/after).
**Test:** Print preview in Arabic: phone shows a leading "+" in one piece; zoom 200% no reordering.

---

## H. Evidence index and measured baseline (pre-rewrite)

Screenshots reviewed: `docs/screenshots/{home-ar-mobile,home-fr-mobile,home-ar-desktop,product-ar-mobile,card-ar-mobile,admin-dashboard-ar,setup-live}.png` and the newer live captures in `docs/design/evidence/*.png` (produced by `docs/design/evidence/_capture.mjs` against production HEAD). They document the **previous** storefront build; most of their screens no longer exist in the WIP tree. Useful residual evidence:
- `docs/screenshots/admin-dashboard-ar.png` — horizontal admin nav clipped mid-word ("الكا…") at 446 px, required horizontal scrolling to reach Settings/Posters; lock button labelled "قفل" but logs out; 5 KPI cards + chart + legend mismatch. (Old route now replaced by Today; the *lesson* remains for the new bottom nav: never hide a destination behind an unmarked horizontal scroller.)
- `docs/screenshots/card-ar-mobile.png` — shop phone rendered as `213550668793+` (bidi), QR ~96 px, full marketing footer under the card. (WIP removed the footer; bidi/QR issues remain in the poster/card as UI-43/UI-54.)
- `docs/screenshots/home-ar-mobile.png` / `home-fr-mobile.png` — 5,000+ px marketing page with header CTA hidden below 640 px, duplicated price on product cards ("47 000 دج" twice, plus unbreakable `à partir de 47 / 000 DA` wrap), product page raw inquiry box visible as a bordered text block ("فيتاليتي · 14 800 دج", `app/[locale]/(store)/p/[publicId]/page.tsx:100,216-218` before deletion). The routes are deleted now, so treat as regression evidence for any future web presence.
- `docs/design/evidence/_metrics.json` (production HEAD): no horizontal overflow at 320/390; 13–17 sub-44 px hit targets per page; claim-page inputs included 14 px; home 5,065 px / catalog 17,449 px tall; tap highlight transparent. The WIP commit already fixes input zoom and overscroll; the sub-44 px target issue was **not** fixed in the new UI (Today 40 px actions, lock 40 px, admin back 36 px, locale 36 px, poster links 36 px).

New-shell screenshots exist in `docs/screenshots/focus-{claim,card,scan,today}-ar.png` (390 px, captured 07:55–07:56 from a dev build). They confirm the QR size/duplicate buttons/phone formatting (UI-17/43/45), the claim fold (UI-44), the 0%-at-n=5 Today (UI-04/39/42), the absence of an add-visitor control (UI-02), the lock/back header (UI-27/31) and the person screen's missing dates (UI-34). Caveats for QA: they include the Next dev overlay ("1 Issue", unresolved dev warning), a full-page capture of fixed nav in the middle of Today (`focus-today-ar.png`), and no 320/430/iPad/desktop/standalone variants. Before any UI sign-off: rebuild production, fix or explain the dev issue, and capture at 320×568, 390×844, 430×932 (notch), 1440×900, plus installed-PWA captures for safe areas and a logged-in admin pass for Today/Scan/Settings/Poster.

---

## I. Pre-ship test checklist (mapped to fixes)

Run on a **production build** (Lighthouse mobile), a mid-range Android phone, and an iPhone (Safari tab + installed PWA):
1. **Setup**: fresh DB → keyed `/ar/setup` → two steps → finish → logged-in Today. No generic `invalid_setup`; typed phone/PIN persist when going back. (UI-01)
2. **Capture loop**: counter phone adds visitor from Today, sends card link to the visitor's WhatsApp, visitor opens card, staff scans it, outcomes recorded once. No customer session left on the counter phone. (UI-02)
3. **Consent**: submit claim with/without the box; DB opt-in matches the visible choice. (UI-06)
4. **Number**: seed n=8 / n=12 / n=30+ fixtures; no % below 10, "مؤقت" at 12, list ordered by remaining hours, no `>100%` case, gift-used counted per METRIC. (UI-04/11/39)
5. **Today interactions**: five actions × 3 taps on 320 px; no accidental destructive change; WhatsApp keeps the admin tab; drafts match customer language; double-tap yields one row. (UI-07/37/38/41)
6. **Scanner**: deny camera, use manual phone, typo then valid, 5 scans in a row; labels/aria, no state loss. (UI-32/33)
7. **Card**: long names, expired gift, offline after first load, QR scan at arm's length, tap-to-enlarge, back link not looping. (UI-05/16/43/48)
8. **Auth**: refresh login then sign in (no redirect loop), wrong PIN ×5, remember unchecked → 12 h, lock semantics/auto-lock on resume, PIN change confirmation, export/delete available and owner-only. (UI-03/27/28/29)
9. **Native**: installed from `/fr` opens French; status bar/safe areas on iPhone; print poster from Safari (not PWA) is chrome-free; no input zoom, no tap flash, no pull-to-refresh, no horizontal scroll at 320. (UI-15/21/22/23/24/53)
10. **Fallbacks**: offline card, error screen, 404 on an old product QR, both locales; one language, one CTA, retry. (UI-14)
11. **A11y**: axe on claim, card, Today, scan, login (0 critical), keyboard tab pass, VoiceOver pass on the number/QR (UI-18/30/42/49).

---

## J. Post-snapshot drift (re-verified 08:04 Africa/Algiers)

The rewrite continued after the ~07:55 snapshot. Re-checked immediately before handing over this audit:
- **UI-01 stands.** `components/admin/app-setup-form.tsx` still renders step-1 fields only inside `step === 1` (L62) and the only submit is in the step-2 branch (L156); typing in step 1 is still lost on back. This remains the first thing to fix/verify.
- **UI-02 partially addressed.** `app/[locale]/admin/(protected)/new/page.tsx` + `components/admin/new-visitor-form.tsx` appeared (08:01) and give staff an add-visitor flow. Still to verify: no customer session cookie on the staff device, Today links to it prominently, and a one-tap "send card on WhatsApp" handoff exists. Re-audit before closing UI-02.
- **UI-04/11 partially addressed in data, unknown in UI.** `lib/db/queries/today.ts` was rewritten (08:02): it now has a `completed` cohort (`created_at <= now() - 48h`), a 48h outcome window and a `completed_gifts` count, which is much closer to `METRIC.md`. `app/[locale]/admin/(protected)/page.tsx` was rewritten at the same time; my grep found no `returnRate`-gated display, so the no-% / "مؤقت" / count-first rules now need a fresh UI pass (UI-04/39/42 may be partly fixed).
- **UI-38 stands.** `components/admin/today-actions.tsx:49` still calls `window.open(..., "noopener,noreferrer")` and treats `null` as "popup blocked" (08:02 version) → the WhatsApp fallback still yanks the current tab.
- **UI-27 stands.** `remember` is still `defaultChecked` (08:03) and there is still no lock screen (header lock = logout).
- **Visual system moved again.** Files written 08:02–08:03 introduce new tokens/classes (`rounded-none`, `rounded-[4px]`, `accent-tape`, 13/22 px type), so the `focus-*.png` screenshots are already one iteration behind. Re-capture after the current edit pass before judging visual consistency (UI-49/50/51/52) or running the pre-ship checklist.

Treat everything above as a prioritized review of the **converging** minimal app, not a verdict on a final build. The open decisions in §K remain valid.

---

## K. Open decisions for the lead (not bugs, but they change the audit's severity)

1. **Push/cron:** CORE kills push; the WIP keeps push opt-in + SW push + expiry cron. Keep or delete? (UI-46)
2. **Export/delete:** required by AGENTS and CORE's "kept" list; the WIP deleted the routes and has no UI. Restore a minimal owner-only JSON export + delete-in-place. (UI-03)
3. **Catalog removal:** intentional per CORE, but printed product-tag QR codes already in the shop will 404, and the old storefront links in docs/social posts die. Publish a redirect/landing (claim page) or keep a one-page shop sheet. (UI-14/52)
4. **Staff-keyed capture vs customer self-capture:** if staff-keyed stays the primary path (CORE), it must exist on Today before this ships; if customer self-capture is accepted, remove the CORE claim from the runbook and adjust the metric exclusions. (UI-02)
5. **Metric scope at launch:** METRIC needs the test-phone flag and 60-min same-visit exclusion implemented before the first 30 claims, otherwise the first headline is wrong. (UI-04/11)
6. **Legacy copy/design docs:** `DESIGN.md` (warm cream/olive/terracotta) now contradicts `globals.css` (teal/navy, `--primary #17324d`); `runbook.md`/`QA.md` describe deleted screens. Decide the canonical design language before more UI polish. (UI-52)

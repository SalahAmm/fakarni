# Design QA — v2.1 production build (D-QA / task-30)

- **Status:** read-only audit · **Owner:** design-qa (task-30) · **Date:** 2026-12-14 (Africa/Algiers)
- **Branch/HEAD:** `feat/v2-1-production` @ `80af899` (clean tree at start; other agents rebuilt `.next` mid-pass — see §2)
- **Builds inspected (production `next start`, never `next dev`):**
  - customer captures: BUILD_ID `pP8zIlOG5mCYs_kljMuax` (13:38 build), CSS `/_next/static/chunks/2gftw_kqn0-pi.css`
  - owner captures: BUILD_ID `GxuU0Gvgp6wlhCoUBYfJT` (13:57 rebuild by E14), CSS `/_next/static/chunks/3uo24nisv8e97.css` (142,950 B)
- **Database:** dev database from `.env.local` (`DATABASE_URL` overridden into the server process; `.env.production.local` pointed at the **production** DB and was deliberately not used — see §2.4)
- **Skills loaded and applied:** `impeccable`, `ui-ux-kit`, `apple-design`, `break-ui`, `design`, plus `mobile-native`, `fix-layout-shift`, `ui-ux-pro-max` (all eight loaded before any inspection, per the user's requirement)
- **Source edits:** none. **Files written:** this document only.

---

## 0. Verdict

| Gate | Result | Evidence |
|---|---|---|
| Horizontal overflow, 320 and 390, AR+FR, light+dark | **PASS** — 0 px on 64 of 65 measured page-runs | §3.1 |
| 200 % text / 400 % zoom, no horizontal scroll (D2 §15) | **FAIL (small)** — `/shop/messages` +2 px at root 32 px | §3.1 |
| Axe critical (60 axe runs) | **PASS** — 0 critical | §4 |
| Axe serious | **FAIL** — `link-name`×4 at 320 (tab bar), `color-contrast`×2 (People chip count), `label-content-name-mismatch`×4 (FR Home), `document-title`×1 (404) | §6.1, §7.1, §7.11 |
| Arabic line-height / tracking in compiled CSS | **PASS in AR docs** — 28/40, `letter-spacing: normal`; **gaps in FR docs** for Arabic runs | §3.2 |
| Tap targets ≥44 px (D2 §2, D4 §4) | **FAIL** — 36 px chips (People/Queue/Visitors/History), 36 px device revoke ×9, 40 px poster format, 20–24 px claim controls | §7.2 |
| Token contrast (all semantic pairs, computed) | **PASS** except placeholder/60 (2.53:1) and muted-fg/72 (3.36:1) | §3.3 |
| Dark mode = tokens only, no hard-coded hex in components | **PASS** — one intentional pair of hexes (`components/system/qr.tsx:13`) | §8.3 |
| Never-see / two-app boundary (D2 §12, D5 §12) | **FAIL** — customer→`/shop` link, internal segment keys, preview URL on the printed poster | §6.1, §6.2, §6.3 |
| Screen copy internally consistent | **FAIL** — Home and People contradict their own counts; malformed Arabic in the claim terms | §6.4, §6.5 |

**Bottom line:** the *foundation* is strong — the token layer, Arabic metrics, dark mode, RTL mirroring, 320 px layout, and zero-overflow behaviour all hold up under measurement. What blocks sign-off is **copy and information architecture**, not craft: the shop console still leaks system words and internal keys, two screens contradict their own numbers, the printed poster carries a preview URL, and the claim's terms line is malformed Arabic.

---

## 1. Scope and method

### 1.1 Surfaces captured (production build, Chromium 159 via Playwright 1.65.2, DPR 2, `isMobile`/`hasTouch`)

| Surface | Runs |
|---|---|
| `/ar/claim`, `/fr/claim` | 8 (320/390 × light/dark) |
| `/ar/privacy`, `/fr/privacy` | 4 (390 × light/dark) |
| `/ar/claim` @ root font-size 200 % | 1 |
| Shop: Home, People, Messages, More, Settings, Settings×6, Team, Team/Invite, Onboarding, Scan, Queue, Visitors, Insights, Poster, New, Messages×5 | 24 at 390 AR light |
| Shop 320: Home, People, Messages, More, Settings, Team, Onboarding, Scan | 9 at 320 AR light |
| Shop dark: Home, People, Messages, More, Settings, Onboarding | 6 at 390 AR |
| Shop FR (`fakarni_shop_lang=fr`): Home, People, Messages, More, Settings, Team, Onboarding | 7 at 390 |
| Shop 200 % root font-size: Home, People, Messages, Settings | 4 |
| Derived states: `FilterSheet` (open), People no-results | 2 |

Per run: full-page screenshot, `innerText`, computed `h1` metrics, every interactive element measured for sub-44 px targets, and an axe (`wcag2a/aa/21a/21aa`) analysis. 51 screenshots + 1 JSON report were produced outside the repo (`%TEMP%\designqa\out{,2,3}\`); nothing was committed. Existing committed production-build evidence (`docs/audit/V2-1/evidence/prod-*.png`, 09:21 build) plus `QA-RUN-1.md` and `PERF.md` were cross-checked against the live build.

### 1.2 Skills applied — which standard produced which finding

| Skill | Standard used here |
|---|---|
| **impeccable** | Countable anti-slop gate (no truncated mobile text, one label per CTA intent, no unstyled native controls, empty/loading/error states, `:focus-visible`), hierarchy and density judgement, "verify by looking at the rendered result" |
| **ui-ux-kit** | Step 1 routing (shop = **Dashboard/Admin**, customer claim = **App/Product UI** + **Mobile**), 60/30/10 colour strategy, separation-by-depth, type scale locked to tokens, per-surface gates, adversarial "is this generic?" pass |
| **apple-design** | Typography (size-specific tracking, leading), spatial consistency, hierarchy via weight+size+leading, materials/translucency, "one primary action", feedback on press, wayfinding |
| **break-ui** | Worst-case data pass: long names, 1-count pluralisation, empty / one / huge, RTL, 200 % text, dark; "truncate, wrap or clamp — per field"; every break needs signature + cause + fix |
| **design** | Token layers, shadcn/Tailwind discipline, component-state completeness, dark-mode derivation |
| **mobile-native** | 44 px targets, 16 px inputs (no iOS zoom), `overscroll-behavior`, safe areas, `viewport-fit=cover`, `theme-color`, sticky-hover gating, real-hardware caveat |
| **fix-layout-shift** | Cause-not-symptom, reserved space, fixed-width numbers, no fade-to-hide |
| **ui-ux-pro-max** | Priority order (a11y → touch → mulish perf → layout → typography → forms), pre-delivery checklist |

### 1.3 What this audit could not do (stated, not papered over)

1. **No live customer pass render.** Reaching `/card/[token]` needs a real claim (a DB write to the dev DB) or a token export; the committed production screenshot `evidence/prod-pass-after-submit.png` (09:21 build) was used instead, cross-checked against `app/(customer)/[locale]/(store)/card/[token]/page.tsx`.
2. **`PersonSheet` never opened.** Rows are client buttons (`?person=` is implemented at `app/(shop)/shop/(protected)/people/page.tsx:87`), but the click path is JS-driven and the capture harness found no `<a href="?person=">`. `FilterSheet` **was** captured (open) and is reported.
3. **Camera, handoff bar, undo toast, bulk bar, lock screen** need real device/JS state; **not judged** here — they remain covered only by `PERF.md` §5 and the E2E suites.
4. **Real hardware.** Every finding below is from Chromium at DPR 2 with touch emulation. Sticky hover, safe-area insets, iOS Safari 16 px-zoom and installed-PWA viewport behaviour are **not** verifiable in emulation (`mobile-native` Hard Rule 5) — they need a device pass before sign-off.

---

## 2. Environment honesty (read before quoting numbers)

1. **Two builds were captured.** `E14` rebuilt `.next` twice during this pass; a `next start` server keeps serving the build it booted with, so its CSS chunk 404s after a rebuild. All customer numbers come from build `pP8zI…`, all owner numbers from `GxuU0…`. Any future session must re-capture, not re-quote.
2. **A dev-DB schema lag was miss-hit first.** Starting a server with only `DATABASE_URL` overridden makes Next load `.env.production.local` (the **production** database) — `/shop/login` then fails with `column "reminder_enabled" does not exist`. The server was killed within ~30 s; **no write to production was made** (only one `GET /shop/login`). The audit then ran against the dev DB with `.env.local`'s `DATABASE_URL` **and** `SESSION_SECRET`; this is itself evidence for ADR 0011 (production migration not yet applied).
3. **The owner session.** `POST /shop/login` with the seeded owner PIN (`scripts/seed-demo.ts:55`) succeeded once (this also burned the 5-attempts/15-min limiter — the screen shows «جربتي بزاف. عاود بعد 15 دقيقة.» correctly, which is good behaviour). Captures then reused that device row via the app's own claim contract. Net writes: a `staff_sessions`/`staff_devices` last-seen touch. **Consequence:** the Team screen shows ~8 identical device rows and People shows `QA 3`/`Test E6`/`اختبار عميل` rows — **dataset pollution from agent sessions, not a product defect**; do not file it.
4. **One 500 was a network flake, not a bug.** Dark-mode `/shop/onboarding` returned 500 with `NeonDbError: … fetch failed` in the server log. It is a transient DB connection failure; the error boundary rendered the plain «صار خطأ غير متوقع / عاود المحاولة» state correctly. Re-run it before filing.
5. **The tree moved after the capture.** At the end of this pass `git status` showed 42 tracked files modified by other owners (E14 and screen owners landing copy/layout fixes: `tab-bar.tsx`, `messages/composer.tsx`, `people/*`, `home-next-action.tsx`, `onboarding/*`, `queue`, `visitors`, `more`, actions…). Everything in this document is **as-measured on the build IDs in the header**; before assigning a finding, check whether the current working tree already closes it. Spot-check at the end of the pass: `components/system/tab-bar.tsx:143` still had the `10px` / `max-[359px]:hidden` / no-`aria-label` combination (P1-4 and P3-11 still open), while `components/owner/people/people-shell.tsx` had already moved some chips from `h-9` (514/522) to `h-11` (584/598) — i.e. P2-1 is partly in flight.

---

## 3. Measurements

### 3.1 Layout and overflow

| Surface set | 320 | 390 | dark | FR | 200 % root |
|---|---|---|---|---|---|
| Shop (24 routes + states) | 0 px | 0 px | 0 px | 0 px | 0 px except `/shop/messages` **+2 px** |
| Customer claim / privacy (AR+FR) | 0 px | 0 px | 0 px | 0 px | 0 px |

65 page-runs in total (13 customer incl. the 200 % claim, 50 shop incl. 4 at 200 %, 2 derived states): 64 clean, 1 failure. `/shop/messages` at a 32 px root font size scrolls 2 px horizontally. D2 §15 requires **zero**; the cause is a non-wrapping full-width row (the `.text-caption`/`text-callout` number in the summary line and the red stop button label). Fix: `min-w-0` + `overflow-wrap: anywhere` on the messages summary row, and allow the destructive button label to wrap.

### 3.2 Arabic typography — verified in compiled production CSS

```
[lang=ar] .text-title-1{--tw-leading:2.5rem;--tw-tracking:normal}
[lang=ar] .text-display{--tw-leading:2.875rem;--tw-tracking:normal}
[lang=ar] .text-body{--tw-leading:1.75rem}
[lang=ar] .text-caption{--tw-leading:1.25rem}
```

Measured on the rendered page: AR `<h1>` = **28 px / 40 px / `letter-spacing: normal`**; FR `<h1>` = **28 px / 34 px / `-0.3px`**. The `app/globals.css:255-287` override survives Tailwind/Lightning CSS (it emits as `[lang=ar]`, unquoted) and wins over the utilities layer, exactly as `04-visual-system.md` §3 claims — **this is solid and should not be "fixed" again.**

**Gap (P2):** the override is *ancestor*-scoped (`[lang=ar] .text-*`). In the **French shop document** (`<html lang="fr" dir="ltr">`), Arabic customer names and the Arabic shop name inherit **Latin** metrics — `.text-title-1` = 28/34 with `-0.3px` tracking. Measured FR Home: `h1` 28/34/-0.3px, and the customer row «ياسين مرابط» renders inside that same doc. Arabic needs the +4–6 px leading step and neutral tracking; at 22–28 px the difference is visible (crowded ascenders/descenders). Fix: add `[lang="ar"], :lang(ar) .text-*, [dir="rtl"] .text-*` *or* a `[data-script="ar"]` opt-in on elements that hold Arabic strings in the FR document (owner: D4/E1).

### 3.3 Token contrast — computed, not eyeballed (`tests/contrast.test.ts` pairs + the pairs this pass added)

| Pair (light unless noted) | Ratio | Verdict |
|---|---|---|
| `--muted-foreground` #5d5f67 on `--background` #f3f3f1 | **5.73:1** | PASS |
| `--muted-foreground` on `--card` #fff | 6.37:1 | PASS |
| `--muted-foreground` on `--fill` #e9e9e5 (badge) | 5.23:1 | PASS |
| `--foreground` 80 % on card | 9.73:1 | PASS |
| white on `--brand-deep` #1428a1 (chrome/pass) | 11.36:1 | PASS |
| white on `--primary` #1b3acf | 8.23:1 | PASS |
| `--destructive` #c22b24 on card | 5.73:1 | PASS |
| `--gift` #7e5f17 on `--gift-soft` #f6eed9 | 5.13:1 | PASS |
| `--warning` #9a5b00 on `--warning-soft` #fbefd9 | 4.77:1 | PASS |
| `--success-foreground` #0f5c38 on `--success-soft` #e6f4ec | 7.10:1 | PASS |
| dark: `--brand` #7c9bff on #0a0b0e | 7.49:1 | PASS |
| dark: `--muted-foreground` #a0a2ac on card #16181d | 6.98:1 | PASS |
| **`placeholder:text-muted-foreground/60`** (claim phone/name) | **2.53:1** bg / 2.64:1 card | **FAIL** |
| **`text-muted-foreground/72`** (`components/ui/segmented-control.tsx:22`) | **3.36:1** light · **4.21:1** dark | **FAIL** |
| **chip count `text-foreground/70` + `opacity-80` at 12 px** | **4.17:1** (axe) | **FAIL** |
| `--input` #8b8d95 edge on `--background` | 2.98:1 (UI needs 3:1) | borderline |
| `--border` #cfcec7 on card | 1.58:1 | accepted — decorative separator only, not an input outline |

The three fails are all **opacity-modified** token colours (60 %, 72 %, 70 %+80 %). The design system's own rule — "muted copy is still high-contrast; darken until it reads" (ui-ux-kit §3) — is broken only where a `/xx` opacity suffix was used. Cleanest structural fix: delete the opacity variants and add `--muted-foreground-soft` (light `#6b6d75`, dark `#b4b6bf`), verified by `tests/contrast.test.ts`.

---

## 4. P1 — release blockers

### P1-1 · Customer privacy page links into `/shop` (two-app boundary)

- **Where:** `app/(customer)/[locale]/(store)/privacy/page.tsx:113` — `<Link href="/shop">دخول الفريق</Link>` (measured 56×16 px, `text-muted-foreground underline`).
- **Measured:** present in AR and FR, light and dark, at 320 and 390.
- **Standard:** D5 §2/§12 ("no link to `/shop` anywhere in `(customer)`"), PERF §6.6 (already flagged open), impeccable boundary hygiene. This is the one link that tells a customer the console exists.
- **Fix:** remove the link (and `privacy.ownerLink`); staff reach `/shop` from a bookmark/installed icon.

### P1-2 · Printed poster carries a preview/deployment URL

- **Where:** `app/(shop)/shop/(protected)/poster/page.tsx:47` → `claimUrl()` → `lib/domain/urls.ts:19-22` → `absoluteUrl()` → `NEXT_PUBLIC_APP_URL`.
- **Measured (rendered poster text):** `fakarni-gray.vercel.app/ar/claim`. In this session the same helper resolves `http://localhost:3000/ar/claim` (`.env.local`), i.e. the value is baked from whatever env built the bundle.
- **Why P1:** the poster is the physical entry point of the whole loop; a preview host or `localhost` printed on it is unrecoverable after print. D2 §7 explicitly forbids raw URLs / developer residue; ADR 0011 requires the production URL.
- **Fix:** refuse to render `/shop/poster` unless `NEXT_PUBLIC_APP_URL` is https and not `localhost`/`*.vercel.app` preview; show «رابط غير مضبوط» instead. Add a unit test on `claimUrl()`.

### P1-3 · Bulk composer exposes internal segment keys to the owner

- **Where:** rendered in `/shop/messages/new` step 1 (measured innerText): `expiring12 · 0`, `notContacted24 · 11`, `returnedNotBought · 0`, `consentedWhatsapp · 7`, `bought · 0`, `new · 11`, `promisesToday · 0`.
- **Standard:** D2 §3 ("never … an internal segment name") and §12 never-see list; break-ui "plausible or schema-backed, never internal"; ui-ux-kit "no developer residue".
- **Fix:** map each key through `lib/i18n/v2/shop.ts` segment labels (the People chips already have human labels: الكل، خاصك تتواصل، باقي <12h …). Assert in `tests/copy.test.ts` that no rendered string matches `/^[a-z]+[A-Z]\d*$/`.

### P1-4 · Tab bar has no accessible name in icon-only mode (<360 px)

- **Where:** `components/system/tab-bar.tsx:143` — the label span is `max-[359px]:hidden`, and the `<a>` has no `aria-label`. **E17 owns this file; report only, do not edit.**
- **Measured:** axe `link-name` **×4 serious** on every tab screen at 320 px (`home`, `people`, `messages`, `more` runs). At 390 px it passes.
- **Standard:** D2 §2 ("icon-only when viewport <360 px"), WCAG 2.4.4/4.1.2, impeccable hard ban on unlabelled controls, mobile-native "labels are the accessible name".
- **Fix:** keep the `<span>` in the DOM as `sr-only` instead of `hidden` at <360 px (or add `aria-label={label}`). One-line change per link.

### P1-5 · Home's one primary action truncates at 320 px

- **Where:** `components/owner/home-next-action.tsx` (the WhatsApp handoff CTA).
- **Measured (320×568):** the CTA label span is `truncate`, `scrollWidth 109 px` vs `clientWidth 92 px` — the primary action of the whole console is clipped mid-word («تواصل معاه و…»). At 390 px there is no clipped node on the screen. The button also carries an inline WhatsApp glyph, leaving less room.
- **Standard:** impeccable hard ban ("truncated mobile text; any content clipped at any breakpoint"), D2 §15 (320 layout rules), apple-design "one primary action, legible".
- **Fix:** at <360 px shorten to «واتساب» (FR «WhatsApp») or drop the icon; never `truncate` a primary CTA label. Add a 320 px visual assertion.

### P1-6 · Claim: the phone field's placeholder is a real-looking number at 2.53:1, and the name field has no visible affordance

- **Where:** `components/customer/claim-form.tsx:273` (`id="claim-phone"`), `:286` (`placeholder:text-muted-foreground/60`), `:299/:307` (name input).
- **Measured:** phone input box **24 px high**, `border: 0`, `background: transparent`; placeholder `05 55 12 34 56` at `oklab(… / 0.6)` = **2.53:1** on the page background. The name input is also 24 px with **no placeholder and no underline** — only a grey label, so it reads as a disabled row rather than a field. Underline is drawn only for the phone field.
- **Why P1:** the claim is the conversion surface; a sample number that looks pre-filled invites people to submit someone else's number, and an invisible name field loses a name the shop needs for the pass.
- **Standard:** D4 §7.1 (already logged, still open), break-ui "placeholder reads as a value", mobile-native "16 px inputs, 44 px target", apple-design "grouping & mapping".
- **Fix:** real bordered field rows at `--tap-primary` (56 px) with 13 px labels; placeholder = `05 XX XX XX XX` at ≥4.5:1; a visible underline/border on **both** fields; phone `inputmode="tel"` + `dir="ltr"` (already correct).

### P1-7 · Claim terms are malformed Arabic (customer-facing legal copy)

- **Where:** `lib/i18n/v2/customer.ts:30` and `:101`:
  `conditions: "واحدة لكل زبون، حسب التوفر. الحجز 48 ساعة. ما تت بدلش بالنقود."`
- **Measured:** rendered on `/ar/claim` (footer + `#terms`) and echoed inside `الإعدادات → الهدية` live preview («ما تت بدلش بالنقود»).
- **Why P1:** it is the offer's legal sentence, it is grammatically broken ("ما تت بدلش" is not a word), and `tests/copy.test.ts` cannot catch it (no Arabic grammar gate). A shop brother reading it out loud in front of a customer is the failure mode.
- **Fix:** phrase via the `copywriting`/`copy-editing` skills, e.g. «ما تتخلصش بالنقود، وما تتبدّلش بمنتج آخر.» Then extend `tests/copy.test.ts` with a small Darja/AR lint list (no doubled «تت», no unattached «بدلش», hamza on أ imperatives).

### P1-8 · Two shop screens contradict their own numbers

| Screen | Measured strings | Why it matters |
|---|---|---|
| `/shop` | «اليوم: 5 زوار» **and** «وصلو اليوم … ما كانش زوار اليوم.» | Two different definitions of "visitors today" share one wording; owner reads "5 visitors" and "no visitors" on the same screen |
| `/shop/people` | «11 زائر» **and** «ما كانش زوار.» (`lib/i18n/v2/shop.ts:691-695` `empty.people`) | The empty state renders while 11 rows are listed |

- **Standard:** D2 §3 (one next action, honest counters), ui-ux-kit "data views design three states" (empty must be *the* state, not an extra line), apple-design "consistency: things that look the same must mean the same".
- **Fix:** separate the labels («وصلو اليوم» vs «الزوار اليوم») and gate the empty string on `count === 0`; add a render assertion in `tests/owner-home.test.ts` that the empty copy never appears next to a non-zero count.

### P1-9 · Insights funnel is internally impossible

- **Where:** `/shop/insights` measured: «فتحو الاستمارة: 234 · بداو: 0 · بعثو: 0 · كمّلو: 5 · نسبة الإكمال: 2%»، `lib/i18n/v2/insights.ts:35-39`.
- **Why P1:** ADR 0011 and D2 §7 make the console's numbers a trust surface ("من بيانات المحل. ما كانش تقدير" — the screen's own promise). 5 completions with 0 starts is not a rounding artefact, it is a broken denominator.
- **Fix:** derive every stage from one window/one source (the `events` table) in the read model; show «—» for a stage with no data rather than `0`; add a test that `starts ≤ views` and `completes ≤ starts`.

---

## 5. P2 — fix before the RC sign-off pass

### P2-1 · Chips are 36 px tall on four screens (tap-target floor)

- **Measured:** `/shop/people` 6 chips `46×36 … 151×36`; `/shop/queue` 4 chips `66×36 … 106×36`; `/shop/visitors` 4 chips `46×36 … 77×36`; `/shop/messages/history` 7 chips `46×36 … 60×36`; `FilterSheet` chips too.
- **Source:** `h-9` chip rows (e.g. `components/owner/staff-team.tsx` uses `min-h-9` for 9 revoke buttons; the filter/segment chip row uses `h-9`).
- **Standard:** D2 §4/§15 and D4 §4 ("still below 44 px outside this scope: Visitors/Queue filter chips (h-9 = 36)") — D4 flagged it, screen owners have not closed it. mobile-native: 44 px is the floor for a thumb.
- **Fix:** make the shared chip primitive `min-h-11` (44 px) and let the row scroll horizontally with a mask fade (see P2-2).

### P2-2 · The chip row clips without any scroll affordance

- **Measured (390 px screenshot):** the 6-chip row shows a half-clipped 7th chip at the inline-start edge, cut mid-glyph, with no fade mask, no snap and no controls.
- **Standard:** impeccable hard ban ("a designed horizontal card row … hard-cut edges with no `mask-image` fade; a half-clipped card"), break-ui "last row cut off at a hard edge".
- **Fix:** `overflow-x: auto` + `no-scrollbar` + `mask-image: linear-gradient(...)` on the row, `scroll-snap-type: x proximity`, and a 4 px inline padding so the first/last chip is never flush-clipped.

### P2-3 · Duplicate title/subtitle per screen (D4 §7.3, still open)

- **Measured duplicates** (header title + visible page title, both rendered): `الإعدادات` ×2, `حول التطبيق` ×2, `البوستر` ×2, `القوالب` ×2, `السجل` ×2, `ابدا رسالة` ×2, `المتابعة اليدوية` ×2, `وصلو…`/`المسح` ×2. Subtitles repeat verbatim too: messages/new «يدوي، واحد واحد. تبعث ونتا تأكد.» ×2, messages/manual ×3, `/shop/new` «الاسم ورقم الهاتف. واحدة لكل زائر.» ×2, `/shop/more` «من قائمة المتصفح: «إضافة إلى الشاشة الرئيسية».» ×2.
- **Standard:** apple-design wayfinding ("where am I" answered once), impeccable hierarchy, break-ui duplicate-content signature.
- **Fix:** one `PageTitle` per screen; when the shell header already names the route, the page title becomes the *action* or is omitted.

### P2-4 · Shop header doesn't match its own contract, and duplicates More

- **Measured:** header = shop name + `قفل` + `gear` icon buttons only. D2 §2 asks for **shop name + role chip + staff avatar (lock/switch) + language toggle**.
- **Consequences:** the gear opens Settings directly, bypassing More's role filtering and its one-line explanations; language only exists inside More; there is no role chip, so a manager cannot tell at a glance that they are not the owner.
- **Standard:** D2 §2/§7/§9, D5 §12 (role surface), apple-design familiarity/consistency.
- **Fix:** replace the gear with the staff avatar → lock/switch sheet; add the role chip; move language next to it; keep the gear only inside More.

### P2-5 · Orphan duplicate surfaces: `/shop/visitors` and `/shop/queue`

- **Measured:** both render full v2-era screens (not redirects): Visitors has 4 outcome chips (`الكل/رجعو/شراو/ما رجعوش`) and rows of the form «وسادة نوم · باقي 44 ساعة»; People has 6 segment chips and rows «باقي 44 ساعة». Queue duplicates Messages with its own 4 chips and a focus card.
- **Why it matters:** two vocabularies and two row designs for the same records, reachable only by typing a URL, and they will drift. D2 §1 defines exactly one People and one Messages.
- **Fix:** 307 `/shop/visitors` → `/shop/people` and `/shop/queue` → `/shop/messages` (same pattern as the ADR 0008 legacy map), then delete the screens.

### P2-6 · `/shop/team/invite` is a 404 (spec says it exists), and the 404 has no `<title>`

- **Measured:** 404 at 390 AR; axe `document-title` serious.
- **Standard:** D5 §2 route table, D2 §9, impeccable "every state ships", axe serious gate.
- **Fix:** either add the route (an invite sheet page) or update D5 §2 to the shipped sheet-on-`/shop/team` and add a shop `not-found` `metadata.title`.

### P2-7 · Device row: label and "this device" concatenate with no separator; raw numeric date

- **Measured:** «حاسوب 2026-12-14هذا الجهاز» (no space/separator) and «آخر استعمال اليوم 13:53». The date is `2026-12-14` here while Home/Messages use «14 ديسمبر»/«15 déc.».
- **Standard:** break-ui (concatenated fields), D2 §12 (dates `Africa/Algiers`, formatted), AGENTS (bidi isolation for numbers in RTL prose).
- **Fix:** render `label · هو هذا الجهاز` as two nodes with a real separator, and format the device date with the same `formatDate()` used elsewhere.

### P2-8 · Settings › Shop shows raw "AR"/"FR" next to field labels

- **Measured:** labels «اسم المتجرAR»، «اسم المتجرFR»، «العنوانAR»، «العنوانFR». `settings/gift` does it correctly with tabs «بالعربية / بالفرنسية».
- **Standard:** D5 §12 never-see ("AR/FR field pairs"), D2 §7 settings rules.
- **Fix:** reuse the language-tab pattern from `settings/gift` on `settings/shop`; drop the suffix.

### P2-9 · Messages copy still speaks system

- **Measured:** «من المحرك» (badge), «هاذي من المحرك. ما تتبدّلش من هنا.» — `lib/i18n/v2/messages.ts:45,54,370` (+ FR `:459` «Géré par le moteur»); status badge «بلا رضا» (negation-only); section heading «ابدا من خطة.» carries a trailing full stop; «ابدا» (أ) appears ×8.
- **Standard:** D2 §12 ("never a system noun"), §3/§12 term map (التذكيرات ← automations; "الصحة" for health), ui-ux-kit copy rules (no negation-only stat), copy-editing (no sentence-final period in a heading).
- **Fix:** «مفعّلة عندك» / «تُدار من الإعدادات» instead of "المحرك"; «ما عندوش موافقة» instead of «بلا رضا»; strip the heading period; keep «ابدا» only if the copy deck deliberately drops the hamza (then be consistent everywhere).

### P2-10 · French shop: accessible names replace visible labels

- **Measured (axe serious ×4, `/fr/shop`):** `button[aria-label="Masquer 2 h"]` whose visible text is «Suivant»; `a[aria-label="Expire bientôt : 0"]` whose visible text is the tile. WCAG 2.5.3 (label in name) — a voice-control user saying "Suivant" cannot activate it.
- **Standard:** WCAG 2.5.3, impeccable a11y floor.
- **Fix:** make the accessible name *contain* the visible label (`aria-label="Suivant — masquer 2 h"`), or drop the override and use visually-hidden extra text.

### P2-11 · "التالي" carries two different meanings on Home; AR/FR don't match

- **Measured AR Home:** «التالي» is the eyebrow above the name **and** the snooze action label. The snooze button's `aria-label` is «Masquer 2 h» (FR «Suivant»), and the eyebrow in FR is «À FAIRE MAINTENANT».
- **Standard:** impeccable "one label per CTA intent", D2 §3 ("verbs «تواصل معاه واتساب» / «سجّل نتيجة»; secondary «التالي»"), copy parity (`tests/copy.test.ts` shape parity passes but meaning drifts).
- **Fix:** rename the eyebrow to «دير درك» / «À faire maintenant» and keep «التالي» for snooze only.

### P2-12 · Empty states use a negation and a stale count

- **Measured:** `/shop/messages` «ما كانش رسائل.» immediately followed by the same two CTAs already shown at the top; `/shop/insights` «نجمعو. باقي 4 زائر» (`lib/i18n/v2/insights.ts:29`) is a fragment; `/shop/scan` repeats «وجّه الكاميرا لـ QR البطاقة.» and «بحث بالرقم» twice each; `/shop/messages/templates` «ما نقدروش نبعثو حتى يتقبل.» with no next step.
- **Standard:** D2 §12 ("never a negation-only stat"), ui-ux-kit "empty states explain the next action", break-ui empty/one states.
- **Fix:** one empty state per screen, phrased as what to do («ما عندكش رسائل مرمجة. ابدا من خطة» + one CTA).

### P2-13 · Verified-good, so nobody "fixes" it again

`--color-primary-pressed` / `--color-primary-disabled` now compile — the production CSS contains `bg-primary-pressed{background-color:var(--primary-pressed)}` and `text-success-foreground{color:var(--success-foreground)}`. D4 §1's "dead press state" and "undefined success text" are both closed. The only unguarded colour slots left are the three opacity variants in §3.3.

---

## 6. P3 — polish (batch these)

1. **Unstyled native `<details>` marker** on the claim («وش تحصل»، 22 px target, black triangle) and on the pass («كيفاش تستعملها»). Style the summary with a chevron in `components/system/*`; keep the 44 px target.
2. **Claim h1 contradicts its CTA:** «هديتك محجوزة 48 ساعة» over «احجز هديتي» (reserved vs. reserve). Say «هديتك: 48 ساعة باش تجي» or move the promise into the sub.
3. **Gift card and form card stack with a 0 px gap** on the claim — they read as one white slab. ui-ux-kit: separate by background depth, not by touching raised surfaces.
4. **Claim meta row mixes two unrelated facts** («الشريعة، الجزائر العاصمة» + «خطوة وحدة، 20 ثانية») at the same 13 px weight; the location should be its own quiet line under the shop name.
5. **Native checkbox** (`appearance: auto`, 20×20) on the consent row; the design system has a coss control. Same for the 20 px target — the label is the touch target, but the control reads un-designed.
6. **Legal links on claim/privacy are 15–16 px targets** («شروط الهدية» 52×15، «الخصوصية» 47×15). Give them 44 px inline padding.
7. **`0/6` vs `0 من 6`**: onboarding prints «0/6», Home's banner prints «0 من 6» for the same progress. One format.
8. **Onboarding step numbers sit on the trailing edge** (far left in RTL) while the step title leads at the right; the number should be adjacent to the title. Also `primary` vs `secondary` CTA assignment across steps 1–6 looks accidental (steps 1,2,4 primary; 3,5,6 grey).
9. **More shows the version string** «النسخة 0.1.0 · المحل — ماي لايف» and the role twice («المالك · المالك», also in Insights «المالك | المالك · آخر نشاط»). Use `0.1.0` only under Settings → About; print role · state.
10. **«الأرقام» is used for two different destinations** (Insights in More, the health line on Home). Term map says «الصحة» for the health check; name the Insights row «الإحصائيات».
11. **10 px tab labels** (`components/system/tab-bar.tsx:143`, `text-[10px] leading-3`, `truncate`). Below the system's own 12 px caption floor and fragile for Arabic diacritics; 11 px + no `truncate` (it is already icon-only <360 px).
12. **Poster format selector is 40 px** (`A4` 42×40، `A5` 41×40) and «رجوع» is 28×44 — D4 §4 flagged the 40 px case; bring both to 44.
13. **`--chrome-top: #1428a1` is identical in light and dark**, so the shop console and the customer app share one blue chrome. D5 §5 wants the two installs distinguishable at arm's length; the *icons* are ink/brass (PERF §4.5 PASS) but the in-app chrome is not. This is a product call — flag to the lead, do not change silently.
14. **`theme-color` is one value for both schemes** (`#1428A1`). Consistent with the blue chrome, so no action unless P3-13 changes.
15. **`الإرسال يخدم`** as a status pill on Messages is ambiguous (sending "works"? is on?) — say «الإرسال مفتوح» / «الإرسال مسدود».
16. **Device revoke affordance:** 9 identical «حيّد الجهاز» buttons at 60×36 plus one «حيّد كل الأجهزة» 87×36; the per-device action should be in the row's overflow, not nine red-ish links.
17. **People rows mix registers** in one column: «انتهت / استعملت» (MSA) beside «شارى / شرا قبل» (Darja). Pick one register per column.
18. **`--input` on `--background` = 2.98:1** — 0.02 below the 3:1 non-text floor. Nudge `--input` to `#84868e`.

---

## 7. Top 10 highest-leverage fixes (in order)

| # | Fix | Why it ranks here | Effort |
|---|---|---|---|
| 1 | Remove the customer→`/shop` link (`privacy/page.tsx:113`) and gate the poster's URL (`poster/page.tsx:47`) | Two boundary/release blockers in ≤10 lines; one prints the whole customer loop onto paper | XS |
| 2 | Replace raw segment keys in the composer with human labels | Never-see breach on the most sensitive screen (a bulk-send audience) | S |
| 3 | Fix the claim's two fields (56 px rows, real placeholder contrast, visible name affordance) | Conversion surface; D4 §7.1 has been open for a whole phase | S |
| 4 | Give the tab bar `sr-only` labels at <360 px + `aria-label` | Clears 4 axe serious violations on every shop screen | XS |
| 5 | Make shop copy one voice: kill «المحرك»/«بلا رضا»/duplicate titles, unify `0/6` | Highest felt-quality gain per line; D2 §12 already specifies the words | M |
| 6 | Reconcile Home/People counts and the Insights funnel with one read model | The console's trust surface — the reason the owner believes the numbers | M |
| 7 | Fix the claim terms sentence + add an Arabic copy lint | Legal copy read aloud in front of customers | XS |
| 8 | Chips → 44 px with a masked, snapping scroller | Fixes the largest tap-target cluster (21 measured sub-44 controls) | S |
| 9 | Add `[lang=ar]`/`:lang(ar)` metrics for Arabic runs inside FR shop documents | FR-staff shop is the second language; Arabic names are half its content | S |
| 10 | Retire `/shop/visitors` and `/shop/queue` with 307s | Removes two duplicate surfaces before they diverge | XS |

---

## 8. What is already good (measured — do not regress)

### 8.1 The token layer and dark mode

- Zero hard-coded colours in components (`components/system/qr.tsx:13` is the deliberate QR black/white pair); every surface reads semantic tokens. Dark mode is **derived**, not inverted: `--background` #0a0b0e, `--card` #16181d, surfaces *rise* by getting lighter, `--brand` raised to #7c9bff for link text (7.49:1) while `--primary` #2f55e8 stays for filled actions (white on it 5.87:1).
- **All semantic text pairs pass AA** in light and dark except the three opacity-modified ones in §3.3 — including the `--success-foreground` pair added by D4 (7.10:1 / 9.63:1), `--gift` (5.13 / 9.02), `--warning` (4.77), `--destructive` (5.73 / 6.53).
- Dark-mode axe: **0 critical, 0 serious** on Home/People/Messages/More/Settings/Onboarding.
- `--tap-min`, `--tap-primary`, `--row-h`, `--header-h`, `--tabbar-h`, safe-area vars and `--content-p*` are all tokenised in `app/globals.css:165-181`, and `.touch-target` exists as the enforcement hook — the missing pieces are *adoption*, not architecture.

### 8.2 Arabic metrics

- Verified in **compiled production CSS**, not source: `[lang=ar] .text-title-1 { --tw-leading: 2.5rem; --tw-tracking: normal }`, `-body 1.75rem`, `-caption 1.25rem`, `-display 2.875rem`. Rendered h1 28/40/normal in AR vs 28/34/-0.3px in FR. The D4 fix survived Tailwind 4.3.3 + Lightning CSS normalisation (`[lang="ar"]` → `[lang=ar]`) — that was the non-obvious failure mode and it is closed.

### 8.3 Direction, layout and native behaviour

- **0 px horizontal overflow** at 320 and 390 across 64 of 65 measured page-runs, AR and FR, light and dark — including the claim form with a 56 px sticky CTA flush at the viewport bottom (320×568 and 390×844).
- Correct document direction everywhere measured: `lang=ar dir=rtl`, `lang=fr dir=ltr` on claim, privacy, shop login and every shop route.
- Viewport contract is right: `width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover, interactive-widget=resizes-content` (zoom **not** disabled — mobile-native Hard Rule 4 honoured), `theme-color` ×2, `color-scheme` per theme.
- Native-touch baseline is in place: `-webkit-tap-highlight-color: transparent`, `touch-action: manipulation` on buttons/links, `user-select: none` on buttons only (never body), `overscroll-behavior: none`, 16 px inputs (no iOS zoom), `:focus-visible` outline globally, `prefers-reduced-motion` and `prefers-reduced-transparency` blocks.
- RTL mirroring is handled at the primitive level (`rtl:rotate-180` on chevrons, logical properties, `ms-`/`ps-`), and the PIN keypad renders `1 2 3 / 4 5 6 / 7 8 9 / 0` in **both** AR and FR (QA-RUN-1 B4 stays fixed).

### 8.4 Screen craft that is already at standard

- **Home**: one next-action card with name → phone as bidi tap-to-call (`06 61 23 45 67` renders LTR-correct inside RTL) → one primary WhatsApp CTA + one secondary record, three tappable counter tiles, a qualitative health line, and a dismissible onboarding row. The priority order and the card anatomy match D2 §3.
- **People**: 64 px rows, name/stage/phone hierarchy, phone correctly isolated, chevron mirrored, live count, search with a clear affordance, and the empty/no-results states exist.
- **Onboarding**: six derived steps, each with title + one-line why + CTA + «دوز» skip + auto ✓, plus the D5 pre-flight install card; progress «0/6» is server-derived.
- **Messages**: honest Cloud state («واتساب تلقائي ماشي مفعّل»), per-playbook next-run timestamp, consent counts per playbook, templates tile with «مقبولين / في المراجعة», history with 7 delivery states, and «يدوي، واحد واحد. تبعث ونتا تأكد.» on the manual lane — ADR 0009's honesty rules are visible in the UI, not just the docs.
- **Composer**: 4-step flow with visible step counts, audience → exclusion preview («بلا رضا الخبار، 11») → copy with 0/320 counters → channel with «إشعار: ماشي متاح» / «يدوي حتى 20». This is the best-structured surface in the product.
- **Insights**: n≥10 gating stated as «نجمعو. باقي 4 زائر» and «من بيانات المحل. ما كانش تقدير» — the right *stance*, wrong numbers (P1-9).
- **Scan**: no layout break at 320 or 390, manual phone search present, no dead black box in SSR.
- **Errors**: `components/system/error-surface.tsx` gives one plain voice across apps; the 500 observed rendered «صار خطأ غير متوقع / عاود المحاولة» with a retry — verified live.
- **Separation**: two manifests, two SW scopes, two cookie names/paths and no owner copy on any customer surface except the single `/shop` link in P1-1.

---

## 9. Suggested sequencing

1. **Today (XS, unblock release):** P1-1, P1-2, P1-3, P1-4, P1-7, P2-6, P2-13-audit.
2. **This sprint (S/M):** P1-5, P1-6, P1-8, P1-9, P2-1, P2-2, P2-5, P2-10.
3. **Next polish pass (M):** P2-3, P2-4, P2-7…P2-12, then the P3 batch.
4. **Before sign-off, re-capture** on a frozen RC SHA (this pass ran across two builds): claim + pass at 320/390 AR/FR light/dark; the 24 shop routes at 390/320 AR/FR light/dark; 200 % text; the five sheets; real hardware for safe areas, installed PWA and iOS input zoom.

_No source files were edited. Findings for `components/system/tab-bar.tsx` are reported for E17, not patched._

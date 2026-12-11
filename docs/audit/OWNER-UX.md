# Owner UX — five-slot IA, filters, visitor sheet, poster and safe-area fixes

**Task:** `task-14` — Owner IA, filters, poster and settings fixes (owner: `fe-owner`).
**Tree:** `main`, integrated commit `e21e19b` (`feat: promise flow, owner promises/visitors, PIN auto-lock, offline cache and premium fixes`), which contains the files below along with the parallel «الوعد» backend (`task-13`) and PIN auto-lock/offline work by the root agent.
**Scope:** owner shell (`app/[locale]/admin/(protected)/**`), the 5-slot nav, the new `/admin/promises` and `/admin/visitors` routes, Today, Settings, the poster, and this audit. Backend files (`lib/**`, `drizzle/**`, `lib/i18n/owner.ts`) were consumed, never edited from this task. Production data was never read for writes; only the local `fakarni_dev` DB was used for screenshots/fixtures and the fixtures were removed afterwards (see §10).
**Screenshot feedback addressed:** poster QR overlapping text; Settings data card hidden behind the fixed bottom nav; owner surface limited to Today/Scan/Settings with no filters, search or path to a person.

---

## 1. Owner IA before → after

| | Before | After |
|---|---|---|
| Bottom nav | 3 slots: اليوم · المسح · الإعدادات | **5 slots:** اليوم · **الوعود** · **المسح (center 56 px key)** · **الزوار** · **الإعدادات** |
| Promise (الوعد) | customer card only; no owner surface | Today promise section + `/admin/promises` day list, metrics, filters, arrived / no-show / cancel |
| Visitor directory | none (Today list only, open follow-ups, capped 100) | `/admin/visitors`: full directory (250 latest), search, filters, detail sheet |
| Today | one unfiltered list, no search | promise section, search, filter chips, person detail path, 24 h times |
| Person detail | only via scanner | any visitor row opens `?visitor=<uuid>` sheet (from Today, Visitors and Promises) |
| Settings | data card reportedly clipped by nav | shell safe-area fixed; data card fully visible with CSV + visitor link |

Route map (all under `app/[locale]/admin/(protected)/`):

```
/ar|/fr/admin                 Today (promise section, search, filters, follow-up list)
/ar|/fr/admin/promises        promise day (metrics, search, status chips, row actions)
/ar|/fr/admin/visitors        directory (search, chips) + ?visitor=<uuid> sheet
/ar|/fr/admin/scan            unchanged
/ar|/fr/admin/settings        unchanged forms + promise settings (root) + data card (fixed)
/ar|/fr/admin/poster?format=a4|a5   print preview with A4/A5 toggle
/ar|/fr/admin/new             unchanged
```

### 1.1 Bottom navigation

`components/admin/admin-bottom-nav.tsx`

- 5 columns in a 72 px bar + `env(safe-area-inset-bottom)`; center Scan slot is a **56 px** key (`size-14`) inside the bar, with a 10 px label underneath (total 70 px ≤ 72 px).
- Regular slots are full-height 72 px tap targets, 22 px icons, 11 px labels; active slot has a 2 px tape indicator, `aria-current="page"`, and higher stroke weight. Scan key is always tape-filled; active scan adds a ring.
- Active matching: Today exact, the other four by path prefix, so `/admin/promises` highlights الوعود and `/admin/visitors?visitor=…` keeps الزوار active.
- Nav is a client island because `usePathname()` is needed; it is the only new client code in this task (existing `TodayActions` was reused, no client libraries added).

---

## 2. Screenshot bug 1 — poster QR overlapped text

**Root cause.** The old poster was an `aspect-[210/297]` div with `p-8` and a QR rendered through `dangerouslySetInnerHTML` from `qrSvg(..., 320)`. The SVG carried its own `width="320" height="320"` attributes inside a fixed `size-56` (224 px) box: the SVG painted at 320 px and escaped its container, crossing the headline/CTA. The sheet also relied on percentage/rem-based padding, so print had no real A4 geometry.

**Fix** (`app/[locale]/admin/(protected)/poster/page.tsx`):

- The QR container is a **56 mm** box whose SVG is forced to fit: `className="poster-qr [&_svg]:block [&_svg]:size-full"`, plus redundant CSS `.poster-qr svg { display:block; width:100%; height:100% }`. The SVG can no longer overflow, in preview or print.
- The sheet is a real page: `width:100%; aspect-ratio:210/297` (A4) or `148/210` (A5) on screen, and exact `210mm × 297mm` / `148mm × 210mm` in print.
- Every internal dimension is expressed in `cqw` (1 % of the sheet width) inside a `container-type:inline-size` stage. Because the print stage is exactly the paper width, the same numbers become real millimetres. The empty space is a CSS grid (`auto minmax(0,1fr) auto`) so header, hero and footer can never overlap; long strings are clamped (`-webkit-line-clamp`) and the QR is `flex:none`.

A4 geometry (1 cqw = 2.1 mm):

| Item | Screen/print value | mm equivalent | measured print box |
|---|---|---|---|
| Sheet | `210mm × 297mm` | 210 × 297 | 793.69 × 1122.52 px |
| Page padding | `6.667cqw` / `7.619cqw` | 14 mm / 16 mm | — |
| QR outer box | `26.667cqw` | **56 mm** | **211.64 px = 56.01 mm** |
| QR inner padding | `1.905cqw` | 4 mm | SVG 179.42 px (inside box) |
| Footer bottom gap | grid row | 14 mm above sheet bottom | footer bottom 52.91 px above sheet edge |
| PDF page count | `@page A4 portrait; margin:0` | — | **1 page** (`/Count 1`) |

A5 geometry (1 cqw = 1.48 mm): sheet `148 × 210 mm`, padding `8.108cqw` = 12 mm, QR **56 mm = 37.838cqw**; measured QR 211.64 px and **1 PDF page**. The QR stays physically 56 mm on both formats, so the scanner distance does not change.

Print/print-preview details:

- Toolbar (format A4/A5 toggle, print button), preview bar and back link are `no-print`; the admin header and bottom nav are `print:hidden`.
- `@media print` sets `@page { size: A4|A5 portrait; margin: 0 }`, white `html/body`, removes preview margins (`space-y-4`) via `.poster-page > * { margin:0; padding:0 }`, strips the sheet border/shadow, forces `print-color-adjust: exact`, and adds `break-inside: avoid`. Removing the preview margin was required — with it, the exact 297 mm sheet + 16 px top margin spilled onto a **second blank page**; both formats now produce a single page.
- On screen the sheet is an exact scaled preview inside `max-w-[210mm]` (A4) / `max-w-[148mm]` (A5), with an A4/A5 switch that is a URL (`?format=a4|a5`) and a visible `preview · format · dimensions` strip.
- Shop name, wilaya, offer title/subtitle, QR, CTA, body, **address and local phone** all render; the phone is formatted `05 XX XX XX XX` with `direction:ltr; unicode-bidi:isolate` so bidi cannot reorder the digits. `font-size` on the footer is 1.512 cqw ≈ 12 px when printed.

Evidence: `docs/screenshots/final2-poster-390.png`, `poster-fixed-390.png`; print geometry measured with Chromium (Playwright) at `/ar/admin/poster?format=a4|a5` and confirmed via generated PDFs.

---

## 3. Screenshot bug 2 — Settings content hidden behind the fixed nav

**Root cause.** The admin wrapper combined the `.app-shell` utility (which itself sets `padding-bottom: env(safe-area-inset-bottom)`) with a Tailwind arbitrary `pb-[calc(5rem+…)]` on the *same* element. Both are utilities in the same cascade layer, so the shipped order could let `.app-shell`'s bottom padding win over the nav clearance; a fixed 64 px nav then covered the last card. The header also did not account for the new 72 px nav.

**Fix** (`app/[locale]/admin/(protected)/layout.tsx`):

- Dropped `.app-shell` on the admin wrapper and set the geometry explicitly: `min-h-dvh`, `pt-[env(safe-area-inset-top)]`, `pb-[calc(5rem+env(safe-area-inset-bottom)+1.5rem)]` (= 80 px + inset + 24 px). The bottom nav is 72 px + inset, so content clears it by 32 px + inset before the nav.
- Nav content is `h-[72px]`; the center key is 56 px; `print:hidden` on header/nav; `print:block print:min-h-0 print:bg-white print:p-0` + `print:max-w-none print:p-0` on the wrapper/main for the poster.
- Integrated the root agent's `AdminAutoLock` + `AdminLockButton` (session clear for the service worker) and `OfflineBanner` below the header.
- Settings (`settings/page.tsx`) additionally got 44 px+ header actions (Visitors/Poster), a 48 px CSV button, `id="data"` + `scroll-mt-4`, the "delete from visitor sheet" explanation, and a link into the new directory. The promise settings block from the root agent is preserved.

**Measured clearance** (Playwright, `main` bottom vs fixed nav top at maximum scroll): 740 px vs 772 px at 390×844 → **32 px gap**, Settings data card fully visible in `docs/screenshots/final2-settings-390.png` / `settings-fixed-390.png`. The same shell measurement on Today is 740 vs 772; all owner screens have `scrollWidth === innerWidth` at 320 and 390 px.

---

## 4. Today (`app/[locale]/admin/(protected)/page.tsx`)

Structure now: header (day, print, new visitor) → 3 counters → **promise section** → **search** → **filter chips** → follow-up list → metric footer.

- **Promise section:** today's scheduled promises (top 2, full list on `/admin/promises`), count, "كل الوعود" link, plus 44 px quick actions **سجّل الوصول / سجّل الغياب** wired to `markPromiseOutcomeAction` (no-show only when `canRecordPromiseNoShow`). Empty state explains how a promise is created. Flexible promises display "وقت مفتوح" instead of a fake clock.
- **Filters** (`?filter=`): `all` (الكل) · `open` (بلا متابعة, no outcome yet) · `expiring` (ينتهي قريباً, `urgent`) · `promised` (عندهم وعد, active promise badge) · `returned` (رجعو/شراو). Search is `?q=` (name substring or ≥2 phone digits) and composes with the filter via a hidden input. Chips are links (URL-addressable, back-button safe) with counts, horizontally scrollable at 320 px, 44 px tall.
- **Returned/bought:** Today's follow-up query deliberately excludes visitors whose latest outcome is `returned|bought|lost`, so an inline Today filter would always be empty. Approved decision (root agent): the chip opens **`/admin/visitors?filter=returned`**, which reads completed visitors from the same existing tables. This is the documented gap (§11) if the product later wants completed-today inline.
- Every row's name/phone block is a link to `…/admin/visitors?visitor=<id>` (44 px target, chevron); the WhatsApp / outcome actions stay where they were.
- Promise badge (`وعد 17:00`) appears on rows with a scheduled promise; times are 24-hour (`hourCycle:"h23"`, latin digits) in both locales.
- Fixed the contradictory "باقي انتهت" copy: expired gifts render `الهدية انتهت` without the "reste" prefix, and `expiresLabel` is only passed to the WhatsApp draft when the gift is still active.
- Empty states: no rows at all (registered CTA + poster), filtered-empty, search-empty (clear/search reset links). All 11–13 px supporting type, Arabic line-height inherited from the shell.

## 5. `/admin/promises` (`promises/page.tsx` + `promises/promise-day.ts`)

- Server-rendered day list from the real task-13 backend: `getPromisesForDay()` + `getPromiseMetrics()`; adapter normalises to `OwnerPromise` (localised voucher title, `slotAt: string | null`, `canMarkNoShow`, `canCancel`) and exposes `promiseStatusLabel / promiseSourceLabel / promiseSlotLabel / formatPromiseClock`.
- Metrics strip: مبرمج / وصل / ما جاءش (`metrics.scheduled/arrived/noShow`).
- Search `?q=` by name/phone; status chips `all|scheduled|arrived|no_show` with counts; empty states for no/query/empty-filter; footer hint for tomorrow.
- Row: 24 h slot (84 px column, `whitespace-nowrap` so Arabic AM/PM can never wrap), name, phone, gift + hold time, source (بطاقة/المحل), and 44 px actions: **سجّل الوصول**, **سجّل الغياب** (only when `canRecordPromiseNoShow`), **ألغي الوعد** (only when `isPromiseCancellable`), plus "افتح الزائر" → sheet.
- Actions use the existing Server Actions (`markPromiseOutcomeAction`, `cancelPromiseAction`) with hidden `locale`/`promiseId`; idempotency, `arrived → outcomes.returned`, audit and revalidation stay in the backend. Verified end-to-end: clicking سجّل الوصول on a scheduled promise changed the row to `arrived`, set `outcome_at`, and wrote exactly one `outcomes` row (`returned`, note `promise`); the test fixture was then removed.

## 6. `/admin/visitors` + visitor detail sheet

- **Directory data:** route-local, read-only projection (`visitors/visitor-data.ts`) over the existing `customers`, `vouchers` and `outcomes` tables — latest voucher and latest outcome per visitor, latest 250, no schema invention, no new backend file outside this task. Promise badges come from `getPromiseBadgesForCustomers()` in one query.
- **Filters** (`?filter=`): `all` · `open` (no terminal outcome) · `expiring` (active gift expiring ≤ 24 h) · `promised` (scheduled promise) · `returned` (latest outcome `returned|bought`), all with counts computed after the search; **search** `?q=` composes; URLs preserve `q`+`filter` across chips/search/close. Empty states distinguish "no visitors yet", "no result for this search", "empty filter", and the promised-empty hint.
- **Rows:** name + stage badge (زائر/عميل) + promise badge (`وعد 17:00` / `وعد وقت مفتوح`) + return badge, grouped phone (local `05 …`, `dir=ltr`), gift title and state (reste X / استُعملت / انتهت), chevron. Entire row is a 64 px `Link`.
- **Detail sheet** (`components/admin/visitor-detail-sheet.tsx`, server component driven by `?visitor=<uuid>`): bottom sheet on mobile, centered dialog from `sm`, `role="dialog" aria-modal`, labelled heading, drag handle, 44 px close. Content: name/phone/stage/registered date/points, promise (latest any status, 24 h or وقت مفتوح), gift (active/latest with code + remaining/used/expired), existing `TodayActions` (WhatsApp + outcomes with the existing confirmations), open-card link, outcome history with labels (never raw `gift_used`), and delete behind a native `<details>` confirm (server action `deleteCustomerAction`, soft delete, then redirects to Today).
- No client JS was added: opening/closing is the URL, all mutations are Server Action forms, so the sheet survives refresh and can be shared between the two counter phones. `?visitor=` is validated with a UUID regex before the read; a stale id renders a friendly "visitor not found" alert. Verified with Playwright: row click opens the sheet with the correct name, close link returns to the list, no console errors.
- **Known limitation:** because the sheet is server-rendered, there is no focus trap, no Escape-to-close and no background scroll lock. It works with keyboard/back button; a client dialog is the follow-up (`§11`).

## 7. Copy, direction and touch

- Arabic-first with full French parity. New strings live next to the screens that own them (Today, Promises, Visitors, Settings, Poster); promise vocabulary is consumed from `getOwnerCopy(locale).promise` (task-13). No second i18n catalogue was created and `lib/i18n/owner.ts` was not edited by this task.
- Every time/phone/code/value is wrapped in `<bdi>` and/or `dir="ltr"` in RTL; day dates use `ar-DZ-u-nu-latn`/`fr-DZ` in Africa/Algiers.
- Touch targets: bottom-nav slots 72 px, center key 56 px, search/submit/clear 48 px, chips/actions/links ≥ 44 px, poster toggle 44 px, print button 44 px. `input` controls keep the global 16 px font size (no iOS zoom) and the paper primitives (`rounded-[4px]`, chalk/card/tape/rail, hairline borders) are unchanged.
- Accessibility: `aria-current` on nav and chips, labelled search inputs (`sr-only` labels), `role="search"`, dialog labelling, `aria-live` list sections, visible focus rings on new controls, no raw enum strings in the owner UI.

## 8. Files

Changed/created within this task's write scope:

| File | Change |
|---|---|
| `app/[locale]/admin/(protected)/layout.tsx` | safe-area geometry, 5-slot shell, print resets, lock button + offline banner integration |
| `components/admin/admin-bottom-nav.tsx` | 5 slots, 56 px center key, labels/active states |
| `app/[locale]/admin/(protected)/page.tsx` | Today promise section, search/chips, person links, 24 h times, copy fixes |
| `app/[locale]/admin/(protected)/promises/page.tsx` | new promise day page |
| `app/[locale]/admin/(protected)/promises/promise-day.ts` | owner UI adapter over task-13 backend |
| `app/[locale]/admin/(protected)/visitors/page.tsx` | new visitor directory + sheet wiring |
| `app/[locale]/admin/(protected)/visitors/visitor-data.ts` | read-only directory/completed-outcomes SQL |
| `components/admin/visitor-search.tsx` | server-rendered GET search field |
| `components/admin/visitor-filter-chips.tsx` | URL filter chips |
| `components/admin/visitor-detail-sheet.tsx` | visitor detail sheet |
| `app/[locale]/admin/(protected)/settings/page.tsx` | 44 px header actions, data card, visitor link, promise values (root) |
| `app/[locale]/admin/(protected)/poster/page.tsx` | A4/A5 cqw grid, 56 mm QR, print CSS, preview |
| `docs/audit/OWNER-UX.md` | this document |

Integration-owned (not edited here): `lib/actions/promises.ts`, `lib/db/queries/promises.ts`, `lib/domain/promises.ts`, `promises` schema/migration, `lib/i18n/owner.ts`, `components/app/promise-panel.tsx`, PIN auto-lock, offline cache. Their docs: `docs/audit/PROMISE-BACKEND.md`.

## 9. Verification

Run on the integrated tree (Node 26, pnpm 12.18, Next 16.5.1):

| Check | Result |
|---|---|
| `pnpm typecheck` | **exit 0** |
| `pnpm lint` (`eslint .`) | **0 errors**, 2 pre-existing `<img>` warnings in `(store)/card` and `(store)/claim` |
| `pnpm build` | **exit 0**; routes include `/[locale]/admin/promises` and `/[locale]/admin/visitors` (34/34 static pages generated) |
| `pnpm db:migrate` | applied `0002_numerous_komodo` to local `fakarni_dev` only (dev DB had migrations 1–2); production untouched |
| Print | Chromium PDFs: A4 **1 page** (`/Count 1`), A5 **1 page**; A4 sheet 793.69×1122.52 px, QR box **211.64 px = 56.01 mm**, SVG 179.42 px fully inside; A5 QR **211.64 px = 56 mm**; footer 52.91 px above sheet bottom |
| Shell | At 390×844 scrolled to bottom: main bottom **740 px** vs fixed nav top **772 px** (32 px gap) on Settings; `scrollWidth === innerWidth` on all 20 screenshots (320 and 390 px) |
| E2E (Playwright, dev server) | 5-slot nav present + `aria-current` = الوعود; promise row actions work (scheduled → arrived, `outcome_at` set, one `outcomes.returned` row); visitor sheet opens/closes (dialog with correct name); Today quick action height **44 px**; poster A4→A5 toggle switches URL and preview dims; no app console errors (only Next dev `eval()`/HMR CSP noise, absent in production builds) |
| Screenshots | Committed evidence: `docs/screenshots/final2-{today,promises,visitors,settings,poster,card-promise}-390.png`, `settings-fixed-390.png`, `poster-fixed-390.png`, `promise-today-390.png`, `promise-page-390.png`, `offline-admin-390.png` |

Fixture hygiene: the four promises used for visual/E2E checks were tagged `note = 'screenshot fixture'` in the **dev** DB and deleted after verification (promises table back to 0 rows); the one outcome/audit row produced by the click test was removed with the fixture. The six pre-existing dev customers were not modified. No production database or production data was touched.

## 10. Remaining gaps / follow-ups

1. **Today returned/bought inline list:** intentionally delegated to `visitors?filter=returned` because `getTodayData()` excludes completed visitors. If the owner should see today's returns inline, extend that query with a completed-today block and add a `returned` filter branch instead of the outbound chip.
2. **Visitor directory cap:** 250 latest visitors, with a visible "آخر 250 زائر" note. Add cursor pagination when real volume exceeds it (search is client-side over those rows today).
3. **Sheet a11y:** server-rendered overlay has no focus trap / Escape / scroll lock. Convert to a small client dialog (Base UI or `<dialog>`) when the client-island budget allows; keep the URL contract.
4. **Delete flow:** the sheet reuses `deleteCustomerAction`, which soft-deletes and redirects to Today (not back to the filter). A visitor-scoped wrapper can preserve the `q`/`filter` state.
5. **Promise adapter:** `promises/promise-day.ts` is a thin adapter; if backend row shapes change, only this file (plus the two pages) needs updating.
6. **Poster:** container-query units are modern-browser only; the QR falls back to a 212 px fixed box (still inside the sheet) on browsers without `cqw`. The screen preview for A5 is intentionally small; print is exact.
7. **Settings promise block** was added by the root agent outside this task (`app-settings-form`, `settings.ts`); the page passes `promiseEnabled/openTime/closeTime/promiseSlotHour/promiseReminderMinutes` and keeps the data card below it. Validate defaults on a fresh DB via `drizzle/0002` (defaults 09:00/19:00/17/60/on).

## 11. Rollback

All changes are additive UI (two new routes, one nav, two shell files, one poster/settings page). Reverting commit `e21e19b`'s owner UI files restores the 3-slot nav and old poster/settings; migration `0002` is additive with defaults and does not rewrite data. Promise backend rollback is independent and documented in `docs/audit/PROMISE-BACKEND.md`.

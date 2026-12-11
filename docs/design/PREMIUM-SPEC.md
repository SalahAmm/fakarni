# PREMIUM-SPEC — Owner IA, patterns, print, PIN, claim/pass/promise

**Status:** normative design specification. Supersedes the owner IA and route table in `docs/design/DIRECTION.md` §5.4/§5.8 and the owner blueprints in `docs/design/BLUEPRINTS.md` §2 where they conflict. Tokens, palette, typography family and the paper-object direction remain as defined in `DIRECTION.md`; this document adds the precision needed to build the premium version without guessing.
**Companion:** `docs/design/CRITIQUE-PREMIUM.md` — every finding referenced here (`A1`, `B1`, …) is defined there with evidence.
**Constraint:** no PIN reset backdoor, no OTP, no native Wallet, no WhatsApp API, no catalog, no campaigns. One store, one owner PIN, fixed 48-hour gift.
**Date:** 2026-12-11.

## TL;DR — the nine decisions a builder must not re-open

1. **Five owner tabs:** اليوم · الوعود · المسح (normal centre tab, 44 px blue key) · الزوار · الإعدادات. One 56 px screen header, 64 px nav + safe area, no duplicated brand header.
2. **PIN:** 6 digits, PIN on cold launch after 5 min and after 5 min background / 15 min idle, no “remember 30 days”, no reset, no OTP; lock clears the admin snapshot cache.
3. **Today is today:** today's captured visitors only + next promise + a labelled backlog link; server search/filter/pagination, no silent 100/250 caps.
4. **Outcomes:** 56 px actions, confirm only where irreversible, one 4 s undo, no `window.confirm`; WhatsApp marks contacted only after confirmation.
5. **Visitors:** the full book, server search with Arabic name normalization and phone leading-0/suffix matching; filters with global counts; a focus-trapped detail sheet.
6. **Promises:** today/tomorrow/flexible inside the 48 h hold, one active per voucher; owner arrival/no-show windows; one reminder; no extension, no automation claim.
7. **Claim/pass:** claim never loses input, inline Arabic errors, pending CTA; returning visitor sees the truth before writing; pass QR ≥220 px with a 4-module quiet zone; promise row + shop block on the pass.
8. **Settings:** an index of seven subpages, one 56 px save each, safe-area formula; fixed 48 h (no duration editor); privacy rewritten to the real schema.
9. **Poster:** A4 primary / A5 secondary, 60 mm QR, 4-module quiet zone, no app chrome, URL fallback, French line, three steps, one page; print proof required before lamination.

The full contract follows. The 20-item binary gate is §13; the resolved decisions are §14; the screen-state appendix is §15.

---

## 0. How to use this document

- Values in `px` are CSS pixels at 390 × 844. Values in `mm` are physical print units and never convert through the viewport.
- `--token` names refer to `app/globals.css`. Existing palette values must not be re-invented; only the additions in §7.1 are new.
- “MUST” is a ship gate. “SHOULD” is a quality target. Anything not specified is decided by the closest pattern in §4, not by a new one-off.
- All owner copy lives in `lib/i18n/owner.ts` (ar + fr, identical shape). All customer copy goes through `getOwnerCopy`; the legacy `lib/i18n/ar.ts` marketing dictionary must not be used by focused screens.
- All times are UTC in the database and rendered in `Africa/Algiers` with `latn` digits. All phones are E.164 in the database and displayed local `05 …` in LTR isolation.
- Client islands are limited to: forms (claim, login/PIN, setup, settings, new visitor), card actions, tape, scanner, Today/visitor actions, search/filter state if the enhancement in §4.1 cannot be done server-side, and the accessible bottom-sheet controller. Every new island has a one-line justification in the PR and must not pull a new library.
- The spec is ordered so a builder can ship in this sequence: shell/nav → Today → Visitors/detail → Promises → Scan → Settings → lock/PIN → claim/pass/promise → poster/print → errors/offline → polish.

---

## 1. Product principles and success measures

### 1.1 Principles

1. **The counter is the product.** One hand, 10-second glances, interruptions, a customer waiting. Every owner screen must answer a question in under 2 seconds and allow the primary action without scrolling at 320×568.
2. **The owner must be able to finish a day.** A list that never clears, a stale pin, a hidden search or an irreversible tap is a product failure, not a UX nit.
3. **The customer's promise is the shop's promise.** “48 hours” means 48 hours; “one gift per customer” is stated before the form; a returning visitor is told the truth. No copy may describe a feature that the app does not have.
4. **Paper, not SaaS.** Ticket, pass, ledger and printed poster share one material language: 4 px paper edges, hairlines, ink, one blue action, one red deadline. No card-kit radii, shadows, gradients or uppercase Latin eyebrows.
5. **Speed is a feature.** Route changes are instant, lists have no shimmer, the claim has no reload, the print preview is one tap from the sheet. Performance budgets in `AGENTS.md` are a design constraint, not an engineering afterthought.
6. **The lock is part of the product.** The phone is shared, the data is personal, the gift has money behind it. A PIN prompt is a feature the owner can trust, not friction to remove.

### 1.2 Success measures (design must make these measurable)

| Measure | Target | How |
|---|---:|---|
| Claim completion on a 3-year-old Android over Slow 4G | ≥ 80 % of starts | Instrument start/submit/success; no form wipe |
| Claim time (name → pass visible) | ≤ 10 s median | Stopwatch + analytics event |
| Owner find a customer (name/phone) | ≤ 5 s, ≤ 3 actions | Usability test with 5 owners |
| Record an outcome | ≤ 2 taps | Counter walkthrough |
| Poster QR scan success | 100 % at 0.5/1/1.5 m, 3 phones, shop light | Print proof test |
| Promises kept | track, no target | Owner dashboard is not part of v1; data is in the ledger |
| Return rate after 10 completed visitors | track | One honest line, defined |
| PIN prompt on a cold launch after 5 min | 100 % | Device test matrix |

---

## 2. Information architecture

### 2.1 Owner surface — five destinations

| # | Tab label (ar / fr) | Route | Screen title | Primary job | Primary action | Search/filter | Pushed? |
|---|---|---|---|---|---|---|---|
| 1 | اليوم / Aujourd’hui | `/[locale]/admin` | اليوم | Today's work queue + next promise | `+ زائر` (new visitor) | compact search → Visitors; filter chips in queue | root |
| 2 | الوعود / Promesses | `/[locale]/admin/promises` | الوعود | Customers who promised to return | none (row actions) | segments اليوم/غدوا/فاتو + search | root |
| 3 | المسح / Scanner | `/[locale]/admin/scan` | المسح | Scan a pass or look up by phone | «شغّل الكاميرا» / search | manual phone/code input | root (centre key) |
| 4 | الزوار / Visiteurs | `/[locale]/admin/visitors` | الزوار | The customer book: find, read, correct | `+ زائر` | full search + filters + sort | root |
| 5 | الإعدادات / Réglages | `/[locale]/admin/settings` | الإعدادات | Shop, gift, promises, poster, security, data | none | none | root |

Pushed screens (tab bar hidden, back arrow in the screen header):

| Route | Title | Purpose |
|---|---|---|
| `/[locale]/admin/new` | زائر جديد | Staff-assisted claim |
| `/[locale]/admin/poster` | البوستر | Print preview + print |
| `/[locale]/admin/settings/shop` | المتجر | Identity, address, contact |
| `/[locale]/admin/settings/gift` | الهدية | Offer, gift name, terms (48 h fixed) |
| `/[locale]/admin/settings/promises` | الوعود | Slot hour, opening hours, reminder lead, enable |
| `/[locale]/admin/settings/security` | الأمان | PIN, lock policy, lock now |
| `/[locale]/admin/settings/data` | البيانات | CSV export, retention, delete instructions |
| `/[locale]/admin/settings/about` | حول | Version, support WhatsApp, privacy, legal |
| `/[locale]/claim` | claim | Customer claim |
| `/[locale]/card` | رجّع بطاقتك | Recovery |
| `/[locale]/card/[token]` | بطاقتك | The pass |
| `/[locale]/privacy` | الخصوصية | Privacy notice |

Overlays, addressable by URL so they survive a refresh and are shareable between counter phones:

| Overlay | URL | Entry |
|---|---|---|
| Visitor detail sheet | `/[locale]/admin/visitors?visitor=<uuid>` | any row in Today/Visitors |
| Promise detail sheet | `/[locale]/admin/promises?promise=<uuid>` | any promise row |
| Outcome sheet | `?outcome=<customerId>` (or inside the detail sheet on <640 px) | row action |
| Print instructions sheet | `/[locale]/admin/poster?help=1` | poster |

Tabs never carry badges. Counts live in the screen (the number is the information; a dot on a tab is furniture).

### 2.2 Owner shell anatomy

```
┌──────────────────────────────────────────────┐  safe-area-inset-top
│ [title 24/32]                        [action] │  56px screen header
│ [date / meta 12/20]                   [lock]  │
├──────────────────────────────────────────────┤
│                                              │
│  screen content — 16px inline gutters        │
│                                              │
├──────────────────────────────────────────────┤
│  اليوم   الوعود   [مسح]   الزوار   الإعدادات   │  64px + safe-area
└──────────────────────────────────────────────┘
```

- **One header, not two.** The shipped product stacks a brand header (56) and a screen header; the premium shell has one 56 px header owned by the screen. The shop name appears on Today only, in the meta line, and in Settings → المتجر; the owner knows what app they opened.
- Header: title at the inline start (right in RTL), meta line optional (`date`, `subtitle`, `last sync`), end area max **two** controls: one primary (44 px icon or ≤96 px labelled) and the lock (44 px). No back control on a tab root. On pushed screens: back 44 px at the start, title 20/28, one end action.
- Bottom nav: 64 px + `env(safe-area-inset-bottom)`; Paper background; 1 px `--rail` top rule; five equal cells (`grid-cols-5`, `minmax(0,1fr)`); 24 px lucide icons; labels 11/16 600; active = blue icon + label + 2 px blue rule inset 12 px at the top of the cell. **No** pill, tinted circle, badge, shadow, bounce or raised key. The scan cell contains a 44 × 44 blue square with a 24 px white viewfinder, 12 px radius; the label sits under it like every other tab. On pushed screens, hide the bar (`print:hidden` too).
- Content bottom padding: `calc(var(--owner-nav-h) + env(safe-area-inset-bottom) + var(--space-4))` where `--owner-nav-h: 64px`. One token, one rule; no literal `pb-20` anywhere. When the nav changes height, the constant changes once.
- Content max width: 480 px column centred at every viewport. No desktop multi-column owner layout; at ≥768 px the column sits on Chalk with 1 px side rules per `DIRECTION.md` §5.1.
- Route changes: instant. No page slide, no fade, no loading page except a reserved-rows skeleton when a list is genuinely waiting.

### 2.3 Bottom tab specifications

| Property | Value |
|---|---|
| Bar height | 64 px + safe area |
| Cell | equal width (320/5 = 64 px); 64 px tall |
| Icon | 24 × 24, stroke 1.7; active stroke 2 |
| Label | 11/16 600; truncate with `max-w-full`; approved labels only |
| Active | icon and label `--tape`; 2 px rule at top of cell, `inset-inline: 12px` |
| Inactive | `--muted-foreground` |
| Scan cell | 44 × 44 `--tape`, 12 px radius, white 24 px icon; no shadow/ring |
| Safe area | `padding-bottom: env(safe-area-inset-bottom)` on the bar; `touch-action: manipulation` |
| Press | background 6 % ink for 90 ms; no scale |
| Screen reader | `<nav aria-label="أقسام المتجر">`; `aria-current="page"` on active |

### 2.4 Customer routes and navigation

No customer tab bar in v1. The pass is the customer's home; the shop block and promise live on it. Routes: claim, card (recovery), card/[token], privacy. The top bar has brand + `Français/العربية` + a `فريق المتجر` text link (not a bare key icon) in the footer of the claim/pass, not in the primary header.

### 2.5 URL state contract

| Parameter | Screen | Values | Default |
|---|---|---|---|
| `q` | Today, Visitors, Promises | free text, trimmed, ≤40 chars | empty |
| `filter` | Today, Visitors | `all`, `open`, `expiring`, `promised`, `returned` | `all` |
| `filter` | Promises | `all`, `today`, `tomorrow`, `scheduled`, `arrived`, `no_show`, `cancelled`, `expired` | `today` |
| `sort` | Visitors | `recent`, `soonest`, `name` | `recent` |
| `visitor` | Visitors | uuid | none |
| `promise` | Promises | uuid | none |
| `format` | Poster | `a4`, `a5` | `a4` |
| `src` | Claim | `qr`, `poster`, `counter` | `qr` |

Rules: unknown values fall back to defaults; changing a filter never clears the search; clearing the search never changes the filter; the back button must restore the previous list state; overlays must not push the list to a scroll jump.

---

## 3. Screen specifications

### 3.1 Today — `/[locale]/admin`

**Job:** “What do I do in the next hour?” The queue is the page; everything else is context.

**Anatomy (390 × 844):**

| Order | Element | Spec |
|---|---|---|
| 1 | Screen header 56 | `اليوم` 24/32 600 + date 12/20 meta; end: `+ زائر` primary 44 (icon + label if space) and lock 44 |
| 2 | Next promise row (if any) | 56 px, Paper, hairline bottom: clock 16/24 600 tabular, customer name 14/20 600, status 12/20 meta; tap → promise sheet. If none, a 32 px line «ما كانش وعود اليوم» + text link «شوف الوعود» |
| 3 | Metric strip | 3 equal cells, 64 px: number 24/28 600 tabular + label 11/16 meta. Labels exactly: `جاو اليوم`, `ينتهي في 24 ساعة`, `ما تواصلناش`. Each cell is a filter link; active cell gets a 2 px bottom rule and stays in place (no layout shift) |
| 4 | Search + filter | One 44 px search field with a leading magnifier (`ابحث بالاسم ولا الهاتف`) that submits to Visitors on Enter and shows a clear button when on; a 44 px «فلترة» control opens the chip row. On first load the chip row is collapsed to save 44 px; once expanded it stays for the session. Chips per §4.1 |
| 5 | Backlog row (conditional) | If open visitors older than today exist: a 48 px ledger row `3 زوار من الأيام اللي فاتو — شوفهم` → Visitors `filter=open&sort=soonest`. Never mix old rows into today's queue |
| 6 | Queue | Rows per §4.3. Sections: `دير الآن` (max 5: promise due within 60 min, expiry < 6 h, no contact > 20 h) then `باقي اليوم`. If no rows: empty state |
| 7 | Footer metric | 1 line, 12/20 full contrast: `آخر 30 زائر مكملين: 12 رجعو ولا شراو (40%)`; below it 11/16 meta `نجمعو: 8 / 10` when <10 completions. Definition in §6.2. |

**Row content (priority order):**
1. Name 16/24 600; promise badge if scheduled (`وعد 17:00`, 20 px high, Paper/blue, no pill).
2. Phone 12/16 tabular LTR isolated.
3. Gift + remaining: `ليلة هنية VIP · باقي 47 ساعة`; when < 6 h use `--stamp`; when expired `الهدية انتهت`.
4. State text (single vocabulary): `جديد` / `تم التواصل 10:12` / `وعد 17:00` / `استعمل الهدية` / `شرا` / `رجّع` / `ما رجعش`.
5. Actions: `واتساب` 56 filled blue (if consent) + `سجّل النتيجة` 56 outlined; the whole name block is a 44+ tap target to the visitor sheet. If no WhatsApp consent, a 11/16 line «بلا إذن واتساب» instead of a dead button.

**States:**

| State | Presentation |
|---|---|
| Loading (first load) | 4 reserved rows 88 px with name/gift placeholders in `--muted`; no shimmer |
| Empty, no visitors at all | icon 40 `calendar`, `ما كانش زوار اليوم.` 16/24 600, `حط البوستر قدام الباب ولا سجّل زائر بيدك.` 13/20 meta, primary `سجّل زائر` 48, secondary `افتح البوستر` 44 |
| Empty filter | `ما كانش زوار في هذا الفلتر.` + `شوف الكل` text link; filter chips stay visible |
| Empty search | `ما لقيناش زوار بهذا البحث.` + `امسح البحث`; keep query visible |
| Offline snapshot | 32 px line under the header: `آخر نسخة محفوظة — 09:12` + retry; outcomes disabled with explanation (§4.6). Never show “live” data without its age |
| Error | in-list error block: `ما قدرناش نقراو القائمة.` + `عاود` 48; keep header and filters usable |
| All handled | `كلش متابع.` 20/28 600 + `شوف الزوار` 48 secondary; do not show a fake queue |

**Interactions:** tapping a row opens the visitor sheet; `سجّل النتيجة` opens the outcome sheet; WhatsApp opens WhatsApp with a prefilled message and records “contacted” only after the sheet asks «تواصلت؟» (§4.5); pull-to-refresh is disabled; a 44 px refresh control is not needed because a 30 s client revalidation on focus is allowed only if it does not shift layout.

**Edge cases:** name > 24 chars truncates with the full name in the sheet; no name renders `زائر بلا اسم`; deleted customer → 404 state, not a broken row; phone missing → hide the phone line; >100 today's visitors → today's queue paginates at 50 with `عرض المزيد`; never a silent cap.

---

### 3.2 Promises — `/[locale]/admin/promises`

**Job:** “Who promised to come back, and when?” A promise is a preference inside the 48 h hold, not a second gift.

**Anatomy:** header (`الوعود`, date meta, lock) → segment control `اليوم | غدوا | الكل` (44 px, one choice) → metric strip (3 cells: `مبرمج`, `وصل`, `ما جاءش`) → search 44 → promise rows → empty state.

**Row (88 px):** time 20/28 600 tabular LTR at the inline start (48 px column), name 16/24 600, phone 12/16, gift 13/20, status 12/20 with a 2 px stripe: scheduled `--tape`, arrived `--success-foreground` (text only), no-show `--muted`, cancelled/expired `--muted`; chevron. No inline action buttons in the row.

**Promises detail sheet (90dvh):** identity; promise status and slot (`اليوم 17:00`); hold-until (`محجوز حتى 19:00`); source (`من البطاقة` / `من الكاونتر`); reminder status (`تذكير: انبعث 16:00` / `ما انبعثش`); customer note; actions:
- `وصل` primary 56 (enabled from 60 min before the slot until the hold ends).
- `ما جاءش` 56 outlined, enabled only after the slot (domain `canRecordPromiseNoShow`); asks once, then records.
- `ألغي الوعد` 44, red text, only before the slot (`isPromiseCancellable`); confirmation mentions the customer by name.
- `افتح الزائر` 44; `افتح البطاقة` 44.
After any action: sheet closes; the promise row updates in place; one 4 s undo snackbar (except arrival, which is reversible via a second tap? — all promise writes are undoable within 4 s; no-show may be undone within 4 s, after which it is a compensating event).

**States:** no promises today → `ما كانش وعود اليوم.` + `كي يقولك زبون «نرجع»، سجّل الوعد من بطاقته.`; tomorrow empty → `ما كانش وعود لغدوا.`; past/no-show list is under `الكل` with a `فاتو` segment, not silently hidden.

**Rules:** one active promise per voucher; options only while the voucher is active; slot hour and opening hours come from Settings → الوعود; reminder is one push at `promiseReminderMinutes` before the slot (never a second); no promise beyond voucher expiry; all times Algiers.

---

### 3.3 Visitors — `/[locale]/admin/visitors`

**Job:** the customer book. Find anyone in ≤ 5 s; read the truth; correct a mistake.

**Anatomy:** header (`الزوار`, `عدد الزوار` meta, lock, `+ زائر` primary) → search 48 (name/phone) → filter chips (horizontal, per §4.1) → sort control (44 px `الأحدث | الأقرب انتهاء | الاسم`) → result count 12/20 (`124 زائر`) → rows → `عرض المزيد` 48.

**Row (80–96 px):** name 16/24 600 + stage text (`زائر` / `عميل`) + promise badge; phone 12/16 LTR; gift line 13/20 (`ليلة هنية VIP · باقي 47 ساعة` / `انتهت` / `استعملت`); last outcome 12/20 meta (`آخر نتيجة: شرا · 10 ديسمبر`); chevron. Whole row is the target.

**Filters:** `الكل` (default), `جدد` (created in the last 7 days), `بلا متابعة` (no terminal outcome), `ينتهي قريباً` (active voucher expiring < 24 h), `عندهم وعد` (scheduled), `رجعو/شراو` (terminal `returned`/`bought`). Counts are global totals, not search-dependent; the count next to a filter is the count *before* the search string is applied, with the result count shown separately. No “returned” shortcut that navigates to another screen.

**Pagination:** server-side cursor, 50 rows; `عرض المزيد` appends; the empty state never says “the last 250”. Search runs on the server (`ILIKE` on normalized name, phone suffix), not on a loaded page.

**Sort:** `recent` (created desc, default), `soonest` (active voucher expiry asc, expiring first), `name` (Arabic collation). Sort is URL state.

**Empty states:** no customers: icon + `ما كانش زوار بعد.` + `سجّل أول زائر` 48 + `افتح البوستر` 44. Search empty: `ما لقيناش زوار بهذا البحث.` + clear. Filter empty: `ما كانش زوار في هذا الفلتر.` + `شوف الكل`. Never a blank white page.

**Row tap:** opens the detail sheet (§3.4 / §4.4). Middle-click/new tab must also work (the row is an `<a href="?visitor=…">` with an accessible name).

---

### 3.4 Visitor detail sheet

**Anatomy:** 16 px top corners, Paper, 90dvh max; grabber 32×4; header (close 44 at end; eyebrow removed; name 20/28 600; phone 12/16 LTR; stage 12/20) → facts grid 2 columns (مسجل من / آخر تواصل / الهدية / الوعد) → outcome actions (WhatsApp 56 filled if consent; `سجّل النتيجة` 56 outlined; `فتح البطاقة` 44) → timeline (created, contacted ×n with time, outcomes, promise, note; latest first, `role="list"`) → danger zone (`حذف الزائر` inside a collapsed `<details>` with typed confirmation; no “confirm” caption after the button).

**Behavior:** opens from URL; Escape, scrim and swipe down close; body scroll locked; focus trapped and restored to the triggering row; `aria-modal="true"`; heading is the accessible name; one client island controls only presentation (open/close/focus), data stays server-rendered. The client island is justified by accessibility and must add <2 KB.

**States:** deleted customer → close the sheet and show a list-level notice; no outcomes → `ما كانش سجل بعد.`; long names wrap; phone missing → hide row.

**Delete:** a 44 px red text affordance; opens a dedicated confirmation step showing the customer's name and `هذا يحذف الزائر وبياناته نهائياً. ما كانش رجوع.`; type the last name (or tap-and-hold for 1 s) to enable `احذف نهائياً` 56; after delete → success notice with a 10 s «تراجع» if soft delete can be restored, otherwise no undo and a clear statement. Never `window.confirm`.

---

### 3.5 Scan — `/[locale]/admin/scan`

**Job:** the camera is the screen; the customer result replaces the camera.

**Anatomy (camera state):** 56 px header over the camera with close/back 44 (chalk icon); full-bleed video (`100dvh` minus nav) with a 264 × 264 reticle (4 L-shaped brackets 28 × 28, 2 px Paper); one 13/20 line under the reticle `وجّه الكاميرا لبطاقة الزبون.`; a 56 px bottom row: `ضوّ` torch toggle and `بحث برقم الهاتف` manual entry; the bottom nav stays visible. No duplicated page title + card title: one title `المسح` in the header only.

**Manual phone:** a 48 px input (`05 55 12 34 56`, inputMode tel, dir ltr) + `بحث` 48; accepts full local, +213, last 6 or last 4 digits; error under the field.

**Result:** a visitor summary panel (not a second page): name 22/28, stage, phone, gift state, promise badge, last outcome; primary `واتساب` 56 (if consent), `سجّل النتيجة` 56, `افتح البطاقة` 44, `حذف الزائر` in the sheet only; `امسح واحد آخر` 44 resets and returns the camera. After a successful scan, haptic 8 ms (Android, guarded). Scanner decodes every 250 ms max, stops on first token, and never keeps the camera after navigation.

**States:** camera off → a single 4:3 placeholder with the `شغّل الكاميرا` 48 action and one sentence; permission denied → `ما قدرناش نفتحو الكاميرا.` + `اكتب رقم الهاتف` manual input; invalid QR → `هذا ماشي QR بطاقة.` inline, camera stays; not found → `ما لقيناش بطاقة.` + `جرّب بالهاتف`; expired/used gift → the result panel states it in text and the gift action is disabled.

---

### 3.6 Settings — `/[locale]/admin/settings` and subpages

**Index (root):** header (`الإعدادات`, lock) → 7 rows, 56–64 px each, icon 24 + label 15/24 600 + chevron; grouped by a 24 px gap, not cards:

| Group | Row | Subtitle | Route |
|---|---|---|---|
| المتجر | المتجر | الاسم، العنوان، واتساب | `/settings/shop` |
| الهدية | الهدية | العنوان، الوصف، الشروط · 48 ساعة | `/settings/gift` |
| الوعود | الوعود | توقيت الوعد والتذكير | `/settings/promises` |
| الطباعة | البوستر | معاينة وطباعة A4/A5 | `/admin/poster` |
| الأمان | الأمان | رمز PIN والقفل | `/settings/security` |
| البيانات | البيانات | تصدير CSV والحذف | `/settings/data` |
| حول | حول | الإصدار والدعم والخصوصية | `/settings/about` |

**Subpage rules:** 56 px header with back 44 + title 20/28 + no end action (except Poster: `اطبع`); 16 px padding; one bordered Paper section per logical group; **one 56 px save button per subpage, sticky above the safe area** (not after a 2,000 px form); dirty-state guard: leaving with unsaved changes asks `عندك تغييرات ما تحفظتش. تحب تخرج؟`; save success shows a 32 px success line `تحفظ.` with `aria-live="polite"` and the button returns to rest. Inline validation per field, 13/20 600 red text under the field + red rule. No `sm:grid-cols-2` inside the 480 px shell (G7): one column; bilingual fields carry a language label and `dir="auto"`; long values get a character count, not a clipped input.

**Shop:** shop name ar/fr (2–40 each), address ar/fr (2–80), wilaya (2–40), phone and WhatsApp (E.164 validate, display local). Phone/WhatsApp help: `رقم جزائري: 05/06/07 — يتحول لـ +213`. WhatsApp field must offer `نفس رقم الهاتف` checkbox.

**Gift:** offer title ar/fr (2–40), subtitle ar/fr (2–80), gift name ar/fr (2–40), terms ar/fr (2–200, textarea 4 rows). **Duration is a fixed 48 h row, read-only**, with a note `مدة الهدية ثابتة: 48 ساعة` (E5). A live preview of the claim header appears below the fields (only text, no new client lib).

**Promises:** enable switch (default on), opening time / closing time (09:00 / 19:00), slot hour (17:00), reminder lead (60 min, options 30/60/120/240), with the line `إذا كان الوعد خارج ساعات العمل، ما يتسجلش.` No campaign controls, no quiet hours UI.

**Security:** `قفل الآن` 48 (does what the lock does), lock policy read-only `تقفل بعد 5 دقائق في الخلفية ولا 15 دقيقة بلا حركة.` (AGENTS rule), `بدّل رمز PIN` row → dedicated 3-step keypad (§9.4), `آخر دخول` line (time/date), `نسيت الرمز` support line `ما كانش استرجاع. إذا نسيت الرمز، تواصل مع مسؤول التطبيق.` Never a reset button. Optional: `الأجهزة` list is out of scope in v1.

**Data:** `صدّر CSV` 48 primary (downloads immediately, file name `fakarni-visitors-YYYY-MM-DD.csv`), a 12/20 list of included columns, retention sentence (`الهدية 48 ساعة؛ ملف الزائر يبقى حتى تحذفه.`), `حذف بيانات زائر` explanation with a link to Visitors search, and a warning that the CSV contains personal data. No “delete all” button without a typed confirmation; not in v1.

**About:** app version + build, brand `MyLife VIP`, support WhatsApp 48, privacy link, legal shop name, last-updated date of the privacy notice. This is where release/update info lives (`نسخة جديدة — حدّث`).

---

### 3.7 Poster preview — `/[locale]/admin/poster`

Full print spec in §8. The screen: 56 px header back + `البوستر` + `اطبع` 44; a format switch `A4 | A5` (44 px segmented); a meta line `A4 · 210 × 297 mm · 100%`; the scaled sheet; a 12/20 hint `المعاينة بنسبة 100 %. قبل الطباعة، تأكد من «الحجم الفعلي».`; `كيفاش تطبع` 44 opens the help sheet; bottom `رجوع`. The tab bar is hidden (pushed screen). Never claim “print without network”: the page must load first.

### 3.8 Claim — `/[locale]/claim`

See §10.1 for the full flow, copy and validation.

### 3.9 Pass — `/[locale]/card/[token]`

See §10.7 for anatomy, states, promise row and QR engineering.

---

## 4. Patterns

### 4.1 Filter chips

- One horizontal row, 44 px tall, 12/20 600 labels, count 11/16 tabular **inside** the chip (`الكل 124`), gap 6 px, 16 px start/end padding; active chip filled `--tape` with Paper text; inactive Paper with 1 px `--border`.
- 320 px: 2.5 chips visible is acceptable; the row **must** show an edge affordance: a 24 px Paper-to-transparent gradient at the inline end and the row itself scrolls with momentum. Do not clip a label without a fade; do not hide the scrollbar without the affordance.
- Chips are the only filter UI; no dropdowns, no multi-select, no “apply” button. Selecting one updates the URL and the list immediately.
- **Instantness:** the list is server-rendered; the chip is a link. If the whole route takes >300 ms on Slow 4G, upgrade to a client filter island that keeps the current DOM and uses `history.replaceState` — but the URL contract in §2.5 must stay. Scroll position must be preserved; focus moves to the result-count element (`tabIndex="-1"`, `aria-live="polite"`).
- Counts are totals of the shop (or of the current search, if the product chooses; the spec chooses **global totals** so the owner can see the backlog at a glance; the result count under the row reports the filtered count).
- The active chip must always be visible on load: scroll the row so the active chip is in view.
- No chip navigates to another screen. Today's `رجعو/شراو` filter is in the chip row too and keeps `Today` as the screen (it filters today's terminal rows) — or it is removed; the spec chooses to **remove it from Today** and keep it in Visitors only, because Today is today's work.

### 4.2 Search

- Field: 48 px, Paper, 1 px `--input`, 0 radius, leading magnifier 16 px at the inline start (12 px), 15/24 input text, placeholder 15/24 `--muted-foreground`, Enter submits, clear `×` 44 appears only when non-empty.
- Server-side only: minimum 2 characters; trimming; max 40 characters; debounce 300 ms if live search is added; a submit button is **not** required for the primary flow — Enter is the action. Keep a visible `ابحث` button on the first version for discoverability; it is 44 px and sits at the inline end; once the field is used 3 times, it can collapse (do not ship both a full-width blue button and Enter; the shipped WIP search row wastes 60 px on a submit button and a clear button — replace with one 48 px field + inline clear).
- Matching rules (server): name after Arabic normalization (strip tashkeel/tatweel, unify `أ/إ/آ/ا`, `ى/ي`, `ة/ه`, collapse spaces, case-insensitive for Latin); phone: strip non-digits, accept `0X…`, `213…`, `+213…`, and last 6/last 4 digits; never require the full number unless the user typed the full number; a 2-digit query is not enough for phone (name is fine at 2).
- States: loading (reserved result count only), empty (search-specific copy), error (`ما قدرناش نبحث. عاود.`), offline (`البحث يحتاج شبكة` + disabled field). Results are announced with `aria-live="polite"` and focus moves to the count, not the first row.
- URL: `q`; back/forward restore the query and results; the field keeps its value on reload.
- The search is available on Visitors and Promises; on Today it is a link to Visitors with `q` prefilled (Today has no result list of its own beyond the queue). This prevents two different search behaviours.

### 4.3 List rows

- Min height 72 px, Today 88 px, Visitors 80 px; 1 px hairline bottom, no card container around the list; 16 px inline padding; a 4 px status stripe only where status matters (Today queue, promise rows) and never as decoration.
- Anatomy: name (16/24 600), phone (12/16 tabular, LTR isolated), gift line (13/20), state (12/20, right-aligned meta), one chevron 16 px at the inline end. Actions are 44–56 px and sit on their own line, not squeezed beside the name; at 320 px they wrap and never shrink below 44.
- Long text: name truncates at one line with the full name in the sheet; gift line clamps to 2 lines at 13/20; phone never wraps; the row height is stable.
- The entire name block is a link to the detail sheet; do not make the whole row a button when it contains other buttons (nested interactive controls are invalid). The chevron and name block are one 44 px target.
- Empty/loading rows never shift: reserve the height (88/80 px) with blank placeholders, no shimmer.
- RTL: stripe starts the row, chevron points inline-end, phone is LTR; never reverse the phone digits manually.

### 4.4 Detail sheet

- Container: `position: fixed; inset: 0; z-50`; scrim `--night` at 42 %; sheet bottom on mobile, centred dialog at ≥640 px; max width 480; max height 90dvh (85dvh desktop); 16 px top corners; Paper; **no shadow except a 1 px top rule** (`0 -1px 0 rgba(35,40,64,.12)`); grabber 32×4 at 8 px.
- Header: 16 px top, 16 px inline; title 20/28 600 (the customer/promise name), subtitle 12/16; close 44 at the inline end; sticky while the body scrolls.
- Body: `overflow-y:auto; overscroll-behavior:contain`; padding 16; sections separated by 12 px / hairlines, not nested cards. A sticky bottom action bar only when actions must remain reachable: 64 px + safe area, Paper, top hairline; max two primaries.
- Behaviour: open = 240 ms translateY 100 %→0, scrim 160 ms; close = 200 ms reverse; drag 1:1 on the grabber/header, release snaps at 30 % or 0.4 px/ms; no overshoot. Escape, scrim click, close button all close. Focus trapped, initial focus on the sheet heading (`tabIndex="-1"`), restored on close; background `inert` + `aria-hidden`. URL is the state (`?visitor=`, `?promise=`); closing uses `history.back()` when it opened from a push, else `replaceState` to the base list. Do not scroll the list on close.
- The sheet is a client island **only** for focus/escape/gesture/URL sync; data and actions stay server-rendered.
- Content rule: facts first, actions second, history third, destructive last. No marketing, no “summary cards”, no multiple radii.

### 4.5 Outcome recording and undo

- Entry: row action or sheet; the outcome sheet lists the customer's name in the title: `سجّل نتيجة — أمينة بن علي`.
- Actions (one per row, 56 px): `تم التواصل` (secondary), `رجّع` (primary blue), `شرا` (primary blue), `استعمل الهدية` (outlined red, asks first), `ما رجعش` (outlined muted, asks once, no red). Buttons state the consequence in 12/20 meta under the label only when the action is irreversible.
- After a write: close the sheet (200 ms); update the affected row in place; show **one** snackbar above the nav: 48 px, Paper, 1 px `--rail`, text `تسجّل.` + `تراجع` 44 for 4 s. Tapping undo reverses the write (soft-delete the outcome, restore voucher/stage) and announces `تراجع.`. No stacked toasts, no confetti, no modal success.
- WhatsApp: tapping opens WhatsApp and marks nothing. On return (visibilitychange), if `lastContactAttempt` is within 10 min, show a one-line prompt in the row/sheet `تواصلت مع {name}؟` with `نعم` / `لا`; `نعم` records `contacted` idempotently. Never mark contacted before the message exists.
- Guard: `gift_used` asks `تستهلك هدية {name}؟` with `استعمل` / `رجوع`; `bought`/`returned` do not need a modal; `lost` asks once in the sheet (not `window.confirm`) because it is terminal and affects the return metric.
- All writes are idempotent per (customer, kind, client token); the button disables while pending; a failed write keeps the sheet open with `ما تسجلش. عاود.` and no data loss.
- Offline: outcome/delete/export actions are disabled with `بلا شبكة — السجلات تتقفل حتى ترجع الشبكة.`; read-only snapshot only.

### 4.6 Loading, empty, error, offline, destructive

| State | Rule |
|---|---|
| Loading | reserved geometry (no height shift), 3–4 placeholder rows with `--muted` fill, no shimmer/pulse. Skeleton only at first load; subsequent list updates keep old rows and dim them |
| Empty no data | icon 40 (lucide, `--muted`), title 16/24 600, one sentence 13/20 meta, one primary 48 + one secondary 44 |
| Empty filter | title says what filter means; `شوف الكل` 44; chips stay visible |
| Empty search | shows the query in quotes; `امسح البحث` 44; no “create” action |
| List error | inline block under the header: `ما قدرناش نقراو القائمة.` + `عاود` 48; filters/search remain usable |
| Offline | one 32–36 px line: `بلا شبكة — آخر نسخة محفوظة 09:12` + `عاود`; list is read-only; write buttons disabled with a tooltip/announcement; never a full-screen error for a cached pass |
| Route error | full screen: brand mark, title `ما قدرناش نحمّلو الصفحة.` 20/28 600, one sentence 13/20, `عاود` 48, `رجوع للبطاقة` 44, reference code 11/16 (`المرجع: 8F2A`) for support |
| 404 / invalid card | brand, `ما لقيناش الصفحة.` 20/28 600, one sentence, primary `بطاقتي` 48, secondary `المتجر` 44; locale-correct; no English, no mixed sentence |
| Offline first visit | `أول زيارة تحتاج شبكة.` + `عاود` + one line explaining the pass will be saved on the phone; no fake card |
| Delete | never `window.confirm`; dedicated confirmation with the target's name; 56 destructive button; typed/last-name or hold; success/undo per §3.4 |
| Print | see §8.5 |

### 4.7 Forms and validation

- Labels 13/20 600 above; inputs 48 px (claim 56 px ruled lines), 16 px text minimum (no iOS zoom), 0 radius; help 12/20 meta directly under; error 13/20 600 `--stamp` under the field, rule turns 2 px `--stamp`, field `aria-invalid`, error `aria-describedby`, summary `role="alert"` at the top on submit.
- Validation happens on blur (not on every keystroke) and on submit; server re-validates with Zod and returns field errors with the same shape as client; **never redirect to display an error** (E1).
- Required marks: no asterisks; label `إجباري` only where it is non-obvious; consent is one checkbox 20 px with a 44 px touch label.
- Submit: 56 px full width, blue; pending = disabled + `جاري…` text; no spinner; double-submit prevented by a client token.
- Unsaved changes: browser `beforeunload` only for multi-field subpages; in-app back asks `تحب تخرج بلا ما تحفظ؟`.
- Long bilingual values: `dir="auto"`, text-start, character counter, preview line; never clip silently.

### 4.8 Navigation and back behaviour

- Tabs are push routes with instant transitions; back from a tab returns to the previous tab, not to claim.
- Pushed screens (poster, settings subpages, new visitor) show back and hide the tab bar; hardware/browser back works.
- Sheets push a history entry; back closes the sheet, not the list; closing via button uses `history.back()` when possible so the next back does not reopen it.
- Deep link to a sheet (`?visitor=`) renders the list behind it; refresh keeps it; sharing keeps it.
- No route animation; only the sheet and the claim→pass moment animate.

---

## 5. Component inventory

Every component receives `locale`, copy comes from `owner.ts`, and no component hard-codes owner-facing text.

| # | Component | Anatomy | Sizes | States | A11y / rules |
|---|---|---|---|---|---|
| 1 | `OwnerShell` | safe-top, header slot, main, nav | 56 header, 480 column, 64 nav | normal, offline, locked | one header; nav height token |
| 2 | `OwnerTabBar` | 5 cells, centre scan 44 key, labels | 64 + safe | active/inactive/pressed | `nav` label, `aria-current`; no badges/shadows |
| 3 | `ScreenHeader` | title 24/32, meta 12/20, end actions | 56 | root/pushed/detail | h1; back 44; max two end controls |
| 4 | `IconButton` | 44 square, 24 icon | 44 | rest/pressed/focus/disabled | mandatory `aria-label` |
| 5 | `PrimaryButton` | 56, label 15/24 600 | 56 full/auto | rest/pressed/loading/disabled | one primary per screen; no scale |
| 6 | `SecondaryButton` | outline 56/44 | 56/44 | rest/pressed/disabled | borders only |
| 7 | `TextButton` | 44 tall, 13/20 600 | 44 | rest/pressed/focus | no underline except inline links |
| 8 | `LedgerRow` | name/phone/gift/state/stripe/actions | 80–96 | normal/urgent/expired/used/promise/loading | row link + separate actions; stable height |
| 9 | `MetricStrip` | 3 cells number+label | 64 | default/active/zero | active = filter; `aria-current` |
| 10 | `FilterChipBar` | 44 chips, count | 44 | default/active/focus/scrolled | nav label; edge fade; visible active chip |
| 11 | `SearchField` | 48, icon, clear | 48 | idle/typing/loading/error/offline | label sr-only; Enter submit; 2-char hint |
| 12 | `SegmentedControl` | 2–3 segments, 44 | 44 | selected/unselected | `role="tablist"`/radio semantics |
| 13 | `Sheet` | scrim, grabber, header, body, actions | ≤90dvh | open/closed/loading/error | focus trap, Escape, restore, URL state |
| 14 | `ActionBar` | sticky bottom, max 2 + 1 secondary | 64 + safe | default/pending/offline | safe-area padding; no overlap |
| 15 | `OutcomeButton` | 56 label + consequence | 56 | default/pressed/pending/disabled | destructive copy, no red for “lost” |
| 16 | `UndoSnackbar` | 48, text + undo | 48 | visible/out | `role="status"`, 4 s, one at a time |
| 17 | `StatusBadge` | text only, optional 2 px stripe | 20 high | scheduled/arrived/no-show/expired/used | never color-only; no pill |
| 18 | `FactRow` | label 12/20 meta + value 14/20 | 32 | default/missing | `<dl>` semantics |
| 19 | `Timeline` | entries with kind + time | 44 each | populated/empty | `ol`, time `datetime` |
| 20 | `EmptyState` | icon, title, body, 1–2 actions | 240 | no-data/filter/search/error/offline | copy variants, no illustration |
| 21 | `ErrorSurface` | brand, title, body, actions, ref | full | route/404/offline | one locale per surface |
| 22 | `PinKeypad` | 6 boxes, 1–9/0/⌫, unlock 56 | 64 keys | empty/typing/error/checking/locked | hidden input, `inputMode`, screen-reader digits |
| 23 | `LockScreen` | plaque, title, reason, keypad, support | full | locked/locked-out/offline | never shows customer data |
| 24 | `ClaimForm` | ruled fields, consent, CTA | 56 fields | idle/invalid/pending/success/returning | preserves values; inline errors |
| 25 | `PassCard` | seam, plaque, name, QR, tape, gift | 16 margins | active/expiring/expired/used/promise | QR accessible name, tape `aria-hidden` + text |
| 26 | `PromiseRow` | time, name, status, chevron | 88 | scheduled/arrived/no-show/cancelled | no inline actions |
| 27 | `PromisePanel` (customer) | options/active/cancel | card | none/scheduled/cancelled/expired | one promise; honest copy |
| 28 | `PosterSheet` | A4/A5, cqw/mm layout, QR, footer | async | preview/format/print | print proof (§8) |
| 29 | `SettingsListRow` | icon, label, subtitle, chevron | 56–64 | default/pressed | whole row link |
| 30 | `StatLine` | one line + 20/28 number | 32 | collecting/value | definition in copy |

---

## 6. State inventory

### 6.1 Customer lifecycle

| State | Source | Customer sees | Owner sees | Allowed writes |
|---|---|---|---|---|
| `new` (claimed, no contact) | customer created | pass + QR + promise prompt | Today queue, `جديد` | contact, promise, delete |
| `contacted` | outcome `contacted` | unchanged pass | `تم التواصل 10:12` | contact again, outcome, promise |
| `promised` | promise `scheduled` | promise row + reminder | promise badge + Promises | arrival, no-show after slot, cancel |
| `returned` | outcome `returned` | pass until expiry | Visitors `رجع`; removed from Today | none terminal (undo only) |
| `bought` | outcome `bought`, stage buyer | pass, stage `عميل` | Visitors `شرا` | none terminal (undo only) |
| `lost` | outcome `lost` | pass until expiry | Visitors `ما رجعش` | none terminal (undo only) |
| `gift used` | voucher `used_at` via `gift_used` | pass `تم استعمال الهدية` | Visitors gift state, **not** in Today queue | no second gift use; outcome may still be recorded once |
| `expired gift` | voucher expiry | pass expired stamp | Visitors expiring/expired | new promise not allowed; outcomes allowed |
| `deleted` | `deleted_at` | 404/offline notice | hidden everywhere | restore not in v1 |

### 6.2 Owner vocabulary (one word per state)

| Concept | Arabic label | Where |
|---|---|---|
| Today's queue | `دير الآن` / `باقي اليوم` | Today |
| Need contact | `بلا متابعة` (filter), `جديد` (row) | never `بانتظار المتابعة` |
| Contacted | `تم التواصل` | row + timeline |
| Promise | `وعد` | badge, section, tab `الوعود` |
| Arrived | `وصل` | promise status |
| No-show | `ما جاءش` | promise status |
| Returned | `رجّع` | outcome + timeline |
| Bought | `شرا` | outcome + timeline |
| Lost | `ما رجعش` | outcome |
| Gift used | `استعمل الهدية` | outcome; singular per row |
| Expiring | `ينتهي في 24 ساعة` (filter) / `باقي 6 ساعات` (row) | never `ينتهي اليوم` unless it is the same local day |
| Return rate | `آخر 30 زائر مكملين: X رجعو ولا شراو (Y%)` | footer; counts only `returned` + `bought`; show `نجمعو: N/10` under 10 completions |

### 6.3 Lock states

| State | Trigger | UI | Actions |
|---|---|---|---|
| `unlocked` | successful PIN | app | lock now, auto-lock |
| `locked-inactive` | 5 min background / 15 min idle | LockScreen + reason `تقفل بعد 5 دقائق في الخلفية` | PIN, support |
| `locked-cold` | cold launch and persisted last activity ≥5 min | LockScreen + reason `قفل الأمان` | PIN |
| `checking` | PIN submitted | keypad disabled, 6 boxes filled | none |
| `wrong` | server returns wrong_pin | error text, boxes cleared, attempt count | retry |
| `rate-limited` | server returns rate_limited | countdown `عاود بعد 14:32`, support line | none |
| `offline` | no network while locked | `التحقق يحتاج شبكة.` + retry | retry |
| `changed` | PIN change success | redirect to lock with `بدّل الرمز. دخل بالجديد.` | login |

### 6.4 List/surface state matrix

| Surface | loading | empty | error | offline | long-text | expired session |
|---|---|---|---|---|---|---|
| Today | reserved rows | empty/filter/search/all-handled | inline retry | snapshot + age; actions disabled | truncate + sheet | redirect to lock |
| Promises | reserved rows | empty today/tomorrow/all | inline retry | snapshot; arrival disabled | truncate | redirect |
| Visitors | reserved rows | no data/search/filter | inline retry | search disabled; snapshot read-only | truncate | redirect |
| Scan | camera idle/starting | n/a | permission/not-found/invalid | camera may work; lookup requires network | n/a | redirect |
| Settings | section skeleton | n/a | inline save error | reads cached last values; save disabled | inputs scroll, never clip | redirect |
| Poster | sheet skeleton | n/a | QR retry | cached preview if opened before; otherwise offline notice | clamp title 2 lines | redirect |
| Pass | none (cached) | no card → recovery | error boundary | cached with note | name wraps 2 lines | customer session 180 d |

---

## 7. Visual system

### 7.1 Colour

Use only these semantic tokens; values live in `app/globals.css`.

| Token | Value | Use | Never |
|---|---|---|---|
| `--chalk` | `#ECEDE8` | page ground | behind text at < 4.5:1 |
| `--card` / `--paper` | `#F7F8F4` | paper objects, sheets, pass | flat background for the whole app |
| `--foreground` | `#232840` | ink: headings, body, numbers | large decorative fills |
| `--muted-foreground` | `#5B5F6F` | meta 12/20 at 100 % alpha | `/80` at <18 px (3.58:1, fails AA) |
| `--tape` | `#1428A1` | one primary action per screen; active tab; promise/QR ink | decoration, second button |
| `--stamp` | `#A3202A` | deadline/expiry/danger and destructive affordances | “lost” status, normal errors |
| `--thread` | `#C0A868` | 2 px brass marks, stitch, bullets | text (2.18:1) or buttons |
| `--rail` | `#856149` | 1 px structural rules | text |
| `--success` | `#2F6A4D` | small success text only | filled surfaces |
| `--scanner` | `#0F1119` | camera backdrop | anything else |

Contrast (measured on Paper/Chalk): ink 12.3:1, blue 10.65:1, red 7.04:1, muted 5.39:1 (Chalk), rail 4.69:1 (Chalk — use only for 1 px rules, not text). Any new pair must be measured before use. Status is never colour-only: every stripe/badge has a text label.

### 7.2 Typography

Family: **IBM Plex Sans Arabic** 400/600 only, self-hosted through `next/font`, Arabic + Latin subsets. `font-bold` (700) is forbidden (synthetic bold). No italic, no letter-spacing on Arabic, no uppercase Latin eyebrows, no monospace for data.

| Token | Size / line / weight | Use |
|---|---|---|
| `display` | 28 / 36 / 600 | countdown hero, big number (rare) |
| `screen-title` | 24 / 32 / 600 | owner root headers |
| `sheet-title` | 20 / 28 / 600 | sheet names, empty-state titles |
| `section-title` | 16 / 24 / 600 | section headings |
| `row-title` | 16 / 24 / 600 | customer names, row primaries |
| `body` | 15 / 24 / 400 | paragraphs, settings rows |
| `body-strong` | 15 / 24 / 600 | emphasized values |
| `label` | 13 / 20 / 600 | field labels, buttons secondary |
| `meta` | 12 / 20 / 400 | phone, secondary facts, footer |
| `micro` | 11 / 16 / 400 | timestamps, tags (full contrast only) |
| `tab` | 11 / 16 / 600 | tab labels |
| `button` | 15 / 24 / 600 (primary), 13 / 20 / 600 (secondary) | actions |
| `numeric` | inherit + `font-variant-numeric: tabular-nums` | all counts, times, phones |

Rules: minimum 12 px for any text that carries meaning; 11 px only for `micro` with full contrast; line length ≤ 38 Arabic characters in prose; `text-wrap: pretty` on paragraphs, `balance` only on short headings; one weight per line except the intentional 600/400 pairing.

### 7.3 Spacing, layout, radius, elevation

- Base 4 px. Allowed steps: 4, 8, 12, 16, 20, 24, 32, 40, 56, 72. Gutters 16; page padding 16; section gap 24; row internal 12; control gap 8; sheet padding 16/20.
- Shell variables: `--owner-nav-h: 64px`; `--screen-header-h: 56px`; content bottom padding `calc(var(--owner-nav-h) + env(safe-area-inset-bottom) + 16px)`; safe top `env(safe-area-inset-top)`.
- Radius: paper/sheets 4 px; controls/inputs/rows 0; bottom sheet top corners 16 px; scan key 12 px; stamps/badges 2 px; **nothing else**. No pill, no `rounded-xl/2xl/3xl/full` except the sheet grabber and the tab's scan key (12).
- Elevation: none. The only depth cue is the sheet's 1 px top rule and the scrim. No drop shadows on cards, buttons, nav or key; the `[WIP]` scan key shadow and ring are removed.
- One blue surface and one red moment per screen. The pass may have one blue seam and one red tape marker; that is the only exception and it is intentional.
- 480 px column at every viewport; at ≥768 px add 1 px `--rail/30` side rules and 24 px vertical margin, no two-column forms.

### 7.4 Icons and illustrations

- lucide only, 24 px for nav/headers, 20 px inline, 16 px meta; stroke 1.7 (2 active tab); one colour (`--muted-foreground` or current text); no filled icon chips, no coloured circles, no emoji, no custom illustration.
- Logo: `public/brand/plaque.webp` (640×224) used at 28–80 px height on the pass/print/settings; never re-set the brand name in type; alt = shop name. The customer top bar uses the shop name text, not the logo (per `DIRECTION.md`).
- The poster uses the plaque, not a traced mark.

### 7.5 Motion

All motion answers an action; no decorative motion, no route animation.

| Interaction | Spec | Easing |
|---|---|---|
| Press any control | background → 6 % ink for 90 ms; blue → `#162895` (88 % blue + 12 % ink) | linear 90 ms |
| Release | back to rest 140 ms | `cubic-bezier(.2,0,0,1)` |
| Tab change | colour + 2 px rule only, 120 ms | linear |
| Sheet open | translateY(100 %)→0, 240 ms; scrim 0→42 %, 160 ms | `cubic-bezier(.2,0,0,1)` |
| Sheet close/drag | 1:1 finger; snap at 30 % or 0.4 px/ms; no bounce | no spring |
| Claim success → pass | ticket stub fades/translate 8 px 140 ms, pass in 220 ms | `cubic-bezier(.2,0,0,1)` |
| Undo snackbar | in 12 px below, 160 ms; out 120 ms; 4 s | same |
| Online ↔ offline line | opacity 160 ms | linear |
| Tape / countdown | **no animation**, value jumps once per minute | — |
| Route change | instant | — |
| Reduced motion | all translations 0 ms; opacity only 100 ms; sheet appears instantly | — |

No `scale` on press. No `transition-[inset-inline-start]` or any layout property. Haptics: `navigator.vibrate(8)` only on claim success and successful scan, Android guarded; never on tabs/scroll/timers.

### 7.6 RTL, bidi, numerals, dates

- `dir=rtl` for Arabic; logical properties only (`start/end`, `ms/me`, `ps/pe`). No `left/right` unless mirrored intentionally.
- Phones, times, codes and URLs are `dir="ltr"` isolated (`<bdi dir="ltr">` or `unicode-bidi: isolate`); never reverse a number by styling.
- Numerals: `latn` in Arabic UI (`ar-DZ-u-nu-latn`) for money, phone, time, counts; dates use `Intl` with `Africa/Algiers`; today's line `الجمعة 11 ديسمبر` (no year in the header, add `2026` in Settings/timeline when needed).
- French text in an Arabic screen: never inline inside an Arabic sentence. Use a separate line, a separate label (`الاسم بالفرنسية`) or a separate locale. The 404/offline surfaces are one-locale only.
- Arabic normalization for search per §4.2; names display as entered (no forced standardization).
- Long Latin values inside RTL inputs: `dir="auto"`, `text-align:start`, character counter; never clip.
- Mixed copy: avoid `"48h"` in Arabic sentences; use `48 ساعة`. The poster may use `48h` only as the physical stamp.

### 7.7 Accessibility (AA minimum, AAA for body where the palette allows)

- Primary actions 56 px; every other control ≥44 px; rows ≥72 px; tabs 64 px; sheet actions 56. Icon-only controls have `aria-label`; decorative icons `aria-hidden`.
- Visible focus: 2 px `--tape` ring, 2 px offset; on blue, 2 px Paper ring. `outline:none` only with a replacement. Claim inputs must show a 2 px blue bottom rule + focus ring, not only a colour change.
- Errors: adjacent text + red rule + `aria-invalid` + `aria-describedby`; a single `role="alert"` summary; no colour-only.
- Sheets: focus trap, initial focus on heading, Escape/scrim close, focus restore, `inert` background, body scroll lock; one client island.
- Keyboard: all actions reachable in DOM order; no positive tabindex; rows are links; buttons are buttons; Enter/Space work.
- Screen reader: `<h1>` per screen; lists are lists; time uses `<time datetime>`; the tape is `aria-hidden` with the remaining text exposed; the QR has an accessible name and a caption; live regions for “saved”, “search results”, “undo”, never for the countdown.
- Touch: 44 px minimum; 16 px inputs to avoid iOS zoom; no hover-only affordance; `touch-action: manipulation`; no long-press-only actions (the delete hold has a text alternative).
- Zoom 200 % allowed; reflow at 320 without horizontal scroll; test Arabic VoiceOver and TalkBack on claim, pass, sheet.
- Reduced motion respected; no flashing; contrast per §7.1.

### 7.8 Native / PWA

- Manifest: shop brand, one-language description, `display: standalone`, `orientation: portrait`, theme `--tape` (screen) with the claim/pass using Chalk; icons 192/512/maskable; `start_url: "/start"`; shortcuts Today/Scan for the owner install path.
- Safe areas: `viewport-fit=cover`; header top padding, nav bottom padding, sheet bottom padding via env; content never under the home indicator.
- `100dvh`/`100svh`; no `100vh`; overscroll/pull-to-refresh disabled; no horizontal scroll at 320–430; `-webkit-tap-highlight-color: transparent` with owned pressed states; inputs 16 px.
- Offline rules per §4.6: pass and last Today snapshot cached with age; admin PII cache cleared on lock; writes disabled offline; no secret in Cache API; no third-party requests.
- Install guide: a 1-row disclosure on the pass (not a first-load modal), hidden in standalone, with iOS/Android instructions and a “تم” state; no fake install prompt.
- Update prompt: a 44 px chip in Settings → حول (and a one-time inline on Today after 24 h) with `skipWaiting`; never a blocking modal mid-task.
- Print: see §8; standalone iOS print may need opening in Safari — the help copy must say so.

---

## 8. Poster and print specification

### 8.1 Format and route

- Primary: **A4 portrait, 210 × 297 mm**, 0 mm bleed (office printer), 14 mm margins. Secondary: **A5 portrait, 148 × 210 mm**, 10 mm margins.
- Screen route: `/[locale]/admin/poster?format=a4|a5` (preview). Print uses the same route with `@media print`; no separate PDF service, no download endpoint.
- The print surface contains **only** the sheet: no app header, no bottom nav, no toolbar, no page title, no button, no «رجوع». The UI chrome is `.no-print`/`print:hidden`; `main` is `max-width:none; padding:0` in print; the sheet is exactly `210 × 297 mm` (A4) or `148 × 210 mm` (A5), `overflow:hidden`.
- `@page { size: A4 portrait; margin: 0 }` (or A5). One sheet, one page, no blank second page: the sheet is the page box, not taller.

### 8.2 Content order and geometry (A4; use the same proportions ×0.705 for A5)

| Block | Position / size | Content |
|---|---|---|
| Identity band | 14 mm sides, 12 mm top; height 22 mm; 0.3 mm rule under | plaque 28 × 9.8 mm + Arabic shop name 5.5 mm/6.5 mm 600 + French name 3.2 mm meta; wilaya 3.2 mm at the end |
| Hero | centred, starting 46 mm from top; width 168 mm | eyebrow 3.2 mm 600 `خذ هديتك`; offer title 11–13 mm / 1.15 600 (max 2 lines); subtitle 4.4 mm / 1.5 400 (max 2 lines); 48 h line 4.4 mm 600 `هديتك محجوزة 48 ساعة` in `--stamp` |
| QR block | centred; 60 × 60 mm QR in a 68 × 68 mm white field; top of field ~118 mm | QR per §8.4; 4 mm white quiet zone; no border closer than the quiet zone; caption 3.2 mm under: `امسح الرمز وخلي اسمك ورقمك` |
| Steps | centred, 3 lines, 4 mm / 1.45; width 150 mm | `1 امسح الرمز` · `2 اكتب اسمك ورقم هاتفك` · `3 ورّي البطاقة للفريق` (numbers are text, not circles) |
| URL fallback | centred, 4 mm 600 Latin, `dir=ltr`, 6 mm under the QR caption | `FakarNi.app/ar` — use the real production domain, no scheme, no `?src`; 3.2 mm line under: `إذا ما خدمش الرمز، اكتب هذا الرابط في المتصفح` |
| Offer terms | 14 mm sides, above the footer; 2.8 mm / 1.5; max 3 lines | `الهدية مع أول مرتبة أو سرير، واحدة لكل زائر، حسب التوفر، ولا تُستبدل نقداً. الحجز صالح 48 ساعة.` |
| French line | 14 mm sides, above terms; 3.2 mm / 1.4, `dir=ltr` | `Scannez le QR, laissez votre nom et téléphone. Cadeau réservé 48 h.` |
| Footer | 14 mm sides, 12 mm bottom; 0.3 mm rule above | address ar/fr · phone in Latin · opening hours if set (max 1 line) |

Absolute vertical rhythm A4 (mm from the top): 12 identity start; 34 identity rule; 46 eyebrow; 54 title; 76 subtitle; 92 48 h line; 118 QR field; 190 QR caption; 198 steps; 222 URL; 234 URL hint; 246 French; 254 terms; 282 footer rule; 287 footer. A5 scales by 0.705 and reduces the QR to 45 mm; if any block would collide, **remove the French line, never the URL or the QR quiet zone** (document the A5 omission on screen).

### 8.3 Type and ink on paper

- One family, 400/600, no synthetic bold, no tracking, no uppercase. Arabic headline ≥ 11 mm cap height; body never below 2.8 mm.
- Ink: `#000000` for QR and primary text; `#141B1A` for headings; `#4E5B58` for secondary; `--stamp` `#A3202A` only for the 48 h line and hairline accents. Background pure `#FFFFFF`; no cream, no texture, no gradient, no rounded card, no drop shadow.
- The brand is the real plaque image, never re-set type. No stock photos, no illustrations, no fake badges.
- Colour printing is not required for the QR; the poster must work in grayscale (test: print grayscale, scan).

### 8.4 QR engineering

| Property | Requirement |
|---|---|
| Payload | production claim URL: `https://<production-domain>/<locale>/claim?src=poster`; stable; never a preview URL |
| Error correction | **Q** (25 %), not M |
| Quiet zone | **4 modules** on all sides, included in the QR generation (`margin: 4`) and additionally guaranteed by white space; no border inside that zone |
| Physical size | ≥ 56 × 56 mm on A4 (spec: 60 mm); ≥ 40 mm on A5 (spec: 45 mm) |
| Contrast | pure `#000000` on `#FFFFFF`; no brand blue modules |
| Module size | ≥ 0.8 mm (with 45–60 mm and ≤ 45 modules, always true) |
| Scan distance | login/poster test at 0.5 m, 1.0 m, 1.5 m with 3 phones (low-end Android, iPhone, old iPhone) under shop lighting, screen brightness 50 % |
| Print quality | vector SVG, no raster QR, no scaling above 100 %, no “fit to page” shrink below 95 % |
| Proof | 10/10 scans before laminating; a camera-less fallback URL must be readable at 1.5 m |

### 8.5 Print pipeline and proofing

1. Screen preview shows `A4 · 210 × 297 mm · 100 %` and the sheet scaled by CSS (container query), never re-flowed. The preview must be visually identical in proportions to the print.
2. `اطبع` calls `window.print()` from a real browser context; on iOS standalone, show `افتح في Safari → مشاركة → طباعة` and a copy-link fallback; never claim offline printing.
3. Help sheet (44 px `كيفاش تطبع`): `1. اختار A4. 2. في نافذة الطباعة: الحجم الفعلي 100 %، بلا هوامش إضافية. 3. اطبع صفحة واحدة. 4. جرّب تمسح الرمز قبل ما تلصق.` No PDF service.
4. Print QA: PDF page count = 1; A4 sheet exactly 210 × 297 mm measured; no app chrome; no clipped Arabic/French; QR scans from paper; grayscale scan works; text ≥ 2.8 mm; poster reads at 2 m.
5. If the offer title/subtitle exceeds the line limits, the preview truncates with an on-screen warning `العنوان طويل — اختصرو باش يبان مزيان في البوستر.`; print uses the same clamped text (never silently overflow).
6. Print the same design in Arabic and French locales? The spec chooses Arabic-first with a French line for A4; a full French variant is allowed only if the shop explicitly toggles `الفرنسية` and it is a separate sheet, never mixed.

---

## 9. PIN and lock UX

### 9.1 Policy

| Rule | Value |
|---|---|
| PIN | exactly **6 digits**, numeric, no letters |
| Creation | setup step, two entries, reject `000000`, `123456`, six identical, sequential |
| Session | server JWT max 12 h, httpOnly, `sameSite=lax`, `secure` in production; no “remember 30 days” |
| Auto-lock | 5 min hidden OR 15 min idle (per `AGENTS.md`); lock immediately on `pagehide` if the hidden timer expired |
| Cold launch | if persisted last activity is ≥5 min old → lock screen even if the cookie is valid |
| PIN change | current + new + confirm, then invalidate every session (`pinVersion + 1`, `sessionVersion + 1`) and force re-login |
| Recovery | none in-app; support text only; no reset backdoor, no OTP |
| Offline | locking always works locally; unlocking requires a server check; while offline stay locked and say so |
| Cache | lock clears `admin` Cache API + hides cached DOM; never cache PII for longer than the unlock window |
| Audit | lock, unlock, wrong PIN, lockout, PIN change — audit log (no customer data beyond ids) |

### 9.2 Lock screen anatomy (390 × 844)

```
┌──────────────────────────────────────────────┐ safe top
│  [plaque 96×34]                              │ 32 px top
│                                              │
│  قفل المتجر                                  │ 24/32 600
│  دخول آمن لبيانات المتجر.                     │ 13/20 meta
│  [reason: تقفل بعد 5 دقائق في الخلفية]        │ 12/20 meta, stamp only if locked out
│                                              │
│  ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐              │ six 48×56 cells
│  │  │ │  │ │  │ │  │ │  │ │  │              │
│  └──┘ └──┘ └──┘ └──┘ └──┘ └──┘              │
│                                              │
│   1     2     3                              │ keypad 3×4, 64×56 keys
│   4     5     6                              │
│   7     8     9                              │
│   ⌫     0     دخول                            │
│                                              │
│  نسيت الرمز؟ ما كانش استرجاع.                 │ 12/20 meta
│  تواصل مع مسؤول التطبيق: واتساب               │ 44 support link
└──────────────────────────────────────────────┘
```

- The six cells are empty outlines until a digit is typed; no placeholder dots (A2). The active cell has a 2 px blue bottom rule and a caret; typed cells fill a 12 px dot.
- The keypad is the primary input; a visually hidden `<input inputMode="numeric" autocomplete="one-time-code">` receives keys for autofill and screen readers; keys are 64 × 56 with 24/28 600 digits; `⌫` repeats on long-press; `دخول` is 56 blue and disabled until six digits.
- The shop plaque is 96 px wide; no marketing, no customer name, no data.
- Error: `الرمز ماشي صحيح. باقي 4 محاولات.` under the cells; cells clear; keypad stays. Lockout: `محاولات كثيرة. عاود بعد 14:32.` with a live countdown and support.
- Offline: `التحقق يحتاج شبكة. عاود كي ترجع الشبكة.`; no app content behind the scrim.
- `prefers-reduced-motion`: no shake, no scale; error is text + red rule only.

### 9.3 Set/change PIN

1. **Security → بدّل رمز PIN**: current PIN screen (same keypad), then new PIN, then confirm; each step has its own 6-cell field and a 20/28 step title; progress text `1/3`, `2/3`, `3/3` in 12/20 meta (text, not dots).
2. Validation after step 3: match, 6 digits, not trivial; error under the field; no data loss; back returns one step.
3. Success: `تبدّل الرمز. دخول من جديد.` 1400 ms → lock screen; server invalidates old sessions; no other device stays logged in.
4. Setup creation: same component, with a mandatory acknowledgement screen: `6 أرقام. ما كانش استرجاع. احفظو في بلاصة آمنة.` + `فهمت، احفظتو` 48; the PIN is never shown in clear after confirmation. No “show PIN” toggle at creation (avoid shoulder-surfing); a show/hide toggle is allowed only in the current-PIN step.
5. Failure of current PIN: generic `الرمز الحالي ماشي صحيح.`; rate limit same as login with UI countdown.

### 9.4 Lock trigger matrix

| User action | Result |
|---|---|
| App backgrounded ≤5 min | no lock |
| Backgrounded >5 min, returns | lock screen, reason `تقفل بعد 5 دقائق في الخلفية` |
| 15 min no input while visible | lock screen, reason `مدة بلا حركة` |
| Cold launch after <5 min | unlocked (cookie valid) |
| Cold launch after ≥5 min | lock screen, reason `قفل الأمان` |
| Tap lock | lock immediately, reason `قفلتها بيدك`, clear cache |
| PIN change | clear session, lock, reason `بدّل الرمز` |
| Offline while locking | lock UI appears; unlock asks for network |

Persist `fakarni_admin_last_active_ms` (no secrets) in `localStorage`; on boot compare; never store the PIN, a hash, or a token in client storage.

### 9.5 Copy

| Key | Arabic | Notes |
|---|---|---|
| `lock.title` | قفل المتجر | |
| `lock.reason.background` | تقفل بعد 5 دقائق في الخلفية. | |
| `lock.reason.idle` | تقفل بعد 15 دقيقة بلا حركة. | |
| `lock.reason.manual` | قفلتها بيدك. | |
| `lock.reason.changed` | بدّل الرمز. دخل بالرمز الجديد. | |
| `lock.subtitle` | دخول آمن لبيانات المتجر. | |
| `pin.label` | رمز PIN | |
| `pin.enter` | دخول | |
| `pin.wrong` | الرمز ماشي صحيح. باقي {n} محاولات. | `{n}` = remaining |
| `pin.rate` | محاولات كثيرة. عاود بعد {time}. | live countdown |
| `pin.offline` | التحقق يحتاج شبكة. عاود كي ترجع الشبكة. | |
| `pin.noReset` | نسيت الرمز؟ ما كانش استرجاع. تواصل مع مسؤول التطبيق. | no link to reset |
| `pin.change.current` | رمز PIN الحالي | |
| `pin.change.new` | رمز PIN الجديد | |
| `pin.change.confirm` | أكّد الرمز الجديد | |
| `pin.change.done` | تبدّل الرمز. دخول من جديد. | |
| `pin.create.warning` | 6 أرقام. ما كانش استرجاع. احفظو في بلاصة آمنة. | |
| `pin.create.ack` | فهمت، احفظتو | required |

---

## 10. Claim, pass and promise UX

### 10.1 Claim flow (customer)

**Goal:** name + phone + consent → pass in ≤10 s, never lose input, never promise something false.

1. `/claim` renders instantly from cache if available; LCP is the 680 × 272 storefront strip (≤ 28 KB WebP, explicit dimensions, `fetchpriority="high"`).
2. **First viewport at 320 × 568 must show**: brand line, offer title, name field, phone field, and the top of the CTA. Compact hero ≤ 96 px at 320 (132 px at 390), benefit line on one row, no duplicate shop name.
3. Fields: name 56 px ruled line (label 13/20, value 16/24 600, `autocomplete="name"`, `autocapitalize="words"`, max 80); phone 56 px ruled line (`inputMode="tel"`, `autocomplete="tel"`, `dir=ltr`, placeholder `05 55 12 34 56`, max 30, help `رقم جزائري يبدأ بـ 05 أو 06 أو 07.`); consent checkbox 20 px with a 44 px label hit area, copy `نوافق على تواصل المتجر معي بخصوص هديتي.` (required, no dead CTA).
4. CTA 56 px `احجز هديتي`; pending `جاري الحجز…`, disabled; double submit prevented.
5. Validation (client + server): name trimmed 2–80, not digits only; phone normalized (spaces, `+213`, `00213`, Arabic digits, leading 0) and must match `^[567]\d{8}$` after normalization; consent true. Errors inline, Arabic, field-focused; values preserved; no redirect (E1). The server returns `{error, fieldErrors, values?}` to the `useActionState` form; a system error keeps the form and shows `ما قدرناش نسجلو. عاود.` above the button.
6. On success: `createCustomerSession`, redirect to `/[locale]/card/<token>`; the claim screen does not flash blank. Haptic 8 ms on Android; one 220 ms pass entrance. No confetti.
7. Rate limits: per phone 5 claims / 10 min and 3 cards / day; per IP 120 / hour (a shop on one Wi-Fi must not lock its own customers); on limit: `محاولات كثيرة. عاود بعد شوية.` with a real retry time.
8. Returning visitor: server resolves the normalized phone **before** issuing anything. If a customer exists:
   - Active voucher → show a welcome-back state: `راك مسجل عندنا.` + gift + `باقي X ساعة` + `افتح بطاقتي` 56. No new voucher.
   - Expired/used voucher → `الهدية السابقة انتهت.` + state + `تواصل مع المتجر` 48; no new gift in v1; explain one gift per customer.
   - Deleted → allow a fresh claim only per the restore rule.
9. The claim page never shows a staff-only control in the primary header; `فريق المتجر` is a 13/20 text link in the footer.
10. Success copy: `خذ بطاقتك VIP في 10 ثواني` is allowed only if the real median is ≤10 s; otherwise change it. No fake urgency or countdown.

### 10.2 Claim states

| State | UI |
|---|---|
| idle | fields empty, CTA enabled |
| invalid | inline errors, CTA enabled, focus first invalid |
| pending | CTA disabled `جاري الحجز…`, inputs read-only, no spinner |
| rate-limited | banner with retry time, inputs preserved, CTA disabled |
| server error | banner above CTA, form preserved, retry |
| returning active | welcome-back panel, no form |
| returning expired | honest expired panel + support |
| success | redirect to pass (no intermediate page) |
| offline | full inline notice `أول زيارة تحتاج شبكة.` + retry; no half-created card |

### 10.3 Pass anatomy (customer)

| Order | Element | Spec |
|---|---|---|
| 1 | Top bar | shop name + `بطاقة الزيارة` 11/16; `العربية/Français` 44; no key icon in the header (staff link in footer) |
| 2 | Seam | 3 px `--tape` full width |
| 3 | Brand tape | plaque 80 × 28 (real image) + stage 11/16 (`زائر` / `عميل`) 48 px |
| 4 | Sewn label | dashed brass 1 px, 12 px inset: `بطاقتك` 11/16, name 30/38 600 (wrap 2 lines), phone 15/22 tabular LTR |
| 5 | QR block | **220 × 220** (≥200 at 320), white field, 4-module quiet zone, 1 px `#D8D9D8` frame outside the quiet zone, no decorative crop marks; caption 12/20 with a 16 px QR icon: `ورّي هذا QR للفريق في المحل.` |
| 6 | Tape | 64 px; 48 at the start edge (right in RTL), 0 at the end; marker = `remaining / total` from the start; minor ticks per 2 h; markers only at start/centre/end labels; text `باقي 48 ساعة` 15/22 600 tabular; `< 1 h`: `باقي أقل من ساعة`; expired: `انتهت` in `--stamp`, no marker; absolute line `لين 13 ديسمبر 18:40` in 11/16 meta under the tape |
| 7 | Promise row | only if a promise exists: 56 px `وعدك: اليوم 17:00 · بدّل / ألغي`; if none and promises enabled: a 48 px outlined `حدّد وعدك` (opens the promise card, not a separate page) |
| 8 | Gift docket | `هديتك` 11/16, gift name 20/28 600, code 12/20 tabular LTR, state stamp only when used/expired |
| 9 | Actions | `راسل المتجر` 56 outlined; `نسخ رابط البطاقة` 44 text with `aria-live` feedback; install row 44 only when not installed; reminder row 44 only when supported; **no clean-card link in this group** |
| 10 | Shop block | 3 rows 48: address (opens map), opening hours, WhatsApp; plain text, no card-in-card |
| 11 | Footer | `البطاقة محفوظة على هذا الجهاز.` 12/20; `فريق المتجر` 13/20 text link; `إخفاء البطاقة من هذا الجهاز` inside an “الحساب” sheet (44 px, typed confirm, recovery sentence) |

The pass must not show a photograph; the QR must be the visual anchor after the name. Expired/used states keep the QR legible (staff may need it) and replace the tape with a clear stamp and a next action:
- used: `تم استعمال الهدية` + `راسل المتجر` + no promise.
- expired: `انتهت الهدية` + `راسل المتجر`; promise booking hidden.
- deleted/unknown token: 404 surface with `بطاقتي` + `المتجر`, never a blank.

### 10.4 Promise UX

**Customer (on the pass):**

- Entry: claim success or the pass's promise row. A panel (not a page) with `وعدك مع المتجر` 20/28 600, one sentence `اختر وقت ترجع فيه، ونذكروك قبل بساعة.` 13/20.
- Options (radio-like 56 px buttons, full width): `اليوم {time}` / `غدوا {time}` / `وقت حر — نتفاهمو في الهاتف`. Each shows the hold end (`محجوز حتى 19:00`) in 12/20 meta; impossible options are hidden (not disabled) per domain rules.
- Confirm: `أكّد الوعد` 48; after success `تسجّل الوعد. نستناك.` + active state; no page reload; one active promise per voucher; the button becomes `بدّل` / `ألغي` before the slot.
- Active panel: `وعدك: اليوم 17:00` 20/28 600; `محجوز حتى 19:00`; `تذكير قبل بساعة` if push enabled; `ألغي الوعد` 44 red only before the slot, confirm with the time.
- Copy truth: the promise does **not** extend the 48 h gift; it is a preference inside it. Say `الوعد ما يزيدش مدة الهدية.` once, small.
- Reminder: one push only, `promiseReminderMinutes` before the slot; if notifications are blocked, show `فعّل الإشعارات باش نذكروك` 44; never claim WhatsApp automation.

**Owner:** §3.2; promise status controls the badge on Today/Visitors. No-show is recordable only after the slot; arrival from 60 min before; cancel only before the slot. All actions undoable within 4 s. Reminder status is visible in the promise sheet.

### 10.5 Recovery

1. `/card` → `رجّع بطاقتك` header; one 48 px phone field + `كمّل` 48.
2. Server normalizes; if found, do **not** open the card yet: show a confirmation `الاسم المسجل: أم•••ة` + `هذا أنت؟` with `نعم، بطاقتي` 48 and `ماشي أنا` 44. The masked name shows only the first letter and last letter; never the full phone.
3. On confirm: create the customer session and redirect to the pass. Log recovery (date, IP hash) and rate-limit per phone (3/hour) and IP (20/hour).
4. Not found: `ما لقيناش بطاقة بهذا الرقم.` + `جرّب مرة أخرى` + `سجّل زيارة جديدة` 44 (claim).
5. No OTP, no PIN; the masked-name step is the privacy compromise; document it in the privacy page.
6. Offline: `رجّع البطاقة يحتاج شبكة.`; cached pass can be opened from the home screen without recovery.

### 10.6 Clear-card and install

- `إخفاء البطاقة من هذا الجهاز` lives in an “الحساب” sheet from the pass footer: title, one sentence `البطاقة ترجع برقم هاتفك.`, primary red 56 `أخفِ البطاقة`, cancel 44. After clearing: redirect to claim with `تخفّت البطاقة من الجهاز.`; no data deletion on the server; clear the card cache.
- Install: inline row 44 under the actions, hidden in standalone; iOS copy (Safari → Share → Add to Home Screen) and Android beforeinstallprompt; a “تم” state; never a first-load modal; the guide is dismissible and remembered locally.
- Reminder: only for active voucher; one push; permission states; no WhatsApp promise.

---

## 11. Copy and localization rules

### 11.1 Voice

- **Algerian Darija** for all operational copy: buttons, states, empty states, errors (error text is factual, no apology).
- **MSA** only for legal/security sentences that must be unambiguous (privacy, PIN loss) and only when it does not create a register jump in the same sentence.
- **French** is a full locale, not a translation patch. Every Arabic key has a French key; both shapes identical; no English in Arabic UI; no Arabic in French UI except the language switcher labels.
- Never mix two languages in one sentence. A French line on an Arabic surface is a separate block with its own direction.
- One word per concept per §6.2. No synonyms (“وعد” is one thing; “موعد” is not used).
- Numbers are Latin digits; phone/date/time as §7.6.

### 11.2 Approved labels (new keys to add; both locales)

| Key | Arabic | French |
|---|---|---|
| `tabs.today` | اليوم | Aujourd’hui |
| `tabs.promises` | الوعود | Promesses |
| `tabs.scan` | المسح | Scanner |
| `tabs.visitors` | الزوار | Visiteurs |
| `tabs.settings` | الإعدادات | Réglages |
| `common.search` | ابحث | Rechercher |
| `common.clear` | امسح | Effacer |
| `common.showAll` | شوف الكل | Voir tout |
| `common.loadMore` | عرض المزيد | Voir plus |
| `common.save` | حفظ | Enregistrer |
| `common.saved` | تحفظ. | Enregistré. |
| `common.undo` | تراجع | Annuler |
| `common.retry` | عاود | Réessayer |
| `common.offline` | بلا شبكة | Hors ligne |
| `today.now` | دير الآن | À faire |
| `today.rest` | باقي اليوم | Le reste du jour |
| `today.backlog` | زوار من الأيام اللي فاتو | Visiteurs des jours précédents |
| `state.new` | جديد | Nouveau |
| `state.contacted` | تم التواصل {time} | Contacté {time} |
| `state.giftUsed` | استعمل الهدية | Cadeau utilisé |
| `state.expired` | الهدية انتهت | Cadeau expiré |
| `promise.title` | الوعود | Promesses |
| `promise.today` | اليوم {time} | Aujourd’hui {time} |
| `promise.tomorrow` | غدوا {time} | Demain {time} |
| `promise.flexible` | وقت حر | Horaire libre |
| `promise.confirm` | أكّد الوعد | Confirmer la promesse |
| `promise.active` | وعدك | Votre promesse |
| `promise.cancel` | ألغي الوعد | Annuler la promesse |
| `visitor.title` | الزوار | Visiteurs |
| `visitor.filters.open` | بلا متابعة | À suivre |
| `visitor.filters.promised` | عندهم وعد | Avec promesse |
| `visitor.filters.returned` | رجعو/شراو | Revenus/achats |
| `settings.security` | الأمان | Sécurité |
| `settings.data` | البيانات | Données |
| `settings.about` | حول | À propos |
| `lock.title` | قفل المتجر | Espace verrouillé |
| `pin.enter` | دخول | Entrer |
| `claim.returning` | راك مسجل عندنا. | Vous êtes déjà inscrit. |
| `poster.step1` | امسح الرمز | Scannez le QR |
| `poster.step2` | اكتب اسمك ورقم هاتفك | Nom et téléphone |
| `poster.step3` | ورّي البطاقة للفريق | Montrez la carte |

The table is a vocabulary contract, not a translation exercise: French labels must fit the same 64 px cell at 11 px and preserve the meaning. If a label cannot fit, use a shorter approved word, not a different concept.

### 11.3 Privacy notice rewrite (required)

Replace the current points/birthday/referral text (`lib/i18n/ar.ts:196-212` and French mirror) with what the focused product actually does:

- **ما نجمعو:** الاسم، رقم الهاتف، لغة الجهاز، الموافقة على واتساب، تاريخ الزيارة، حالة الهدية، الوعود، وسجل النتائج.
- **علاش:** نحفظو الهدية 48 ساعة، نتابعو الزيارة، ونذكروك بالوعد.
- **شحال:** الهدية 48 ساعة؛ ملف الزائر يبقى حتى يطلب الحذف؛ ملفات تعريف الارتباط للعميل 180 يوم.
- **حقوقك:** تصدير (CSV عبر المتجر) وحذف (من شاشة الزائر أو بطلب للمتجر)؛ إيقاف واتساب في أي وقت.
- **ما نديروش:** بلا نقاط، بلا عيد ميلاد، بلا إحالات، بلا إعلانات، بلا تتبع خارجي.
- **الاتصال:** رقم واتساب المتجر.
- Add “آخر تحديث: 2026-12-11”. Remove every promise of features not shipped.

### 11.4 Metadata

- Every route uses `generateMetadata`: Arabic pages get an Arabic title/description; French pages French. No hard-coded `Carte VIP` on Arabic routes (E10).
- Root title: `ماي لايف ماتريس — بطاقة الزيارة` (ar) / `MyLifeMattress — Carte de visite` (fr), template `%s | ماي لايف ماتريس`.
- Description: the real offer, one sentence, no catalog/marketing leftovers.
- Manifest name/description: one brand, one language per install context; `start_url: "/start"` per §12.1.
- `robots: noindex` on owner and card routes; sitemap only claim/privacy.

### 11.5 Banned copy

«متاع» (Tunisian), «البحت», «تولّد», «ابقني داخلاً 30 يوم», «زوار جدد» when the number is all visitors, «ينتهي اليوم» when it is 24 h, «هدايا استُعملت» for one visitor, any mixed Arabic/French sentence, any claim of points/referrals/birthday/WhatsApp automation, any “10 seconds” that is not true on a 320 px phone, «مجاني» unless the gift is genuinely free, and fake urgency/countdowns.

---

## 12. Implementation map (no code)

### 12.1 Routes and ownership

| Area | Route(s) | Server data | Client island | Notes |
|---|---|---|---|---|
| Shell | owner layout | settings, session | nav active state, lock | no brand header; nav height token; print:hidden |
| Today | `/admin` | today queue, promises, metrics | search/filter state, outcome actions | filter/search URL state; no silent cap |
| Promises | `/admin/promises` | day + upcoming, metrics | outcome actions, search/filter | overlay promise sheet |
| Visitors | `/admin/visitors` | directory page, counts | search/filter/sort, sheet controller | server pagination 50; no points |
| Scan | `/admin/scan` | lookup by token/phone | scanner, manual lookup | camera stops on navigate |
| Settings | `/admin/settings` + 7 subpages | settings row | forms | one save per page; no 2,000 px form |
| Poster | `/admin/poster` | settings, QR SVG | format switch, print | print CSS; A4/A5; no chrome |
| Start | `/start` | admin/customer session | none | resolves owner/customer/lock |
| Claim | `/[locale]/claim` | public settings | claim form, returning state, promise? | no redirect errors; μcopy |
| Pass | `/[locale]/card/[token]` | customer, voucher, promise | tape, copy link, clear/account sheet | QR ≥220; promise row |
| Recovery | `/[locale]/card` | settings | recovery form + masked confirm | two-step, rate-limited |
| Privacy | `/[locale]/privacy` | settings | none | rewritten per §11.3 |
| Offline | SW fallback + in-app line | cached shell | online state | one surface; no Chrome error |

### 12.2 Data contracts (existing schema)

- `customers`: id, publicToken, name, phone, locale, stage, whatsappOptIn/consentAt, deletedAt, createdAt, updatedAt.
- `vouchers`: code, customerId, kind, titleAr/Fr, descriptionAr/Fr, issuedAt, expiresAt, usedAt, usedNote.
- `outcomes`: customerId, kind, note, createdAt (append-only; undo = compensating soft-delete).
- `promises`: id, voucherId, customerId, slotAt nullable, slotKind, holdUntil, status, source, note, notifiedAt, outcomeAt.
- `settings`: shop identity, offer copy, voucherHours = 48 read-only, promise settings, PIN versions, session versions, timestamps.
- Absent from UI: points/referrals/birthday/catalog/campaigns (schema may keep legacy columns; the focused UI must not show or promise them).
- CSV export: server-protected, no-store, columns per §3.6; never cached by the SW.

### 12.3 Service worker / offline contract

- Versioned caches: `static`, `cards`, `admin-snapshot`; install precaches offline page, icons, plaque, storefront strip.
- Card: network-first with a per-card cache; fallback to a cached card or the offline surface; never throw.
- Claim: stale-while-revalidate of the shell; the form requires network on submit.
- Admin: cache only a read-only Today snapshot, no directory/export/QR data; snapshot header includes timestamp; **never** cache while locked; clear on lock.
- Writes: no background queue in v1; disable offline and say so; read-only.
- Update: `skipWaiting` via an explicit chip; no silent reload mid-form.

### 12.4 Build order

1. Shell/nav/header tokens + safe-area + print:hidden (fixes C9/C11/G8).
2. Lock/PIN end-to-end (A1–A8): server session 12 h, auto-lock 5/15, cold-launch check, cache purge, keypad, setup/change.
3. Today (C2/C3/C4/C5/C6) with outcome sheet + undo; then Visitors + detail sheet (D1/D2/D4).
4. Promises + customer promise panel (D5/D6); fix the phone search (D2) once for all screens.
5. Settings index + subpages + data page (C9, H1/H2).
6. Claim correctness (E1/E2/E3/E5) + pass QR/promise/shop block (E6–E9).
7. Poster/print rewrite (B1–B7) with the A4 proof test.
8. Errors/offline/404/manifest (F1–F7).
9. Copy pass (G6/H1), design-system cleanup (G1/G2/G5), a11y pass (G3/G4).
10. Evidence re-capture + the 20-point acceptance checklist on production.

### 12.5 Test matrix (minimum)

- Viewports: 320 × 568, 360 × 640, 390 × 844, 430 × 932; iPhone with home indicator; Android 3 years old; Slow 4G throttling; 200 % zoom.
- Locales: ar, fr; RTL/LTR; mixed long names; Arabic with tashkeel; French accents; unbreakable 40-char names.
- Flows: first claim, returning claim, invalid phone, unchecked consent, duplicate tap, claim error, recovery found/not found/masked, promise book/change/cancel/remind/no-show/arrive, scan valid/invalid/denied/manual, Today search/filter/detail/undo, Visitor pagination, settings save/validation, poster A4/A5 print, lock cold/background/idle/PIN change, offline cold/warm, 404 invalid locale, CSV export.
- Accessibility: keyboard-only pass of every flow; VoiceOver (ar/fr) and TalkBack on claim/pass/sheet; focus trap/restore; contrast; 44/56 targets.
- Print: PDF page count, mm measurement, grayscale scan, 3 phones × 3 distances; lamination proof.
- Performance: Lighthouse mobile on claim ≥95, LCP ≤2.0 s, CLS ≤0.05, INP ≤200 ms on production; no third-party requests; first-load JS near the React floor.

---

## 13. Acceptance checklist (20 items, binary)

A reviewer can reject the build if any item fails. Each item is verified on the production build at 320 × 568 and 390 × 844, Arabic and French, unless stated.

1. **Owner IA:** five tabs (اليوم / الوعود / المسح / الزوار / الإعدادات) exist, are reachable in one tap, and every screen has exactly one 56 px header; no duplicated brand header; tab bar hidden on pushed screens and in print.
2. **Bottom-nav clearance:** on iPhone with a 34 px safe area, the last control of Settings → البيانات is fully visible, tappable, and ≥16 px above the nav; no screen content is ever under the nav or the home indicator.
3. **PIN prompt:** after a background of 5 min or a cold launch after 5 min, the app shows the lock screen and requires the 6-digit PIN; no 30-day remember control exists; offline lock stays locked; wrong PIN shows remaining attempts; rate limit shows a live countdown.
4. **PIN integrity:** setup creates a 6-digit PIN with a mandatory “no recovery” acknowledgement; change-PIN requires current + new + confirm; old sessions are invalidated; no reset path exists anywhere in UI or routes.
5. **Lock privacy:** locking clears the admin snapshot cache and hides content immediately; no customer name/phone/gift code is present in DOM or Cache API while locked.
6. **Today is today:** Today shows only today's captured visitors + promises + a labelled backlog link; no mixed old rows; the queue is searchable/filterable; every list states its total and paginates (no silent 100/250 cap).
7. **State truth:** one vocabulary for states; `gift_used` is not a return; the return metric counts only `returned`+`bought`, is labelled with its window, and is hidden below 10 completions (`نجمعو N/10`).
8. **Outcomes:** every outcome action is 56 px, asks for confirmation only where irreversible, writes idempotently, and produces one 4 s undo; no `window.confirm`; no stacked toasts; WhatsApp marks contacted only after confirmation.
9. **Find a customer:** from any owner root, a customer can be found by name (with Arabic normalization) or phone (leading 0, +213, last 6, last 4) in ≤5 s; search is server-side over the whole book, minimum 2 characters, URL-addressable, with a distinct empty state.
10. **Filters:** chips are 44 px, horizontally scrollable with an edge affordance, never clipped mid-label on load; active chip visible; counts are global totals; selecting a filter never clears the search and never reloads away the scroll position; no chip navigates to another screen.
11. **Detail sheet:** opens from any row/URL; 90dvh max; focus trapped and restored; Escape/scrim/close all work; background inert and scroll-locked; facts → actions → history → danger; delete requires a target-specific confirmation (no native confirm) and shows success/undo.
12. **Owner settings:** Settings is an index of 7 rows, each subpage has one 56 px save, inline validation and an unsaved-changes guard; the page is not a 2,000 px single form; bilingual inputs use `dir="auto"` and never clip French values.
13. **Claim never loses input:** an invalid phone/consent/server error keeps the name and phone, shows an Arabic inline error tied to the field with `aria-describedby`, focuses the first error, and does not redirect; submit has a pending state and cannot double-submit.
14. **Returning visitor truth:** a phone that already exists shows the real gift state before writing anything; no old/expired card is presented as a new 48 h gift; one-gift-per-customer is stated; the staff-created visitor CTA is `سجّل الزائر`, not `احجز هديتي`.
15. **Claim speed and layout:** at 320 × 568 the name, phone, consent and CTA are reachable without horizontal scroll and with minimal vertical scroll; the 10-second claim is true in a measured test; no mixed Arabic/French sentence; metadata is locale-correct.
16. **Pass and QR:** QR is ≥220 px, pure black on white with a ≥4-module quiet zone, ECC Q, no decorative corner marks; the tape marker starts at the start edge when 48 h remain and jumps with the text; the pass shows a promise row and a shop block (address/hours/map/WhatsApp); expired/used states are clear and keep the QR legible.
17. **Promise loop:** customer can choose today/tomorrow/flexible, confirm, change or cancel before the slot; one active promise per voucher; owner sees the promise on Today/Visitors, can record arrival/no-show only in the allowed windows, and all promise writes are undoable within 4 s; reminder is one push and its status is visible; no copy promises WhatsApp automation or an extension of the 48 h.
18. **Poster:** A4 print is exactly one page, 210 × 297 mm, with no app chrome; QR ≥56 mm with a 4-module quiet zone and scans 10/10 at 0.5/1/1.5 m; no text overlaps the QR or CTA; URL fallback, French line, three steps, terms and footer are present and legible at 2 m; grayscale scan passes; A5 is a deliberate, tested variant.
19. **Errors/offline/PWA:** one locale-correct 404/offline surface (no English default, no mixed sentence); a cold offline card open shows the designed surface, never Chrome's error page; the pass and Today snapshot have a visible age; writes are disabled offline with an explanation; lock clears PII; `/start` opens Today for an owner session, the lock for a locked session, and the claim for a customer.
20. **System and a11y:** no radii outside §7.3, no shadows, no `font-bold`/`font-mono`/tracking/uppercase, no 10 px text, no colour below 4.5:1 for text; every control ≥44 px (primary 56); every control has a visible focus ring, accessible name and pressed state; reduced motion respected; Lighthouse mobile ≥95 on claim and no third-party requests; the shipped screenshot set is re-captured at the final build and filed with the build SHA.

---

## 14. Decisions (resolved here; do not re-open in implementation)

1. **Gift duration:** fixed 48 h in v1; the settings field is removed. A different duration is a new product decision with copy, poster and policy regeneration.
2. **Promises:** default ON; slot 17:00; open 09:00, close 19:00; reminder 60 min; no extension of the 48 h hold; one active promise per voucher; customer cancel allowed before the slot; owner no-show only after the slot.
3. **Owner tab bar:** exactly five tabs, no raised centre key, no badge; the scan is a normal tab with a 44 px blue key and a label.
4. **PIN:** fixed 6 digits; auto-lock 5 min background / 15 min idle; cold-launch lock after 5 min; no remember, no reset, no OTP; masked-name recovery is for customers only.
5. **Poster:** A4 primary, A5 secondary; Arabic-first with one French line on A4; URL fallback mandatory; no PDF endpoint; printing from the browser only; no app chrome.
6. **Search:** server-side, whole book, name + phone, Arabic normalization, URL state; the client island keeps scroll/instant feel only if performance requires it.
7. **Client islands:** allowed for the sheet controller (focus/escape/gesture) even though the current data flow is server-rendered; the PR must justify why the data itself is not client-fetched.
8. **Privacy:** rewritten to the actual schema; no points/referrals/birthday claims until the features exist.

---

## 15. Appendix — screen-state quick reference

| Screen | Required states to build | Copy key prefix |
|---|---|---|
| Today | loading, empty-all, empty-filter, empty-search, all-handled, offline-age, error | `today.*` |
| Promises | loading, empty-today, empty-tomorrow, empty-filter, error, offline | `promise.*` |
| Visitors | loading, empty-book, empty-search, empty-filter, paginated, offline | `visitor.*` |
| Visitor sheet | loading (open), not-found, no-outcomes, deleted, long-text | `visitor.sheet.*` |
| Scan | idle, starting, active, denied, invalid, not-found, offline-lookup | `scan.*` |
| Settings | index, editing, dirty, saving, saved, error, offline | `settings.*` |
| Poster | loading, format, error, print-help | `poster.*` |
| Claim | idle, invalid, pending, rate-limited, server-error, returning, offline, success | `claim.*` |
| Pass | active, expiring (<24 h), <1 h, expired, used, promise-active, deleted/404 | `card.*` |
| Lock | locked-background, locked-idle, locked-cold, wrong, rate-limited, offline, checking | `lock.*` / `pin.*` |
| Errors | 404, invalid card, route error, offline first visit, offline cached | `errors.*` |

This appendix is part of the contract: a screen that is missing one of its rows is not done, even if the happy path looks correct.

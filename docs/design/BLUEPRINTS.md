# Blueprints — mobile-native screens, one by one

- Status: design baseline for the focused build
- Date: 2026-12-11 (Africa/Algiers)
- Read with: `docs/design/FLOWS.md` (sequences, Today definitions, states), `docs/design/COPY.md` (every string), `docs/design/PRODUCT-INTENT.md` (scope and honesty rules), `DESIGN.md` (visual tokens; where the sibling direction doc disagrees, the direction doc wins, but this file's layout, actions, states and absences stay).
- No code. Measurements are design values for a 390 × 844 reference frame (iPhone 13/14 class); the minimum is 320 × 568; larger phones and tablets centre the same single column.

## 0. Global mobile-native shell

### 0.1 Frame and grid

| Token | Value | Notes |
| --- | --- | --- |
| Reference frame | 390 × 844 | All measurements below assume it |
| Minimum frame | 320 × 568 | No horizontal scroll, no clipped Arabic |
| Content column | 100%, 16 px gutters; max 480 px on phones, max 560 px on tablets/desktop | Centred; never a desktop dashboard |
| Vertical rhythm | 8 pt | 16/24/32/48 |
| Top safe area | `env(safe-area-inset-top)` + 56 px bar (or 16 px padding on the card screen) | Status bar never overlaps content |
| Bottom safe area | `env(safe-area-inset-bottom)` | Tab bar and sticky CTAs include it |
| Tab bar | 64 px + bottom inset | Fixed |
| Primary control | 56 px height | Buttons, inputs, list actions |
| Secondary control | ≥48 px | Rows, chips, icon buttons |
| Tertiary | ≥44 px | Close, back, torch, info |
| Body text | 15–16 px, line-height 1.5–1.7 | Arabic line-height at the top of the range |
| Form text | ≥16 px | Prevents iOS input zoom |
| Radius | Cards 20–24 px; sheets 24 px top; buttons 14–16 px; inputs 14 px | Consistent with `DESIGN.md` unless the direction doc changes |

### 0.2 App shell

```
┌─────────────────────────────┐  safe-area-inset-top
│ top bar 56 px (or no bar)    │
├─────────────────────────────┤
│                             │
│ scrollable content          │
│ (never horizontally scrolled)│
│                             │
├─────────────────────────────┤
│ bottom tabs 64 px           │
│ + safe-area-inset-bottom    │
└─────────────────────────────┘
```

- Top bar is reserved for the screen title, one back/close control, and at most one contextual action. No logo, no marketing, no breadcrumbs.
- The customer card screen may show a minimal 16 px safe-top padding instead of a top bar (the card is the content).
- Sticky primary CTAs sit above the bottom inset and never under the tab bar; screens with a tab bar do not use a second sticky CTA unless the action is the screen's only job (none in v1 except sheet actions).
- `100dvh`, not `100vh`. The shell does not bounce; content scrolls inside it.

### 0.3 Bottom tabs

Customer (after claim only):

| Tab | Icon | Label AR | Label FR | Screen |
| --- | --- | --- | --- | --- |
| 1 | card / QR | بطاقتي | Ma carte | C2 pass |
| 2 | gift docket | هداياك | Mes cadeaux | C3 gift |
| 3 | shop / storefront | المحل | La boutique | C4 shop |

Owner:

| Tab | Icon | Label AR | Label FR | Screen |
| --- | --- | --- | --- | --- |
| 1 | list / calendar | اليوم | Aujourd'hui | O2 Today |
| 2 | scan frame (56 px blue square key) | مسح | Scanner | O4 Scan — pushes a full-screen camera, tab bar hidden |
| 3 | sliders | الإعدادات | Réglages | O6 Settings |

- 24 px icon + 11 px label, active = filled icon + brand color + a 3 px top indicator; inactive = muted, no hover.
- The bar is always visible on top-level screens. The customer card, gift and shop tabs keep it; the owner Today and Settings keep it. The scan camera and all pushed screens (C5, C6, O2b, O6a–g, O7, O8, O9) hide it. The claim ticket (C1) has no tab bar: there is no card yet; the three customer tabs appear with the card after success.
- Tapping the active tab scrolls that screen to top (native convention). No badges in v1.

### 0.4 Controls

- **Primary button:** 56 px, full width minus 16 px gutters (or fixed width in a row), one line, verb-first, filled, disabled state with 40 % opacity and no motion.
- **Secondary button:** 56 px outlined or tonal; never two filled buttons side by side.
- **Destructive:** text-only red row or 56 px outlined red button with a confirm sheet; never a red filled primary.
- **Row action:** a 56 px pill (WhatsApp) and a 56 × 56 icon button (record outcome). Row itself is tappable and behaves like the icon button.
- **Chips:** 44 px high, horizontally wrapped, selected = filled/first-weight.
- **Icon buttons:** 44 × 44 px minimum, 24 px icon, accessible label, no tooltip-only meaning.
- **Text links:** 44 px tap area, underlined or with chevron; never the only way to reach a primary action.

### 0.5 Forms

- One column. Label above field, 13 px; input 56 px with 16 px text; helper 12–13 px muted; error 13 px under the field in destructive color, with the field border changed.
- Required fields are implied by the task; no asterisks. Optional fields are labelled optional.
- Phone: `inputmode="tel"`, `autocomplete="tel"`, digits grouped `05 55 12 34 56`, LTR isolated in RTL.
- Name: `autocomplete="name"`, text keyboard, no autocapitalize games.
- PIN: masked, `inputmode="numeric"`, 4–6 digits (O1 uses the custom keypad described there).
- Consent: 24 px checkbox row, 44 px tap area, explicit wording, never pre-checked.
- Submit keeps the keyboard-open state on error only for the first invalid field; otherwise dismisses it.
- Loading: button label changes ("جاري…"), spinner 16 px inside the button, width does not jump.

### 0.6 Bottom sheets

- Trigger from a row, a button, or a scanned result. Content: drag handle 32 × 4 px, title 18–20 px, optional subtitle 13 px, body, action grid, safe bottom padding.
- Max height 90 dvh; scroll inside if needed; never full-screen unless it is a screen.
- Backdrop 40 % scrim; backdrop tap and browser back close; Escape closes on hardware keyboard.
- Swipe-down to dismiss; focus trapped; first focus on the sheet heading or the primary action (not on a destructive action).
- The tab bar stays under the scrim; it is not interactive while a sheet is open.

### 0.7 Status and feedback

- **Snackbar:** not used for actions. Outcome confirmation is an inline undo row at the top of the list (48 px, 5 s, action «تراجع»). Settings save shows an inline «تحفظ.» line. There are no stacked toasts and no confetti.
- **Banner:** in-flow at the top of content, 1 px border, icon + short text + optional retry; used for offline, rate limit, fetch error. Persistent until resolved.
- **Skeletons:** match the final layout (rows, lines, blocks), muted fill, no shimmer sweep, no spinner.
- **Full-screen spinner:** only the very first app shell load; never for lists or actions.
- **Confirm sheets:** for destructive actions only (clear card, delete customer, exit all devices); title + one-sentence consequence + cancel + destructive action. No confirm for outcomes (undo instead).
- **No confetti, no sound, no haptics dependence, no animated counters.**

### 0.8 Lists and rows

- Row height: 72 px minimum for simple settings; 88 px for Today visitor rows; 56 px for action rows.
- Visitor row: name 16/600 (1 line truncated), phone 13 LTR, state line 13 (countdown/new/not-returned/contacted), actions right/end (WhatsApp 56 px pill + 56 px outcome icon).
- Settings row: label 15, optional value 13 muted, chevron; 56 px.
- Dividers only where they help scanning; cards with 1 px borders preferred over heavy dividers.
- No swipe actions in v1 (they conflict with the browser back gesture and are hard to discover).

### 0.9 Empty, loading, error, offline patterns

- **Empty:** short title, one sentence of what to do next, one 56 px action; centered with at least 32 px of air; never a blank screen or an illustration only.
- **Loading:** skeleton of the real layout; maximum one skeleton screen per navigation; no layout shift when data lands (reserve heights).
- **Error:** inline banner + retry; the screen still shows its title and any cached data; never a browser error page.
- **Offline:** persistent banner with last-update time; stale data explicitly labelled; write actions disabled with a reason line. No infinite retry loops.
- **Rate limited:** inline banner with the wait message; primary remains visible but disabled until the window passes; no countdown theatre.

### 0.10 RTL and bidi

- Arabic is the default and the reference; French is LTR. Layout uses logical start/end.
- Phone numbers, hours (`48`, `05 55…`), and prices are isolated LTR (`dir="ltr"` / `<bdi>`), never reordered by the Arabic paragraph.
- Icons mirror for direction (back/next/chevron); the QR code, logo, and mattress illustration never mirror.
- Arabic headings: 700, line-height 1.7; no letter-spacing on Arabic; Latin only on the VIP/MyLife name.
- At 320 px, Arabic titles wrap at word boundaries, never mid-word with a broken ligature.

### 0.11 Native behaviour checklist (applies to every screen)

- No site header, footer, cookie banner, newsletter, app-store badge, language footer, or social links.
- No pull-to-refresh: overscroll containment on the scroll container and the body.
- No tap highlight, no sticky hover, `touch-action: manipulation`, no text selection on controls.
- Safe areas on all four edges; tab bar and sheets include the bottom inset; sticky CTAs sit above it.
- `display: standalone` after install; theme color matches the top of each surface; no white flash on launch.
- Install prompt is a sheet, once, dismissible, never blocking; hidden in standalone.
- Refresh on focus/visibility and network regain; explicit retry on errors. No refresh gesture.
- One self-hosted font; icons from one set at 20/24 px; no emoji in UI.
- Motion: 150–200 ms color/opacity/transform only; no entrance animations on data; `prefers-reduced-motion` respected.
- Accessibility: visible focus rings, labelled icons, 56 px targets, AA contrast, sheet focus trap, screen-reader labels for the scanner and tab bar.
- Performance guardrails: public first load ≤100 KB gzip JS target; card LCP ≤2.0 s Slow 4G; no chart/animation/date libraries on public pages.

### 0.12 Deliberately absent everywhere

Hamburger menu, top nav bar, footer, site map, search bar in the app chrome, carousels, bottom navigation with more than 3 items, floating action buttons, tabs inside tabs, charts (any kind), trend arrows, revenue, points, referrals, catalog, product cards, prices, ratings, testimonials, countdown resets, discounts, cookies/consent banner, share buttons on the customer card, social login, passwords, email, SMS/OTP, native app badges, Apple/Google Wallet badges, location-permission prompts, push-permission prompts on first load, "AI"/"smart" labels, confetti, sound.

## 1. Customer screens

### C1 — Claim (`/` when no card, `/claim`)

**Purpose:** create the card and the 48-hour reservation in the fewest possible seconds.

**Layout, top → bottom**

1. Safe top + 16 px.
2. Top row 44 px: shop/VIP mark (text only, no logo image on claim) at start; language toggle `Français` / `العربية` at end (44 px).
3. Gift strip (in-flow card, padding 16): line 1 "ليلة هنية VIP" 15/600; line 2 gift name and "محجوزة 48 ساعة، حسب التوفر" 13 muted. No image, no price.
4. H1, 28/32 bold: "خذ بطاقتك VIP".
5. Sub, 15/22: "اسم ورقم هاتف فقط. الهدية تتسجل باسمك 48 ساعة."
6. Form (24 px below): name field 56; phone field 56 (16 px gap); consent row 44 (24 px checkbox + two-line 13 px text); inline errors under each.
7. Sticky bottom block above the safe area: primary `احجز بطاقتي` 56 px full width; below it a 44 px row "عندك بطاقة؟ استرجعها" (link to C5) and a 12 px terms/privacy line.
8. Keyboard: when open, the sticky block rides above the keyboard; fields scroll into view.

**Primary action:** `احجز بطاقتي`.
**Secondary actions:** language toggle, recovery link, privacy/terms link.
**States**

- Default.
- Submitting: CTA disabled, label "جاري الحجز…", spinner inside; fields read-only.
- Validation errors: one message per field, first invalid focused; CTA re-enabled.
- Rate limited: banner above the CTA; CTA disabled until the window passes.
- Network error: banner with retry; values preserved; no card created silently.
- Existing phone after submit: redirect to C2; the existing pass opens (not an error).
- Setup incomplete: a static "المتجر قيد التجهيز" screen replaces the form; no fields.
- Offline: banner "بلا اتصال · التسجيل يحتاج الشبكة"; CTA disabled with the reason.
- Success: C2; the gift block shows the reserved state. No toast.

**Deliberately absent:** tab bar, birthday, referral, points, email, password, OTP, product list, prices, ratings, testimonials, images, carousel, app-store badge, cookie banner, "skip", social login, discount language, countdown on the claim itself.

**Copy group:** `C1.*`.

### C2 — Card / pass (`/card/<token>`, tab 1)

**Purpose:** the customer's identity and gift, usable in the shop and offline.

**Layout, top → bottom**

1. Safe top + 16 px; a 13 px line with the shop name at start and the VIP mark (text) at end. No menu.
2. **Card block** (the hero): 20–24 px radius, generous inner padding, QR 160 × 160 px centred in a light inset, name 22/700 below or beside the QR (one line, truncated), **masked phone** 13 LTR, a small "عضو من {month year}" line. In RTL the QR stays unmirrored; name and phone are centred under it on narrow screens, split layout above 420 px.
3. **Gift block** below (16 px gap): state label 13; big status line (countdown `باقي 31 ساعة`, or `استعملت هديتك`, or `فاتت 48 ساعة`) 28/700 tabular; gift name and one-line description 13; helper "ورّي هاد QR للفريق في المحل" 12 with a QR icon; expiry date/time 12 muted (e.g., "تنتهي اليوم 21:40").
4. **Primary action** 56 px full width: `راسل المتجر على واتساب`.
5. **Action rows** (56 px each, 8 px apart): install ("ثبّت البطاقة على هاتفك" + state), reminder ("ذكّرني قبل ما تنتهي" + state). Install hidden when standalone; reminder row shows enabled/disabled/unsupported states.
6. **Clear card** destructive text row, last: `امسح البطاقة من هذا الجهاز` → confirm sheet. It removes the device cookie and cached card only, never the shop record.
7. Bottom tab bar (`بطاقتي / هداياك / المحل`), pass tab active.

**Primary action:** WhatsApp to the shop.
**Secondary actions:** install, reminder, gift and shop tabs, clear card. Recovery lives on the claim ticket; privacy on the claim/gift terms.

**States**

- Reserved: countdown + gift details + helper.
- Used: no countdown; "استعملت هديتك. شكراً {name}!"; the WhatsApp action remains; gift details muted.
- Expired: "فاتت 48 ساعة. الهدية ما بقاتش."; WhatsApp copy shifts to a check-in; no fake re-offer.
- No active gift (edge): "ما عندكش هدية نشطة" + WhatsApp.
- Read-only token link: same card, banner "هذي البطاقة من رابط. ثبّتها على هذا الجهاز؟" + 56 px action; no auto-cookie.
- Loading: skeleton for card block, gift block; QR placeholder with fixed size (no shift).
- Offline: banner "بلا شبكة · آخر تحديث {time}"; card rendered from cache; countdown computed locally; WhatsApp still works (wa.me); no fake "live".
- Deleted/invalid token: C7.
- Install sheet open (S1), push sheet open (S2).

**Deliberately absent:** points, referral code, share/copy-link chrome, offers feed, catalog, browse CTA, store locator, rating prompt, push-permission prompt on load, "add to wallet", install interstitials, points history, transaction list, edit profile, account/settings tab.

**Copy group:** `C2.*`, `S1.*`, `S2.*`.

### C3 — Gift (tab 2, `/card/<token>/gift`)

**Purpose:** say exactly what is reserved, with real terms, without a storefront.

**Layout**

1. Top bar 56: title "هداياك" (tab, no back).
2. **Gift docket** (4 px radius, hairline rules): offer name 20/600; the approved lines with small brass squares — comfort pillow with the first mattress/bed, care guide, showroom trial; the deadline line «باقي 31 ساعة» (deadline colour under 24 h) or «فاتت الهدية»; the approved terms at 12 px; a `الخصوصية` text link.
3. Primary 56: `راسل المتجر على واتساب`.
4. Bottom tab bar (`بطاقتي / هداياك / المحل`), gift tab active.

**Primary action:** WhatsApp about the gift.
**Secondary actions:** back to the pass, privacy, shop tab.
**States:** reserved (countdown); used (stamp + «استعملت هديتك»); expired (stamp + check-in CTA); no gift (edge: «ما عندكش هدية نشطة» + WhatsApp); offline (cached, countdown computed locally, banner); loading (docket skeleton).
**Deliberately absent:** prices, discount framing, value anchors, stock counters, conditions hidden behind a modal, legal boilerplate, referral code, points, gallery, "add to cart", seconds.
**Copy group:** `C3.*`.

### C4 — Shop (tab 3, `/card/<token>/shop`)

**Purpose:** where to go and how to reach it, with the shop's own photos and no catalog.

**Layout**

1. Top bar 56: title "المحل" (tab, no back).
2. Shop identity: Arabic shop name 600 with the Latin name as 12 px meta beneath; address 15 (2 lines); the shop's real storefront photo only if the owner supplied it — no stock, no illustration.
3. Primary 56: `راسلنا على واتساب` (prefilled "سلام، عندي سؤال على هدية VIP").
4. Secondary 56: `اتصل بنا` (tel) and, if a map URL exists, `افتح الخريطة` (outlined). Link only, no embedded map.
5. Quiet 12 px line: "ورّي بطاقتك في المحل باش يستعملو هديتك." and a `الخصوصية` text link at the end (one link, not a website footer).
6. Bottom tab bar; shop tab active.

**Primary action:** WhatsApp.
**Secondary actions:** call, map link, privacy, back to the pass.
**States:** default; no map URL → row absent; offline → banner, WhatsApp/tel still work, map may fail; no photo → identity block without an empty frame.
**Deliberately absent:** catalog, product cards, prices, delivery/deposit claims, ratings, reviews, opening-hours promises, gallery carousel, contact form, email, social links, embedded map, "website" footer.
**Copy group:** `C4.*`.

### C5 — Recovery (`/recover`)

**Purpose:** get back to the same card with a phone number.

**Layout**

1. Top bar 56 with back to C1; title "استرجع بطاقتك".
2. H1 24/700: "استرجع بطاقتك".
3. Sub 15/22: "اكتب رقم الهاتف اللي سجلت بيه. بلا كود SMS."
4. Phone field 56 + error slot.
5. Primary 56: `دخل لبطاقتي`.
6. Text link 44: "ما عندكش بطاقة؟ احجز وحدة جديدة" → C1.
7. Honest note 12: "الاسترجاع برقم الهاتف فقط. إذا ما لقيناش الرقم، ما تطلعش بطاقة." and a privacy link.
8. No tab bar (pushed screen).

**Primary action:** submit the phone.
**Secondary actions:** back, new claim, privacy.
**States:** default; submitting; invalid phone (inline); not found (inline banner + claim CTA, rate-limit-safe generic wording); rate limited (banner, disabled CTA); network error (retry, value kept); success → C2 (the pass opens).
**Deliberately absent:** OTP, SMS, email, security questions, account creation, "login", password, remember-me, card preview before verification, hints about whether the phone exists.
**Copy group:** `C5.*`.

### C6 — Privacy (`/privacy`)

**Purpose:** plain-language data explanation and a route to deletion.

**Layout**

1. Top bar 56: back; title "الخصوصية".
2. Four short sections, each a heading 15/600 + 2–4 lines 14/22: what we store, why, what we don't, your rights.
3. A "no trackers" line with a small icon.
4. Primary 56: `راسل المتجر بخصوص بياناتي` (prefilled WhatsApp request).
5. No tab bar (pushed screen); back to C1 (claim) or C3 (gift terms).

**Primary action:** WhatsApp data request.
**Secondary actions:** back.
**States:** default only; static content; offline → cached copy + banner.
**Deliberately absent:** legal boilerplate paragraphs, cookie table, third-party list (there are none), location/permissions table, marketing consent toggles, contact form, email address (WhatsApp only), DPO/company jargon.
**Copy group:** `C6.*`.

### C7 — Invalid / deleted card (`/card/<token>` unknown)

**Purpose:** a dead card link does not look broken or leak data.

**Layout**

1. No tab bar; safe top + 24.
2. Icon 48 (broken card/QR), H1 22 "هذي البطاقة ما بقاتش", body 15 "يمكن تحيدت من طرف المتجر. تقدر تحجز بطاقة جديدة." (or "الرابط ماشي صحيح").
3. Primary 56: `راسل المتجر على واتساب`.
4. Secondary 44 text: `احجز بطاقة جديدة` → C1.
5. No data from the old card.

**States:** unknown token, deleted customer, malformed token — same screen, no distinction that leaks whether a card existed.
**Deliberately absent:** name, phone, gift, "your card was deleted", error codes, stack traces, automatic re-creation.
**Copy group:** `C7.*`.

### S1 — Install sheet (overlay on C2)

**Purpose:** install honestly, or explain exactly how on iOS.

**Layout**

- Sheet 40–60 % height: icon 48, title "ثبّت البطاقة على هاتفك" 20/700, body 14 (fast access, works offline; still optional), then:
  - Android install available: primary 56 `ثبّت التطبيق`; secondary 44 `مبعد`.
  - iOS: three numbered steps with icons (share, "Add to Home Screen", open from home screen); primary 44 `فهمت`.
  - Already installed: sheet never opens; the row is hidden.
- One image-free explanation; no app-store badges.

**States:** available, iOS instructions, unsupported browser (manual menu hint), installed (hidden).
**Deliberately absent:** fake "download" button, store badges, QR-to-install, permissions talk, auto-popup on first load.
**Copy group:** `S1.*`.

### S2 — Reminder sheet (overlay on C2)

**Purpose:** one optional push reminder, with the truth about iOS.

**Layout**

- Sheet: title "ذكّرني قبل ما تنتهي الهدية" 20/700; body 14: one reminder in the last 12 hours, nothing else, no marketing; a "no reminder between 21:00 and 09:00" line.
- Primary 56: `فعّل التذكير` (opens the permission prompt) or `وقّف التذكير` when on.
- iOS not installed: instead of the primary, the three install steps + a 56 px `ثبّت البطاقة` that opens S1; body explains push needs the installed app on iOS 16.4+.
- Denied state: explanation + `كيفاش نسمح بالإشعارات` (browser settings guidance), WhatsApp fallback.
- Enabled state: "التذكير مفعّل. نرسلوك إشعار واحد قبل الانتهاء." + disable row.

**States:** rationale, requesting, enabled, disabled by user, denied, unsupported, iOS-not-installed.
**Deliberately absent:** marketing opt-in, daily notifications, notification history, "allow notifications to continue", automatic prompt on first load.
**Copy group:** `S2.*`.

## 2. Owner screens

### O1 — Login / lock (`/admin/login`)

**Purpose:** one PIN, fast, safe on a shared counter phone.

**Layout**

1. Full screen, no tabs, safe areas; centred column max 360 px, vertically centred.
2. Shop name 13 uppercase muted; title "دخول الفريق" 26/700; sub 14 "أدخل رمز PIN.".
3. **PIN**: six dots, filled as digits are entered (4–6 digits accepted); custom numeric keypad 3 columns × 4 rows (1–9, delete, 0, submit) with 56 px keys; the submit key is the primary action (check icon). The keypad means the system keyboard never covers the screen and the shared phone does not zoom.
4. Inline error slot 44 px under the dots: wrong PIN, lockout, session expired.
5. Remember row 44: checkbox + "تذكّر هذا الجهاز 30 يوم" + helper "خليها غير على هاتفك." ON by default only when the device has no remember record.
6. Footer text 12: "نسيت الرمز؟ ما كانش استرجاع من التطبيق. راسل مسؤول التطبيق." No link, no form.
7. Language toggle is not on this screen (owner language in Settings → About), to avoid accidental switches at the counter.

**Primary action:** submit PIN (keypad check).
**Secondary actions:** delete digit, toggle remember.
**States:** default/focus; wrong PIN (dots clear, error, attempts not revealed as a number in v1); lockout (keypad disabled + wait copy); network error (retry; PIN never stored locally); success → O2 (or the requested screen); locked-from-app → same screen with "قفلنا التطبيق" note.
**Deliberately absent:** username, email, password, forgot-PIN flow, PIN reset link, account creation, language switch, "remember me" explanation modal, biometrics, social login, multi-user selection, setup link.
**Copy group:** `O1.*`.

### O2 — Today (`/admin`, tab 1)

**Purpose:** the whole owner product.

**Layout, top → bottom**

1. **Top bar 56:** at start, «اليوم» 20/600 + 12 px date «الخميس 11 ديسمبر»; at end, a 44 px refresh control and a 56 px `+ زائر جديد` button (brand fill, plus icon). No notifications bell, avatar, or menu.
2. **Three-counter strip** (one row, equal thirds, hairline top and bottom): `جدد`, `ينتهي قريباً`, `بلا متابعة`. Each cell: number 28/600 tabular in `<bdi>`, label 12 muted; selected cell = 2 px brand rule at its top edge. The strip is the filter; there is no second filter row and no icons inside cells. All three always visible.
3. **List rows** (72–88 px, hairline rules, 4 px margin stripe):
   - Name 16/600, one line; phone 13 muted LTR; one state line 13 (`باقي 6 ساعات` in the deadline colour, `جديد · سجّل قبل 6 ساعات`, `ما رجعش من 3 أيام`, `آخر تواصل اليوم 14:20`).
   - At the end: WhatsApp pill 56 px (`واتساب`, brand fill, message icon) and a 56 × 56 tonal outcome control (check icon, aria `سجّل النتيجة`). Row tap opens the same sheet.
   - No avatar, stage badge, gift code, or amount.
   - Margin stripe: deadline red for expiring under 24 h, brand for new/open, hairline for already contacted. Never a second colour.
4. **«الكل» reset** 44 px text button at the list header's end edge, shown only when a counter filter is active. No search field, no sort picker.
5. **Load more** 56 px text button after 100 rows (`زيد شوف`); no infinite scroll.
6. **Footer summary** (hairline top, 16 px padding) under the list:
   - Label 13 «نسبة الرجوع في 48 ساعة» + 20 px info control; rate 24/600 tabular; sub 12 «{n} من آخر 30 زائر مكملين». Under 10 completed cards: `نجمعو — باقي {n} زائر` and no percentage.
   - One 13 px line «اليوم: {returnedToday} رجعو/شراو · {giftUsedToday} استعملوا الهدية».
   - Tapping info opens a text-only explanation sheet; no chart, arrow, target, or comparison.
7. **Empty state** when the default list is empty: icon 40, «ما كانش زوار اليوم.» 18/600, «حط البوستر قدام الباب.» 14, primary 56 «ورّي البوستر» (O9), secondary 44 «افتح الماسح» (O4). If cards exist but are all handled: «كل الزوار متابعين. ارتاح!» with the scanner and `+ زائر جديد`.
8. **Bottom tabs** (`اليوم / مسح / الإعدادات`), Today active.

**Primary action:** WhatsApp on the top row; the outcome sheet is the second action for every row.
**Secondary actions:** the three counter filters, row tap (outcome), refresh, new visitor, poster (empty state), load more.
**States**

- Default (snapshot loaded).
- Loading: skeleton = counter strip + 3 rows; height reserved; no spinner.
- Empty: as above.
- Offline: banner «بلا شبكة · آخر تحديث {time}»; list read-only; WhatsApp pill and outcome control disabled with the reason (the phone's own WhatsApp still works, but the app will not claim it recorded the contact).
- Fetch error: banner + retry; cached list if present.
- Filter with no matches: in-list state «ما كانش في هذي الفئة» + «الكل».
- Session expired: inline notice + O1.
- After an outcome: an **inline undo row** at the top of the list for 5 s («تسجل: {name} — {outcome} · تراجع»). No toast; if the owner leaves the tab, the outcome simply stays.

**Deliberately absent:** charts, sparklines, trends, revenue, order value, points, referrals, conversion funnel, push subscriber count, cron status, "last automation run", date-range picker, export button, search bar, sort menu, avatars, badges, notes, purchase amounts, bulk actions, swipe actions, pull-to-refresh.
**Copy group:** `O2.*`, `O3.*`.

### O2b — New visitor / staff-assisted claim (`/admin/new`)

**Purpose:** create the same pass for a visitor who does not scan the poster, with the visitor's consent, in seconds.

**Layout**

1. Top bar 56 with back to Today; title «زائر جديد».
2. Sub 13: «الاسم ورقم الهاتف فقط. البطاقة والهدية يتسجلو فوراً.»
3. Name field 56; phone field 56 (numeric, LTR); consent row 44 (never pre-checked); primary 56 `احجز هديتي`.
4. Inline error slot at the top; values preserved on error. No tabs (pushed screen), no other fields.

**Primary action:** submit.
**Secondary actions:** back.
**States:** default; submitting (button spinner, fields locked); invalid name/phone (inline); rate limited (banner, disabled CTA); existing phone → the existing pass opens in O5, no duplicate and no new gift; network error (retry, values kept); offline (disabled).
**Deliberately absent:** birthday, referral, points, product, amount, notes, print, install, customer list, "skip consent".
**Copy group:** `O2b.*` (falls back to `O4.*` error strings).

### O3 — Outcome sheet (overlay on O2)

**Purpose:** record what happened with zero forms.

**Layout**

- Sheet 55–70 % height: handle; customer name 20/700 + masked/full phone 13 LTR; gift state block 64 px (state + remaining hours); last outcome line 12 ("آخر نتيجة: رجع — اليوم 11:20") if any.
- **2 × 2 action grid**, each 56 px, 8 px gaps:
  - `استعمل الهدية` (primary fill when the gift is reserved; otherwise disabled with a 12 px reason line).
  - `رجع للمحل` (tonal).
  - `شرا` (tonal).
  - `ما رجعش` (outlined destructive-ish, not filled red).
- Helper 12: "النتيجة تتسجل بالتاريخ والوقت. تقدر تراجع 5 ثواني."
- Close 44 text button or the handle/backdrop.
- Tab bar under scrim; no double confirmation.

**Primary action:** `استعمل الهدية` when enabled; otherwise the most likely action by state (expired → `رجع للمحل`; no gift → `رجع للمحل`).
**State:** enabled, disabled gift with reason, submitting (button spinner, grid locked), success (sheet closes; the 5 s inline undo row appears at the top of Today), error (inline banner, grid re-enabled), offline (grid disabled + reason).
**Deliberately absent:** amount, currency, payment method, notes, reason picker for lost, date picker, customer edit, delete customer, purchase history, points, send WhatsApp from this sheet, multiple screens/steps.
**Copy group:** `O3.*`.

### O4 — Scan (`/admin/scan`, tab 2)

**Purpose:** identify a customer and record an outcome at the counter in seconds.

**Layout**

1. Camera occupies the full screen between the safe areas (no tab bar, no white frame), full-bleed.
2. **Top overlay 56:** close (X, 44) at start; title "امسح QR البطاقة" 15/600 centred on a translucent scrim; torch toggle 44 at end (only when the device has a torch).
3. **Scan frame** 260 × 260 px centred (scaled down at 320 px), 2 px corners, 1 px edge, subtle dim outside; caption 13 below: "وجّه الكاميرا لـ QR في بطاقة الزبون".
4. **Bottom panel** above the bottom safe area, 96 px: primary 56 `بحث برقم الهاتف`; below it a 12 px hint "إذا الكاميرا ما خدمتش".
5. Camera states: requesting permission (skeleton + "نحتاجو الكاميرا"), denied (icon + "ما قدرناش نفتحو الكاميرا. استعمل بحث الهاتف." + 56 `بحث برقم الهاتف`), unsupported (same fallback), active (frame + torch), paused while a sheet is open.
6. **Phone search state** (replaces the frame area, same screen): title "بحث برقم الهاتف"; 56 input `05 55 12 34 56 أو آخر 4 أرقام`; primary 56 `بحث`; helper "تقدر تكتب آخر 4 أرقام."; error slot; back to camera 44 X.
7. No tab bar: the scan screen is full-screen; the close control returns to Today.

**Primary action:** scan a card → O5. If denied/unsupported: phone search.
**Secondary actions:** torch, close (go to Today), phone search.
**States:** permission request, active camera, camera denied, camera unsupported, scanning, lookup loading (sheet skeleton), invalid QR, not-a-card QR, card not found, phone invalid, phone not found, network error, offline (camera can decode but lookup fails → banner; no outcomes offline).
**Deliberately absent:** recent scans history, manual customer creation, gift code entry, product scan, "add card", bulk scan mode, gallery upload of QR, customer list tab, search on Today, camera zoom controls beyond pinch (system), flash for camera beyond torch, haptics dependence, scan sound.
**Copy group:** `O4.*`.

### O5 — Customer sheet (overlay on O4)

**Purpose:** full context + the same four one-tap outcomes.

**Layout**

- Sheet 60–80 % height: handle; name 20/700; full phone 14 LTR (staff need it to call); small line "زبون جديد · سجل اليوم 14:05" or "رجع اليوم 11:20 · شرا اليوم".
- Gift block 64 px: state, gift name, remaining hours or used time; if none, "بلا هدية نشطة".
- Last outcome row 13: "آخر نتيجة: {outcome} — {date}".
- Last contact row 13: "آخر تواصل: {date}" or "ما زال ما تواصلناش".
- **2 × 2 outcome grid** 56 px (same labels/behaviour as O3).
- WhatsApp secondary 56 outlined (send the state-appropriate message; records `contacted`).
- Helper 12 + close 44.
- Full-screen camera behind the scrim; no tab bar on this screen.

**Primary action:** the state-appropriate outcome (gift reserved → `استعمل الهدية`; otherwise `رجع للمحل`), or WhatsApp if the customer just came back.
**Deliberately absent:** purchase amount, notes, edit, delete, rotate QR, points, referral, customer history timeline, offers, push subscription status, "open customer card", multi-step.
**Copy group:** `O5.*`.

### O6 — Settings (tab 3) and subpages

**Layout (O6 index)**

- Top bar 56: "الإعدادات". No save on this screen.
- Seven 56 px rows with icon + label + chevron, grouped into "المحل", "الهدية والرسائل", "البوستر", "الأمان", "البيانات", "حول": rows as in FLOWS G4.
- A quiet 12 px line at the bottom: "التعديلات تظهر للزبون فوراً." (gift snapshots excepted, explained in the Gift subpage).
- Bottom tabs visible.

**Subpage shell:** top bar 56 with back arrow + title; content; **sticky 56 px save button** above the safe bottom; no tab bar. Saving: disabled until dirty; spinner in the button; inline «تحفظ.» line and stay; error inline at the top, values kept.

**O6a Shop:** shop name ar/fr (two 56 fields, Arabic first), WhatsApp (tel), address ar/fr (two-line 56), map URL optional. Save.
**O6b Gift:** gift name ar/fr, one-line description ar/fr (counter of characters), a non-editable "48 ساعة — ثابتة" block explaining the promise, a 12 px note that issued cards keep their snapshot. Save.
**O6c Messages:** two template cards (reminder, check-in), each with a 56 px textarea-like field (3–4 lines), placeholder chips to insert {name}/{shop}/{gift}/{hours}, a live preview with sample text, "رجّع الافتراضي" text link (confirm), save.
**O6d Poster:** A4 preview thumbnail (tap to O9), primary 56 `اطبع البوستر`, hint "اطبع من المتصفح واستعمل نفس رابط المتجر. QR ما يتبدلش بعد الطباعة." No editor.
**O6e Security:** current PIN, new PIN, confirm (masked 56 fields); `بدّل PIN` 56; a note that all sessions/devices sign out; the current device's remember state (30 days) with `اقفل الآن` and `انسَ هذا الجهاز`; remembered devices list (device hint, first/last used, revoke) with `اخرج من كل الأجهزة`; all destructive actions use confirm sheets. No reset.
**O6f Data:** `صدّر الزبائن (CSV)` 56; warning "الملف فيه أرقام الزبائن. حافظ عليه."; `احذف زبون` (phone search input + results + confirm sheet with name and phone, irreversible, explains what is removed); one line: counts and the return rate update after deletion. No backup, no import, no .vcf.
**O6g About:** version, "مدعوم من فكرني", link to privacy (customer page), install row (`ثبّت تطبيق الفريق` → S1-style instructions; hidden when standalone), owner language choice (العربية/Français), and a line "PIN ما يتسترجعش من التطبيق."

**Deliberately absent from Settings:** catalog, product CRUD, categories, images, points rate, referral points, quiet hours, six templates, broadcast composer, campaign history, poster studio, A5/product tags, `.vcf`, JSON backup, audit log, roles, customer list, notes, order value, push subscribers, cron/automation status, reset shop, reopen setup, theme editor.

### O7 — Setup, step 1 of 2 (`/setup?key=…`)

**Layout**

- Full screen, no tabs; safe top; centred column max 480 px.
- Header: small "إعداد المتجر" 13; H1 "إعداد المتجر" 26/700; sub "خطوتين، وتبدأ."; progress "1 من 2" with a 2-step bar (no back).
- Form: shop name ar/fr (prefilled), WhatsApp (prefilled), address ar/fr (prefilled), map URL (prefilled); PIN + confirm (masked, `inputmode="numeric"`); PIN hint "6 أرقام. ما كانش استرجاع — احفظو."; no proof/rating fields in this build.
- Primary 56 `التالي`; secondary 44 `إلغاء` returns to a neutral page (no data).
- No account creation, no email, no catalog import.

**States:** default (prefilled); validation errors inline; key invalid → a static refusal card ("رابط الإعداد غير صحيح أو منتهي") with no form; already configured → 404-equivalent, no data; network error → retry, values kept; submitting → button spinner.
**Deliberately absent:** catalog import, ratings/customer proof, delivery/deposit terms, offer bullets editor, template editing, quiet hours, referral/points, account creation, email, verification code.
**Copy group:** `O7.*`.

### O8 — Setup, step 2 of 2 (`/setup?key=…`)

**Layout**

- Same shell; progress "2 من 2".
- Gift name ar/fr (prefilled "وسادة مريحة"), one-line description ar/fr (prefilled approved wording); a fixed `48 ساعة` tile that cannot be edited; the terms line (one purchase per visitor, subject to stock, no cash exchange) shown as plain text.
- No poster preview inside setup: the poster is one screen (O9), reachable from Today and Settings after finish.
- Primary 56 `ابدأ`; secondary 44 back to step 1.
- Finish: creates the shop, locks setup, auto-login, lands on Today empty state with a one-time 13 px hint under the counters: «راك جاهز. اطبع البوستر وحطو قدام الباب.» + `ورّي البوستر` text link. No toast.

**States:** default; validation; submitting (blocking the whole screen? No — button spinner and inputs disabled, so no double submit); finish error (inline, values kept, no partial shop); success (Today).
**Deliberately absent:** step 3, catalog, proofs, poster design editor, print dialog forced, onboarding tour, tooltips tour, sample data.
**Copy group:** `O7.*`, `O8.*`.

### O9 — Poster (`/admin/poster`)

**Purpose:** one printable A4 poster and nothing else.

**Layout**

- Top bar 56: back; title "البوستر"; primary text action `اطبع` 44.
- Content: A4 portrait preview (210 × 297 mm ratio) scaled to the phone width minus 32 px; white sheet with:
  - Shop name (small, top).
  - Headline 2 lines: "امسح. خذ هديتك 48 ساعة." (Arabic, largest), French line under it in 60 % size.
  - QR ≥ 60 mm on the printed page, black on white, centred, with a quiet-zone border.
  - Three numbered steps, 15 px on print: "امسح الـQR" / "اكتب اسمك ورقمك" / "ورّي البطاقة للفريق".
  - Gift line + conditions: "هدية الزيارة: {gift} — مع أول مرتبة أو سرير، واحدة لكل زائر، حسب التوفر، ما تتبدلش بالنقود. 48 ساعة."
  - Shop identity footer: Chéraga, WhatsApp/phone.
  - Print safe margins 15 mm; no bleed needed; no dark background; no photo.
- Below the preview: hint 12 "اطبع من المتصفح. استعمل نفس رابط المتجر. QR ما يتبدلش بعد الطباعة."; a 44 px secondary `كيفاش نحطو؟` opens a small text sheet: entrance + counter, eye level, clean glass.
- No print dialog service; the browser print dialog is the only print UI.

**States:** preview loading (QR generation) → skeleton sheet; QR error → retry; print works even if the print dialog is cancelled; offline → cached poster? Poster requires the QR/shop identity; cache if previously opened, banner; otherwise not available.
**Deliberately absent:** poster templates, A5, table tents, product tags, colour/theme picker, logo upload, photo upload, language layout switch (Arabic-first with a French line is the single design), PDF download endpoint, share sheet, "order prints".
**Copy group:** `O9.*`.

## 3. Screen-to-flow map (sanity check)

| Flow | Screens |
| --- | --- |
| F1 QR → claim → card | C1 → C2 |
| F1b staff-assisted claim | O2 → O2b → O5 |
| F2 card actions | C2 → S1 / S2; C3 gift; C4 shop |
| F3 recovery | C1 → C5 → C2; C7 for dead links |
| F4 privacy and data | C1/C3 → C6; card clear on C2; owner O6f |
| F5 offline/install/standalone | all customer screens; shell |
| F6 returning and language | root routing → C2 or C3/C4; language in the app bar |
| G1 entry, login, lock | root → O2 or O1 → O2 |
| G2 Today | O2 → O3; O2 → O2b |
| G3 scan and outcomes | O4 → O5 |
| G4 settings | O6 → O6a–g |
| G5 setup | O7 → O8 → O2 |
| G6 poster | O9 (from O2 empty state, O6c, O8 hint) |

## 4. Review rules for blueprints

- Every screen must name its primary action, secondary actions, states, and absences; if an absence is not listed, it is assumed present and must be justified.
- No screen may add a number that is not in the Today definition (FLOWS §4); no screen may add a button that is not in a flow.
- Every string in a layout is referenced by copy group; every state in this file appears in `docs/design/COPY.md`.
- If a screen cannot be built natively for the $0 stack (custom keypad, camera, print), the fallback is stated in the same blueprint; there are no silent "nice to have" dependencies.
- Visual identity (colors, font, imagery) is out of scope here; see `DESIGN.md` and the sibling direction doc. Layout, hierarchy, controls, states and absences are fixed by this file.

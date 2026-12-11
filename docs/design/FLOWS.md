# Flows — the one VIP loop

- Status: design baseline for the focused build
- Date: 2026-12-11 (Africa/Algiers)
- Read with: `docs/design/PRODUCT-INTENT.md` (what we promised), `docs/design/BLUEPRINTS.md` (what each screen looks like), `docs/design/COPY.md` (every string), `DESIGN.md` (visual system), ADR 0002 (phone-only recovery), ADR 0004 (setup lock), ADR 0005 (bonuses over discounts).
- No app code in this file. Routes are named for clarity; they are design-level, not an implementation commitment.

## 1. Actors and entry points

| Actor | Entry point | Device | Session |
| --- | --- | --- | --- |
| Visitor | A4 poster QR at the entrance / counter → `/ar` (Arabic default) or `/fr` | Own phone, browser, often 4G | Customer card cookie, no login |
| Customer (returning) | Home-screen icon or any card link | Own phone, installed PWA or browser | Card cookie |
| Owner | Home-screen icon → `/ar` → Today, one tap while remembered (30 days) | Owner's phone, installed PWA | PIN session, remembered device, lock |
| Staff | Same icon/PIN on a shared counter phone | Shared phone | Same PIN; remember OFF, lock after use |
| Platform operator | Keyed `/ar/setup?key=…` once; database-level recovery only | Desktop | Setup key |

There is no separate admin app, no separate domain, and no native app. One PWA, two surfaces: the customer card and the owner console. The server routes the root URL by session: **owner session → Today**, **customer card cookie → card**, **otherwise → claim**.

## 2. Screen map

### Customer surface (bottom tabs: `بطاقتي` / `هداياك` / `المحل`)

Tabs exist only after a card exists. The claim ticket has no tab bar; recovery and privacy are pushed screens with a back control.

| ID | Screen | Route (design) | Type | Reached from |
| --- | --- | --- | --- | --- |
| C1 | Claim | `/` when no card; `/claim` | Full screen, no tabs | Poster QR, shop link, recovery "new card" |
| C2 | Card / pass (tab 1) | `/card/<token>` (card link) or root with card cookie | Full screen + tab bar | Claim success, app icon, recovery, token link |
| C3 | Gift (tab 2) | `/card/<token>/gift` | Full screen + tab bar | Tab bar |
| C4 | Shop (tab 3) | `/card/<token>/shop` | Full screen + tab bar | Tab bar |
| C5 | Recovery | `/card` when no card; `/recover` | Full screen (pushed) | C1 link, token link without a card |
| C6 | Privacy | `/privacy` | Full screen (pushed) | C1 terms line, C3 gift terms |
| C7 | Not-found / invalid card | `/card/<token>` invalid | Full screen | Deleted or malformed card link |
| — | Offline shell | precached fallback | Full screen | Any page, when network fails |
| S1 | Install sheet | overlay on C2 | Bottom sheet | C2 install row |
| S2 | Push rationale / status sheet | overlay on C2 | Bottom sheet | C2 reminder row |

### Owner surface (bottom tabs: `اليوم` / `مسح` / `الإعدادات`)

| ID | Screen | Route (design) | Type | Reached from |
| --- | --- | --- | --- | --- |
| O1 | Login / lock | `/admin/login` | Full screen, no tabs | Root routing, lock, expired session |
| O2 | Today (tab 1) | `/admin` | Full screen + tab bar | Auto-entry, tab bar, login success |
| O2b | New visitor (staff-assisted claim) | `/admin/new` | Full screen (pushed, back arrow) | Today `+ زائر جديد`, O4 not-found |
| O3 | Outcome sheet (Today) | overlay on O2 | Bottom sheet | Today row outcome control, row tap |
| O4 | Scan (tab 2) | `/admin/scan` | Full-screen camera, tab bar hidden | Tab bar, Today empty state |
| O5 | Customer sheet (scan) | overlay on O4 | Bottom sheet | Successful QR/phone lookup |
| O6 | Settings (tab 3) | `/admin/settings` | List screen + tab bar | Tab bar |
| O6a–O6g | Settings subpages | `/admin/settings/shop`, `/gift`, `/messages`, `/poster`, `/security`, `/data`, `/about` | Full screen (pushed, back arrow) | O6 rows |
| O7 | Setup — step 1 of 2 | `/setup?key=…` | Full screen, no tabs | Keyed setup link only |
| O8 | Setup — step 2 of 2 | `/setup?key=…` (same URL, step state) | Full screen, no tabs | O7 "next" |
| O9 | Poster | `/admin/poster` | Pushed preview + print | O2 empty state, O6c, O8 finish hint |
| — | Session-expired notice | inline row | In-flow notice | Any owner action |

Outcome taps and undos are identical in O3 and O5; the data and copy are the same, only the amount of context differs.

## 3. State model

### 3.1 Customer card

- `none` — no card cookie on this device and no valid token link. Root serves C1.
- `reserved` — card exists; a gift exists with `expiresAt` in the future and no `usedAt`. C2 shows the countdown and the reservation.
- `used` — the gift is marked used. C2 shows "gift used"; There is no new gift in v1.
- `expired` — `expiresAt` passed with no `usedAt`. C2 shows the expired state and the WhatsApp CTA.
- `deleted` — the owner deleted the customer. All card links show C7.

Card states are derived from timestamps, never from a mutable "status" field the owner sets by hand. The 48 hours are issued once and never reset.

### 3.2 Outcome (owner-recorded)

Append-only events on a customer:

| Outcome key | Arabic label | Meaning | Closes the "not returned" line? |
| --- | --- | --- | --- |
| `contacted` | تواصل | The owner opened WhatsApp with the prepared message. Not a customer action. | No |
| `returned` | رجع | The customer came back to the showroom. | Yes |
| `bought` | شرا | The customer bought. | Yes |
| `gift_used` | استعمل الهدية | The 48-hour gift was redeemed (requires a purchase per the offer). Also marks the gift used. | Yes |
| `lost` | ما رجعش | The owner decides this visitor will not come back. | Yes |

- A customer is **open** ("not returned") when none of `returned`, `bought`, `gift_used`, `lost` has ever been recorded.
- `gift_used` marks the gift used on the card; `bought` also moves the customer to the buyer stage. Both are recorded with a timestamp.
- Customers can have several positive outcomes (`bought` + `gift_used`); the sheet shows the latest, Today counts each customer once.
- Any outcome can be undone within **5 seconds** from an inline undo row at the top of the list (not a toast). Undo removes the last event only.
- `lost` is reversible in practice: if the customer later returns, the owner records `returned`/`bought`, and the latest status wins.

### 3.3 Owner session

- `anonymous` — no session and no remembered device → O1.
- `remembered + active` — signed session valid, not locked → root opens O2 directly (one tap).
- `remembered + locked` — Lock was tapped → O1; the device is still remembered; PIN unlocks without asking "remember" again.
- `expired` — 30 days elapsed or PIN changed → O1.
- `locked out` — five wrong PINs in ten minutes → ten-minute lockout, no PIN oracle.

"Remember this device for 30 days" is a property of the device, not of the session. Lock requires the PIN again but does not forget the device; "Forget this device" exists only in Settings → Security and is a full sign-out.

### 3.4 Setup

- `unconfigured, no key` — public surfaces show "being prepared"; `/setup` without a valid key is refused. No configuration is possible.
- `unconfigured, valid key` — O7/O8.
- `configured` — `/setup` returns 404; nothing in the app can reopen setup or reset the PIN (ADR 0004).

## 4. Today — exactly what the owner sees

### 4.1 The six elements

Everything is computed server-side in `Africa/Algiers`; deleted customers excluded. The top strip is **three counters that are also the only filters**. The footer under the list carries the day's two outcome counts and the one return-rate number. There is no separate filter row and no chart.

| # | Element | Arabic label | French label | Definition | Interaction |
| --- | --- | --- | --- | --- | --- |
| 1 | Captured | جدد | Nouveaux | Customers created today (local midnight → now). | Tap = filter today's cards; active counter gets a 2 px rule; «الكل» clears. |
| 2 | Expiring | ينتهي قريباً | Expirent bientôt | Unused gifts whose `expiresAt` is between now and now + 24 h. | Filter, sorted by expiry ascending. |
| 3 | Not returned | بلا متابعة | À suivre | Customers with a pass and no terminal outcome (`returned`, `bought`, `gift_used`, `lost`). The default list. | Default state; tapping again keeps it. |
| 4 | Returned today | رجعوا اليوم | Revenus aujourd'hui | Customers with `returned` or `bought` recorded today. First footer count. | Read-only in the footer; no filter. |
| 5 | Gift used today | استعملوا الهدية | Cadeaux utilisés | Customers with `gift_used` recorded today. Second footer count. | Read-only in the footer; no filter. |
| 6 | Return rate | نسبة الرجوع | Taux de retour | One number: see 4.2. | A 20 px info control opens a text-only explanation; no chart. |

These six and nothing else. The three counters occupy the top strip; the two daily outcome counts and the rate share one footer block under the list.

### 4.2 The return-rate number

- **Denominator:** the last **30 customers captured at least 48 hours ago** ("completed cards"), most recent first.
- **Numerator:** those among them with `returned`, `bought`, or `gift_used` recorded **between 60 minutes and 48 hours after capture**. The 60-minute floor keeps a same-visit purchase or gift from counting as a return; the 48-hour ceiling is the promise itself.
- **Rate:** integer percent, `round(numerator / denominator × 100)`.
- **Display:** `NN%`, then `{n} من آخر 30 زائر مكملين` / `{n} sur les 30 derniers visiteurs complets`, under the label «نسبة الرجوع في 48 ساعة» / «Taux de retour 48 h».
- **Small sample:** if fewer than 10 completed cards, show no percentage — «نجمعو — باقي {n} زائر» / «En collecte — encore {n} visiteurs» — with the completed-card count.
- **Explanation sheet:** three plain sentences — the last 30 completed cards, the 48-hour window, and that it counts visitors, not gifts. No trend arrow, target, comparison, or chart.
- **Refresh:** on Today open, on focus/visibility, on network regain, and after every outcome; never by pull-to-refresh.

### 4.3 The list

Default list = open visitors (element 3), ordered by urgency:

1. Gift expires within 24 h and not returned — «ينتهي {hours}» in the deadline colour: contact first.
2. Captured in the last 24 h and not returned — «جديد · سجّل قبل {hours} ساعة»: welcome and answer questions while the visit is fresh.
3. Captured 24–48 h ago, gift still active — «باقي {hours} ساعة».
4. Captured more than 48 h ago and still open (gift expired) — «ما رجعش من {days} أيام»: manual win-back.
5. Already contacted — the same row, small «آخر تواصل {time}». Contact history never reorders the list by itself.

Returned, bought, gift-used, and lost customers never appear in this list; lost is terminal for Today and reachable from Scan or the customer sheet. The list is capped at 100 rows, with a 56 px «زيد شوف» if the shop ever exceeds it.

Each row contains only: name (1 line), phone (LTR), one state line (deadline / new / not returned / last contact), a 56 px WhatsApp pill, and a 56 px outcome control (opens O3). The row itself opens O3.

### 4.4 What Today deliberately never shows

No revenue, order value, conversion funnel, chart, sparkline, trend arrow, growth %, points, referrals, push-subscriber count, cron status, catalog, "AI insight", target line, week-over-week comparison, export, date-range picker, search field, sort menu, avatars, badges, or swipe actions. Three counters, a two-line footer summary, one rate, one list.

## 5. Customer flows

### F1 — QR → claim → card (the 30-second flow)

**Trigger:** a visitor scans the A4 poster QR at the entrance or counter.
**Goal:** a real card and a real reservation before they leave the shop, in under 30 seconds.
**Preconditions:** shop configured; poster printed with the production URL; customer phone has a browser and a connection.

| Step | Screen | Customer does | System does | If it fails |
| --- | --- | --- | --- | --- |
| 1 | Poster | Scans the QR with the camera | Opens `/ar` (or `/fr` if the phone locale is French and no choice is stored) | No camera app → they can type the short URL; the poster prints the domain. |
| 2 | C1 | Sees the gift offer and the two fields | Server sees no customer cookie and no owner session → renders claim | Shop unconfigured → "being prepared" screen, no form. |
| 3 | C1 | Types name; types phone on a numeric keypad; ticks the consent box | Inline validation on blur/submit; CTA is 56 px, above the keyboard and safe area | Invalid phone → one inline error, focus moves to the field. |
| 4 | C1 | Taps **احجز بطاقتي** | Disables the CTA, shows loading label, calls the claim action | Network error → banner, values kept, retry; rate limit → banner with wait message. |
| 5a | C2 | — | New phone: creates customer + 48 h gift + card cookie, redirects to the card (reserved state) | Server failure → form stays, values kept, generic error. |
| 5b | C2 | — | Existing phone: returns the existing card (no duplicate); the pass opens with the inline found line | Same as above. |
| 6 | C2 | Sees QR, gift state, countdown, WhatsApp action | Starts the ~1-minute countdown label (no per-second animation) | Slow network → skeleton line where the countdown will be; QR renders from cache/SVG immediately. |
| 7 | C2 | Optional: install or enable the reminder | Install is an inline row → S1; reminder is an inline row → S2 | Denied/unsupported → sheet explains the WhatsApp fallback; nothing blocks the card. |

**Success:** the visitor leaves with a card, a visible 48-hour reservation, and no account. Time budget: ≤30 s from scan to card on a mid-range phone.
**Tabs:** the claim ticket has no tab bar. The three customer tabs (`بطاقتي / هداياك / المحل`) appear with the card after success.
**Explicitly absent:** birthday, referral code, points, email, password, OTP, catalog, ratings, app-store badges, carousel, cookie banner.

### F1b — Staff-assisted claim (counter, no customer phone needed)

**Trigger:** a visitor will not or cannot scan the poster; the owner taps `+ زائر جديد` on Today.
**Goal:** the same pass, created by the staff in seconds, without turning the app into a CRM.

1. Today header → `+ زائر جديد` → O2b. Name (56 px) and phone (56 px), one consent checkbox, 56 px `احجز هديتي` — the same fields and consent as C1, prefilled by the staff on the owner's phone.
2. Submit → server normalizes the phone and creates the card + 48 h gift, exactly like C1.
   - New phone: pass created; the app opens O5 (customer sheet) on the scan screen so the staff can act immediately.
   - Existing phone: the existing card is returned (no duplicate, no new gift); the same O5 opens.
3. The visitor never needs to install or open anything; they can later open their card link or recover by phone (F3).

**Copy:** it must be said out loud that the consent is the visitor's, and the checkbox is never pre-checked. No owner-side "skip consent".

### F2 — Card → WhatsApp / install / push

**Goal:** make the card useful after the visit without turning it into a marketing surface.

1. **WhatsApp to the shop (primary).** Tapping the 56 px button opens WhatsApp (app or web) with a prepared Arabic or French message: the customer's name, the shop name, the gift, the remaining hours. No form, no bot, no in-app chat. Back returns to the card. The gift's own tab (C3) repeats the same action next to the full terms.
2. **Install (secondary).** An inline row "ثبّت البطاقة على هاتفك" opens S1.
   - Android/Chromium: in-app install prompt; if unavailable, browser-menu instructions.
   - iOS Safari: share → "Add to Home Screen" steps with icons; there is no `beforeinstallprompt` on iOS.
   - Installed (`display-mode: standalone`): the row disappears.
   - Install is always optional; the card works in the browser.
3. **Reminder (secondary).** Tapping "فعّل التذكير" opens S2 with one honest rationale (one reminder before the gift expires, nothing else). If granted, the customer receives **one** Web Push in the last 12 hours of the gift, never between 21:00 and 09:00 local; if that window is entirely quiet or already past, no reminder is sent. If denied or unsupported, the sheet points to WhatsApp and explains that the shop can follow up there.
   - iOS: push requires the installed PWA on iOS 16.4+; the sheet says so and links to the install steps. No false promise.
   - The customer can turn the reminder off from the same row; the subscription is removed.
4. **No other actions on the card.** No share, no referral, no points, no offers feed, no rating prompt, no "rate us", no push marketing.

**Success:** from the card, a customer can reach a human, install the card, or arm one reminder — nothing else.

### F3 — Recovery

**Goal:** a returning customer on a new device or after clearing storage gets back to the same card without a password.

1. **Phone recovery.** C1 link "عندك بطاقة؟" or the `/card` route without a card → C5. Phone input (numeric), CTA. Rate limit: 5 attempts / 10 minutes per hashed IP.
   - Found → sets the card cookie, redirects to C2; the pass opens with the inline found line.
   - Not found → "ما لقيناش بطاقة بهذا الرقم" + CTA "احجز بطاقة جديدة" (goes to C1, fields empty).
   - Too many attempts → "محاولات كثيرة. عاود بعد دقائق."
2. **Token-link recovery (secondary).** Opening `/card/<token>` (from a screenshot, WhatsApp forward, or the shop) shows the card read-only with one action: "ثبّت هذي البطاقة على هذا الجهاز" (explicit tap, not automatic). If the customer already has a different card cookie, the app warns before replacing it.
3. **Honest limits.** No OTP, no email, no secret question. Anyone who knows a phone number can open that card (accepted trade-off, ADR 0002). The card shows a **masked** phone to reduce casual exposure; the owner sees the full phone in the customer sheet and verifies name + phone before redeeming a gift.
4. **Deleted card.** Any link shows C7: "هذي البطاقة ما بقاتش" + WhatsApp CTA; no partial data, no "recreate automatically". A new claim with the same phone creates a new card only after the old record was deleted.

### F4 — Privacy and data

**Goal:** the customer can see what is stored and get rid of it without a support ticket; the owner can export and delete.

- C6 Privacy (from the C1 terms line or the gift tab's terms) states, in short lines: what is stored (name, phone, gift state, reminder subscription if enabled), why (the card, the gift, the WhatsApp contact the customer consented to), what is not (no location, no contacts, no payment data, no ads, no third-party trackers), and the rights (clear the card on the device; ask the shop on WhatsApp to delete the record).
- **Clear card from this device** (C2, destructive text row after the actions): confirmation → removes the card cookie and cached card pages on this device. It does not delete the shop's record and never changes the gift. Copy explains that difference.
- **Request deletion** (C6): opens WhatsApp prefilled with the request; the owner deletes the customer in Settings → Data. Deletion removes the card, gift, outcomes, and push subscription; the card link stops working. The shop confirms on WhatsApp (manual, no automation claim).
- **Owner export** (Settings → Data): one CSV with name, phone, locale, captured date, gift state, outcome, last contact. Warning that the file contains customer phone numbers. No `.vcf`, no JSON backup, no image export.
- **Owner delete** (Settings → Data): search by phone → confirm sheet with name and phone → irreversible. The deleted record is excluded from all Today counts and the return rate.

### F5 — Offline, install, and standalone behaviour

**Goal:** the card remains useful at the counter with no signal, and nothing pretends to work when it cannot.

- **First load of the card** is cached by the service worker (shell, card, QR, font, styles). Re-opening offline shows the last known card, a banner "بلا شبكة · آخر تحديث {وقت}", and a locally computed countdown from the stored expiry. A stale gift state is possible (e.g., marked used while the phone was offline); the card says "آخر تحديث" so the state is not presented as live.
- **Claim, recovery, outcomes, login, Today refresh, settings saves** require the network. Offline they show a banner and disabled actions; nothing is queued silently. The owner is never told an outcome was saved when it was not.
- **Offline first visit** (no cache, from a poster): the offline shell explains that the claim needs a connection and offers retry. No half-created card.
- **No pull-to-refresh anywhere.** `overscroll-behavior` containment prevents the browser gesture in the installed app. Data refreshes on focus/visibility, on network regain, and from explicit retry buttons on errors. The Today list has no pull gesture and no bounce-to-refresh.
- **No website chrome in the app UI:** no site header/nav, no footer with shop links, no cookie banner, no "powered by" on the customer surface, no language footer. Language sits in the app bar; privacy sits behind the claim/gift terms. In the first browser visit the browser's own chrome is unavoidable; after installation the app runs standalone.
- **Install and standalone:** manifest `display: standalone`, stable start URL, maskable icons, theme color, safe-area insets. The app icon opens the root; the server routes by session (owner → Today, customer → card, visitor → claim).
- **Updates:** a new service-worker version activates silently on the next cold start. No blocking "update now" modal, no stale-forever session.
- **iOS caveats** are surfaced, not hidden: install is required for push; the share-sheet steps are shown visually; no "download the app" language anywhere.

### F6 — Returning customer and language

- Opening the icon or any `/ar` URL with a card cookie goes straight to C2. The claim page is never shown to a customer who already has a card.
- `/card/<token>` with a matching cookie goes to C2; with no cookie it is read-only + "install this card on this device" (F3b).
- **Language:** Arabic by default; a small `Français` toggle in the app bar switches to `/fr` and persists for one year on the device. The customer's choice is stored on the card; the prepared WhatsApp message and push text follow it. The owner's language is separate (owner cookie), so a shared phone does not flip the customer's card.
- **Gift text snapshot:** the gift title and description are copied onto the reservation at issue time; changing the offer in Settings later does not rewrite an existing customer's card. Only the shop identity (name, phone) is read live.
- **Typos:** no self-edit in v1. The owner can delete the record (Settings → Data) and the customer can claim again; copy for the counter explains this. (Known limitation, v2 candidate.)

## 6. Owner flows

### G1 — One-tap entry → login → lock

**Goal:** the owner is in Today in one tap on their own phone, and the phone is safe to hand over in one tap.

| Step | Screen | Actor does | System does |
| --- | --- | --- | --- |
| 1 | Home screen | Taps the installed icon | Root `/ar`; server checks the owner session first, then the customer cookie, then serves claim |
| 2a | O2 | — | Remembered, active, not locked → Today, **one tap, no PIN** |
| 2b | O1 | — | Locked / expired / no session → PIN screen with "تذكّر هذا الجهاز 30 يوم" (ON by default on the owner phone; the copy says to use it only on your own phone) |
| 3 | O1 | Enters PIN on a numeric keypad (4–6 digits), taps دخول | Attempt is rate-limited; success creates a signed session (30 days if remembered, otherwise the browser session) and goes to Today (or the originally requested screen) |
| 4 | Any owner screen | Taps قفل | Session ends immediately, back stack cleared, O1 shown; the device stays remembered for 30 days, so the next PIN unlock does not repeat the remember step |
| 5 | O1 | Enters PIN after lock | Back to Today; no data flash before unlock |
| 6 | — | 5 wrong PINs in 10 min | Ten-minute lockout, generic message, no hint about the correct PIN |
| 7 | Settings → Security | "Forget this device" / "Exit all devices" | Clears the remember record / all sessions; next open needs the PIN (and remember must be chosen again) |
| 8 | Settings → Security | Changes PIN | All sessions and remembered devices are invalidated; this device signs in again |

- There is **no PIN reset** in the app. Copy says to contact the platform operator; this is deliberate (ADR 0004).
- The old "7-day session" in the runbook is replaced by **30 days on remembered devices**; any written owner doc must change with the build.
- Owner language toggle lives in Settings → About, not on the login screen (fewer accidental switches on the counter phone).

### G2 — Today → WhatsApp / outcome

**Goal:** clear today's list in a few minutes without forms.

1. **Open Today.** Root routing sends the remembered owner straight here; the tab bar shows `اليوم / مسح / الإعدادات`. The server returns one snapshot: three counters, the list's first page, and the footer summary. Loading is a ledger skeleton (counter strip + three rows), not a full-page spinner.
2. **Header.** Title «اليوم» + the local date; trailing 44 px refresh control and a 56 px `+ زائر جديد` action → O2b. No notification bell, avatar, or menu.
3. **Read the six elements.** Section 4. If the list is empty, the empty state offers the poster and the scanner; no fake rows.
4. **Filter.** Tap `جدد`, `ينتهي قريباً`, or `بلا متابعة`; the active counter gets a 2 px rule and the list switches; «الكل» clears back to the default open list. Filters are views of the same snapshot; there is no separate toolbar and no second row of chips.
5. **Contact.** Tap **WhatsApp** on a row: opens `wa.me` with the prepared message in the customer's language; records `contacted` and shows «آخر تواصل الآن». The copy never claims the message was sent. Returning to the app keeps the filter and scroll position.
6. **Record an outcome.** Tap the row or its outcome control → O3. Four 56 px actions: `استعمل الهدية` (enabled only while the gift is reserved), `رجع للمحل`, `شرا`, `ما رجعش`. One tap; no amount, note, reason picker, or confirmation dialog.
7. **Confirm and undo.** The sheet closes and an **inline undo row** appears at the top of the list for 5 s: «تسجل: {name} — {outcome} · تراجع». Undo removes the last event; after 5 s the row disappears (no hidden edit screen). No toast, no modal.
8. **Refreshed state.** Counters, footer summary, return rate, and list update from the server response. A row that no longer matches the active filter leaves it; the counter total changes accordingly.
9. **Refresh.** On open, on focus/visibility, on network regain, and after every action. No pull-to-refresh, no infinite scroll (cap 100 rows, then `زيد شوف`).
10. **Staff-assisted capture.** `+ زائر جديد` opens O2b for a visitor who does not scan; it creates the same pass and returns to O5 so the staff can act immediately (F1b).

**States:** default, loading, empty (no open visitors / no captures today), offline (banner + read-only, actions disabled), fetch error (retry, cached rows if any), session expired (inline notice + O1), success (inline undo row).

### G3 — Scan → customer sheet → outcome

**Goal:** identify a customer in under two seconds and record what happened in under five.

1. **Open Scan tab.** Camera permission is requested in context with one line explaining it is only for QR cards and nothing is stored beyond the card lookup. Granted → full-bleed preview with a scan frame, torch toggle, and close. The scan screen hides the tab bar; the close control returns to Today, and phone search is one tap away.
2. **Scan the card QR.** The scanner extracts the card token; the server returns name, phone, gift state, last outcome, last contact.
   - Valid → O5 opens as a bottom sheet.
   - Random QR / another site → "هذا ماشي QR بطاقة" and keep scanning.
   - Card not found (deleted/typo) → "ما لقيناش هذي البطاقة" + the phone search.
   - Camera denied/unavailable → full error state with instructions, phone search still available. Not a dead end.
3. **Customer sheet (O5).** Name, full phone, gift state + remaining hours, last outcome and time, last contact time, and the same four 56 px actions as O3. `استعمل الهدية` is visually primary when the gift is reserved; when the gift is used/expired it is disabled with the reason ("الهدية منتهية" / "فاتت 48 ساعة") and the owner records `returned` / `bought` instead.
4. **Record the outcome.** One tap → server → the sheet closes, an inline 5 s undo row appears on Today next time it is opened, and the camera resumes for the next customer. No confirmation dialog, no toast.
5. **Phone lookup.** Expandable panel/overlay: numeric input accepts the full 10-digit local number or the last 4 digits; submit → found opens O5; not found → "ما لقيناش بطاقة. خلي الزبون يمسح QR البوستر." No owner-created cards in v1.
6. **Offline/error.** If the lookup fails, the sheet shows an error and retry; no outcome can be recorded offline. The camera may still decode; the app says the network is needed.

### G4 — Settings

A list of seven rows, each pushing one short subpage. Bottom tabs stay visible on the Settings index; subpages get a 56 px back bar (tabs hidden) and one sticky 56 px save button. Every save is explicit per section; no autosave on this screen.

1. **Shop** — Arabic and French shop name, WhatsApp number, address (ar/fr), map link. Affects the customer card and poster text immediately.
2. **Gift** — gift name (ar/fr) and one-line description (ar/fr). **The 48-hour validity is fixed and not editable** (copy says why: the promise is real). No gift value, no stock counter in v1.
3. **Messages** — two WhatsApp templates (gift reminder, post-48h check-in) with placeholder chips for name, shop, gift, hours; "restore default" per template. Preview uses the current shop name and a sample customer.
4. **Poster** — preview of the one A4 poster and a print button; hint about printing from the browser and using the exact production URL. No A5, no product tags, no design editor.
5. **Security** — change PIN (current + new + confirm); "remember this device for 30 days" state for the current device; list of remembered devices (date, last use) with revoke; "lock now"; "forget this device".
6. **Data** — export customers CSV (with the phone-number warning); delete a customer (search phone → confirm with name and phone); one line on what deletion removes.
7. **About** — app version, platform credit ("مدعوم من فكرني"), privacy link. No support chat, no changelog.

Saving: inline confirmation line «تحفظ.» under the save button; failure keeps the values, inline error, retry. Server-side validation returns field errors in Arabic/French. No settings change can rewrite an issued gift snapshot.

### G5 — Two-step setup

**Trigger:** the platform operator opens the one-time keyed URL. No other route can configure the shop.
**Precondition:** `SETUP_KEY` is valid, the shop is not configured yet. Otherwise the page is a 404-equivalent and no data is exposed.

- **Step 1 of 2 — Shop and PIN.** Prefilled shop identity (name ar/fr, address, WhatsApp, map link), all editable; PIN (4–6 digits) + confirmation, with the honest warning "no in-app reset — keep it safe"; progress "1 من 2"; CTA "التالي".
- **Step 2 of 2 — Gift.** Gift name and one-line description prefilled from the approved offer; fixed "48 ساعة" note. CTA "ابدأ". Finishing is one transaction: create settings, create the owner credential, lock setup, auto-login, land on Today (empty state) with a one-time inline hint to print the poster. The poster itself is O9, opened from Today or Settings — setup does not embed a print preview.
- Nothing is persisted between steps; abandoning and reopening the keyed URL starts at step 1. A refresh during step 2 is safe.
- **After finish:** `/setup` 404s, the key is useless, and there is no route to reconfigure the shop or reset the PIN. Settings handles later edits. The setup URL is the handover artifact; the operator never commits the key.
- Time budget: ≤3 minutes with prefilled values. No catalog import, no ratings confirmation, no catalog step (the catalog is cut; there is no data to import).

### G6 — One poster

- One A4 portrait poster, one QR, one URL, Arabic headline + French line, three steps ("امسح / اكتب اسمك ورقمك / ورّي البطاقة"), the gift line with conditions, and the shop identity.
- Reachable from Settings → Poster, Today's empty state, and the finish hint on Today. Setup itself does not embed the poster preview.
- Print from the browser (the browser's print dialog is the print UI; no separate PDF service, no download of a poster asset). Hint: use the exact production URL; printed QR codes cannot be changed.
- Two physical placements: entrance and counter. No A5, no table tents, no product tags, no editable design.

## 7. State inventory and transitions

| State | Trigger | Required behaviour | Never |
| --- | --- | --- | --- |
| Loading | First fetch without cache | Skeleton layout matching the final layout; no full-page spinner except the first app shell; timeout at ~10 s → error with retry | Spinner over the whole screen for list fetches |
| Empty | No rows / no customers | Short explanation + the one useful action (poster, scan, back) | Blank white screen, fake rows |
| Error | Fetch/action failure | Inline message near the failure, retry, existing data preserved if any | Silent failure, "success" toast, clearing the form |
| Offline | `navigator.onLine === false` or fetch fails | Persistent banner with last-update time; read-only where possible; writes disabled with the reason | Queuing writes silently, showing stale data as live |
| Success | Claim, save, outcome | Inline confirmation; outcome adds an inline undo row for 5 s; no confetti, no sound | Blocking modal, fake progress |
| Session expired | Server says unauthorized | Inline notice «انتهت الجلسة» + O1; no data leak before login | Staying on a stale screen that looks editable |
| Locked | Owner taps lock | Immediate O1, back stack cleared | Any customer data visible behind the login |
| Rate limited | Too many attempts | Generic wait copy, timer not a countdown pressure device | Telling the attacker whether the phone exists |

## 8. Native PWA requirements (flow-level)

These are not visual suggestions; every flow above assumes them.

1. **Bottom tabs, both surfaces.** Customer (after the card exists): `بطاقتي / هداياك / المحل`. Owner: `اليوم / مسح / الإعدادات`, with `مسح` as a 56 px scan key that pushes a full-screen camera (tab bar hidden there). Fixed, 64 px + bottom safe inset, icon + label, active state, always present on the top-level screens. No hamburger, no top nav. The claim ticket and every pushed screen have no tab bar.
2. **Sheets for actions.** Outcome (O3), customer (O5), install (S1), push (S2), confirmations. Bottom sheet, drag handle, max 90 dvh, safe bottom padding, focus trap, backdrop dismiss, browser back closes the sheet before leaving the page.
3. **56 px controls and 8 pt spacing.** Primary buttons and list-row actions are 56 px high; secondary ≥48 px; icon-only ≥44 px. Gutters 16 px. No dense desktop widgets on the phone.
4. **Safe areas.** Top/bottom/left/right insets respected; landscape notch handled; the tab bar never overlaps content; sticky CTAs sit above the home indicator.
5. **No website chrome.** No site header, no footer, no breadcrumbs, no cookie banner, no "download our app" banner, no language footer links. The only chrome is the app's own top bar/tabs and the browser's chrome when not installed.
6. **No pull-to-refresh.** Overscroll containment; refresh on focus/reconnect and explicit retry buttons only. The Today list must never reorder under the owner's finger.
7. **Standalone install.** Manifest, maskable icons, theme color, stable start URL, `display: standalone`, splash background. iPhone: share-sheet instructions. The install prompt is a sheet, never a blocking interstitial; it disappears when installed.
8. **No input zoom.** 16 px minimum form text, numeric input modes for phone/PIN, keyboard-aware layout so the claim CTA stays reachable.
9. **Touch feel.** No tap highlight, no sticky hover states, `touch-action: manipulation`, no long-press text selection on buttons, no 300 ms delay. Sheets and tabs respond on the first frame.
10. **Viewport.** `100dvh` not `100vh`; no horizontal scroll from 320 px to 430 px; content scrolls independently of the tab bar.
11. **RTL-first.** Arabic is the default and the reference layout; logical properties everywhere; phone/price/time values isolated LTR; icons mirrored except the QR code, logos, and the mattress illustration.
12. **Offline identity.** Service worker caches the shell and the card, never the owner's customer list for writes; the owner list may be read from cache but is clearly stale.
13. **No third-party UI.** No Toaster library styling, no chart/motion libraries; system font fallback is not allowed — one self-hosted family per `DESIGN.md`.
14. **System bars.** Theme color matches the screen ground in both light surfaces and the bottom tab bar; no white flash on launch; no purple/blue "web app" status bar.

## 9. Edge cases and failure matrix

| # | Case | Expected behaviour |
| --- | --- | --- |
| 1 | Double-tap the claim CTA / repeated submit | One card; CTA disabled while pending; server idempotent by normalized phone |
| 2 | Claim with an existing phone | Existing card returned, no duplicate, no new gift, "لقينا بطاقتك" |
| 3 | Phone with spaces, `+213`, `06`, `07`, short/long | Normalized to one format; invalid formats get one clear error; never a second error field |
| 4 | Someone claims/recoveries a phone that isn't theirs | Accepted risk (ADR 0002); card shows masked phone; gift is redeemed in person; owner verifies name + phone |
| 5 | Rate limits on claim, recovery, PIN | Generic copy with wait; no account-existence hint on recovery errors |
| 6 | Gift expires while C2 is open | Countdown flips to "فاتت الهدية" on the next minute tick/refresh; no redirect, no modal |
| 7 | Gift marked used while the customer is offline | Card shows the cached reserved state with "آخر تحديث"; corrects on next online load |
| 8 | Owner tries "gift used" on an expired/used gift | Button disabled with the reason; owner records returned/bought instead |
| 9 | Lost customer returns later | `returned`/`bought` recorded; latest status wins; excluded from future "not returned" |
| 10 | Undo after the 5 s window or after a network failure | No undo; outcome stays; no hidden edit screen |
| 11 | Session expires during an outcome | Inline «انتهت الجلسة» notice + O1; no outcome is recorded client-side as if saved |
| 12 | Scan a deleted/invalid/foreign QR | Specific message, no crash, stay in camera; phone search offered |
| 13 | Camera permission permanently denied | Full error state with browser-settings guidance; phone search works |
| 14 | Setup abandoned or refreshed | Nothing persisted; reopening the keyed URL restarts step 1; valid key still required |
| 15 | Setup key lost after setup | Nothing to do: setup is locked; the owner uses the PIN. Lost PIN → operator recovery only (runbook), never an app backdoor |
| 16 | Offline first visit from the poster | Offline shell explains the connection requirement; no half-card |
| 17 | Slow 4G / 2G | Skeleton, disabled pending CTAs, retry; no optimistic success |
| 18 | Midnight while Today is open | Counters and rate recompute on next focus/refresh; no fake "new day" animation |
| 19 | Long name, emoji, mixed Arabic/Latin, bidi | Truncate in rows, wrap in the sheet; phone always bidi-isolated; no layout break at 320 px |
| 20 | iPhone older than iOS 16.4 / no push | Reminder row is hidden or explains the limitation; WhatsApp is the fallback |
| 21 | Two staff phones, same PIN | Independent sessions; "exit all devices" revokes both; remember choices are per device |
| 22 | Owner opens the customer claim link on their own phone | Root routes to Today (owner session) — to test the customer flow, use another phone or a private window; the owner app is not the customer app |
| 23 | Customer clears the card, then opens a token link | Read-only card + explicit "install this card on this device" (does not auto-take the token) |
| 24 | Shop changes gift text after cards exist | Issued cards keep their snapshot; only new cards use the new text |
| 25 | Print QR with a stale URL | URL is stable; if the domain ever changes, all posters must be reprinted — documented, not automated |

## 10. Timing budgets

| Path | Budget | Measured where |
| --- | --- | --- |
| Poster QR → claim screen visible | ≤2.5 s on Slow 4G, mid-range Android | First contentful paint, public surface |
| Claim form → card | ≤30 s including typing | Stopwatch, real customer |
| Today open → WhatsApp tapped on the top row | ≤5 s | Owner phone |
| Card QR scanned → customer sheet visible | ≤2 s including network lookup | Counter phone |
| Customer sheet → outcome recorded | ≤5 s | Counter phone |
| Setup with prefilled fields | ≤3 minutes | Operator |
| Install sheet → installed icon | ≤30 s | Owner/customer phone |

## 11. Acceptance checklist

The design is complete when every item below is specified and reviewable against the blueprints and copy deck.

**Customer**

- [ ] Three customer tabs after the claim (`بطاقتي / هداياك / المحل`); the claim ticket and pushed screens have no tab bar.
- [ ] QR → claim → card with name + phone only, ≤30 s, no external page.
- [ ] Invalid phone, rate limit, network error, existing phone — all with adjacent copy and no lost input.
- [ ] Card shows the QR, the reserved countdown, and the used/expired states; no points/referral/catalog.
- [ ] WhatsApp opens with the prepared message; install and push are optional, honest, and dismissible.
- [ ] Recovery by phone and by token link, with the accepted-risk wording.
- [ ] Privacy: what is stored, clear on device, request deletion via WhatsApp.
- [ ] Offline card after first load; offline claim explains itself; no silent queues.
- [ ] 320–430 px, RTL, no horizontal scroll, safe areas, no pull-to-refresh, standalone install.

**Owner**

- [ ] Icon → Today in one tap within 30 days; PIN lock, 30-day remember, 5-wrong-attempt lockout, no reset backdoor.
- [ ] Today shows exactly three counters, the two daily outcome counts, one return rate, and the list; no dashboard or chart anywhere.
- [ ] The rate is the last-30-completed-cards rule and shows the collecting line under 10 completed cards.
- [ ] The three counters filter; «الكل» clears; no other filter row or toolbar exists.
- [ ] `+ زائر جديد` creates the same pass for a visitor who does not scan, without a duplicate and with the visitor's consent.
- [ ] Scan by QR and phone; sheet shows full context; four outcomes; disabled states; camera/denied/not-found paths.
- [ ] Settings: shop, gift (48 h fixed), two templates, poster, security/devices, data export/delete, about.
- [ ] Two-step keyed setup, auto-login, one poster, permanent setup lock.
- [ ] Offline: read-only list with stale banner; writes disabled with reason; no false success.
- [ ] Native feel: bottom tabs, sheets, 56 px, safe areas, no website chrome, no pull-to-refresh.

# Product intent — the VIP loop, nothing else

- Status: design baseline for the focused build
- Date: 2026-12-11 (Africa/Algiers)
- Scope: MyLifeMattress, Chéraga (Alger). Single shop. Arabic-first, French second.
- Related: `docs/design/FLOWS.md`, `docs/design/BLUEPRINTS.md`, `docs/design/COPY.md`, `DESIGN.md`, `GLOSSARY.md`, `docs/COPY.md`, `docs/adr/`.

## One sentence

A walk-in visitor scans one QR at the counter, gets a real 48-hour gift reserved on a digital VIP card with just a name and phone, and the owner works a short daily list to bring that visitor back and record what happened.

The customer surface is **MyLife VIP**. **Fakarni** is the platform name the owner sees at setup and in the footer of the owner area only.

## The loop

```
QR at counter  →  claim (name + phone)  →  card + 48 h gift
      ↑                                           │
      │                                           ▼
   next visitor  ←  outcome recorded  ←  owner Today list + WhatsApp
```

1. **Capture.** The visitor scans the poster QR at the entrance or counter. No app store, no account, no password.
2. **Reserve.** The gift is reserved for 48 real hours on a card that lives in the customer's browser. The QR is the customer's identity in the shop.
3. **Follow up.** The owner opens **Today**, sees visitors who have not returned (expiring first), and taps WhatsApp with a prepared message.
4. **Close the loop.** When the customer comes back, the owner scans the card (or searches the phone) and records one of four one-tap outcomes: gift used, returned, bought, lost.
5. **Measure one thing.** One number on Today: the 48-hour return rate. If it works, repeat. If it does not, change the gift, the message, or the follow-up — not the feature list.

## Who it serves

- **Visitor / customer.** In the showroom on a phone, often on mobile data, sometimes on shared shop Wi-Fi. Speaks Algerian Arabic; reads French. Uses WhatsApp for everything. Does not want another app, another password, or a loyalty program with points.
- **Owner.** Runs the counter, often alone, phone in hand, customers waiting. Has no time for a dashboard, a CRM, or a training session. Needs one screen with names to call and two taps per customer.
- **Staff.** Shares the owner phone or uses the same PIN. Must be able to start, act, and lock in seconds.

## The two features

### Feature 1 — Walk-in VIP Pass (customer)

In scope:

- One QR at the counter/entrance (one A4 poster, one URL).
- Claim with **name + phone only** (plus an explicit consent line).
- Optional staff-assisted claim at the counter (same two fields, same 48-hour pass) for a visitor who will not or cannot scan the QR; the owner opens it from Today.
- A real 48-hour gift reservation: the approved bonus-led offer from `docs/COPY.md` (comfort pillow with the first mattress/bed purchase, subject to stock; care guide; showroom trial). **Not a discount.**
- A digital card page: the customer's QR, the gift state (reserved / used / expired), a live hour-level countdown. After the claim the customer shell has three bottom tabs: the pass, the gift detail, and the shop.
- One-tap WhatsApp to the shop.
- Optional install to the home screen and optional Web Push reminder before the gift expires.
- Recovery on a new device by phone (no OTP, accepted trade-off — ADR 0002).
- Privacy explanation and a way to clear the card from the device.
- Offline read-only card after first load.

Out of scope: shop catalog, product pages, prices, checkout, accounts, points, referrals, birthday, tiers, discounts, plastic cards, native apps, Apple/Google Wallet, location services.

### Feature 2 — Owner Today + Follow-Up / Redemption (owner)

In scope:

- One-tap entry from the home-screen icon (remembered device, 30 days) or a PIN screen.
- **Today**: three counters (captured, expiring, not returned), a two-line daily summary (returned today, gift used today), one return-rate number, and the working list of visitors who have not returned. No other numbers.
- One-tap WhatsApp per visitor, with a prepared message and an automatic "contacted" timestamp.
- One-tap outcomes per visitor: **gift used / returned / bought / lost**, with 5-second undo.
- **Scan**: camera QR scan or phone search, the customer sheet, the same four outcomes.
- A minimal **Settings**: shop identity, gift name/description, two WhatsApp message templates, poster print, PIN and remembered devices, data export/delete.
- **Two-step setup** and **one A4 poster**. Nothing else.

Out of scope: dashboard, charts, revenue, KPIs, push campaigns, catalog, product QR tags, poster studio, customer notes, roles, exports other than one customer CSV, any automation that contacts customers without the owner tapping.

## The single metric

**48-hour return rate.** One number, defined once, shown once. Nothing else is presented as a KPI.

- **Denominator:** the **last 30 customers captured at least 48 hours ago** ("completed cards"), most recent first. This keeps the number current and bounded without a date picker.
- **Numerator:** those among them with a `returned`, `bought`, or `gift used` event recorded **between 60 minutes and 48 hours after capture**. The 60-minute floor stops a same-visit purchase from counting as a return; the 48-hour ceiling is the promise itself.
- **Display:** integer percent plus `n` of `m` ("last 30 completed cards"). If fewer than 10 completed cards exist, show no percentage — "collecting — N more visitors" — rather than a noisy number.
- **Times:** `Africa/Algiers`; recalculated on Today open and on focus, never in the customer's browser zone.

Why this metric: the gift has a real 48-hour expiry; the only honest business question is whether the reservation brings people back and turns into a purchase. The gift redemption, the WhatsApp follow-up, and the owner's daily behaviour all show up in this one number. Revenue, points, followers, and push subscribers are not measured in v1 — they would invite a dashboard and distract from the loop.

Targets to decide continue/stop (assumptions to validate, not marketing claims): 30+ cards in the first four weeks, at least 10 completed cards so the rate unlocks, the owner opening Today on at least four days a week, and most expiring visitors contacted by WhatsApp. If, after eight weeks and 80+ cards, the return rate is under 10%, change the gift, the message, and the follow-up script before adding any feature.

## Video promises — what is true, what is not

The owner's video made eight promises. This is the honest mapping. Where the mechanism does not exist, the copy must say so; where it is weaker than the video, say so too.

| # | Promise in the video | What it literally implies | Honest v1 mechanism | Status | If the video is republished, the true sentence |
| --- | --- | --- | --- | --- | --- |
| 1 | **QR card** | The customer gets a card whose QR is their identity. | One QR per customer, generated on the card page, cached offline, scanned by the owner. No plastic card. | Supported | «بطاقتك VIP فيها QR، توريه للفريق في المحل.» |
| 2 | **No app** | Nothing to download; no App Store. | The card opens from the QR in the phone browser. Installation is optional ("Add to Home Screen"). No App Store/Play listing. On iPhone, Web Push works only after installation (iOS 16.4+). | Supported with caveat | «تفتح البطاقة من QR في المتصفح، بلا تحميل وبلا حساب. إذا حبيت، زيدها للشاشة الرئيسية.» |
| 3 | **Wallet** | The card lives in Apple Wallet / Google Wallet. | **Not possible under the $0 constraint.** Apple Wallet passes require a paid developer account and pass signing; Google Wallet requires issuer approval. The honest alternative is the installed PWA card with an offline QR. | Not possible | «البطاقة تقعد في متصفح هاتفك، وتقدر تزيدها للشاشة الرئيسية.» Do not say «Wallet» or show wallet badges. |
| 4 | **Location alert** | An automatic alert when the customer is near the shop. | **Not possible.** A PWA cannot run background geofences; there are no beacons, no native location permissions, and no ads. Alternatives: the QR at the entrance, and a WhatsApp/notification reminder before the 48 hours end. | Not possible | «التذكير يجيك قبل ما تنتهي الهدية، بلا ما نتبعو موقعك.» Never claim location awareness. |
| 5 | **At-home campaigns** | Marketing messages to customers at home. | Partial and manual. Web Push reaches only installed, opted-in devices; there is no WhatsApp/SMS API. v1 sends one gift-expiry reminder and the owner sends one-tap WhatsApp follow-ups from Today. Owner-composed mass campaigns are cut. | Not in v1 | «نتواصلو معاك على واتساب بخصوص هديتك، وإذا فعّلت الإشعارات نذكروك قبل الانتهاء.» |
| 6 | **Birthday** | An automatic birthday gift. | **Not in v1.** The focused claim has no birthday field and there is no annual job. The owner can still send a manual WhatsApp. Adding it later needs a birthday field, consent, and a scheduled job. | Not in v1 | Do not promise birthday gifts in the launch video. |
| 7 | **Win-back** | Lost customers are automatically brought back. | **Manual win-back.** Today lists visitors who have not returned; the owner taps WhatsApp and records the outcome. No segmentation engine, no drip sequence. | Partial — manual only | «الفريق يعاود يتواصل معاك على واتساب إذا ما رجعتش.» |
| 8 | **Competitor interception** | The app intercepts customers before a competitor does. | **Not possible.** The app cannot know where a customer went or what they compared. The honest interception is physical: a poster at the entrance, a staffer who asks, and a 48-hour reservation with a follow-up message. | Not possible | «جرّب في المعرض، وخلّي هديتك محجوزة 48 ساعة.» No competitor tracking claims. |

Also true, and worth saying plainly:

- The 48 hours are real: one issuance, one expiry, no reset, no fake countdown.
- The gift is a bonus, not a discount; the conditions (first mattress/bed purchase, one per visitor, subject to stock, no cash exchange) are shown with the offer.
- No medical, warranty, review, or stock claims are made by the app.

## What we deliberately cut (and why)

| Cut | Why | What the owner gets instead |
| --- | --- | --- |
| Storefront, catalog, product pages, product QR tags | The showroom sells the product; the app's job is the loop. Catalog upkeep is the biggest hidden cost for a one-person shop. | The physical showroom and one counter poster. |
| Points, referrals, loyalty tiers | They add value only after the loop works, and they make the card feel like a program customers must learn. | One real gift, 48 hours, no points. |
| Birthday and 6-month care automation | Requires extra fields and a scheduled sender; no evidence yet that the loop keeps customers. | Manual WhatsApp when the owner wants to. |
| Automated nudges, expiry reminders, push broadcasts | Every automated send is a claim on the customer's attention and a support burden. v1 keeps one optional expiry push and owner-tapped WhatsApp. | Today list + one-tap WhatsApp. |
| Dashboard, charts, revenue, funnel, cron status | The owner does not need analytics; analytics need maintenance and invite false precision. | Three counters, a two-line daily summary, one return-rate number. |
| Poster studio, A5/product tags, catalog images | One poster is enough to start; every extra print asset must be proofed and reprinted. | One A4 poster, printable from Settings. |
| `.vcf`, JSON backup, WhatsApp Broadcast Lists | Manual contact imports create data-handling obligations and duplicate the phone's contact book. | One CSV export and per-customer delete in Settings. |
| Multi-user roles, audit log UI, PIN recovery backdoor | One shop, one PIN, one trusted phone. A reset backdoor is worse than a lost PIN (ADR 0004). | Change PIN in Settings; operator-level recovery only. |
| Purchase amounts and revenue logging | The outcome "bought" answers the loop question; amounts add a form, a money model, and a report. | One tap `bought`; no amounts in v1. |
| Native apps, Wallet, geofencing, competitor detection | Cost and platform limits; would break the $0 constraint and the honesty rule. | Installed PWA, offline QR, WhatsApp. |
| Discounts, countdown resets, fake scarcity | Discounts train negotiation and make the offer comparable on price; fake urgency breaks trust (ADR 0005). | Bonus-led reservation, real expiry. |

## Constraints that shape the design

1. **$0 stack.** Vercel Hobby, Neon Free, GitHub Actions, Web Push. No paid APIs, no SMS/OTP, no WhatsApp Cloud API, no native builds, no third-party scripts, no external fonts.
2. **PWA, not native.** Installed mode is "standalone"; the UI must feel like an app even when the first open is inside a browser tab.
3. **Phone-only recovery** (ADR 0002). Anyone who knows the phone can open the card; exposure is name, phone, gift state. Gifts are redeemed in person. This is accepted, not hidden.
4. **One owner PIN, no roles** (ADR 0004). PIN 4–6 digits, scrypt-hashed; setup is keyed and locked forever; no reset backdoor. Remembered device for 30 days; Lock requires the PIN again.
5. **One QR, one poster.** Printed codes cannot be changed. The URL is stable and Arabic is the default; French is a toggle.
6. **One staff phone at the counter.** Bottom tabs, 56px controls, safe areas, no pull-to-refresh, no website chrome.
7. **Arabic Darja first, French second.** Both locales must carry the same information; Arabic is the default and the RTL layout is the design target (390px reference, 320px minimum).
8. **No automation without the owner.** Nothing is sent to a customer behind the owner's back except the optional expiry reminder after explicit opt-in.

## Data we store — and do not

Store:

- Customer: name, phone, preferred locale, consent timestamp, card token, creation time.
- Gift: issued/expiry/used timestamps, title snapshot.
- Outcomes: `contacted` (WhatsApp opened), `returned`, `bought`, `gift used`, `lost`, each with a timestamp.
- Optional push subscription endpoint (only if the customer opts in).
- Owner: shop identity, gift text, two message templates, PIN hash, remembered-session records.

Do not store: birthday, address, email, IDs, payment data, location, contacts, photos, purchase amounts, marketing segments, third-party analytics.

The owner can export the customer list as CSV and delete any customer (with confirmation). The customer can clear the card from the device and request deletion through the shop's WhatsApp. Customer pages are `noindex`, and no page shows more than the customer's own card.

## Claims we never make

- No Apple/Google Wallet, no "add to wallet" badge.
- No location awareness, geofence, beacon, "comes to you when you are nearby", or automatic check-in.
- No automatic birthday gift, no automatic win-back, no mass campaign promise.
- No discount, promo, price cut, or "free" with hidden conditions.
- No warranty, money-back guarantee, sleep trial, or delivery SLA invented by the app.
- No medical cure, pain relief, or health claim.
- No fake reviews, ratings, customer counts, stock counts, deadlines, or resetting countdowns.
- No "AI", "smart", "intelligent", "personalized algorithm", "exclusive", "premium" language. The app is a card, a countdown, and a list.

## Assumptions to verify before launch

- The pillow gift is in stock and the owner can honour "one per visitor, with the first mattress/bed purchase, no cash exchange".
- The shop's WhatsApp number is the one customers already use.
- The counter has a phone with a camera and mobile data; staff can install the PWA.
- Customers have smartphones with WhatsApp; a meaningful share will not install anything.
- The owner will use Today daily; the follow-up script is short enough for a real counter.
- One A4 poster at the entrance and one at the counter is enough physical presence.
- The 48-hour window is enforced by the owner, not just the app.

## Explicit non-goals for this design

- Not a CRM, not a marketing platform, not a store, not a POS, not a loyalty program with points.
- Not a replacement for WhatsApp; the app prepares the message and records that the owner opened it.
- Not a dashboard for investors; one number is the whole report.
- Not a native app and not a wallet pass.
- Not a system that contacts customers without the owner's hand on the phone.

# CORE — the one loop MyLifeMattress will actually run

- **Status:** business decision doc · 2026-12-11 · branch `focus/vip-loop`
- **Shop:** MyLifeMattress, Chéraga, Alger · live app https://fakarni-gray.vercel.app/ar
- **Companion docs:** [METRIC.md](METRIC.md) — the single number · [OFFER.md](OFFER.md) — gift economics, terms, scripts
- **Scope:** the real problem, the only loop worth building, the kill list, abandonment triggers, unverified assumptions, and the first five questions for the owner. No app code was changed.

---

## 0. Verdict (read this before anything else)

**Yes — build only these two features. No — they are not sufficient by themselves, and they are not the product.**

- The **walk-in VIP Pass** (QR + name + phone + real 48-hour gift + card) and **Owner Today** (not-returned list, one-tap WhatsApp, scanner/phone lookup, one-tap outcomes) are the only software this shop will use daily. Everything else in the current app is a reason to stop opening it.
- The thing that produces the result is **the counter ritual + the physical gift + the owner's 20 minutes every morning**. The software's only three jobs are: keep the list, show one honest number, and make WhatsApp one tap. If the app is sold to the owner as "loyalty technology", it will be abandoned in week two.
- What we must say out loud on day one: **no native Apple/Google Wallet, no background geofencing, no automated campaigns, no birthday/win-back** — these are the video's promises, and they are not possible at $0 with a PWA. **Competitor interception** is not possible or attempted at any budget; it is not a feature and must never be mentioned to the owner. The honest substitutes are in §6.
- Expected result **if the loop is actually run**: 3–18 gift-attached sales per month at ~150 claims/month (10–30% return, 20–40% close), i.e. roughly **+2 to +11 incremental sales** after cannibalisation. Wide error bars, model not forecast — see [METRIC.md](METRIC.md) §7.
- **Stop condition:** if the shop has fewer than ~5 visitor conversations per day, no app can rescue the volume. Fix traffic and Google reviews first; the loop is a multiplier, not a source of demand.

My judgment, not data: the chance the owner still uses the loop after 30 days is ~40–50% with software alone, ~65–75% only if the operating agreement in [OFFER.md](OFFER.md) §9 is signed and a named counter person is trained.

---

## 1. Shop facts and terms

Facts below come from the repo (`README.md`, `docs/COPY.md`, `docs/runbook.md`, `config/`, live site). Everything about numbers is an assumption — see §9.

| Fact | Value |
| --- | --- |
| Format | Single showroom, Chéraga, Alger; family-run, cash retail |
| Offer | Made-to-order mattresses and beds, 30–50% deposit in store, balance on delivery, free delivery for some wilayas |
| Phone / WhatsApp | +213 550 668 793 (one number, used for both) |
| Public catalog | 12 mattresses 14,800–158,000 DA · 18 beds 48,000–135,000 DA · 8 accessories (no prices) |
| Typical deal | 60,000–80,000 DA (planning number: 65,000 DA) |
| Payment | Cash in store and on delivery. The app must never take payment; it is a notebook, not a cashier |
| Real CRM today | WhatsApp + the owner's memory + a paper notebook |
| Social proof claimed | 4.9 Google rating, +5,000 customers (unverified until the owner confirms in the app) |
| Purchase cycle | A mattress is replaced every ~7–10 years. **There is no repeat-purchase occasion to reward.** |

**Canonical words used in this folder** (keep them in design/code):

| Term | Meaning |
| --- | --- |
| **VIP Pass** | The walk-in card created at the counter: name, phone, card link, 48-hour gift reservation |
| **Claim** | The 15-second act of creating a Pass (staff-keyed or customer-scanned) |
| **Visit gift** | The real, physical gift reserved for 48 hours, handed over with the first mattress/bed purchase |
| **Return** | The visitor physically comes back to the shop within 48 hours and staff records it |
| **Today** | The one admin screen: visitors not returned, due today, one tap to WhatsApp, one tap to an outcome |
| **Outcome** | `returned` / `bought` / `gift used` / `lost` — mutually exclusive, tapped by staff |
| **Lost** | Did not return, gave up, wrong number, unreachable — the honest non-return |
| **One QR** | A single QR at the counter/entrance that opens the claim page. Not one QR per product |

---

## 2. The real problem

Not loyalty. **The shop does not capture the visitor, and does not follow up.** Three leaks, in order of cost:

1. **No capture.** The showroom talks to 10–20 people a day and keeps almost none of their names and numbers. The ones who leave without buying disappear. The shop cannot re-contact a person it never recorded. This is the leak the video's "QR at the counter" is actually about — but the QR is not the fix, the *ask* is.
2. **No follow-up.** Even when a number exists (delivery order, a friend, a WhatsApp message), nobody systematically messages the undecided visitor the next day. The owner is selling, not administering; the staff member does not own the follow-up; the moment passes within 48 hours.
3. **No visible number.** The owner has no idea how many visitors returned, so he cannot tell whether the offer, the gift, or the staff script works. He falls back on gut feel, discounts to close, and concludes "loyalty doesn't work in Algeria".

**Why the "loyalty" framing fails here.** A mattress shop cannot run points, tiers, referrals or birthdays because there is no second purchase to attach them to. Points on a 65,000 DA sale are invisible next to the price; referrals ask a customer to recommend a 65,000 DA cash purchase to a friend; birthday has no occasion; "win-back after 6 months" is an accessory upsell with no urgency. The video the owner watched is a high-frequency, low-ticket, card-linked retail model. Chéraga is a considered, cash, once-every-seven-years purchase. Copying the mechanics without the frequency is how loyalty projects die in Algerian retail.

**The real job: engineer the second visit while the conversation is still fresh.** In this market the first visit is often incomplete — the wife is not there, the room is not measured, the cash is not ready, the delivery date is unknown, the price has not settled. The sale usually closes on visit 2 or 3. The 48 hours are not a customer-urgency trick; they are **the shelf life of a fresh conversation** and the shop's legitimate reason to send exactly one message.

So the loop is: **Capture → reserve the gift 48h → owner messages once → visitor returns → outcome recorded → number read.** Everything in this repo either serves that sentence or is in §7.

---

## 3. Why only these two features (and what the app is)

| What the shop actually needs | The two features | What is a distraction |
| --- | --- | --- |
| A name + phone for every serious visitor, in 15 seconds, on the shared counter phone | VIP Pass claim (staff-keyed primary, QR fallback) | Customer accounts, birthdays, referral codes |
| A reason for the visitor to come back within 48h that costs the shop less than a discount | Real physical visit gift, reserved and handed with purchase | Points, tiers, coupons, "cashback" |
| A list that survives staff turnover and the owner's memory | Today (not-returned, due, expiring) | A 14-day chart, a 5-KPI dashboard, a customers CRM |
| One-tap contact with a prefilled Darja/French message | WhatsApp deep link, no API, no automation | Broadcasts, push campaigns, segments |
| Proof the loop is working, in five seconds | One rolling number (`last 30 completed claims → returns`) | Funnels, cohort tables, exports |
| A card the customer can show in the shop | Card page + QR + offline cache + WhatsApp-pinned link | Native Wallet pass, installable loyalty app |
| The truth about who came back | Four one-tap outcomes on the person | Purchase history, points ledger, notes |

**The app is a notebook that does not get lost and tells the truth — not a loyalty platform.** It is allowed to exist only because the owner will not maintain a paper notebook and the staff will not remember 12 names. The current build has the hard parts already (claim, card, scan, QR, PIN, offline card, phone normalization); the focused build is mostly **deletion plus two screens**: `Today` and the `Person` outcome tap. Roughly:

**The one scope addition this review insists on:** the in-progress build is **QR-first** — the visitor scans the poster and fills their own name and phone. That captures only the customers willing to scan, type and consent in the showroom, which I expect to be **10–15% of conversations**, not the 40–60% the loop needs. Add a **staff-keyed capture** entry on Today (`+ زائر`: two fields, 15 seconds, send the card on WhatsApp). Keep the QR for the entrance and for when the staff is busy, but the ask is the capture. If the build ships QR-only, expect the loop to starve, and do not blame the offer.

| Surface | Today (repo) | Focused app |
| --- | --- | --- |
| Admin sections | 8 (overview, scan, customers, follow-ups, catalog, broadcast, posters, settings) | 2 (Today, Scan) + minimal Settings |
| Public routes | storefront, catalog, product pages, claim, card, privacy | claim, card, privacy (one static shop page if a web presence is required) |
| Lifecycle automations | 6 (nudge, expiry, care, birthday, referral, campaign) | 0 |
| Customer data points | name, phone, birthday, referral, points, purchases, notes | name, phone, consent, gift, returns/outcomes |
| Metric on screen | 5 KPIs + 14-day chart | 5 operational counts + 1 return rate |

---

## 4. The loop, step by step

| # | Moment | Who | Device | Max time | App action | Failure mode |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | Entrance/counter poster | Shop | Printed A4 | — | One QR → claim page (`?src=poster`) | Printed URL breaks / no data → staff-keyed capture |
| 1 | End of the showroom conversation (not at hello) | Staff | Counter phone | 15 s | Ask name + phone + WhatsApp consent; open `+ زائر` on Today | Staff skips on busy days; customer refuses number |
| 2 | Capture | Staff or customer | Counter phone or customer phone | ≤20 s | Create Pass, 48h gift reservation, card token, card link | Duplicate phone → recover existing card, do not create a second |
| 3 | Handoff | Staff | Counter phone | 10 s | Tap "send card on WhatsApp" → `wa.me` prefilled → press send | WhatsApp open on the wrong phone; message not sent; customer's number has no WhatsApp |
| 4 | Card | Customer | Their phone | — | Opened link shows name, gift, real countdown, QR; works offline; "pin the chat" hint | Customer never opens it; phone dies; no data |
| 5 | First follow-up | Owner (the one holding the shop WhatsApp) | Shop phone | 30 s | Today shows who is due; prefilled message (one only) | Owner doesn't open the app; business owner sends from personal number |
| 6 | Return | Staff | Counter phone | 10 s | Scan QR or look up phone → person screen | Customer returns without mentioning the card → undercount |
| 7 | Outcome | Staff | Counter phone | 5 s | One tap: `رجع` / `شرا` / `استعمل الهدية` / `ما رجعش` (+ optional ticket) | Staff taps "returned" without the person present (gaming) |
| 8 | Read | Owner | Any phone | 60 s | Today shows the rolling last-30 number | Owner looks daily at a noisy number and gives up |

Two rules make the loop real:

- **A gift is real only if it is physically in stock and actually handed over.** If the shop reserves a gift it does not have, the app has lied on the owner's behalf and the customer will not come back a second time.
- **The gift is never cash-equivalent, never a discount, and never given for a visit without purchase.** That is the only thing protecting mattress margin (see [OFFER.md](OFFER.md)).

---

## 5. The owner's and staff's actual day

Algeria: shops are busiest Thursday–Saturday; Friday is short. The loop is designed around that, not around a dashboard.

| When | Owner | Counter staff | Time |
| --- | --- | --- | --- |
| Before opening (or 09:30, 6 days/week) | Open **Today**: send the one message to people whose 24h passed, tap yesterday's outcomes, read the rolling number. If he is not in the shop, he does this from the phone that holds the shop WhatsApp. | — | 15–20 min |
| All day | Selling. The app is not used for selling. | Ask every serious visitor: name + phone + consent. Capture. Send the card link. | 20 s per visitor |
| Start of every customer interaction | — | Ask "عندك البطاقة؟" (do you have the card?) before starting; scan if yes. Never start a known customer's visit without a lookup on busy days. | 5 s |
| On a return | — | Scan/phone lookup → record outcome in the same visit, not at night from memory. | 5–10 s |
| Monday morning | 10-minute weekly review: number, gift stock (stop pitching below 10 units), staff script. No meeting, no chart. | 5 min | 15 min |
| Never | Evening messages after 21:00; broadcasts; discount on top of the gift; promising a gift he does not have in stock. | — | — |

**Who owns what:** one person is the **counter owner** by name (staff or owner). The owner owns the morning messages. If the owner sends messages from his personal WhatsApp while the counter phone holds the shop number, the customer sees two different numbers and the thread splits — **one shop WhatsApp device only**. This is a named decision in the operating agreement, not a technical detail.

### 5.1 Devices, shared phone, WhatsApp, language

- **One shop WhatsApp number** (+213 550 668 793), one or two devices with the same session: the counter phone (staff capture + card handoff) and the owner's phone (morning messages). Only **one person sends customer messages per day**, from the phone that holds the shop number. The app cannot tell which WhatsApp account opened — it only builds the `wa.me` link, so the physical decision is the product.
- **The counter phone is shared.** The PIN is shared between the owner and the named counter person; the session is remembered (7 days) so nobody types a PIN in front of a customer; **Lock** at close. There are no staff accounts, no roles, no per-user attribution — and no PIN reset backdoor ([ADR 0004](../adr/0004-setup-key-and-lock.md)). Staff turnover must be absorbable in two minutes with the laminated cheat-sheet; if it is not, the loop dies with the staff member.
- **WhatsApp is the CRM.** Customers reply with text, voice notes and photos; the shop replies with voice notes, photos and prices. The app never sends anything itself: it opens the chat with a prefilled message and logs "contacted" when the staff taps. There is no API, no delivery receipt, no read receipt; "sent" is a human statement. Voice notes are the owner's superpower — a 20-second voice note converts better than a template, and the app only has to get the owner into the right chat.
- **Language:** staff UI and messages default to **Darja in Arabic script**; French is the fallback for older/formal/French-speaking customers; the customer card is bilingual. **Latin digits** everywhere (`48 ساعة`, `48 h`, `65 000 DA`), one idea per message, no MSA-long sentences, no emoji decoration. Code-switching is normal and expected («الوسادة» / «l'oreiller», «السومة» / «le prix»); the templates are short enough that the staff can switch language without editing the meaning.
- **Data and trust:** name + phone + consent only. No birthday, no referral, no purchases history. The promise "we message you only about your gift, at most twice" is what makes a customer give the number at all; the moment the shop uses the list for a promotion, the list stops growing.
- **The free-tier reality:** the app is on $0 infrastructure without an SLA. On a day it is down, the shop captures on paper and enters within 24h; the metric marks that day partial rather than pretending nothing happened.

---

## 6. The video, the $0 reality, and the honest substitutes

The owner watched a video that promises: QR at the counter → a loyalty card in Apple/Google Wallet → location-based alerts → at-home campaigns → birthday → win-back. Here is what is true for this shop.

| Video promise | $0 / PWA reality | The honest substitute we build | Caveat we tell the owner |
| --- | --- | --- | --- |
| Native Wallet pass (Apple/Google) | Impossible: no Apple Developer account, no pass certificate, no Google Wallet issuer, no native app | **WhatsApp-pinned card link + card web page + optional "Add to Home Screen" PWA**. The customer's card lives in the pinned chat with the shop and on their home screen | No lock-screen pass, no automatic updates; the customer must open WhatsApp or the icon. Works offline once loaded |
| Location / "you are near the shop" alert | Impossible in a PWA (no background geolocation, iOS does not run web apps in background) — and wrong: customers do not pass by the shop daily | **The 24h WhatsApp message** from the owner, plus the real 48h expiry. The trigger is a human, not GPS | We will never claim location alerts. They are not built |
| At-home campaigns / broadcasts | Technically possible via push or WhatsApp, commercially harmful: no consent, spam, block/ban risk, no budget for compliance | **Maximum two one-to-one messages about the gift.** No ads, no segments, no broadcasts | The list is never used for promotions. That promise is what gets the number given |
| Birthday gift | Possible only if we store a birthday; there is no occasion and no repeat purchase; the automation would cost attention for zero revenue | Nothing. Delete the birthday field and automation | Not built, not promised |
| Win-back after months | Wrong for this category (mattress replaced in 7–10 years); the repeat occasion is a second **visit**, not a second purchase | Nothing. The second visit is the win; it is the metric | Win-back is not a goal in this shop |
| "No app download" | True and preserved | The card is a web link; PWA install is optional, never required | — |
| QR at the counter | True | Exactly **one** QR (counter + entrance copies of the same code) | The QR alone captures few people; the staff ask is the capture |
| Staff scanner + gift redemption | True | Camera scan + manual phone lookup + one-tap outcomes | — |
| "Competitor interception" | Never possible and never attempted: no location data, no third-party ad audience, no data shared with anyone | The system only holds the shop's own name and phone list | Not a feature. Do not mention it to the owner |

**What to tell the owner, in one minute (Darja):**
> «الفيديو اللي شفتو ماشي هو المشكل. حنا ما نقدروش نديرو Wallet ولا تنبيهات بالبلاصة — هذا ماشي متاح بالمجان. اللي نديرو هو: كل زائر يخلّي اسمو ورقمو، نعطيوه بطاقة على واتساب فيها هدية محجوزة 48 ساعة، ونتا كل صباح تعيّط لواحد ولا جوج. النتيجة نشوفوها في رقم واحد: شحال زائر رجع من 30.»

French, one paragraph: « La vidéo décrit un modèle de grande fréquence. Ici, pas de Wallet natif ni de géolocalisation : c'est impossible à coût zéro. On fait une carte web envoyée sur WhatsApp, un cadeau réel réservé 48 h, et un seul écran qui vous dit qui relancer. Le résultat se lit sur un chiffre : combien de visiteurs sont revenus sur les 30 derniers. »

---

## 7. The kill list

Every feature below is a decision the owner has to make, and every decision is a reason to close the app. **This is the list that makes the two features credible.**

| Killed feature | Why it must die | What it costs if kept | Where it lives today |
| --- | --- | --- | --- |
| Points / ledger / redeem / adjust | No repeat purchase to earn them; invisible next to a 65,000 DA price; staff must learn a second system | Staff confusion, arguments at the counter, another settings screen | `lib/domain/points.ts`, `pointsLedger`, `redeemPointsAction`, `adjustPointsAction`, customer forms, card page |
| Referrals & reward points | Asks a customer to recommend a 65,000 DA cash purchase; reward is unpayable/abstract; fraud risk | A second loop nobody runs; evaluation, points, notifications | `referrals` table, claim referral logic, `referralShareText`, card actions, templates |
| Public catalog + product pages | Does not capture, does not follow up, does not sell without the owner replying on WhatsApp anyway | 38 products to maintain, images, SEO, performance budget, a whole storefront | `catalog`, `p/[publicId]`, `lib/actions/catalog.ts`, starter catalog, product components |
| Product QR tags / poster studio | The loop needs one QR at the counter, not 38 tags; tags are a printing project | Printing, placement, broken URLs, maintenance | `admin/posters` (product mode), `productUrl` |
| Broadcasts, campaigns, push automation | No consent for promotions; one report of spam and the shop's WhatsApp/number reputation is damaged; automation was never the missing piece. A single **customer-initiated** "your gift expires soon" push is tolerated (it serves the 48h loop) but is not required and must never become a campaign channel | Segments, delivery queues, VAPID, quiet hours, failures to monitor | `admin/broadcast`, `lib/actions/broadcast.ts`, `campaigns`, `pushSubscriptions`, `lib/push` |
| Cron / lifecycle automation (nudge, expiry, care, birthday, referral) | Replaced by the human Today list; automation cannot send WhatsApp anyway, so it creates a queue nobody drains | A queue that grows, "last cron" status, a failure mode the owner cannot fix | `app/api/cron/run`, `lib/automation/*`, `cronRuns`, `cronLock`, ADR 0003 |
| Birthday field + birthday gift | No occasion, no data quality (people give fake dates), GDPR-style storage for nothing | Friction in the capture form, settings, automation | `birthMonth/birthDay`, claim form optional block, cron birthday |
| 6-month care reminder | The only post-sale play, and it is a one-off accessory upsell; not the loop | An automation to monitor, a promise to keep | cron care job, care template, runbook |
| Analytics dashboard (5 KPIs, 14-day chart) | A number the owner cannot act on; on a busy week it is noise; it competes with Today | Two screens of decisions, chart code, a reason to feel bad | `admin/page.tsx`, `getDashboardStats` |
| Customer CRM list/detail (purchases, ledger, notes) | Nobody browses a customer list in a mattress shop; the person screen is enough | Search, filters, history, notes, delete-confirm, more UI | `admin/customers`, `customers/[id]` |
| `.vcf` / `.csv` marketing exports | Exports exist to feed WhatsApp broadcast lists — which we just killed; export is a privacy liability | Owner's contact list leaves the app; support burden | `api/export/contacts`, `lib/domain/exports.ts` |
| Purchase logging with total/paid/note | Revenue accounting belongs to the shop's books; the loop only needs "bought" and an optional ticket | Training, errors, "paid over total" error states | `logPurchaseAction` form |
| Settings with 6 sections (proof, offer bullets, deposit, delivery, quiet hours, templates) | Every field is a setup decision before the first claim; most are never changed after week one | Setup abandonment, wrong claims published | `settings-form`, `setup` wizard |
| Events tracking beyond the loop (`card_view`, product events) | Nobody reads them; they cost a beacon, a table and privacy surface | Extra requests, more data to delete | `api/events`, `EventTracker` |
| Full storefront French parity | Keep the card and staff UI bilingual; a full French storefront is scope with no loop value | Translation maintenance, layouts, tests | `lib/i18n/fr.ts` storefront sections |

**Kept deliberately:** PIN auth + remembered session + setup lock (ADR 0004), phone normalization and phone-only recovery (ADR 0002 — accepted trade-off), rate limits, claim, card (stripped of points/referral), scan/phone lookup, QR generation, one printed A4 poster, service worker only for the card, privacy page, and an owner-only **data export/delete** (required by `AGENTS.md`; a JSON download and a delete action, not marketing `.vcf`/`.csv`). One optional, customer-initiated Web Push "gift expires soon" reminder is tolerated because it serves the 48h loop; it is not the follow-up system and must never be reused for campaigns.

---

## 8. What would make the owner abandon the app

Ranked by probability × damage. These are all **our** failure, not his.

| # | Abandonment trigger | Early signal | Prevention |
| --- | --- | --- | --- |
| 1 | Capture takes more than ~20 seconds on a busy Saturday, or the customer is made to type a form while the staff waits | Staff stops asking on Thursday–Saturday, then entirely | Staff-keyed capture, two fields, big button; QR is the fallback, not the obligation |
| 2 | The customer refuses to give a number ("علاش؟ باش تعيّطولي؟") | Fewer than 2 captures/day in week 1 | Script + one-message promise on the counter card; give the gift reason first, number second |
| 3 | The app shows a low number (4%) with no context and he reads it daily | He stops opening Today, then says "it doesn't work" | Show a rolling last-30 sample, hide percentages under 10, explain small numbers in the weekly review |
| 4 | Setup demands decisions he cannot make (catalog import, offer bullets, points rate, quiet hours, proof claims) | He never completes setup, or asks someone else to | 2-step setup: shop identity + PIN + gift; everything else pre-set and editable later |
| 5 | WhatsApp opens on the wrong account, the text comes out in the wrong language, or the message is not editable | He sends once, sees a problem, stops | One named WhatsApp device; per-person language; short editable template; test with the owner live |
| 6 | The gift runs out and a customer was promised it | A customer complains; the owner loses face | Weekly stock check, stop pitching below 10 units, never promise "subject to availability" as an excuse |
| 7 | Lockout: PIN forgotten, staff left, no reset | He cannot log in on a Saturday | Store the PIN in the shop safe; remembered sessions; test the lockout path before launch |
| 8 | It is slower than the paper notebook (4 taps to log a sale, many screens) | Paper reappears next to the phone | One-tap outcome; Today is the default screen; no purchase form |
| 9 | The app is down on a busy day (free tiers are not an SLA) | One failed Saturday | Paper fallback: name + phone on a notepad, entered within 24h; the metric marks the day as partial |
| 10 | The owner feels it is "the programmer's project" — not explained in his language, not his tool | "هذا تاعكم أنتم" | One-page Darja operating card; owner finds his own name and his own number in it; he is trained, not onboarded |
| 11 | Features he does not use (points, broadcasts, catalog) make the app feel like work | He scrolls past sections with "later" | The kill list: every unused section is a tax |
| 12 | A data scare: "my customers' numbers are on someone else's server" | He asks who can see the list | Owner-only access, no third parties, export/delete, plain-language privacy in the app |

**Kill criteria for the project (not the owner):** if after 2 weeks the app has <2 claims/day, or the owner has not opened Today for 3 consecutive days, or <50% of due follow-ups are sent — stop building and go back to the counter with him. Do not add features to fix an adoption failure.

---

## 9. Assumptions — the owner was NOT interviewed

All numbers below are **operator estimates used to size the model**, not measurements. The first owner conversation and week 1 must validate them.

| # | Assumption | Used in | Confidence | How it is falsified in week 1 | If false |
| --- | --- | --- | --- | --- | --- |
| A1 | 10–20 visitor conversations/day, ~6 days/week; ~150 claims/month at 50–60% capture | Sizing, [METRIC.md](METRIC.md) §7, [OFFER.md](OFFER.md) §2 | Low | Count claims/day for 7 days | <5/day → stop and fix traffic; >20/day → add a second capture device |
| A2 | Staff will ask every serious visitor and the owner will enforce it | Adoption | Low | Claims/day vs the owner's walk-in count | Capture <30% → the ritual, not the app, is the product; retrain or stop |
| A3 | 20% of claims return within 48h (range 10–35%) | The metric target | Very low | First 80–100 completed claims | <10% → change gift/script/message before touching the app |
| A4 | 30% of returns buy on that visit (range 20–40%) | Revenue math | Very low | Outcomes on the first 30 returns | Low → the gift or the price objection script is wrong |
| A5 | Gross margin ~30% on a 65,000 DA average ticket | Gift ceiling | Low | Ask the owner for one real margin number | Margin 20% → gift ceiling ~1,700 DA; margin 40% → 13%-of-margin ceiling ~3,400 DA, but the 2,500 DA unit cap still binds |
| A6 | Gift cost 1,200–2,500 DA per unit, 30 units in stock | [OFFER.md](OFFER.md) §2 | Medium (shop stocks accessories) | Ask cost + count in the stockroom | Cost >4% of ticket → switch to the older/slower-moving accessory or a lower-cost gift |
| A7 | The shop has ONE WhatsApp number and one phone that holds it | Messaging, shared phone | Medium | Ask + look at the phone | Two devices → name one in the operating agreement; do not split threads |
| A8 | Customers accept a single gift-related WhatsApp message | Consent, script | Medium | Refusal rate in week 1 | High refusal → script and consent wording; never message without a yes |
| A9 | The 48h window is short enough to be credible and long enough for a second visit | Offer | Medium | Late returns (day 3–7) observed by staff | Most returns late → keep 48h as promise but measure a 72h secondary later; do not change the promise mid-test |
| A10 | The gift with purchase is acceptable (customers do not demand a free item for merely returning) | Terms | Medium | Counter objections in week 1 | Strong demand for free → do not give free goods; change the gift, not the rule |
| A11 | No owner interview, no real walk-in count, no real margin, no real gift price, no staff interview | Whole doc | — | The five questions in §10 | Re-run this doc with real answers |

---

## 10. The five questions I would ask the owner first

Ask in Darja. Each answer changes a decision; none is small talk.

1. **«شحال زائر يدخل للمعرض في النهار، وشحال منهم يسقسي على السومة؟»**
   *« Combien de visiteurs entrent au showroom par jour en moyenne, et combien demandent le prix ? »*
   → Sets the ceiling. **If <5 serious visitors/day, stop the project and fix traffic/Google first.** If >20, plan a second capture device and train a second counter person.
2. **«واش هو اللي يخلي الزبون ما يشريش في الزيارة الأولى: المرا ما كانتش؟ القياس؟ الدراهم؟ الثمن؟ ولا يشوف حوانت أخرى؟»**
   *« Qu'est-ce qui empêche l'achat lors de la première visite : le conjoint absent, la mesure, l'argent, le prix, ou la comparaison avec d'autres magasins ? »*
   → Shapes the 24h message and the gift. If the blocker is "the spouse wasn't there", the message invites the couple; if it is cash timing, the message is a reminder and the deposit terms are the answer; if it is price comparison, the gift must be visibly different from a discount.
3. **«الهدية الحقيقية اللي تقدر تعطيها بلا ما تخسر: واش هي بالضبط، شحال تكلفتك فيها، وشحال عندك منها في المخزن؟»**
   *« Quel cadeau réel pouvez-vous offrir sans perdre de marge : lequel exactement, combien vous coûte-t-il, et combien en avez-vous en stock ? »*
   → Decides the gift in [OFFER.md](OFFER.md) §2. **If he cannot name a gift with a cost and 30 units in stock, the loop cannot launch** — a promise he cannot honour is worse than no offer.
4. **«شكون يخدم في الكونتوار، وعندو واتساب المتجر على تليفونه؟ وهل يكتب اسم ورقم كل زائر بلا ما نغلبوه؟»**
   *« Qui tient le comptoir, a-t-il le WhatsApp de la boutique sur son téléphone, et notera-t-il nom et numéro de chaque visiteur sans qu'on le lui rappelle ? »*
   → Decides adoption and the shared-phone protocol. If the answer is "the owner only, and he is not always there", the counter-keyed capture is dead and the QR must carry the load (which it will not).
5. **«راك مستعد تعيّط 10 ولا 15 دقيقة كل صباح، وتعرف شحال زائر رجع من 48 ساعة — حتى إذا الرقم كان ضعيف؟»**
   *« Êtes-vous prêt à consacrer 10–15 minutes chaque matin, et à regarder le taux de retour 48 h — même s'il est faible ? »*
   → Buy-in to the ritual and the metric. A "no" here means the two-feature app is still the right build, but it will fail for lack of a user; do not add features, change the owner or the counter owner.

**Do not proceed to build against the video's promises.** If he insists on native Wallet, geofencing, campaigns and birthday reminders, the honest answer is that this project cannot deliver them at $0 — say it before setup, not after.

---

## 11. Go / no-go rules

| Gate | Rule |
| --- | --- |
| Launch | All ten inputs in [OFFER.md](OFFER.md) §8 answered; 30 gifts in stock; one named WhatsApp device; one trained counter person; test claim + test return + test outcome done with the owner |
| Baseline (weeks 1–2) | Capture ≥3 claims/day; the owner opens Today ≥4 days out of 7; no feature additions |
| First read (weeks 3–6) | ≥80–100 completed claims; rolling return rate read; gift stock ≥10 |
| Continue | Rolling return ≥20% (or clearly trending up with a fix in flight); the owner keeps sending messages |
| Fix before adding | 10–20% → change the gift/offer or the 24h message, not the app |
| Stop the program | <10% after 150 completed claims — the offer is wrong; the software is not the problem |
| Stop the project | <2 claims/day, or owner absent from Today for 7 consecutive days, or the gift is repeatedly out of stock |
| Grow | Nothing is added to the app until the loop holds ≥20% for 4 consecutive weeks |

The app earns its existence one screen at a time. Today first. Nothing else until Today works.

---

## 12. Handoff — what the root agent should do with this document

1. **Build order, and only this order:** `Today` (list + capture + one-tap outcomes + rolling number) → `Card` (stripped of points/referral) → `Scan` (camera + phone lookup) → one-page `Settings/Print` → `Login`. Nothing else ships.
2. **Treat §7 as the first PR:** the deletion list is the scope reduction. Every deleted section removes a decision the owner would have to make and a failure mode we would have to support.
3. **The offer is data, not code:** gift name/cost/stock flag, 48h window, terms, two WhatsApp templates, counter-card print — one editable screen, no offer engine, no discount logic.
4. **The WhatsApp handoff is a link, not an integration:** `wa.me` with a prefilled template; log "contacted" optimistically; allow undo. No API, no automation, no delivery receipts.
5. **Do not ship:** native Wallet, geofencing, campaigns/broadcasts, birthday, care automation, points, referrals, public catalog, analytics charts, marketing exports. Owner data export/delete stays (mandatory).
6. **Sequence:** owner answers §10 → physical kit printed → test claim + test return + test outcome → weeks 1–2 baseline → first read at 80–100 completed claims. Do not build for the video.
7. **If the owner refuses the operating agreement in [OFFER.md](OFFER.md) §9 or insists on the video's promises, stop and escalate.** The two features are worthless without the counter ritual; do not build a beautiful app around a non-user.

### 12.1 Observed build delta (2026-12-11, `focus/vip-loop` working tree)

The focused build is already in the working tree: `Today`, `Scan`, `Settings`, one A4 `Poster`, 2-step setup, card with QR/countdown, and the `outcomes` table. It matches most of this review. Four corrections are required before launch; the metric detail and file evidence are in [METRIC.md](METRIC.md) §11:

1. **Add staff-keyed capture** (`+ زائر` on Today). The build is QR-first only; without this, capture will be too low for the loop to matter (§3).
2. **Fix the return-rate query.** It currently shows a 30-day window including incomplete 48h claims, excludes `gift_used` from returns, and displays `0%` with no sample. It must become the last-30-completed-cohort 48h rate with an `n` and no percent below 10.
3. **Fix outcome semantics.** `bought` currently consumes the gift voucher as well, and `gift_used` does not mark the customer as a buyer; the metric cannot tell gift-attached sales from plain purchases.
4. **Expired visitors must not stay in "waiting follow-up" forever.** Rows whose gift expired without an outcome need an `انتهت` state and leave the open count, or Today grows without bound and the owner stops trusting it.



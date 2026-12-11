# METRIC — the one number this app must show

- **Status:** business decision doc · 2026-12-11 · branch `focus/vip-loop`
- **Companion docs:** [CORE.md](CORE.md) — why the loop exists and what dies · [OFFER.md](OFFER.md) — gift, terms, scripts
- **Rule:** this document defines exactly one headline metric, how it is computed, how it is displayed, and when it may be read. If a number is not listed here, the app does not show it.

---

## 1. The number

> **48-hour Return Rate = of the last 30 visitors whose 48-hour window has fully finished, the share who came back to the shop and were recorded by staff within 48 hours of their claim.**

Formally:

| Part | Definition |
| --- | --- |
| **Unit** | A **claim**: one VIP Pass created for a new normalized phone number. A repeat claim on the same phone recovers the existing card; it is not a new unit. |
| **Cohort** | The **last 30 completed claims** (rolling, not calendar week): claims where `claim_time + 48h ≤ now`. A rolling cohort of fixed size keeps the number readable when the shop has 3 slow days. |
| **Excluded from the cohort** | (a) test records (the shop's own phone, flagged at setup); (b) claims that closed in the **first visit** — a purchase recorded within 60 minutes of the claim. Those visitors never had a 48h return opportunity. They are reported as a companion count, not in the denominator. |
| **Returned (numerator)** | The staff recorded one of `returned`, `bought`, or `gift used` for that person, with an outcome timestamp **after the 60-minute same-visit window and ≤ claim_time + 48h**. |
| **Not returned** | `lost`, no outcome, a wrong number, an unreachable person, a WhatsApp reply only, a promise to come, or a return recorded after 48h. |
| **Timezone** | `Africa/Algiers` everywhere. The 48h clock starts at the claim timestamp, not at midnight. |
| **Displayed as** | `نسبة الرجوع` + `{p}%` + `{r}/{n} · آخر 30 مكملين` — count and sample before the rate is trusted. The percentage is provisional between 10 and 29 completed claims and **not shown at all** below 10. |

Why a rolling 30 and not a week: at ~5 claims/day a calendar week gives ~35 units, but at 3/day it gives ~21 and a single return swings the number by 5 points. A fixed 30 makes the number comparable week to week at both volumes and still fills in ~3–10 days. The decision is not made on the display number (see §4); it is made at 80–100 completed claims.

**Reconciliation with the design baseline.** [docs/design/PRODUCT-INTENT.md](../design/PRODUCT-INTENT.md) defines the cohort as "captured between 48 hours and 9 days ago" (seven complete days). That is acceptable only if the shop averages ≥5 claims/day (7 days ≈ 35 claims); on a 3/day week it is ~21 and one return moves the rate ~5 points. The rolling last-30-completed claims is preferred for exactly that reason. If the root keeps the 7-day window, apply the **same** numerator rules (48h cap, same-visit exclusion, `gift_used` counts as a return) and always show `n`. What must not survive is the current build's "last 30 days, incomplete windows" version — see §11.

---

## 2. What counts and what does not

| Counts as a return | Does **not** count | Why the rule |
| --- | --- | --- |
| Customer comes back to the shop and staff scans the card or looks up the phone | A WhatsApp reply, a call, "he said he's coming" | Only an in-shop event is observable; everything else is the owner's hope |
| Same-day return after leaving (e.g. went to get the wife, came back) | A purchase within 60 minutes of the claim (closing in visit 1) | A same-visit close is not a second visit and would flatter the metric |
| Return → bought with the gift | Return → bought without the gift (counts as a return, not as a gift redemption) | Both are returns; the gift is a separate outcome |
| Return → looked again, did not buy | A friend or family member visiting without the person | The metric is about the claimed person |
| Return recorded by phone lookup without a scan | A person queued in Today but never recorded | The app records events, not intentions |
| Staff correcting an outcome within the same day (audited) | Staff marking a person "returned" without opening their record by scan/phone | Open-then-tap is the only anti-gaming guard we can afford |

**Recorded returns are a lower bound.** A returning customer may not mention the card and the staff may not ask. Expect to miss 20–30%. The fix is a five-second habit ("عندك البطاقة؟" at the start of every interaction), not a feature. Write the undercount on the weekly readout; never inflate the number.

---

## 3. Why this is the single metric (and not the others)

| Candidate | Why it is not the headline |
| --- | --- |
| **Revenue / logged sales** | The owner already knows his revenue from his cash book. The loop's job is the second visit; revenue is noisy (one 128,000 DA bed can hide a dead month) and cannot be attributed without a holdout the shop will not run. Show it monthly, if at all. |
| **Gift redemptions** | A redemption is a sale, so it is the commercial *outcome*, not the loop's steering wheel. If we headline redemptions, the first two weeks look like failure (returns come before orders) and a working program gets killed. It is a **companion number**, defined in §6. |
| **Conversion rate (claims → sales)** | Mixes visit‑1 closes with returns and punishes the honest capture of undecided visitors. It also takes weeks to mature. |
| **Reply rate on WhatsApp** | Unobservable: the app cannot see WhatsApp replies; staff would have to mark them and will not. Any number built on this is fiction. |
| **Points / referrals / birthdays / catalog views** | Killed in [CORE.md](CORE.md) §7; they have no occasion in this shop and no action for the owner. |
| **"Engagement" (card opens, installs)** | Curiosity, not commercial behaviour. A customer can open the card ten times and never return. |

The return rate wins on four properties the owner needs: (1) the loop can move it; (2) it is observable within 48 hours; (3) it works at 5–10 claims/day; (4) it tells the truth about the only behaviour the shop is trying to buy — the second visit.

---

## 4. Small numbers, reading rules, and honesty

| Situation | Rule |
| --- | --- |
| Fewer than 10 completed claims | Show counts only: `رجعو 2 من 8`. Show `—`, no `0%`, no percentage. Do nothing with it. |
| 10–29 completed claims | Show count + a **provisional** percentage (`مؤقت` / `provisoire`). Read once a week, not daily. |
| 30–79 completed claims | The display number is meaningful directionally. Continue, observe, fix obvious script problems. No kill decisions. |
| ≥80–100 completed claims | **First real read.** This is the earliest point at which a rate of ~15% can be distinguished from ~30% with any confidence (95% interval roughly ±9 points at n=80, ±8 at n=100, ±6 at n=150). |
| ≥150 completed claims | **Final stop decision** if the rate is still <10%. |
| Every read | Compare to the previous 30, not to a target invented before launch. The first 2 weeks are the baseline, not a test. |

**Targets (provisional, calibrate after 100 claims):**

| Level | Rolling return rate | Meaning |
| --- | --- | --- |
| Dead | <10% | The offer, the gift, or the message is wrong. Do not touch the app. |
| Working | 10–20% | The loop exists; fix the 24h message and the counter script before adding anything. |
| Good | 20–30% | The loop pays for itself and the owner's time. Continue. |
| Excellent | >30% | Protect it; do not add features that raise friction. |

The percentages are proxies for behaviour, not a promise of revenue. Revenue math is §7.

---

## 5. How the app shows it (the only allowed display)

One screen — **Today** — five operational counts, one return-rate number, one list. No chart, no funnel, no export.

```
┌────────────────────────────────────────────┐
│ اليوم                                      │
│ 5 زوار اليوم        12 بانتظار المتابعة     │
│ 3 تنتهي قريباً       2 هدايا استُعملت        │
│ 4 رجعوا/شراو                               │
├────────────────────────────────────────────┤
│ نسبة الرجوع (48 ساعة)   20%  ·  6/30 مكملين │  ← THE metric
├────────────────────────────────────────────┤
│ [ list: name · gift · remaining time ]      │
│ [ واتساب ] [ رجع ] [ شرا ] [ استعمل الهدية ] [ ما رجعش ]
│ ...                                        │
└────────────────────────────────────────────┘
```

The five counts are operational context, not KPIs: captures today, visitors waiting for follow-up, gifts expiring within 24h, gifts used today, and returns/purchases today. The **return rate** is the only number that is allowed to be presented as the result of the loop.

Exact strings, aligned with `lib/i18n/owner.ts` (staff UI is Darja; card/WhatsApp copy is in [OFFER.md](OFFER.md) §6):

| Element | Arabic (Darja) | French (fallback) |
| --- | --- | --- |
| Counts | `زوار اليوم` · `بانتظار المتابعة` · `تنتهي قريباً` · `هدايا استُعملت` · `رجعوا/شراو` | `Visiteurs aujourd'hui` · `À suivre` · `Expire bientôt` · `Cadeaux utilisés` · `Revenus / achats` |
| The metric | `نسبة الرجوع` | `Taux de retour` |
| Metric subline | `{r}/{n} · آخر 30 مكملين` | `{r}/{n} · 30 derniers (48 h écoulées)` |
| Collection state | `نجمعو — باقي {n} زائر` | `En collecte — encore {n} visiteurs` |
| List row | `{name} · {gift} · باقي {h} ساعة` | `{name} · {gift} · reste {h} h` |
| Outcomes | `رجع` · `شرا` · `استعمل الهدية` · `ما رجعش` · `تم التواصل` | `Revenu` · `A acheté` · `Cadeau utilisé` · `Perdu` · `Contacté` |
| Person screen | `مسجل {date} · آخر تواصل: {date أو —}` | `Inscrit {date} · dernier contact : {date ou —}` |

Rules:

- **The rate is hidden below n = 10** (show `—` / `نجمعو`), provisional at 10–29, and only then the headline. **Never render `0%` with an empty cohort.** No red/green colour coding, no trend arrow, no chart.
- The list shows **only visitors who have not returned and whose 48h window is still live** (plus today's recorded returns as a separate short block). Sorted by remaining hours ascending — the most urgent first.
- **Expired, no outcome** must show `انتهت` (`Expiré`) and leave the "waiting follow-up" count after a 24h grace. Otherwise Today grows without bound and the owner stops trusting it.
- Tapping a person is how outcomes are recorded; there is no bulk "mark all". Outcomes are corrective within the same day; no silent edits after that.
- The number is visible on the owner's phone and on the counter phone (same session); the counter staff do not need the percentage, they need the list.

---

## 6. Companion numbers (allowed, never the headline)

Shown only inside Today, muted, and only once n ≥ 30:

| Companion | Definition | What it is for |
| --- | --- | --- |
| **Gift redemptions** | Count of the last 30 completed claims where the outcome is `gift used` (gift handed with purchase) | The commercial outcome; the owner's weekly "did anyone actually buy?" |
| **Gift-attached ticket** | Sum of the optional ticket field on `gift used` outcomes ÷ count, in DA | Rough value per redeemed gift; only if the staff actually enters the ticket (optional field) |
| **Visit-1 closes** | Claims closed within 60 minutes (excluded from the return cohort) | Shows how much the counter is closing immediately; a healthy shop closes some at the first visit |
| **Due follow-ups sent** | `contacted_at` set on visitors whose 24h passed, ÷ those due, last 7 days | The only adoption number that matters; **if this is low, the loop is dead regardless of the return rate** |
| **Wrong numbers** | `lost` outcomes with reason `wrong_number` ÷ all losses | Data quality; >15% means the capture is careless and the return rate is understated |

Nothing else. No points, no referral count, no push subscribers, no order value, no customer count, no "active visitors" KPI.

---

## 7. Worked model (assumptions, not a forecast)

Assumptions: **150 claims/month**, average ticket **65,000 DA**, gross margin **30% (19,500 DA)**, gift cost **2,000 DA** per redeemed gift, gift only with purchase. Cannibalisation: 40% of gift-attached sales would have happened anyway without the pass (people who were going to buy). The range below shows the model's sensitivity; the honest number is wide.

| Scenario | Return rate | Close rate of returns | Extra gift-attached sales / month | Gross margin (DA/month) | Gift cost | Net before cannibalisation | Incremental after removing 40% |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Conservative | 10% | 20% | 3.0 | 58,500 | 6,000 | 52,500 | **~31,500** |
| Base | 20% | 30% | 9.0 | 175,500 | 18,000 | 157,500 | **~94,500** |
| Upside | 30% | 40% | 18.0 | 351,000 | 36,000 | 315,000 | **~189,000** |

Per-claim acquisition economics (base): gift cost per claim = 2,000 × 0.20 × 0.30 = **120 DA**; staff time ≈ 1 minute per claim; owner time ≈ 15 min/day. Compare with the alternative the shop actually uses to close an undecided visitor: a **5,000 DA discount** costs 2.5× the gift per sale, destroys the reference price, and teaches the next customer to negotiate. The gift is the cheaper close — that is the whole economic case.

What the model cannot claim: **causation**. There is no holdout. Some returns would have happened anyway; that is why the 40% cannibalisation row exists. The number the app shows is a **behavioural rate**, not an incremental-revenue proof. Do not present it to the owner as "money the app made".

---

## 8. Data quality rules

| Risk | Rule | Consequence if ignored |
| --- | --- | --- |
| Silent returns (customer comes back, never mentions the card) | Staff ask "عندك البطاقة؟" at the start of the interaction; scan on busy days. Weekly note: recorded returns are a lower bound | The rate is understated; the owner concludes it does not work |
| Staff marks returns to look good | Outcomes only from a person record opened by scan/phone; owner spot-checks 5 records a week; staff are never paid on this number | The number becomes fiction; the gift cost is wasted |
| Wrong phone number | Read the number back; if the customer says it has no WhatsApp, record it and use a call; mark `wrong_number` only when proven | Return rate is diluted; messages bounce |
| Duplicate claims | The existing recover-by-phone behaviour stands: same phone = same card, no new unit | Every duplicate inflates the denominator and deflates the rate |
| Test claims by owner/staff | One flagged test phone; excluded from every cohort; test data deleted before launch | Noise in the first 30 |
| Late returns (day 3–7) | Not part of the metric. Record only if it costs zero extra taps (the person is already on screen); never build for it | Scope creep; metric stops matching the promise |
| App down / paper fallback | The day is marked partial. Do not silently drop it: the cohort keeps the claim and it counts as not returned, with a note | The owner loses trust in the number on the first outage |
| Timezone and midnight | `Africa/Algiers`; a claim at 23:50 expires 48h later at 23:50; no "end of day" rounding | Boundary disputes at the counter |

**Never convert the number into a staff KPI.** The moment the counter person is measured on returns, they will manufacture returns instead of capturing honestly. The counter person is measured on **captures and speed**, not on the rate.

---

## 9. Reading cadence

| When | Who | What | Time |
| --- | --- | --- | --- |
| Every morning | Owner | Today (5 counts) + send due messages + record yesterday's outcomes | 15–20 min |
| Monday morning | Owner + counter person | The rolling number, the previous 30, gift stock, one script fix | 10 min |
| After 80–100 completed claims (~weeks 3–6) | Owner + us | First real read; decide continue / fix / stop per [CORE.md](CORE.md) §11 | 30 min |
| Monthly, after month 3 | Owner | Gift redemptions and rough gift-attached revenue; adjust gift choice in [OFFER.md](OFFER.md) | 20 min |

No daily percentage decisions. A rate read every day at n=12 is a random-number generator; the app deliberately hides it until the sample can carry it.

---

## 10. What is deliberately not measured

- **Customer lifetime value / retention** — mattress replacement is 7–10 years; the concept does not exist at this frequency.
- **Points, referrals, catalog views, push subscribers, broadcast opens** — killed with their features.
- **Customer satisfaction / NPS** — nobody answers a survey in a cash showroom; the return itself is the signal.
- **Attribution of a sale to the app** — the shop's books cannot separate a walk-in sale from a loop sale, and a holdout is not realistic; the behavioural rate is the honest proxy.
- **Staff productivity** — it would incentivise the wrong behaviour (see §8).

If a future number is genuinely needed, it enters this document first, with its own definition and sample-size rule. Otherwise it does not appear in the app.

---

## 11. Implementation delta — what the current build must correct

Observed on 2026-12-11 in the `focus/vip-loop` working tree. These are defects against this document, not preferences.

| # | Where | What the code does today | Required |
| --- | --- | --- | --- |
| 1 | `lib/db/queries/today.ts:47-59` | `captured30` = all customers created in the **last 30 days**, including claims younger than 48h; `returned30` = any `returned`/`bought` outcome created in the last 30 days, **not tied to the claim's 48h window**, and **excludes `gift_used`** | Cohort = last 30 claims with `claim_time + 48h ≤ now`; numerator = outcome in (`returned`,`bought`,`gift_used`) with timestamp in (`claim_time + 60 min`, `claim_time + 48h`]; exclude same-visit closes and the test phone |
| 2 | `lib/db/queries/today.ts:79-90` | "gifts used today" counts `voucher.used_at`; "returns today" counts outcome rows in (`returned`,`bought`) and can double-count one customer (two rows) | Define **return** once: distinct customers with a terminal return outcome today; gift-used is a subset of returns, never a separate return rule |
| 3 | `lib/db/queries/today.ts:173` + `app/[locale]/admin/(protected)/page.tsx:56-62` | `returnRate` renders `0%` with an empty cohort and shows `returned30/captured30` with no sample rule | Render `—` below 10 completed claims; show `{r}/{n}`; apply §4 thresholds |
| 4 | `lib/db/queries/today.ts:60-69` and `:105-145` | "waiting follow-up" counts every non-deleted customer that has any voucher and no terminal outcome — including gifts expired weeks ago — and the list row badge shows `بانتظار المتابعة` for them | Add the `انتهت` state; expired-without-outcome leaves the waiting count after a 24h grace and is not shown as open |
| 5 | `lib/actions/outcomes.ts:48-67` | `bought` consumes the active gift voucher too; `gift_used` does not set `customers.stage = 'buyer'` | `gift_used` = gift handed + purchase recorded + buyer stage + voucher used; `bought` = purchase without the gift (no voucher consumption) — or a single `bought` action with an explicit "gift used?" flag |
| 6 | `app/[locale]/admin/(protected)/page.tsx:25-31` | Today has 5 counts and the rate, matching the design — fine — but no "contacted today" count | Keep 5 counts; `contacted` is a timestamp, not a KPI (the companion "due follow-ups sent" is read weekly, not a sixth card) |

Two non-metric notes that belong to this delta: the build is **QR-first with no staff-keyed capture** (see [CORE.md](CORE.md) §12.1), and the Today WhatsApp message is a one-off generic reminder that does not include the card link — acceptable in the QR-first flow (the customer already has the card on their phone), but if the staff-keyed capture is added, the card-link handoff from [OFFER.md](OFFER.md) §6 becomes mandatory.

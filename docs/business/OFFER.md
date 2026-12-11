# OFFER — the real 48-hour visit gift

- **Status:** business decision doc · 2026-12-11 · branch `focus/vip-loop`
- **Companion docs:** [CORE.md](CORE.md) — the loop and kill list · [METRIC.md](METRIC.md) — the one number
- **Approval base:** [docs/COPY.md](../COPY.md) claims register, [ADR 0005](../adr/0005-bonuses-over-discounts.md) (bonuses over discounts). Keep the approved offer name «ليلة هنية VIP» / « Nuit Sereine VIP »; the business term in this folder is **the visit gift**.

---

## 1. The offer in one line

> **«بطاقة VIP: اسمك ورقمك، وهديتك — {gift} — محجوزة باسمك 48 ساعة، مع أول مرتبة ولا سرير.»**
> **« Carte VIP : votre nom et votre numéro, et votre cadeau — {gift} — réservé à votre nom 48 h, avec votre premier matelas ou lit. »**

What it is: a real physical accessory, in stock, reserved for 48 hours, handed over **with the first mattress/bed purchase**, in store. The card is a web page the visitor lands on after the QR (and that the shop can send on WhatsApp when the staff takes the number). Nothing is paid online.

What it is not, and must never become:

| Not this | Why |
| --- | --- |
| A discount, a price cut, a cash-back, a coupon | Trains negotiation, destroys the reference price, makes the shop comparable on price alone (ADR 0005) |
| A free gift for merely returning | Attracts gift hunters, pays 2,000 DA for a visit, and teaches customers that the shop gives things away |
| A promise of a gift "subject to availability" | The gift must already be in the stockroom; otherwise the app lies for the owner |
| A care guide, a "VIP status", points, or a prize draw | A printed care guide is a prop, not the gift; points and status have no occasion. Do not promise the guide until it is actually printed |
| A medical or warranty claim | Forbidden by the [claims register](../COPY.md) |
| A gift + a discount | The only combination that makes the margin disappear |

The offer's promise is **the reservation**, not the cut price: the same price before and after 48 hours. That is deliberately boring and deliberately honest.

---

## 2. Gift economics — what protects the mattress margin

The only thing that costs real money in this project is the gift. The app is $0; the owner's attention is the other cost. Protect the margin with a hard ceiling and one gift.

**Planning numbers** (assumptions, see [CORE.md](CORE.md) §9): average ticket **65,000 DA**, gross margin **30% = 19,500 DA**, gift applied only to VIP Pass purchases. If the owner's real margin is 20%, the 13%-of-margin ceiling drops to ~1,700 DA; at 40% it is ~3,400 DA — but the **absolute 2,500 DA unit cap still applies**, because a gift above that is not worth the risk on a cash sale whatever the margin. **Ask for the real margin before choosing a gift.**

| Gift | Real value to the customer | Assumed shop cost | Cost as % of ticket | Cost as % of gross margin | Verdict |
| --- | --- | --- | --- | --- | --- |
| **Oreiller confort** (وسادة مريحة) | 2,500–5,000 DA | 1,200–2,500 DA | 1.8–3.8% | 6–13% | **Safe default.** Already stocked, low cost, obvious gift. Weakness: most households already own pillows, so it is not memorable |
| **Protège-matelas** (حماية مرتبة) | 3,500–7,000 DA | 1,500–3,500 DA | 2.3–5.4% | 8–18% | **Preferred** if cost ≤ 2,500 DA and ≥30 in stock: higher perceived value, supports the care story, protects the mattress, most customers do not own one |
| **Delivery** (توصيل) | 1,500–4,000 DA | real transport cost | 2.3–6.2% | 8–21% | **Not a gift here.** The shop already advertises free delivery for some wilayas — you cannot give what is already expected. Only usable as the existing term, not as the new gift |
| Old mattress removal / priority slot | high, if real | labour + transport | unknown | unknown | Ask the owner first. If he already does it, it is a zero-inventory gift with real value. Do not invent it |
| Care guide (printed) | low | 50–100 DA | 0.1% | 0.3% | A prop, not the gift. Do not put it in the offer until the printed guide exists |
| **Discount 5,000 DA** | 5,000 DA cash | 5,000 DA | 7.7% | **25.6%** | Forbidden. Costs 2.5× the gift per sale and teaches the next customer to negotiate |
| **Discount 10,000 DA** | 10,000 DA | 10,000 DA | 15.4% | **51.3%** | Never |
| Points multiplier / cash-back | invisible | future liability | — | — | Kill. No second purchase to spend them on |
| Birthday gift | uncertain | future cost | — | — | Kill. No occasion |

**Decision:**

1. **One gift, named, physical, in stock.** If the owner can put 30 protectors in the back at ≤2,500 DA cost each, that is the gift. Otherwise the pillow. If he can do neither, the loop does not launch.
2. **Ceiling: 2,500 DA per unit and ≤13% of gross margin.** Above that, the loop is buying visits, not protecting margin.
3. **Never a discount on top, never a cash equivalent, never a second gift.** The counter script and the terms say it in one sentence.
4. **Stock: 30 units, restock trigger at 10.** At the base case (9 redemptions/month) that is ~3 months of cover. The owner must decide *where* they physically live, so a customer who returns in 48h can receive one immediately.
5. **Gift handed in store at purchase/deposit**, not at delivery. The customer must carry it home — that is the proof the offer was real.

**Cannibalisation is priced in, not denied.** Some gift-attached sales would have happened anyway. [METRIC.md](METRIC.md) §7 carries a 40% cannibalisation assumption; the gift still pays for itself. The owner should know this in the first meeting, otherwise he will compare gross sales and misread the result.

---

## 3. The 48-hour window — honest by design

| Question | Answer |
| --- | --- |
| What starts the clock? | The claim timestamp (Africa/Algiers), not midnight, not "today" |
| What exactly expires? | The **reservation of the gift**. Nothing else |
| Does the price change after 48h? | No. The price is the price. There is no penalty, no increase, no lost "promo" |
| What happens if they return on day 3? | Staff sell normally. The reserved gift is no longer held; the owner may still offer it at his discretion. **No punitive message, no fake "last chance"** |
| Does the card expire? | No. The card and the customer's place in the shop's list stay. Only the gift reservation ends |
| Can the countdown be reset? | No. Never. It is a real countdown or it is deleted |
| What if the gift is out of stock at return? | Stop pitching below 10 units. The gift is not offered without stock, ever |

This is what makes the 48 hours credible: the urgency is real, small, and not a lie. A customer who returns late loses a reserved pillow, not their dignity.

---

## 4. Terms (short, printable, AR/FR)

**Arabic:**

> **هدية الزيارة:** {gift} مع أول عملية شراء لمرتبة أو سرير من بطاقة VIP. محجوزة باسمك 48 ساعة من تاريخ التسجيل. واحدة لكل عميل ولكل رقم هاتف. حسب التوفر الفعلي في المحل. ما تتسواش نقداً، وما تتجمعش مع تخفيض آخر. الاستلام في المحل فقط. الاسم ورقم الهاتف فقط، بلا أي دفع إلكتروني.

**French:**

> **Cadeau de visite :** {gift} avec votre premier achat d'un matelas ou d'un lit, carte VIP. Réservé à votre nom 48 h à compter de l'inscription. Un par client et par numéro de téléphone. Selon disponibilité réelle en boutique. Non échangeable en espèces, non cumulable avec une remise. Retrait en boutique uniquement. Nom et téléphone suffisent, aucun paiement en ligne.

Arabic Darja rendering for the counter card (shorter):

> **هديتك مع أول مرتبة:** {gift} · محجوزة 48 ساعة · واحدة لكل عميل · ما تتسواش نقداً · الاستلام في المحل.

Never put in the terms: "garantie", "remboursement", "essai", "livraison garantie", "valeur de X DA" unless X is a real catalog price the owner confirms.

---

## 5. The counter script (staff — 15 seconds)

**When:** at the end of the conversation, after the size/price discussion, when the customer is about to leave undecided. **Never at hello** — it reads as a data grab.

**Staff, Darja (say it as written, then stop talking):**

> «سمحلي، نكتب اسمك ورقمك؟ عندنا بطاقة VIP: هديتك — {gift} — محجوزة باسمك 48 ساعة، مع أول مرتبة ولا سرير. نبعثلك البطاقة على واتساب.»
> Consent question: «تحب نبعثلك على واتساب؟»

**Staff, French:**

> « Je peux noter votre nom et votre numéro ? Carte VIP : votre cadeau — {gift} — est réservé à votre nom 48 h, avec votre premier matelas ou lit. Je vous l'envoie sur WhatsApp. »
> Consentement : « Vous acceptez que je vous l'envoie sur WhatsApp ? »

**If the customer asks "why":** «بلا التزام، بلا خلاص. الاسم والرقم برك، ونرسلك البطاقة.» / « Aucun engagement, aucun paiement. Juste votre nom et votre numéro, et je vous envoie la carte. »

**If the customer refuses the number:** do not insist, do not capture, do not promise a card. A refused number is fine; a captured number without consent is a future blocked number.

**If the customer asks for a discount instead:**

> «ما نقدرش ننقص في السومة — السومة هي السومة. بصح نزيدك الهدية.»
> « Je ne peux pas baisser le prix — le prix est le prix. En revanche, le cadeau s'ajoute. »

**Do not say:**

| Never | Because |
| --- | --- |
| «هدية مجانية بلا شراء» / « cadeau gratuit sans achat » | It is with the first purchase; promising otherwise turns the shop into a free-pillow counter |
| «خصم» / «remise» / «promo» | Contradicts ADR 0005 and trains negotiation |
| «نعيّطلك» / « on vous appelle » | Nobody will call; the message is the contact |
| «آخر قطعة» / « le prix augmente » | Fake scarcity, forbidden |
| «نوصلك [date]» | A delivery commitment the app does not manage |
| «جيب صاحبك وخد هدية» | Referrals are killed; this is a different, unpaid program |
| Anything medical («يشفي»، «يعالج»، "soigne") | Claims register |

**Staff cheat-sheet, laminated at the counter:** the two sentences above + the three refusals (no discount, no free gift without purchase, no cash equivalent) + the shop WhatsApp number.

---

## 6. WhatsApp — the real channel

**Channel rules (non-negotiable):**

- **One shop WhatsApp number**, one device that sends. The owner and the counter share the session; the customers must never see two different numbers for the same shop.
- **Maximum two outbound messages per person** (M1 + M2). M3 only if the person came back and did not buy. Nothing else, ever — no broadcast, no status blast to this list, no birthday, no "win-back next year".
- The app **opens WhatsApp with a prefilled message**; the human presses send. There is no WhatsApp API, no delivery receipt, no automation ([ADR 0001](../adr/0001-dual-channel-notifications.md)). The app logs "contacted" when the staff taps, and the staff can undo it.
- **No message after 21:00.** Morning slot 09:30–12:00; the 48h clock can force a message in the late afternoon — that is acceptable before 19:00.
- Arabic script Darja by default; French when the customer spoke French or is older/formal. **Latin digits** (`48 ساعة`, `48 h`), no long MSA sentences, no emoji decoration.
- If the customer replies with a voice note, answer with a voice note. The owner's 20-second voice note beats any text template; the app can only open the chat, the owner does the rest.

**M1 — card link, same day (mandatory in the staff-keyed flow; optional if the customer scanned the poster themselves):**

> سلام {name}، {shop}. هاي بطاقتك VIP: {link}
> هديتك ({gift}) محجوزة باسمك حتى {expiry} — مع أول مرتبة ولا سرير.
> إذا حبيت نعاونك في المقاس ولا الصلابة، جاوبني هنا.

> Bonjour {name}, {shop}. Voici votre carte VIP : {link}
> Votre cadeau ({gift}) est réservé à votre nom jusqu'au {expiry} — avec votre premier matelas ou lit.
> Une question sur la taille ou le confort ? Répondez ici.

In the current QR-first build the visitor already lands on their card, so the owner's first message is M2, not M1. Keep M1 ready for the staff-keyed capture (the visitor gives the number at the counter; the card must then be delivered to them).

**M2 — 24h reminder, one only (recommended):**

> سلام {name}، باقي 24 ساعة على هديتك. {shop} — تحب نحجزولك وقت باش تجي تشوف المقاس؟ وإذا القرار مشترك، جيب معاك اللي يشاركك.

> Bonjour {name}, votre cadeau est encore réservé 24 h. {shop}. On vous garde un moment pour venir voir la taille ? Si la décision se partage, venez avec la personne concernée.

**M3 — optional, only if the person returned without buying:**

> سلام {name}، شفناك اليوم. الهدية باقية ليك حتى {expiry}. إذا حبيت نكملو على المقاس ولا الثمن، أنا هنا.

> Bonjour {name}, nous vous avons vu aujourd'hui. Votre cadeau reste réservé jusqu'au {expiry}. Si vous voulez avancer sur la taille ou le prix, je suis là.

**Voice note (owner, ~20 seconds, when the customer is warm):**

> «سلام {name}، أنا {owner} من {shop}. حبيت نطمن عليك برك — الهدية اللي حجزنالك باقية حتى {expiry}. إذا حبيت نعاونك في المقاس ولا التوصيل، أنا هنا، تفضل.»

> « Bonjour {name}, c'est {owner} de {shop}. Je voulais juste vérifier : votre cadeau est réservé jusqu'au {expiry}. Si je peux vous aider sur la taille ou la livraison, je suis là. »

**What the customer should do after the first message (M1 or M2):** pin/save the chat. One line at the counter when sending: «احفظ هذي المحادثة باش تلقى البطاقة» / « Enregistrez cette conversation pour retrouver la carte. » This is the honest substitute for a native Wallet pass — the card lives in the pinned chat (see [CORE.md](CORE.md) §6).

---

## 7. The physical kit (one QR, not a print project)

| Item | Quantity | Content |
| --- | --- | --- |
| A4 poster from the app's Poster screen | 2–3 copies | Offer title, subtitle, QR, "امسح وخذ هديتك 48 ساعة", shop WhatsApp number. One at the entrance, one at the counter, one spare |
| A5 counter stand | optional | A smaller copy of the same poster once the A4 is validated; do not design a second asset before the first works |
| Laminated staff cheat-sheet | 1 | §5 script + refusals + the one WhatsApp number |
| Care guide | 0 until printed | Do not promise it before it exists |
| Product QR tags | **0** | Killed in [CORE.md](CORE.md) §7 |

The QR points to the **production** claim URL. Printed QR codes cannot be changed: print once, from the stable domain, after setup is final. **This review's primary path is the staff-keyed capture on the counter phone; the QR is the fallback** for when the staff is busy or the customer prefers self-service. The current QR-first build is the capture risk flagged in [CORE.md](CORE.md) §12.1: without the staff ask, most visitors will not scan and the gift will not be offered.

---

## 8. Pre-launch checklist — what the owner must answer/provide

Nothing below is technical. If any line is unanswered, the offer does not launch.

1. **The gift**: name, real cost per unit, location, **≥30 units physically in the stockroom**, and who restocks at 10.
2. **The terms**: §4 approved in Arabic and French, and printed on the counter card.
3. **The one WhatsApp device**: which phone holds the shop number, who holds it at the counter, where it is charged overnight.
4. **The counter person by name**: trained with §5; the owner watches the first live capture.
5. **The follow-up owner by name**: who sends M2 (and M1 in the staff-keyed flow), from which phone, in which time slot; no messages after 21:00.
6. **The morning slot**: 15 minutes, 6 days a week, in the owner's calendar (Today screen).
7. **The real numbers**: average ticket and gross margin — used only for the weekly economics, never shown to customers.
8. **The discount answer**: §5, said out loud by the owner in front of staff, so the staff knows it is allowed to refuse.
9. **The test**: one test claim, one test return, one test outcome, together, before the first real customer.
10. **The paper fallback**: a notepad for names/phones on the day the app is down; entered within 24h and flagged as partial.

---

## 9. The 30-day operating agreement (one page, signed)

The offer only works if the shop does its part. This is the agreement, in plain terms:

- The shop asks **every serious visitor**, or ensures the named counter person does.
- The shop keeps **30 real gifts** and never promises what it does not have.
- The shop sends **M2** (and **M1** if it uses the staff-keyed capture) from **one** WhatsApp number, and records the outcome at the moment of the visit.
- The shop looks at **Today** 15 minutes each morning and at **the number** 10 minutes each Monday.
- The shop **never discounts on top of the gift** and never converts the gift into cash.
- The shop accepts that the app contains **no Wallet, no geofencing, no campaigns, no birthday/win-back**.
- We keep the app to **the two features** and keep it fast; we do not add sections.
- **Break clause:** if capture is below 2/day for two consecutive weeks, either side may stop, without blame and without a new feature.

The signed copy lives with the printed counter card.

---

## 10. Failure modes and the fix

| Failure | Signal | Fix |
| --- | --- | --- |
| Gift runs out mid-promise | Staff ask "do we still have the gift?" | Stop pitching at 10 units; never promise "subject to availability" as an excuse |
| Gift treated as a discount | Customer asks "how much do you take off instead?" | The §5 refusal; the terms; staff never offers both |
| Staff gives the gift without a purchase | Stock falls faster than `gift used` outcomes | Weekly stock vs app count; the gift is a stock item, the gap is the alarm |
| Wrong number | Message bounces / customer reached through another phone | Read the number back at capture; verify WhatsApp; mark `wrong_number` |
| The 48h is too short | Many day-3 returns observed | Do not change the promise mid-test; note it and revisit after 100 claims |
| Owner discounts anyway | Margin drops, offer loses meaning | Reduce the gift, not the discount; the discount is the thing that cannot come back |
| Customer returns on day 3 demanding the gift | Confusion at the counter | Staff: «الحجز كمل، بصح نشوفو واش نقدر نديرو» — owner's discretion, no punishment, no fake reset |
| Owner starts asking for points/broadcast/birthday again | Feature requests in week 2 | Point to [CORE.md](CORE.md) §7 and the 30-day gate: nothing is added until the loop holds ≥20% for 4 weeks |
| WhatsApp account blocked/reported | Messages fail from the shop number | No broadcasts ever; low volume, one-to-one only; a second number is a last resort and must not split threads |

---

## 11. The offer's own kill list

- Discounts, cash-backs, coupons, "value in DA" anchors that are not real catalog prices.
- A free gift for a visit without purchase; a second gift; a gift + discount.
- Points, tiers, referrals, birthday gifts, care reminders, win-back.
- Broadcasts, WhatsApp Status blasts to this list, push campaigns.
- "Free delivery" presented as a new gift when it is already an advertised term.
- Any urgency that is not the real 48h: "price increases", "last piece", "offer ends tonight".
- Any medical, warranty, refund or sleep-trial promise (claims register in [docs/COPY.md](../COPY.md)).

---

## 12. What we tell the owner about the video (one minute, before setup)

> «الفيديو اللي شفتو يبيع حاجة أخرى: زبون يشتري كل شهر. حنا نبيعو مرتبة كل 7 سنين. اللي يخدم هنا هو الزيارة الثانية: الزبون يخرج، نبعثولو رسالة وحدة، يرجع في 48 ساعة — والهدية هي السبب باش يرجع. ما كانش Wallet، ما كانش تنبيه بالبلاصة، ما كانش حملات. بطاقة على واتساب، وهدية حقيقية في المخزن، ورقم واحد تشوفو كل صباح.»

> « La vidéo décrit un client qui achète tous les mois. Ici, on vend un matelas tous les sept ans. Ce qui marche, c'est la deuxième visite : le client repart, on lui envoie un message, il revient sous 48 h — le cadeau est la raison de revenir. Pas de Wallet, pas de géolocalisation, pas de campagnes. Une carte sur WhatsApp, un vrai cadeau en stock, et un seul chiffre à regarder chaque matin. »

If he insists on the video's promises, say once, clearly, that this project cannot deliver them at $0 — and do not ship a lie to keep the project.

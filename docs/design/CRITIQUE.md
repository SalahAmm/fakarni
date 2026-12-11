# CRITIQUE — MyLife VIP / Fakarni vs. the one-loop, two-feature decision

**Date:** 2026-12-11 (Africa/Algiers) · **Repo:** `D:\fakarni` @ `focus/vip-loop` (HEAD `b51f8f8` + working tree) · **Live:** https://fakarni-gray.vercel.app/ar

This is a destructive review. It assumes the owner's decision is final: **one loop (walk-in → 48h VIP pass → return) and two features (customer pass, owner Today/Follow-Up/Redemption).** Everything else is supposed to be removed or hidden. The current product is measured against that, not against itself.

---

## 0. Method, evidence, limits

- Read: `AGENTS.md`, `DESIGN.md`, `GLOSSARY.md`, `docs/COPY.md`, `docs/QA.md`, `docs/PERFORMANCE.md`, router tree, every customer page, admin layout/nav/dashboard/follow-ups/scan/settings/setup, auth/session, PWA manifest + service worker, i18n dictionaries.
- Inspected the seven supplied screenshots in `docs/screenshots/`.
- Captured 20 fresh live screenshots + DOM measurements with Playwright at **390×844**, **320×844**, **1440×900**, AR and FR, plus an offline reload. Evidence in [`docs/design/evidence/`](evidence/), raw numbers in [`live-measurements.json`](evidence/live-measurements.json).
- **Evidence baseline:** the findings describe the **shipped product** — the seven supplied screenshots and the live deployment — plus the code at HEAD `b51f8f8`. While this review was being written, the implementation team began rewriting the working tree (catalog/product/broadcast/posters/admin-nav deleted, `today`/outcomes/counter components added), so file:line references point at HEAD and screenshots, not at a moving working tree.
- **Limits, stated plainly:** I do not have the owner PIN, so I could not enter `/admin` on the live deployment. Admin findings rely on the supplied `admin-dashboard-ar.png` plus HEAD code. I did not create a claim on the live database, so the card screen evidence is the supplied `card-ar-mobile.png`; live `/ar/card` only shows the recovery form.

Severity: **P0** blocks or corrupts the one loop; **P1** severe friction, dead end, or trust damage in a primary flow; **P2** real quality defect a user will feel; **P3** polish or inconsistency.

### Slop scorecard

| Measurement | Value | Where |
| --- | --- | --- |
| App is a marketing page by default | Home is **5,062 px** at 390×844 = **6.0 screens**; footer starts at **4,468 px** | [live-home-ar-full.png](evidence/live-home-ar-full.png), `live-measurements.json` |
| Installed app start URL | `start_url: "/ar"` → the 5,062 px landing page, not the card | `app/manifest.ts` |
| Home interactive weight | **31 links, 0 buttons**; **14** targets under 44 px | `live-home-ar-390x844` |
| Catalog (feature being removed) | **17,449 px = 20.7 screens**, 38 products, 58 links | [live-catalog-ar-390x844.png](evidence/live-catalog-ar-390x844.png) |
| Admin top-level destinations | **8** in a hidden-scrollbar horizontal strip; clipped mid-word at 446 px ("الك") | [admin-dashboard-ar.png](../screenshots/admin-dashboard-ar.png) |
| Same rounded-card recipe (rounded + 1 px border + card surface) | **58** occurrences in store/admin TSX | `app/**`, `components/store/**`, `components/admin/**` |
| Tracked all-caps eyebrow on Arabic | `letter-spacing: 2.16px` on 12 px Arabic ("التشكيلة", "زورنا في المعرض") | computed live |
| "VIP" occurrences in Arabic copy | **17** (in ≈399 string keys) | `lib/i18n/ar.ts` |
| Loading states | **0** `loading.tsx` files across 20 routes | `app/**` |
| Customer action at first load of the claim page | **none** — first field top = **850 px** on an 844 px screen | [live-claim-ar-390x844.png](evidence/live-claim-ar-390x844.png) |
| Owner entry point | one footer link at **4,468 px** ("دخول الفريق") | `components/store/store-footer.tsx:70` |
| Page titles on Arabic pages | `Carte VIP`, `Connexion équipe`, `Hors ligne`, `Confidentialité` | live `document.title` |
| 404 | Next.js default: **"404 — This page could not be found."**, English, white, no links | [live-notfound-ar-390x844.png](evidence/live-notfound-ar-390x844.png) |

---

## 1. Verdict

This is **a warm-cream marketing website with a loyalty SaaS bolted into the footer**, not a two-feature utility. The walk-in loop it was built to run is the fifth thing a visitor can do, and the owner's loop does not exist as a list at all — the "follow-up queue" is a by-product of a cron job that the owner's own dashboard says has never run ("آخر تشغيل تلقائي: ما زال").

The owner has cut the product to one loop and two features. The UI has not been cut. As shipped it still asks the customer to browse 38 mattress SKUs, carry points and a referral code, install a PWA, enable browser notifications, and read a four-column website footer; and it asks the owner to read a 5-box KPI dashboard, pick one of eight destinations, and operate a five-form customer panel. Both audiences are being served the old product with the new decision living only in a planning document.

Three things are load-bearing and all three are broken:

1. **The claim page hides its form.** The first input is 6 px below the 844 px fold. A walk-in standing at the counter sees sales copy and no field.
2. **The card is not the gift.** The customer's VIP card face is points + referral code + `#TOKEN`; the 48-hour gift they claimed is a small cream box further down the page, surrounded by push-permission failure, an install banner, and a referral share button.
3. **"Today" does not exist.** The only follow-up list selects queued notification rows (`lib/db/queries/followups.ts:48-53`), not the visitors whose gift expires today. With 2 active visitors, the owner's dashboard reads "قائمة المتابعة 0 نشطة" and "آخر تشغيل تلقائي: ما زال".

---

## 2. Findings

### A. Product shape: overbuilt surface, website chrome instead of an app

**A1 · P0 · The installed app opens on a marketing landing page**
- **Evidence:** [live-home-ar-390x844.png](evidence/live-home-ar-390x844.png) · [live-home-ar-full.png](evidence/live-home-ar-full.png) · `start_url: "/ar"` in `app/manifest.ts:10`. Measured: 5,062 px, 31 links, 0 buttons, footer at 4,468 px; at the 844 px fold only the origin badge, headline, sub, two CTAs, three trust pills and the first 89 px of the offer card are visible (offer heading top = 755 px).
- **Wrong:** A person who installs the PWA to keep their gift opens a six-screen brochure. Their card is a 38 px-high pill in the header. The app's first screen is a hero, a trust strip, a product grid, a "how it works" section, a category list, a proof card, a showroom block, a closing CTA, and a website footer.
- **Hurts:** the walk-in customer who needs one screen at the counter; the shop, because installs convert to nothing.
- **Business impact:** every installed icon is a chance to lose the customer in marketing. The 48h deadline — the only real urgency in the offer — is only reachable by scrolling a six-screen brochure.
- **Correct:** installed start = purpose screen. New user → claim screen (2 fields). Returning customer → card. Owner → Today. Marketing page is a separate, uninstalled web surface, or deleted entirely.

**A2 · P0 · No native app frame: no tab bar, no app navigation, no safe areas**
- **Evidence:** [live-home-ar-390x844.png](evidence/live-home-ar-390x844.png), [live-card-recover-ar-390x844.png](evidence/live-card-recover-ar-390x844.png), `app/[locale]/(store)/layout.tsx:28-33` (header + main + footer, nothing else). `globals.css:279-281` defines a `.safe-bottom` utility that no TSX imports. Sticky header is 65 px of website chrome on every customer screen.
- **Wrong:** Navigation is: brand + language pill + "بطاقتي" pill in a 65 px sticky bar, a "رجوع للمتجر" text link at the top of the card page, and a footer. There is no persistent, thumb-reachable navigation, no state for which surface you are on, no home-indicator inset, no `overscroll-behavior` containment (`auto` on html/body — measured).
- **Hurts:** every customer. On a phone, the top-left/right corners are the hardest place to reach; the bottom third of the screen — where a thumb lives — is reserved for a website footer.
- **Business impact:** the app reads as a mobile site (because it is), so it will not be opened twice. "Native feel" cannot be retrofitted with a manifest `display: standalone`.
- **Correct:** one shell, max 3 bottom tabs (بطاقتي · اليوم · المزيد), 56 px touch rows, `padding-bottom: env(safe-area-inset-bottom)` on the tab bar, no header nav links, no footer inside the app, deliberate transitions between two screens.

**A3 · P0 · Owner surface is an eight-destination admin, not a Today list**
- **Evidence:** [admin-dashboard-ar.png](../screenshots/admin-dashboard-ar.png) shows the nav strip ending in a clipped "الك"; `components/admin/admin-nav.tsx:19-28` (8 items) rendered in `overflow-x-auto` + `no-scrollbar` (`admin-nav.tsx:40`). 11 admin routes exist.
- **Wrong:** A shop owner standing at a counter has to choose among: نظرة عامة، الماسح، العملاء، المتابعة، الكتالوج، الإشعارات، البوسترات، الإعدادات. The most important sentence in the product — "call these five people today" — is a sub-row on the dashboard, below a chart. The nav itself is clipped mid-word with the scrollbar hidden, so there is no affordance that more items exist.
- **Hurts:** the owner and any staff member using the counter phone.
- **Business impact:** the loop depends on manual calls; every extra tap between opening the app and WhatsApp is a lost call. An owner who cannot see his list in one screen stops using the tool.
- **Correct:** the admin app is the Today screen. One list, one screen, one primary action per row. Everything else moves to a single "المزيد/الإعدادات" sheet. Two destinations max.

**A4 · P1 · The kill list is still fully shipped and interlinked**
- **Evidence:** catalog 17,449 px ([live-catalog-ar-390x844.png](evidence/live-catalog-ar-390x844.png)); 38-product import is default-checked in setup (`components/admin/setup-form.tsx:274-280`); dashboard chart + KPIs (`app/[locale]/admin/(protected)/page.tsx:56-101`); broadcasts/posters/exports/points/referrals/birthday/care routes exist; home primary CTA "شوف المراتب والأسرّة" (`app/[locale]/(store)/page.tsx:70-75`).
- **Wrong:** The product being removed is still the product. The second-largest CTA on the home page points at the catalog; setup creates 38 products; the card shows points and referrals; the admin has a poster studio and broadcast composer.
- **Hurts:** everyone. The owner's attention, the customer's cognitive load, the team's maintenance and perf budget.
- **Business impact:** every removed feature still consumes a first-load JS budget, a translation surface, a route, and — worst — the customer's first impression of what this app is for.
- **Correct:** delete routes, strings, schema reads and nav entries in one cut. Nothing on a shipped screen may reference a feature that is "being removed"; hide is not enough because the URL and the copy remain.

**A5 · P1 · Website footer on every customer screen, including the claim form**
- **Evidence:** [live-claim-ar-full.png](evidence/live-claim-ar-full.png) (footer starts at 1,519 px, height 594 px), [live-card-recover-ar-390x844.png](evidence/live-card-recover-ar-390x844.png) (footer starts at **597 px**, i.e. on the first screen), `components/store/store-footer.tsx` (4 columns, 10 links, copyright, "مدعوم من فكّاني").
- **Wrong:** A four-column site footer with the owner login, privacy, catalog, card, claim, WhatsApp, phone, map, copyright and vendor credit sits under every customer screen. On the recovery screen it is visible before the user has typed anything.
- **Hurts:** the customer (noise, wrong affordances), the owner (his staff login is a public footer link), the shop (vendor credit "مدعوم من فكّاني" under a customer-facing luxury card).
- **Business impact:** the footer is the single strongest "this is a website" signal and it is on the two screens that must feel like an app.
- **Correct:** in-app shell has no footer. Legal/help live behind a "…" or a settings tab. The owner entry is not a footer link (see E1).

**A6 · P1 · Browser install/push prompts are rendered as content inside the card**
- **Evidence:** [card-ar-mobile.png](../screenshots/card-ar-mobile.png): the card column contains, in order, the VIP card, gift voucher, an "الإشعارات ممنوعة من المتصفح" panel, referral code, share buttons, "مسح البطاقة من هذا الجهاز", then an install/permission explainer card. `components/store/push-opt-in.tsx:140-150`, `components/store/install-guide.tsx:73-104`.
- **Wrong:** Two browser-permission modules are permanent page content. The denied-push module tells the customer to open browser settings — a menu that does not exist inside an installed standalone PWA. The install module asks the customer to install the app they may already be using.
- **Hurts:** the customer, who is told the shop's card is broken by a browser, and cannot fix it.
- **Business impact:** the only screen that must feel trustworthy reads as an error report. Notification permission is an optimization; it is being sold as a feature.
- **Correct:** remove both from the card. If push is desired, it is a single, skippable sheet asked once after a first successful redemption, never a permanent panel, and never with browser-instruction copy. In an installed PWA, "المتصفح" must not appear at all.

**A7 · P2 · Internal identifiers are shown as product chrome**
- **Evidence:** [card-ar-mobile.png](../screenshots/card-ar-mobile.png): footer of the dark card shows `#VISITO`/`#XXXXXX` and "عضو من 2026/12/10"; `app/[locale]/(store)/card/[token]/page.tsx:118` prints `#{customer.publicToken.slice(0, 6)}`.
- **Wrong:** A truncated random token is displayed as if it were a membership number, in Latin, at 10 px. It has no meaning to the customer, no meaning to staff (they scan), and it is not stable if the token is rotated.
- **Hurts:** the customer (jargon), the shop (support calls "what is my number?").
- **Business impact:** none positive; another "system" signal on a card that should carry the gift.
- **Correct:** remove the token fragment. If an ID is needed at the counter, it is the staff view, not the customer card.

**A8 · P2 · Two codes on one card, and the customer cannot know which to show**
- **Evidence:** [card-ar-mobile.png](../screenshots/card-ar-mobile.png): voucher code `VIP-VT466F` (terracotta chip) and referral code `AMINA7` (large boxed code) plus the token fragment.
- **Wrong:** Three identifiers on one screen with no instruction hierarchy. The copy that explains them (`dict.card.scanHint`: "الفريق يمسح QR باش يشوف نقاطك وهداياك") is about points and gifts, and it is in 11 px at the bottom.
- **Hurts:** the customer at the counter ("do I give him this code?"), the staff (which field to type).
- **Business impact:** slows the one moment the app exists for; invites human error in redemption.
- **Correct:** one artifact on the card — the QR — and one sentence: "ورّي هذا للفريق". Voucher code only in the staff panel.

### B. AI-slop: the visual system is the default generated "warm premium" kit

**B1 · P1 · The palette and card kit are the exact AI-slop defaults, and DESIGN.md codifies them**
- **Evidence:** `globals.css:145-192`: `--background:#faf6f0`, `--brand:#a9502b` terracotta, `--primary:#2f4036` olive, `--gold:#b9894a`, `--card:#fffdf9`; 58 rounded-card blocks; 10 terracotta CTAs; `DESIGN.md` literally names the direction "Warm Algerian premium" and prescribes big radii, gold details, and a warm SVG illustration.
- **Wrong:** Cream ground + terracotta button + olive block + gold accent is the palette of every generated "artisan" landing page. Layered on top: every section is a rounded rectangle with a 1 px beige border, identical shadow-xs, and 10–12 px tracked eyebrow. There is no photography, no real product, no shop, no owner, no Algerian visual language — only the palette's suggestion of one.
- **Hurts:** the customer (it reads as a generic promo site, not a shop), the owner (it does not look like his showroom), the pitch (it looks like a template, which undermines the "real shop, real offer" claim).
- **Business impact:** a mattress is bought on trust and on seeing the thing. A card-shaped template with no mattress photo cannot sell a 47,000 DA object, and it makes the 48h gift feel like a funnel.
- **Correct:** replace the system wholesale (a separate direction doc is in progress). Concrete constraints: real showroom/gift photography or no imagery at all; one artwork-level color decision, not four pastel tokens; no rounded-card as the only composition; a type scale that belongs to a mattress workshop (massive model naming, honest labels), not to a SaaS hero.

**B2 · P1 · Placeholder product art sold as product**
- **Evidence:** [live-product-ar-390x844.png](evidence/live-product-ar-390x844.png) and [home-ar-mobile.png](../screenshots/home-ar-mobile.png): every product is a beige gradient rectangle with a giant letter (م / ب / ل / ف) inside a pill reading "MATELAS" / "LIT" / "Accessoire". Source: `components/store/product-art.tsx` (two gradients + initials). `DESIGN.md:9` bans "gradients as decoration" and `DESIGN.md:10` promises "a warm SVG mattress/bed/accessory illustration" — the implementation does neither; it renders a letter.
- **Wrong:** A mattress shop where all 38 mattresses look identical and show only the product name's first letter. This is not a fallback for missing photos; it is the shipped default, and it is the largest element on the product page (4:3, 453 px tall on mobile).
- **Who it hurts:** the customer (cannot tell products apart, cannot judge), the owner (his catalog's real Drahmi photos were never imported).
- **Business impact:** a customer cannot choose a mattress from a letter. This is the single most expensive placeholder in the app: it makes the product pages worthless while still consuming 453 px of the first screen.
- **Correct:** in the two-feature cut, delete product pages and this component. If any product context survives (e.g., "which model did you try?" in the owner's outcome sheet), it uses a real photo or text only. Never a generated illustration pretending to be a product.

**B3 · P1 · Tracked, all-caps eyebrow labels on Arabic**
- **Evidence:** computed live: "التشكيلة" at 12 px with `letter-spacing: 2.16px`; "زورنا في المعرض" 12 px/2.16 px; "MyLife VIP · الجزائر" 11 px/0.275 px. Source: `components/store/trust.tsx:58,90`, `components/store/offer-card.tsx` etc. (`.tracking-[0.18em]` + `uppercase` on Arabic strings).
- **Wrong:** Letter-spacing on Arabic breaks the cursive joins that are the script's typographic identity; `uppercase` is meaningless for Arabic. The result reads as machine-generated — a Latin landing-page eyebrow applied to Darja. Nothing else in the app justifies why a section label should be spread out.
- **Hurts:** the Algerian reader, whose language looks wrong on the shop's own card.
- **Business impact:** Arabic-first is a stated product requirement; this is the most visible violation, and it appears on every section of the one page every customer sees.
- **Correct:** zero letter-spacing on any Arabic node (test: computed `letter-spacing` must be `normal` on every element whose text contains Arabic). Section labels are normal Arabic at a readable size with a real hierarchy, or they do not exist.

**B4 · P1 · Identical grids and identical cards everywhere**
- **Evidence:** [home-ar-mobile.png](../screenshots/home-ar-mobile.png): 3 equal product cards, 3 equal numbered step cards, 3 identical category rows, 3 identical trust pills, 1 gold proof card; [admin-dashboard-ar.png](../screenshots/admin-dashboard-ar.png): 5 identical KPI boxes (2+2+1 orphan) + one chart + 3 identical nav rows; [live-catalog-ar-390x844.png](evidence/live-catalog-ar-390x844.png): 38 identical cards.
- **Wrong:** The composition is a repeated recipe — rounded box, 1 px border, icon top-left, 12 px label, 24 px number. Every section has the same weight, so nothing has hierarchy. The odd orphaned fifth KPI (2-column grid with 5 items) is the tell that the grid is a template rather than a decision.
- **Hurts:** both audiences; nothing tells the eye what matters.
- **Business impact:** a page where everything is a card is a page with no primary action. For a two-action product, uniform grids actively hide the two actions.
- **Correct:** exactly one primary object per screen with real scale contrast (e.g. the gift, the expiry, the QR). Secondary information is text/rows, not boxes. Remove the numbered-step section and the category grid entirely.

**B5 · P1 · Generic KPI dashboard that reports the wrong things and hides the action**
- **Evidence:** [admin-dashboard-ar.png](../screenshots/admin-dashboard-ar.png): five KPI cards "زوار 48 ساعة 2 / زوار تحولوا لعملاء 2 / مشتركو الإشعارات 0 / طلبات من الإحالة 0 / بدون إشعارات 4"; a 14-day dual-bar chart with 9 px labels and no axis values; "قائمة المتابعة 0 نشطة"; "آخر تشغيل تلقائي: ما زال"; "استوديو البوسترات" given equal space to the follow-up queue.
- **Wrong:** A SaaS analytics wall for a shop with two visitors. "بدون إشعارات 4" is a metric of a feature being removed. The chart's numbers (`قيمة الطلبات المسجلة 108 000 دج`, `المدفوع 75 000 دج`) are unrelated to the owner's next hour. Mislabeled as well: `activeVisitors` counts active visitor *vouchers* (`lib/db/queries/admin.ts:133-135`), and "آخر الزوار" includes buyers (`getRecentClaims`). The one action that matters — call a person — is a sub-row.
- **Hurts:** the owner, who is shown vanity metrics instead of his worklist; he cannot answer "who do I call now?" from this screen.
- **Business impact:** the owner opens the app, sees numbers that do not change, and stops opening it. The loop is lost at 9 a.m.
- **Correct:** delete the chart and four of five KPIs. The first screen is the list: name, gift status, hours left, one action. One numeric line at most ("5 يلزمهم اتصال اليوم · 2 هدايا تنتهي اليوم").

**B6 · P2 · Fake-premium naming wrapped around a pillow**
- **Evidence:** COPY.md value stack; i18n: "ليلة هنية VIP", "بطاقة VIP", "زائر VIP", "عميل VIP" (17 "VIP" strings); [card-ar-mobile.png](../screenshots/card-ar-mobile.png) gold-bordered gift card, gold stage pill, gold "48" chip, glow blob; the actual gift is "وسادة مريحة" subject to stock.
- **Wrong:** The visual and verbal regime promises a premium membership ("VIP night", gold, "بطاقة") and delivers a pillow with a purchase condition. There is no VIP benefit in the app: no priority, no price, no service difference — only a gift that is already a bonus under COPY.md's own register.
- **Hurts:** the customer at the counter ("this is the VIP night?") and the owner, who has to explain the gap in person.
- **Business impact:** over-naming converts a genuine bonus into a perceived bait-and-switch. In a cash, walk-in, reputation-driven market this is the most expensive kind of copy error.
- **Correct:** name the thing that exists: "هدية الزيارة: وسادة" + "محجوزة باسمك 48 ساعة". Remove VIP from the customer's vocabulary; keep it nowhere, or as the shop's own internal name only. Remove gold as a status signal.

**B7 · P2 · The "48" badge looks like a live countdown and is not one**
- **Evidence:** [home-ar-390x844.png](evidence/live-home-ar-390x844.png), offer card: circular "48 ساعة" badge. Source `components/store/offer-card.tsx:37-44` renders `settings.voucherHours` — a static number, never counting.
- **Wrong:** It is styled as a timer (numeric, circled, badge-like) beside a card that talks about a 48h reservation, so it reads as "time remaining". It is a constant.
- **Hurts:** the customer, who cannot tell whether the clock is running; the offer's honesty claim ("real urgency, no fake countdown" in COPY.md).
- **Business impact:** the only legitimate urgency in the product is the real voucher expiry, and it is diluted by a decorative fake one.
- **Correct:** the offer explains the rule in text ("48 ساعة"); the only numeric timer lives on the card, next to the customer's own voucher, and counts down to a named absolute time.

**B8 · P2 · Proof is badges, not proof**
- **Evidence:** [live-home-ar-390x844.png](evidence/live-home-ar-390x844.png): "4.9 ★ · 5000+ عميل جزائري" as one of three identical trust pills; [home-ar-mobile.png](../screenshots/home-ar-mobile.png): a gold "ثقة العملاء" card repeating it with a "شوف التقييمات على Google" text link; the rating is also in the plain-text footer of the testimonial-less page.
- **Wrong:** "4.9 / 5000+" is presented as the shop's own claim on a gold card with a Unicode star. There is no review text, no reviewer identity, no customer photo, no date, and the Google link goes to a map listing rather than to reviews. COPY.md gates these numbers on owner confirmation, but confirmation in a settings screen is not proof to a customer.
- **Hurts:** the customer deciding whether to trust a 47,000 DA purchase; the owner if a competitor disputes it.
- **Business impact:** an unverifiable rating badge is worth less than nothing in a referral market; it is the kind of claim that gets screenshotted and mocked.
- **Correct:** one proof element, real: a named Google reviews link with the rating rendered as a link ("4.9 على Google — اقرأ التقييمات"), or 2–3 real short quotes with first names and the model bought. No badge, no gold, no Unicode star.

**B9 · P3 · Decorative depth and radius inflation**
- **Evidence:** `components/store/offer-card.tsx:22-23` (rounded 1.75rem + `blur-2xl` gold blob), `card/[token]/page.tsx:61-62` (same recipe), `utils` radii up to `--radius-4xl`; `shadow-xs/sm` on nearly every card.
- **Wrong:** Blurred glow blobs, oversized radii, and soft shadows are decoration standing in for hierarchy. They also cost paint on low-end phones.
- **Hurts:** perceived quality; performance on the mid-range Android most customers use.
- **Business impact:** none positive; it makes the product look like a template and adds rendering work.
- **Correct:** flat surfaces, one radius scale, shadows only for real elevation (sheet/tab bar), zero blur glows.

**B10 · P3 · "MY LIFE VIP" Latin lockup in Arabic screens**
- **Evidence:** [live-claim-ar-390x844.png](evidence/live-claim-ar-390x844.png) and [live-admin-login-ar-390x844.png](evidence/live-admin-login-ar-390x844.png): tracked Latin eyebrow above 30 px Arabic headlines; [setup-live.png](../screenshots/setup-live.png): same.
- **Wrong:** The brand lockup is a Latin tracked label on every Arabic screen, including the owner's admin header and the setup wizard, while the product is marketed as Arabic-first.
- **Hurts:** Arabic readers; reads as a third-party plugin header rather than the shop.
- **Business impact:** undermines the "this is our shop's app" feeling that installs and return visits depend on.
- **Correct:** bilingual lockup with the Arabic shop name as the only brand on screen; Latin allowed only inside LTR-isolated values (phone, codes).

### C. Customer claim and card flow

**C1 · P0 · The claim form is below the fold — the first field is at y=850 on an 844 px screen**
- **Evidence:** [live-claim-ar-390x844.png](evidence/live-claim-ar-390x844.png); measured: name input top **850 px**, phone **944 px**, checkbox **1,121 px**, submit **1,262 px**, footer **1,519 px** (`live-measurements.json`). The first screen contains: tracked eyebrow, 30 px headline, subtitle, offer card with 3 bullets and terms, a second trust card, a third "شروط الهدية" card. Source order: `app/[locale]/(store)/claim/page.tsx:61-129`.
- **Wrong:** A page titled "خذ بطاقتك VIP في **10 ثواني**" shows zero input for the first screen. To claim, a walk-in must scroll ~1.5 screens past four marketing blocks. On a 320 px phone it is worse. The layout is a two-column desktop grid (`lg:grid-cols-[0.9fr_1.1fr]`) collapsed to one column, which puts the sales column above the form.
- **Hurts:** the walk-in customer, who was handed a phone or scanned a QR at the counter and has 15 seconds of attention; the staff who must explain "scroll down".
- **Business impact:** every scroll barrier loses claims. The claim is the only entry to the loop; this is the single highest-leverage layout bug in the app.
- **Correct:** one purpose screen: shop name (small), "هديتك: وسادة — محجوزة 48 ساعة" (2 lines), name field, phone field, one 56 px button. First field inside the first viewport at 390×844 and at 320×844. Terms as a single tap-target line under the button, not a card stack. No offer bullets, no trust cards, no footer.

**C2 · P0 · The claim sells the wrong object ("بطاقة VIP") instead of the gift**
- **Evidence:** claim H1 "خذ بطاقتك VIP في 10 ثواني"; CTA "احجز بطاقتي VIP"; title metadata `Carte VIP`; the gift value appears only inside the offer card as a bullet. [live-claim-ar-390x844.png](evidence/live-claim-ar-390x844.png).
- **Wrong:** The owner's decision is a walk-in **gift** pass. The claim frames a loyalty card. A customer who does not want a loyalty program has no reason to give a phone number. Nothing in the claim states the gift in the headline, and nothing states what happens after (bring it back, show it at the counter).
- **Hurts:** the customer (unclear value), the owner (claims without intent to return).
- **Business impact:** claims are the loop's input; if the value proposition is a points card in a market that does not trust points, conversion and return both drop.
- **Correct:** H1 = the gift and the deadline ("خذ هديتك — محجوزة 48 ساعة"). Sub = what it is and what it costs ("اسم ورقم هاتف فقط"). The word "VIP" does not appear.

**C3 · P0 · The card face is a points/referral card, not the 48h gift**
- **Evidence:** [card-ar-mobile.png](../screenshots/card-ar-mobile.png): the dark card shows name, phone, QR, **"نقاطك 0 نقطة"**, **"كود الإحالة AMINA7"**, `#TOKEN`, "عضو من". The gift and its countdown are in a separate cream section below. Source: `app/[locale]/(store)/card/[token]/page.tsx:83-100` (points + referral tiles hardcoded, no conditional).
- **Wrong:** The two largest stat tiles on the card are features being deleted; both read zero/irrelevant for a new customer (0 points; a referral code they did not ask for). The card face — the object the customer screenshots and the staff scans — carries a loyalty program, while the gift and countdown sit in a separate cream block underneath. On the supplied screenshot the dark card alone occupies roughly the top third of the page; points and referral are what the card *is*.
- **Hurts:** the customer (cannot tell what they have), the staff (the customer shows a points card and asks "where's the gift?").
- **Business impact:** the return visit depends on the customer remembering a gift and a deadline. The current card actively trains them to remember points instead — which are being removed, so the memory is worthless.
- **Correct:** card = identity + gift + deadline + QR. Name, phone (small), QR (large), "هديتك: وسادة — باقي 40 ساعة حتى 12/12 18:00", one action "ورّيها للفريق". Nothing else. Points/referral/birthday removed from both data flow and UI.

**C4 · P1 · "الإشعارات ممنوعة من المتصفح" is a permanent error panel in the middle of the card**
- **Evidence:** [card-ar-mobile.png](../screenshots/card-ar-mobile.png): a bordered block between the gift and the referral code with bell-off icon and instructions to open browser settings. Source: `components/store/push-opt-in.tsx:140-150`; copy `lib/i18n/ar.ts:173-174`.
- **Wrong:** A permission failure is rendered as first-class content with browser jargon ("المتصفح") on a product that is installed as an app, where that setting does not exist. There is no dismiss, no "later", no explanation of what the customer loses (nothing important). It appears for the most common Android state (permission denied once → forever denied without settings).
- **Hurts:** the customer, who is told something is wrong and cannot fix it; the shop, whose card looks broken.
- **Business impact:** the first thing under the gift is a failure message. This is the exact opposite of the trust the loop needs; it is also a support call waiting to happen.
- **Correct:** never render permission errors. Push is optional; if denied, drop the topic silently. If a reminder is promised, it is WhatsApp, sent by the shop.

**C5 · P1 · Recovery is a phone lookup that looks like a secure login**
- **Evidence:** [live-card-recover-ar-390x844.png](evidence/live-card-recover-ar-390x844.png): "استرجع بطاقتك" + phone + terracotta "دخل لبطاقتي" + "احجز بطاقتي VIP", inside a browser card, footer at 597 px. Source `app/[locale]/(store)/card/page.tsx`, `lib/actions/claim.ts` `recoverAction`.
- **Wrong:** Anyone who knows a phone number can open that customer's card, gift and (until removed) points. The UI presents it as a login ("دخل لبطاقتي", session-long access, 180-day customer cookie) with no OTP, no confirmation, no expiry of the browser session, and no distinction from the claim. The "card" route is both "my card" and "someone's card" depending on state.
- **Hurts:** the customer (their gift is claimable by anyone with their number), the owner (a gift redeemed by the wrong person is a loss and a scene at the counter).
- **Business impact:** in a small community, phone numbers are semi-public. The recovery trade-off was accepted in ADR 0002 for convenience, but the UI must not present it as authenticated access.
- **Correct:** keep phone-only recovery only if it is explicitly framed as "افتح بطاقتك المؤقتة" with a one-time session and a visible "هذا الجهاز" state; never a green "login". Prefer the in-store QR as the recovery path ("الفريق يفتح لك بطاقتك بالمسح"). Do not store a 180-day cookie for a phone-only lookup.

**C6 · P1 · No counter mode: the QR is 96 px and the primary action is a referral share**
- **Evidence:** [card-ar-mobile.png](../screenshots/card-ar-mobile.png): QR is `size-24` (96 px) at mobile; the card's most prominent button is terracotta "شارك على واتساب". Source: `card/[token]/page.tsx:102-107` (QR tile), `components/store/card-actions.tsx:97-116` (share + message).
- **Wrong:** The only moment the customer holds the phone up is redemption, but there is no full-screen, high-contrast, brightness-raised QR. The QR competes with the share button and sits in a 96 px box on a dark card next to a white tile — marginal for a cheap shop camera at 30–40 cm. Referral is being removed and is still the loudest action.
- **Hurts:** the customer and the staff at the counter (failed scans, typing a phone number, queues).
- **Business impact:** a failed scan at the counter is the most visible failure of the whole system and it happens in front of other customers.
- **Correct:** tap the QR (or a "ورّيها" button) → dedicated screen: maximum-size QR, gift name, expiry, customer name, screen brightness up, no nav. Back gesture returns. Scanning is the primary path; phone lookup is the fallback in the owner's app, not the customer's.

**C7 · P1 · Countdown shows only "باقي 40 ساعة" — no absolute expiry**
- **Evidence:** [card-ar-mobile.png](../screenshots/card-ar-mobile.png); `remainingHoursLabel` (`lib/domain/time.ts:126-139`) returns hours or minutes only; `Countdown` re-renders with hours.
- **Wrong:** A customer cannot plan ("40 hours from when?"). The nearest absolute time is nowhere on the card; the gift's validity is a floating number that also updates to "1 ساعة" at the end. Meanwhile the offer's badge outside says a static "48".
- **Hurts:** the customer deciding whether to come back tomorrow morning or tonight.
- **Business impact:** the loop is "return within 48h". An ambiguous clock pushes returns into the last hour, where the shop queue and the customer's memory defeat it.
- **Correct:** show both: "باقي 40 ساعة · تنتهي 12/12 على 18:00" with the absolute local time in `Africa/Algiers`, and a clear expired state ("انتهت — عندك هدية جديدة إذا جيت اليوم"? no; just "انتهت" + one action to contact).

**C8 · P2 · Two consent models, one checkbox, none required**
- **Evidence:** [live-claim-ar-full.png](evidence/live-claim-ar-full.png): unchecked consent box "نوافق على تواصل المتجر..." and under it "بالمتابعة، تقبل شروط الهدية · سياسة الخصوصية". Source: `components/store/claim-form.tsx:159-177` (checkbox not `required`), `lib/actions/claim.ts` schema accepts `consent: false`.
- **Wrong:** The checkbox is marketing contact consent (optional by nature) but is styled like a mandatory agreement; the actual terms acceptance is passive text below the button. A claim submits with no consent at all, so the opt-in signal is noise for the owner and ambiguous for the customer. The privacy page then promises "نرسلو عروض فقط إذا وافقت".
- **Hurts:** the owner (his WhatsApp list is unreliable), the customer (consent unclear).
- **Business impact:** an unreliable consent field corrupts the only marketing channel the shop has; it is also a data-protection exposure (Algeria 18-07 requires explicit consent).
- **Correct:** one checkbox, optional, clearly labeled "نقدر نراسلك على واتساب؟" with the default off and no consequence for the claim; terms link separate and tappable (44 px). If the shop needs contact for the gift itself, that is not marketing and must be explained, not smuggled into a checkbox.

**C9 · P2 · The optional block exposes two removed features on the claim form**
- **Evidence:** [live-claim-ar-full.png](evidence/live-claim-ar-full.png): collapsed "اختياري" containing "تاريخ الميلاد" (date input) and "كود الإحالة". Source `claim-form.tsx:119-157`.
- **Wrong:** Birthday and referral are being deleted, but they are in the claim form — the highest-traffic screen of the new product. They also expand the form's perceived length at the exact moment of commitment ("اختياري" is a 20 px tap target and its content is two more fields).
- **Hurts:** every customer (decision fatigue), the owner (data collected but no longer used).
- **Business impact:** conflicting signals ("this is a simple claim" vs "two more fields") reduce completion, and the stored data becomes a liability with no feature.
- **Correct:** remove both fields and their copy. One collapsed block must never survive the cut.

**C10 · P2 · No success moment after the claim**
- **Evidence:** `lib/actions/claim.ts` `redirect(/${locale}/card/${card.publicToken})`; no confirmation screen; `dict.claim.successTitle` ("بطاقتك جاهزة") exists in `lib/i18n/ar.ts:141` and is never rendered.
- **Wrong:** The customer taps "احجز بطاقتي VIP" and is dropped on the card page — which (see C3/C4) leads with points, a referral code and a push error. There is no "you're done" state, no instruction about the 48h, no "this is what you show the staff".
- **Hurts:** the customer (did it work? what now?), the staff (must re-explain at the counter).
- **Business impact:** a walk-in who cannot tell the claim succeeded will not trust the gift when they come back — or will not come back.
- **Correct:** one confirmation screen, one job: "تم. هديتك 'وسادة' محجوزة باسم أمينة حتى 12/12 18:00" + big QR + "ورّيها للفريق". Then the card is the same screen; no route change needed.

**C11 · P2 · The product page still feeds a claim flow that no longer consumes it**
- **Evidence:** `components/store/product-actions.tsx:128` links `claim?p=<publicId>`; the working-tree `claimAction` no longer accepts `source`; `claim/page.tsx:35-36` still reads `p`/`src`.
- **Wrong:** The claim URL carries a product parameter that the action silently ignores. Dead contract, and the product page still spends a full 453 px image, breadcrumb, size chips, WhatsApp CTA and "related" grid to reach the claim.
- **Hurts:** the customer (longer path, false choice of sizes), the team (dead code, misleading telemetry).
- **Business impact:** the removed catalog continues to be the widest part of the customer journey while the new loop has no product context at all.
- **Correct:** delete product pages and the `p` parameter. The loop does not need a SKU; if staff need "which model did she try", it is a field in the owner's outcome sheet, not a customer journey.

**C12 · P3 · "10 ثواني" is an unverified time promise**
- **Evidence:** claim H1 `خذ بطاقتك VIP في 10 ثواني`; QA measures claim `<30 s`; the live form has 2 required fields, a consent checkbox, a collapsed block and 4 marketing blocks.
- **Wrong:** A numeric speed claim in the headline that the page design itself contradicts.
- **Hurts:** trust; false precision is a tell of marketing copy.
- **Business impact:** minor but symptomatic; every unverifiable number in the app (10 seconds, 48 hours as static badge, 4.9/5000 badges) trains the customer to discount the copy.
- **Correct:** delete numeric promises that are not measured. If speed matters, make it true and say nothing.

### D. Owner counter / Today

**D1 · P0 · There is no Today. The list is a cron side-effect, so it is empty when it matters**
- **Evidence:** [admin-dashboard-ar.png](../screenshots/admin-dashboard-ar.png): "زوار 48 ساعة 2" next to "قائمة المتابعة 0 نشطة" and "آخر تشغيل تلقائي: ما زال". Code: `getFollowUpItems` (`lib/db/queries/followups.ts:48-53`) selects `notifications.status IN ('queued_whatsapp','failed')`. Cron generates those rows later (`lib/automation/cron.ts`, nudge after hours; quiet hours 21:00–09:00).
- **Wrong:** The owner's worklist is defined as "notifications the automation created", not "people whose gift expires today". If the cron has not run (never, in this deployment), the list is empty while two visitors hold live vouchers. If cron runs at 3h, the list appears mid-afternoon; the morning counter has no list. Nothing computes "today" for the owner.
- **Hurts:** the owner (no worklist), the customer (no call, gift expires unused).
- **Business impact:** this is *the* loop: ~48h to bring a walk-in back. A list that is empty in the morning and nonexistent before automation means the owner falls back to remembering — which is exactly the problem the product was supposed to solve. The core promise of the second feature is unimplemented.
- **Correct:** Today is computed from customers/vouchers, not notifications: all active visitor vouchers expiring within 24h + all visitors whose claim is >X hours old with no outcome + all outcomes due for retry. Rendered as a server-rendered list with a visible date, ordered by expiry; it works the day the shop installs the app, with zero cron dependency. Notifications become optional reminders, not the data source.

**D2 · P1 · The counter action costs 3+ taps, a server round trip, and a camera permission**
- **Evidence:** [admin-dashboard-ar.png](../screenshots/admin-dashboard-ar.png) (dashboard offers only "افتح الماسح"); `app/[locale]/admin/(protected)/scan/page.tsx` (full-page navigation, server lookup); `components/admin/card-scanner.tsx:74-121` (camera start + 280 ms frame loop, full-resolution `getImageData` + jsQR when `BarcodeDetector` is absent — i.e. on iOS); no loading UI anywhere.
- **Wrong:** Open app → dashboard → "افتح الماسح" → "شغّل الكاميرا" → allow permission → hold QR → server round trip → customer panel. If the camera fails (iOS standalone is the realistic case), the fallback is a phone lookup form that requires typing and a full page navigation. There is no per-row action on the dashboard that opens a customer or a WhatsApp message directly, and no client-side lookup.
- **Hurts:** the owner and the staff in front of a queue; each failed scan costs 30–60 seconds in front of other customers.
- **Business impact:** the system is judged at the counter. If a lookup is slower than asking the customer their name and writing it on the notebook, the notebook wins — permanently.
- **Correct:** Today rows are the primary entry (tap a row → customer sheet). A persistent "امسح" action starts the camera immediately with a full-screen scanner, no empty 4:3 black box, no separate "start" step. Phone lookup is an inline, debounced, server-action field with visible results and optimistic loading. `BarcodeDetector` fallback downscales frames. Target: ≤2 taps from app open to a customer's identity; ≤1 tap from Today row to WhatsApp.

**D3 · P0 · There is no outcome. The owner cannot record what happened**
- **Evidence:** `components/admin/follow-up-button.tsx` (opens WhatsApp + logs an "outreach", fire-and-forget, no result); `components/admin/customer-panel.tsx:126-172` (purchase / redeem / adjust / grant voucher / rotate token — no "تم التواصل / جاء / شرا / ما جاءش"); `lib/actions/outreach.ts`. Working tree adds an `outcomes` table with kinds `contacted|returned|bought|lost|gift_used` and **no UI consumes it**.
- **Wrong:** The loop ends in an unrecorded action. "I called her" is logged as a WhatsApp open; whether she came back, bought, or ignored is never captured. No next state, no due date, no reason. The owner's learning loop (which message/which gift/which delay works) cannot exist, and the same person will appear again (or never) with no memory.
- **Hurts:** the owner (cannot run a repeatable process), the customer (called twice, or never called when it mattered).
- **Business impact:** without outcomes the product is a phone book with a timer. The second feature's entire value — "one-tap outcomes so the owner knows who to chase" — is absent. This is P0 because it makes the second feature a shell.
- **Correct:** every Today row exposes 4–5 one-tap outcomes (تم التواصل · جاء · شرا · ما جاءش · أجّل), each storing timestamp + actor, updating the row state instantly (optimistic), with undo. One optional note field, no forms. The row then shows "آخر نتيجة: تواصل 12/12، بلا رد" and disappears or moves per state. Same outcomes on the customer sheet and the QR result.

**D4 · P1 · The follow-up row lacks the four facts the owner needs**
- **Evidence:** `app/[locale]/admin/(protected)/follow-ups/page.tsx:52-80`: name, reason badge, generated message body, reason + date + last outreach in 10 px, and a 36 px WhatsApp button. No phone, no gift state, no expiry time, no visit time.
- **Wrong:** The owner must decide "who first" from a template message and a reason label. The two facts that drive urgency — hours left on the gift and whether the person is contactable on WhatsApp / has a note — are absent or in 10 px. The action button is 36 px tall, below the minimum.
- **Hurts:** the owner's triage speed; the customer who should have been called first.
- **Business impact:** ordering by notification creation time instead of expiry means the most urgent gift expires while the owner calls someone else. Directly reduces redemptions.
- **Correct:** row hierarchy: name (large) · phone (mono, LTR) · "الهدية تنتهي بعد 5 ساعات" (the dominant fact) · last outcome · one 56 px WhatsApp action + secondary "نتيجة". Sorted by expiry.

**D5 · P1 · The customer panel is a five-form mini-ERP**
- **Evidence:** `components/admin/customer-panel.tsx` — purchase form (total, paid, note, use-voucher), redeem points, adjust points, grant manual voucher (title + days), rotate card token, plus customer page + card link; rendered on one screen after every scan. Screenshot evidence: the admin nav/panel stack (supplied dashboard) plus code.
- **Wrong:** The counter needs identity + gift + outcome. The panel offers five unrelated workflows, four of which belong to removed features (points, manual vouchers, token rotation). Every extra form is a place to tap wrong in a hurry, and each submits a Server Action with a full-page result.
- **Hurts:** the owner (slow, error-prone), the customer (waits), the shop (wrong data in the ledger being deleted).
- **Business impact:** friction at the only moment ROI is measurable. Also: the purchase form models "total/paid" but not the shop's real terms (deposit + balance on delivery), so it produces numbers the owner cannot reconcile with his cash.
- **Correct:** one customer sheet: identity, gift + countdown, "استخدم الهدية" (one tap, confirmation), outcomes, WhatsApp. Purchase logging either cut with the rest of the analytics or reduced to the shop's real model: model tried, deposit amount, balance due, delivery date — in one optional sheet, not the default path.

**D6 · P1 · No loading UI on any admin route**
- **Evidence:** zero `loading.tsx` in `app/`; scan and follow-ups query the DB during navigation; buttons only swap text (`useTransition` pending states in `follow-up-button.tsx`).
- **Wrong:** On Slow 4G, tapping a row, searching a phone, or opening the dashboard shows a frozen screen with no feedback until the RSC response arrives. There is no skeleton, no progress, no optimistic row.
- **Hurts:** the owner (taps again, double-registers), the customer (waits).
- **Business impact:** perceived brokenness at the counter; repeated taps can double-submit (purchase has an idempotency key, outcomes will not unless built with optimistic state).
- **Correct:** route-level `loading.tsx` with skeletons matching the list; all mutations optimistic with pending state on the row; no full-page navigation for lookups.

**D7 · P2 · Camera failure is an error paragraph and there is no degraded path**
- **Evidence:** `components/admin/card-scanner.tsx:118-121` sets `cameraDenied` as a red 12 px line; the manual fallback is a separate GET form below a black 4:3 video box; `dict.admin.scan.cameraDenied` = "ما قدرناش نفتحو الكاميرا. استعمل الإدخال اليدوي."
- **Wrong:** The most likely failure on iOS/standalone and on cheap Android phones leaves the owner with a black rectangle, a red sentence, and a text input — no "search by last digits", no "recent customers" shortcut, no retry policy.
- **Hurts:** the owner (blocked at the counter), the customer.
- **Business impact:** the staff learns the scan is unreliable and stops opening the app.
- **Correct:** full-screen scanner with a clear permission rationale before the prompt; on failure switch automatically to a big numeric keypad lookup with last-4-digits and a "آخر الزيارات" list; never show a black rectangle.

**D8 · P2 · Every admin row is a 9–11 px text pile**
- **Evidence:** [admin-dashboard-ar.png](../screenshots/admin-dashboard-ar.png) guest rows: date, phone and stage in 10–11 px; the chart labels are 9 px (`app/[locale]/admin/(protected)/page.tsx:90`); follow-up metadata is 10 px.
- **Wrong:** Critical operational text is smaller than the browser's minimum comfortable size on a 5" phone in a shop with fluorescent light. The visual hierarchy is inverted: labels are larger than the data.
- **Hurts:** the owner's reading speed and accuracy.
- **Business impact:** mistakes in identifying the right customer; the app feels hostile to its actual user.
- **Correct:** data ≥15 px; secondary metadata ≥12 px and only if it earns its place; remove rows that carry no action.

**D9 · P2 · Dashboard KPIs are mislabelled**
- **Evidence:** `lib/db/queries/admin.ts:133-135` `activeVisitors` = count of active visitor vouchers; `getRecentClaims` returns all customers labeled "آخر الزوار" (`page.tsx:138`); `noPushCustomers` = all customers − push subscribers, labeled "بدون إشعارات".
- **Wrong:** Three labels do not mean what they count. The owner reads "زوار 48 ساعة" as visitors in the last 48h; it is live vouchers (which can include manually granted ones of any length). "آخر الزوار" includes buyers. "بدون إشعارات" is a subtraction, not a cohort.
- **Hurts:** the owner's decisions based on numbers that mean something else.
- **Business impact:** wrong prioritization (e.g. believing 2 visitors when 12 exist) — and it is exactly the class of bug a dashboard cannot afford.
- **Correct:** delete the dashboard. If any count survives, it is defined by the same query that drives Today ("5 هدايا تنتهي اليوم"), and the label is generated from the query.

**D10 · P2 · "ما كانش متابعة اليوم. ارتاح!" — an empty state that lies**
- **Evidence:** `dict.admin.followups.empty`; rendered in `follow-ups/page.tsx:42-45` as a dashed box; the screenshot's dashboard confirms the list can be empty with active visitors.
- **Wrong:** When the mechanism fails, the owner is congratulated. The empty state does not distinguish "no work" from "work not computed", and offers no action.
- **Hurts:** the owner (stops looking), the customer (never called).
- **Business impact:** the failure is invisible; the loop dies silently on day one.
- **Correct:** the list is computed from the loop (D1), so it is only empty when nothing is due; then: "ما فماش حاجة اليوم — آخر متابعة كانت أمس" + next due time + "امسح بطاقة جديدة". Never a congratulation.

**D11 · P3 · The owner's failure states are unexplained internals**
- **Evidence:** [admin-dashboard-ar.png](../screenshots/admin-dashboard-ar.png): "آخر تشغيل تلقائي — ما زال"; cron status printed raw (`stats.lastCron.status` in `page.tsx:130`); failure kinds from the enum (`queued_whatsapp`, `failed`) are never translated for the owner.
- **Wrong:** Internal job vocabulary and English enum values ("status") reach the owner. "ما زال" (not yet) is a state, not a message.
- **Hurts:** the owner cannot act on it; it looks unfinished.
- **Business impact:** erodes confidence in the tool's reliability.
- **Correct:** if a background job matters, show it as one human sentence with an action ("الرسائل التلقائية غير مشغلة — ما تحتاجهش، راسل بنفسك"). Otherwise remove it from the owner's product.

### E. Owner access, login friction, session length

**E1 · P0 · The owner's entrance is a footer link at 4,468 px**
- **Evidence:** [live-home-ar-full.png](evidence/live-home-ar-full.png) / [home-ar-mobile.png](../screenshots/home-ar-mobile.png) footer column 4: "دخول الفريق" → `/ar/admin/login`. Source `components/store/store-footer.tsx:67-72`. Not in the header, not in the manifest (`shortcuts` absent), not on the card, not in `start_url`.
- **Wrong:** To reach his own tool, the owner must open the customer app, scroll ~5.3 screens (0.7 screens on the claim page, still bottom), and tap a 20 px-high text link between "الخصوصية" and "مدعوم من فكّاني". There is no icon, no shortcut, no remembered route, no "للفريق" affordance anywhere else.
- **Hurts:** the owner and staff (daily friction), the product (the second feature is functionally undiscoverable).
- **Business impact:** the owner cannot open the tool from a cold start in under ~10 seconds and 2 scrolls. That is enough for him not to open it at all; an owner who does not open Today does not call.
- **Correct:** a first-class app entry: installed icon long-press shortcut "اليوم", plus a discreet but visible "للفريق" action on a stable customer screen (e.g. the card's overflow menu), or a distinct owner install (same URL, remembered role). Cold start → Today in ≤2 taps, no scrolling, no typing unless the device is new.

**E2 · P1 · PIN only; no remember-device control; 12-hour sessions**
- **Evidence:** `components/admin/login-form.tsx` (only a PIN input; no remember checkbox), `lib/actions/auth.ts:62-63` (`remember = formData.get("remember") === "on"` — always false because no field exists), `lib/auth/session.ts:14` (`ADMIN_SHORT_MAX_AGE = 12h`, remember would be 30 days but is unreachable), logout button labelled "قفل" in `admin/(protected)/layout.tsx:52-61`.
- **Wrong:** The owner re-enters a 4–6 digit PIN every 12 hours on a shared counter phone, with no option to remember the device. The backend already supports a 30-day remembered session (working tree) but the UI never sends it. The lock/logout distinction is also muddled: "قفل" deletes the session; there is no "lock now" that keeps the device remembered.
- **Hurts:** the owner (daily friction at the busiest moment), staff (they will write the PIN on the counter).
- **Business impact:** security theatre that produces worse security: a PIN on a sticker. The correct trade is a remembered device + a fast lock, not repeated typing.
- **Correct:** "ابقني داخل" on by default (30 days), a PIN only on a new device, an explicit "اقفل" that invalidates the session, and a "sessions" list in settings. If staff share a phone, the lock button is the security boundary — make it one tap on every admin screen.

**E3 · P1 · Per-IP login rate limiting will lock out the whole shop**
- **Evidence:** `lib/actions/auth.ts:46-54`: `checkRateLimit({ action: "login", identity: clientIpFromHeaders(headers), limit: 5, windowSeconds: 15*60, blockSeconds: 15*60 })`.
- **Wrong:** Five wrong PINs from one public IP block all logins from that IP for 15 minutes. Algerian mobile carriers use large-scale CGNAT, and staff phones on shop Wi-Fi share one public IP; a typo by a family member on the shop network can lock the owner out during business hours, with no recovery path other than waiting (and the PIN reset backdoor is intentionally absent).
- **Hurts:** the owner at the counter; the customers waiting.
- **Business impact:** an unavailable owner app at the busiest time; and the owner learns to distrust the PIN model.
- **Correct:** rate-limit per device, not per IP (signed device cookie/token), with a soft exponential delay for the same device and a message that says what to do; keep a global cap far above realistic staff behavior. Test with three staff devices behind one NAT.

**E4 · P2 · One shared PIN for owner and staff: outcomes have no actor**
- **Evidence:** `settings.pinHash` is a single row (`lib/db/schema.ts` settings, `lib/auth/pin.ts`); `requireAdmin` returns a single admin session; `lib/actions/outreach.ts` logs no actor.
- **Wrong:** Every staff member authenticates as the same identity. The outcome feature being added (`outcomes`) will have no "who", so the owner cannot tell which staff member contacted a customer, which makes the process unmanageable as soon as there is more than one employee.
- **Hurts:** the owner (cannot manage or reward staff; cannot resolve "I called her" disputes), staff (no accountability, no credit).
- **Business impact:** a follow-up process that works for one employee breaks at two. The product is being narrowed, not expanded, but this is the one place where a small addition (staff profiles/PINs) is necessary to make the two-feature product operable.
- **Correct:** at minimum, a local staff name chosen once per device and attached to every outcome; better, per-staff PIN with the owner able to add/remove. If the owner insists on one PIN, every outcome must at least record "this phone's label".

**E5 · P2 · Login screen is a website card with no shop identity and no device memory**
- **Evidence:** [live-admin-login-ar-390x844.png](evidence/live-admin-login-ar-390x844.png): centered card at y=295, shop name in a 12 px terracotta eyebrow, one PIN field, "دخول", "رجوع للمتجر"; 65 px of empty cream above and below; no header, no logo, no install hint.
- **Wrong:** It looks like a generic SaaS login, not the shop's tool; nothing tells the owner he is on the right site except a 12 px Latin-ish eyebrow. There is no "remember this device", no explanation of the PIN (the setup copy warns it cannot be recovered — this screen does not repeat that).
- **Hurts:** the owner's confidence and speed.
- **Business impact:** distrust at the door of the only owner surface.
- **Correct:** shop name + logo + "دخول صاحب المحل" as the whole screen, large numeric keypad, remember-device default, one line: "الرمز هو اللي حطيته في الإعداد. ما يتنساش." No "back to store".

**E6 · P3 · Ambiguous PIN placeholder and tracking on a password field**
- **Evidence:** [live-admin-login-ar-390x844.png](evidence/live-admin-login-ar-390x844.png): placeholder "4 إلى 6 أرقام"; `login-form.tsx:47` (`tracking-[0.4em]` on the PIN), `text-center`.
- **Wrong:** "4 إلى 6 أرقام" is missing "من" and reads as four-to-six digits only if you already know; heavy letter-spacing on a password field in RTL places the masked dots unevenly and can shift the caret.
- **Hurts:** the owner's first login.
- **Business impact:** minor; but first-run friction on the owner's only entrance compounds with E1–E2.
- **Correct:** label "رمز الدخول" above the field, helper "4–6 أرقام", no tracking on masked input, `autofocus` on new devices, numeric keypad.

### F. Arabic RTL, bidi, typography, touch targets, forms and states

**F1 · P1 · Arabic letter-spacing and negative tracking**
- **Evidence:** computed live (`live-measurements.json`): "التشكيلة" 12 px / **2.16 px**, "زورنا في المعرض" 12 px / 2.16 px, "MyLife VIP · الجزائر" 11 px / 0.275 px; display type negative: `-0.75 px` at 30 px, `-1.2 px` at 60 px, `-0.72 px` at 36 px. Sources: `trust.tsx:58,90`, `app/[locale]/(store)/page.tsx:56` and others.
- **Wrong:** Tracking is applied to Arabic (breaks joins, reads as separated letters) and negative tracking is applied to Arabic display type (crushes joins and diacritics). This is the exact opposite of Arabic typography: Arabic wants generous line-height and no tracking.
- **Hurts:** every Arabic reader; it is the typographic signature of an app that was not typeset in Arabic.
- **Business impact:** Arabic-first is the shop's market; wrong Arabic makes the shop look foreign at home.
- **Correct:** enforce `letter-spacing: normal` on all Arabic content (add a CI assertion), remove `uppercase`, set Arabic display line-height ≥1.25 and body ≥1.7, and choose a type scale measured on real Arabic, not Latin.

**F2 · P1 · Page titles and the manifest are not localized**
- **Evidence:** live `document.title`: `/ar/claim` → "Carte VIP | MyLife VIP"; `/ar/card` → "Carte VIP"; `/ar/offline` → "Hors ligne"; `/ar/privacy` → "Confidentialité"; `/ar/admin/login` → "Connexion équipe"; manifest `name: "MyLife VIP — فكرني"`, `description` mentions points, `lang: "ar"`, `start_url: "/ar"` for every locale (`app/manifest.ts`, live fetch).
- **Wrong:** On Arabic screens the browser/home-screen/task-switcher label is French or a mixed string. The manifest is Arabic-only and points all installs at the Arabic site; a French customer installs an Arabic app. The description advertises points (removed).
- **Hurts:** Arabic customers (the home-screen icon is the product), French customers.
- **Business impact:** the app's own name on the phone is wrong; that is the cheapest possible trust loss and it is permanent.
- **Correct:** localized metadata per locale (`Carte VIP` only on `/fr`), per-locale manifests or a localized manifest route, `start_url` per locale, description with no removed features.

**F3 · P1 · The 404 is Next.js' default English page**
- **Evidence:** [live-notfound-ar-390x844.png](evidence/live-notfound-ar-390x844.png): white page, "404" + "This page could not be found.", no brand, no links, default blue tap highlight (`rgba(51,181,229,0.4)`, versus transparent on all app pages), title "404: This page could not be found." The custom `app/[locale]/not-found.tsx` is unreachable for unmatched paths because there is no root `not-found.tsx` or catch-all route.
- **Wrong:** Any mistyped URL, expired product link or shared bad link lands an Arabic customer on an English, unstyled dead end with no way back into the app. A customer hitting this after scanning a poster will assume the shop's site is broken.
- **Hurts:** customers arriving from QR/print/WhatsApp links (the primary acquisition route); the shop.
- **Business impact:** a dead end at the exact moment the QR campaign delivers traffic. P1, arguably P0 for a QR-driven product.
- **Correct:** root `not-found.tsx` + a `[locale]/[...rest]` catch-all: Arabic Darja, RTL, brand, and one action ("افتح البطاقة" / "افتح المتجر"), plus a link to WhatsApp.

**F4 · P1 · Touch targets below 44 px across every screen**
- **Evidence:** measured per page: **14** sub-44 px targets on home, **17** on claim, **16** on catalog, **20** on claim (desktop), **1** on login. Examples: "Français" 80×36, "بطاقتي" 75×38, footer links 358×20, "شروط الهدية" 67×15, "سياسة الخصوصية" 98×15, "استرجع بطاقتي" 101×18, "رجوع للمتجر" 63×15, admin WhatsApp 36 px tall. (`live-measurements.json`)
- **Wrong:** The most frequently tapped controls — language switch, card, legal links, recovery — are 15–38 px tall. Footer links have 20 px line boxes with no padding, so the effective target is the text itself.
- **Hurts:** every thumb on every phone; Android/older users more than most.
- **Business impact:** mis-taps on the claim screen (e.g. privacy instead of submit) lose the claim; the language pill is the second-most-tapped control on the page.
- **Correct:** minimum 44×44 everywhere (56 for primary), enforced by a Playwright audit in CI; footer links become 48 px rows or disappear; legal links become one line with proper padding.

**F5 · P1 · At 320 px the shop's own name is truncated while controls keep their space**
- **Evidence:** [live-home-ar-320x844.png](evidence/live-home-ar-320x844.png): header brand reads "ماي لاي..." with ellipsis, while "Français" and "بطاقتي" pills take the free space. Source `store-header.tsx:34-40` (`truncate` on the shop name) and the fixed controls in the same row.
- **Wrong:** The first identity signal an Algerian customer looks for is cut before secondary controls. The header tries to be both app bar and website nav and fails at the smallest common width.
- **Hurts:** 320 px phones (still common in the cheap-Android segment this shop serves).
- **Business impact:** a shop whose app cannot show its own name on a cheap phone looks untrustworthy at first pixel.
- **Correct:** app bar = shop name + one contextual action; the language switch moves into settings (the language is chosen once, at install/claim), not the top bar. Test at 320 px.

**F6 · P1 · Phone-number formatting is inconsistent and not isolated**
- **Evidence:** "05 50 66 87 93" (home footer, AR), "+213550668793" (setup defaults, `setup-live.png`), "213550668793" (card actions, [card-ar-mobile.png](../screenshots/card-ar-mobile.png) under "راسل المتجر"), "+213550668793" and "+213539015527" (admin rows, `admin-dashboard-ar.png`), `tel:+213550668793` (footer link). Source `store-footer.tsx:36-40`, `card-actions.tsx:117-119`, admin dashboard rows `dir="ltr"`.
- **Wrong:** Four formats for one number, two of them machine formats shown to humans, none wrapped in `<bdi>`/explicit direction at the layout level (only ad-hoc `dir="ltr"` on some).
- **Hurts:** owner and staff trying to read/copy a number at the counter; customers copying the shop's number.
- **Business impact:** wrong WhatsApp/call targets and a visual tell of unpolished software.
- **Correct:** one formatter: human local "05 50 66 87 93" for display, E164 only in `href`/API; all numbers isolated in `<bdi dir="ltr">`; Arabic page keeps punctuation outside the number.

**F7 · P1 · Zero loading states; every navigation is an unexplained pause**
- **Evidence:** no `loading.tsx` in 20 routes; `useTransition` only changes button text ("جاري..." / "جاري التحقق..."); the scanner and follow-ups do DB work during navigation; no skeletons, no `Suspense` boundaries.
- **Wrong:** On the target network (Slow 4G, mid-range Android) every tap that mutates or navigates yields a frozen-looking screen for the round trip. The app has no response in the first 300–800 ms except a label change in a button the user may not be looking at.
- **Hurts:** the customer (thinks the claim failed and taps again), the owner (thinks the app is broken).
- **Business impact:** double submissions, abandoned claims, and the "this is a slow website" verdict that prescribes uninstallation.
- **Correct:** skeletons for list/panel routes, optimistic updates for outcomes, disabled+pending states on the exact control pressed, and a global navigation progress affordance. Measure on a throttled profile in CI.

**F8 · P1 · The error screen leaks a mixed-language wall and a technical digest**
- **Evidence:** `app/[locale]/error.tsx:11-24`: H1 Arabic "وقع خطأ غير متوقع", body "Une erreur est survenue. عاود المحاولة.", then `#{error.digest}`; button "عاود المحاولة / Réessayer".
- **Wrong:** A French sentence inside the Arabic error, then an internal digest rendered to the customer, then a bilingual button. It is not localized per locale; it does not say whether the claim/voucher is safe; it offers a generic retry that may re-submit.
- **Hurts:** the customer at the moment of highest anxiety (did my gift registration fail?).
- **Business impact:** the data was likely saved but the customer believes it was lost; they re-claim or leave.
- **Correct:** localized single-language error, reassurance ("بطاقتك ما تضرش — عاود جرّب أو راسلنا"), one primary action, WhatsApp fallback, digest hidden behind a "copy details" affordance. Log the digest, don't display it.

**F9 · P2 · The offline screen is a dead end that cannot open the card**
- **Evidence:** [live-offline-ar-390x844.png](evidence/live-offline-ar-390x844.png): one link "رجوع للمتجر" at 44 px; copy claims "بطاقتك المحفوظة تخدم من الشاشة الرئيسية". Source `app/[locale]/offline/page.tsx:33-38`; `public/sw.js:39-41` only caches card pages matching a 16-char token URL; `CardActions` stores the token in `localStorage` but nothing reads it on the offline page.
- **Wrong:** Offline the customer sees a screen that promises their card works, with no button to their card. Tapping "رجوع للمتجر" also fails (uncached) and shows the same screen. The only way to the card is to remember/open its exact URL.
- **Hurts:** the customer in a showroom with poor data coverage — the exact place the offline promise was designed for.
- **Business impact:** the offline feature is a net negative: it advertises an ability and then blocks it. At the counter, "open my card offline" is a real scenario (basement showroom, roaming data).
- **Correct:** offline page reads the cached card token and renders the card (or a cached snapshot) with the gift + QR; if none, one action "افتح بطاقتي" using the known token. No promise without a button.

**F10 · P2 · Offline fallback replaces every uncached page with the generic offline screen**
- **Evidence:** `public/sw.js:102` `networkFirst(request, STATIC_CACHE, "/{locale}/offline")` for all navigations; live: navigating to `/ar/catalog` offline rendered the identical offline page ([live-offline-catalog.png](evidence/live-offline-catalog.png), same bytes as the offline page).
- **Wrong:** The SW treats "page not cached" as "show offline page" for every route, including ones that could be useful offline. There is no per-route offline strategy and no indication of what is available offline.
- **Hurts:** the customer; also the owner if he tries to open Today with no network (no offline queue).
- **Business impact:** offline is a hard stop where it could be a card reader.
- **Correct:** cache the app shell + card + Today read-only snapshot; route to the relevant cached screen; for uncached routes a minimal offline page with the card action. If Today is unavailable offline, say what is saved and offer to retry.

**F11 · P2 · No native scroll/gesture containment**
- **Evidence:** measured `overscroll-behavior: auto` on `html` and `body` (all pages); `globals.css` has no `overscroll-behavior`, no `touch-action`, no `-webkit-tap-highlight-color` policy beyond defaults; `hover:` styles throughout without a `(hover: hover)` guard.
- **Wrong:** In standalone Android the pull-to-refresh gesture reloads the PWA (losing form state in the claim), the browser-like overscroll glow appears, and tapped controls retain hover fills (sticky hover) so the last-tapped button looks selected.
- **Hurts:** customers (accidental reload during claim) and the owner (wrong "selected" state in the admin).
- **Business impact:** a reloaded claim form is a lost claim; sticky hover makes form buttons look pressed.
- **Correct:** `overscroll-behavior-y: contain` on the app shell, `touch-action: manipulation`, tap-highlight-normalized, all hover rules behind `@media (hover: hover)`.

**F12 · P2 · Bidi and mixed-script lines break in Arabic**
- **Evidence:** [live-claim-ar-390x844.png](evidence/live-claim-ar-390x844.png): the H1 wraps as "خذ بطاقتك VIP / في 10 ثواني" because of a Latin acronym mid-sentence; "بطاقة VIP" appears in every second sentence; "MY LIFE VIP" eyebrow; the date renders visually year-first ("2026/12/10" on the card and admin rows) although the formatter produces "10/12/2026" with Arabic RLM marks; `#TOKEN`; "48 ساعة" mixed with "10 ثواني".
- **Wrong:** No isolation strategy for Latin/digits inside Arabic. The date case is a real bidi bug: `Intl.DateTimeFormat("ar-DZ-u-nu-latn")` emits RLM separators (`10‏/12‏/2026`) that reorder inside an RTL container, so the shop's "member since" date and every admin row read as year/month/day — not the Algerian dd/mm/yyyy convention. Latin acronyms are never wrapped in `<span dir="ltr">`/`<bdi>`, so line breaking occurs mid-phrase.
- **Hurts:** Arabic readers; anyone reading dates.
- **Business impact:** ambiguous dates on records and cards; visual "machine translation" quality on the primary screen.
- **Correct:** format dates explicitly as `dd/MM/yyyy` (or "10 ديسمبر 2026") in an isolated `<bdi dir="ltr">`; wrap all Latin runs (VIP, model names, codes, numbers with units) in `<bdi>`; drop "VIP" from Arabic sentences entirely (see B6).

**F13 · P2 · Form UX is server-round-trip validation with low-contrast placeholders**
- **Evidence:** `components/store/claim-form.tsx` (no client validation; errors only from `useActionState`), placeholder color `muted-foreground/55` (`public-styles.ts:2`), no required indicators, hidden birthday/referral in `<details>`, phone `dir="ltr" text-left` while its label/help are RTL.
- **Wrong:** A typo in the phone number costs a full server round trip and a re-render; the error message appears as help text under the field (good) but only after submit. Placeholders are the only hint for format and are below accessible contrast; the "required" nature of the two fields is implied, not stated.
- **Hurts:** customers on slow connections; older customers.
- **Business impact:** claim abandonment at the last step, exactly where the loop starts.
- **Correct:** client-side validation with inline, non-blocking errors on blur; label + persistent helper always visible; `inputMode`, `autocomplete`, `enterKeyHint`; the phone field isolated LTR but visually explained in Arabic; submit enabled with a clear pending state. Target: no server round trip to learn a field is wrong.

**F14 · P2 · Empty states are website placeholders, not next actions**
- **Evidence:** `catalog` empty: dashed box (`catalog/page.tsx:82-87`); follow-ups empty: "ما كانش متابعة اليوم. ارتاح!"; dashboard empty: "ما زال ما كانش نشاط. اطبع البوستر وابدأ." (`dict.admin.dashboard.empty` — an empty state that sends the owner to the removed poster studio).
- **Wrong:** Every empty state is a dashed rectangle with a sentence; none of them teaches the loop or offers the one next action in the new product (e.g. "امسح أول بطاقة").
- **Hurts:** first-day owner; first-day customer.
- **Business impact:** the product's first minute is its empty state; currently it says "print a poster" (a feature being removed) or "relax" (while work is missed).
- **Correct:** two empty states in the whole app: Today ("ما فماش متابعة اليوم — امسح أول بطاقة") and card ("ما عندكش هدية — امسح QR في المحل"). One action each, no illustrations.

**F15 · P3 · Arabic line-height and tiny labels**
- **Evidence:** `globals.css:246-248` sets `line-height: 1.7` on `[dir="rtl"] body` only; 10–11 px Arabic labels are used for critical data (card stage, voucher code, admin rows, dates, `{dict.card.qrHint}` at 11 px).
- **Wrong:** Line-height does not cascade correctly to some components that set their own leading, and critical Arabic text is set at sizes where diacritics and joins degrade.
- **Hurts:** readability for older customers and the owner in shop lighting.
- **Business impact:** misread names/amounts at the counter.
- **Correct:** Arabic body leading ≥1.7, display ≥1.25, no Arabic UI text below 12 px, operational data ≥15 px.

### G. Trust, proof and Algerian cash-shop reality

**G1 · P0 · The app does not model the actual transaction, so the loop cannot close**
- **Evidence:** the gift is real (voucher with expiry) but the purchase side is a generic "total / paid / note" form (`components/admin/customer-forms.tsx`), buy CTA is "اسأل على واتساب", and the deposit/balance terms appear only as a small note on the product page (`app/[locale]/(store)/p/[publicId]/page.tsx:195-214`, gated by `proofConfirmed`). The two-feature product has no order/deposit/balance/delivery date concept in the UI. COPY.md requires it: "30–50 % deposit in store, balance on delivery after inspection".
- **Wrong:** A mattress shop's sale is a made-to-order order with a deposit, a delivery date and a balance on delivery — in cash. The app records a purchase as "total/paid" with a free-text note and no delivery/order state. The owner cannot answer "who owes me money and when do I deliver?" from the tool. So the WhatsApp follow-up has nowhere to land: the outcome isn't "bought" with a delivery date, it's "logged a sale" in a ledger the owner will keep in his notebook anyway.
- **Hurts:** the owner (the tool does not replace the notebook), the staff (double entry), the customer (no order confirmation, deposit receipt, or delivery date — the three things an Algerian mattress buyer asks for).
- **Business impact:** the loop's payoff is a purchase; if the purchase is not modeled, the two-feature product cannot show the owner a result. He will keep using WhatsApp + notebook, and the app becomes an extra step.
- **Correct:** decide this explicitly in the product intent. Minimum honest version inside the two features: Today row → outcome "شرا" → one sheet: model tried, total, deposit taken today, balance due on delivery, delivery date → a WhatsApp summary sent to the customer (deposit receipt + date). No accounting dashboard, no inventory. If this is out of scope, the UI must not pretend to log purchases at all, and the outcome must be "شرا — سجّل في الدفتر" with a WhatsApp confirmation.

**G2 · P1 · Proof is unlinked badges, not verifiable references**
- **Evidence:** [live-home-ar-full.png](evidence/live-home-ar-full.png): "4.9 ★ · 5000+ عميل جزائري" appears in the hero trust pill and again in a gold card with "شوف التقييمات على Google" → a Google Maps place link, not the reviews anchor; no quote, no name, no date. `docs/COPY.md` claims register requires `proof_confirmed`; the UI has no way to show the source.
- **Wrong:** Numbers as decoration. A customer cannot verify, and the star is a Unicode glyph, not the Google mark. The placement (each page, gold, repeated) reads as a claim the shop is over-eager to make.
- **Hurts:** the customer's trust calculation; the owner if challenged.
- **Business impact:** unverifiable social proof is discounted to zero by sophisticated buyers and can be read as fake by skeptical ones — the exact opposite of the intent.
- **Correct:** one proof block, only on the claim screen (the decision point), linked to the actual Google reviews listing with the rating in a form that cannot be mistaken for the shop's own copy ("4.9 على Google — افتح التقييمات"). Add 2 named quotes only if real.

**G3 · P1 · The hero leads with what the offer is not**
- **Evidence:** [live-home-ar-full.png](evidence/live-home-ar-full.png): offer bullets "بدون تخفيض على السعر: الهدية زايدة." and "بدون تخفيض على السعر." in the subtitle; COPY.md forbids discount framing but mandates this anti-discount line.
- **Wrong:** The customer's first mental model in an Algerian cash market is price and negotiation. The hero's second sentence is "this is not a discount" — a defensive message before the value is established. It reads as a warning label and invites the question "why are you telling me it's not a discount?".
- **Hurts:** conversion and the shop's price credibility.
- **Business impact:** leading with the negative frames the gift as compensation for not discounting. In a market where the shop's own claims register says discounting is the competitor norm, this hands the conversation to price.
- **Correct:** lead with what the customer gets (a real gift, reserved, no card, no payment) and state the "no discount" condition once, in the terms line at the point of claim (where it matters), not in the hero's value bullets.

**G4 · P1 · Missing operational truths the customer asks for first**
- **Evidence:** no opening hours anywhere (grep: no `hours` in i18n), no showroom phone as a one-tap call in the app shell (only a footer link), no "how to get there" besides a map link in a footer/visit block, no delivery truth in the shell (only on product pages gated by proof), no price/payment honesty in the claim flow. The showroom block is a full page section ([home-ar-mobile.png](../screenshots/home-ar-mobile.png)) inside a marketing scroll.
- **Wrong:** The four questions a walk-in/returning customer asks — is it open, where exactly, can I call, do you deliver — are scattered or absent; hours are not modeled at all. An app for a physical shop that does not say when it is open is incomplete.
- **Hurts:** the customer planning a return trip (the whole 48h loop depends on the shop being open).
- **Business impact:** failed return trips at the edge of the 48h window, and the customer's trust that the shop is reachable.
- **Correct:** shop identity in the app: name, address (with map action), phone/WhatsApp, opening hours including Friday, today's status ("مفتوح حتى 18:00" computed in `Africa/Algiers`). These belong in the app's settings/help surface, one tap from the card, not in a marketing section.

**G5 · P2 · Address transliteration is inconsistent ("الشريعة" vs "الشراغة")**
- **Evidence:** live HTML: `settings.address` renders "الشريعة، الجزائر العاصمة" (offer/visit block/footer) while `dict.home.visitBody` says "الشراغة، الجزائر العاصمة"; `docs/COPY.md` and setup say "الشريعة". The French is "Chéraga".
- **Wrong:** Two Arabic spellings of the shop's own neighbourhood on the same page. For a shop whose customers find it by maps, this is a real search/wayfinding inconsistency and reads as copied content.
- **Hurts:** customers trying to locate the showroom; the shop's local credibility.
- **Business impact:** failed wayfinding to a physical store is lost revenue; inconsistent spelling weakens local SEO and word-of-mouth.
- **Correct:** one canonical Arabic spelling in settings (owner-editable, seeded correctly), used everywhere, plus a map link with coordinates. No transliteration in body copy.

**G6 · P2 · Delivery/payment truth disappears when proof is off**
- **Evidence:** `p/[publicId]/page.tsx:195-214` renders the whole delivery/deposit block only if `settings.proofConfirmed`; the copy inside is owner-editable notes. If the flag is off, no fallback is rendered.
- **Wrong:** Turning off the proof flag (a moderation switch for ratings/counts) silently removes the delivery and payment terms — the two facts that actually determine whether the customer buys.
- **Hurts:** the customer (no delivery answer), the owner (his real terms invisible).
- **Business impact:** the shop's honest risk reversal is coupled to a marketing toggle; a legitimate setting change creates a conversion hole.
- **Correct:** delivery/deposit terms are structural settings with their own fields and always render when set; the proof flag only gates the rating/customer-count claims.

**G7 · P2 · Test/demo records contaminate production-looking evidence**
- **Evidence:** [admin-dashboard-ar.png](../screenshots/admin-dashboard-ar.png) lists "اختبار عميل", "اختبار عميل موظف", "أمينة بن على", "ياسين مرابط" with +213 test numbers, and KPI revenue "قيمة الطلبات المسجلة 108 000 دج / المدفوع 75 000 دج". [card-ar-mobile.png](../screenshots/card-ar-mobile.png) shows a VIP card for "أمينة بن على" with a voucher. `pnpm db:seed` only imports the catalog (`lib/db/seed.ts`), so these rows were created manually on a deployed database (or in QA).
- **Wrong:** If these screenshots reflect the live configured shop, the owner's dashboard headline revenue and his "recent visitors" are test data, and the card used for the demo belongs to a fake customer. If they do not, the evidence set itself is misleading and should not be used in the video.
- **Hurts:** the owner (numbers he might believe), the pitch's credibility (a viewer seeing "اختبار عميل" in a product video).
- **Business impact:** a demo video that shows a test customer named "test customer" is an instant credibility loss; a live KPI built from test purchases is worse.
- **Correct:** before the video: purge or clearly flag test records, and make the first-run state honest (no fake revenue). Add a "بيانات تجريبية" badge if any seed data is present, and a one-tap purge.

**G8 · P2 · "VIP" gift mismatch at the counter**
- **Evidence:** see B6; the gift is a pillow ("وسادة مريحة") subject to stock, while the card, offer and page titles use "VIP night" and gold. The gift's value is shown only if the owner enters `giftValueDa` (`offer-card.tsx:56-65`), and COPY.md forbids invented values.
- **Wrong:** The counter experience is the moment the promise is cashed. A customer holding a "VIP" card expects more than a stock-dependent pillow, and the staff has no script to reset expectations.
- **Hurts:** the owner in the conversation; the customer's trust.
- **Business impact:** an expectation gap at redemption converts a bonus into a dispute; word-of-mouth in a local market is the shop's main channel.
- **Correct:** name the gift, state stock in the customer's presence ("إذا كانت متوفرة"), and give the staff a one-line script in the Today row ("الهدية: وسادة — حسب التوفر"). No VIP.

**G9 · P3 · The privacy/data promise is implemented as a browser `confirm()`**
- **Evidence:** `card-actions.tsx:121-137`: `window.confirm(copy.clearDeviceConfirm)` for clearing the card, then `caches.delete`. The privacy page promises deletion/rights.
- **Wrong:** Data deletion is a native browser dialog on a product presented as an app; it deletes a local cookie/cache, not the customer record, while the copy implies "delete my card".
- **Hurts:** customer (believes data deleted when the record remains); owner (compliance risk).
- **Business impact:** a trust/legal gap hidden behind a browser primitive.
- **Correct:** rename to "اسحب البطاقة من هذا الجهاز" (accurate), use an in-app confirmation sheet, and provide a real request path ("حذف معلوماتي" → WhatsApp to the owner) consistent with the privacy page. This is out of the customer's critical path and can live in settings.

### H. What the video promises and the app cannot honestly do

The brief says the pitch video promises a native Wallet card, background arrival/geofencing, and intercepting competitor customers. None of these can be delivered by this codebase, and the UI must stop implying them anywhere (including copy that hints at "the app will know", "automatic", "wallet").

**H1 · P0 · Native Wallet**
- **Evidence:** `README.md:8` states the stack has "no native wallets"; no `.pkpass`/PassKit/Wallet code exists (grep: none); the manifest is a web app; the only card artifact is a web page with a QR (`lib/qr.ts`, `card/[token]/page.tsx:102-107`).
- **Wrong:** A Wallet pass requires an Apple Developer account, Pass Type certificates, and a signed `.pkpass` (or Google Wallet issuer integration) — explicitly outside the $0 stack. Promising "in your Wallet" is false. The app's own artifacts are a web URL and a QR.
- **Hurts:** the owner (will repeat a promise he cannot keep), the customer (looks for a pass that does not exist), the product's credibility.
- **Business impact:** the first thing a customer tries after the video ("where is it in my Wallet?") fails; the shop starts the relationship with an apology.
- **Correct:** say what exists: "بطاقة على شاشتك — QR توريه للفريق". No Wallet word in UI, store text, video, or posters. If a native pass is ever required, it is a separate project with real accounts and cost — say so.

**H2 · P0 · Background geofence / automatic arrival**
- **Evidence:** `next.config.ts:9` sets `Permissions-Policy: geolocation=()`, i.e. the app itself forbids geolocation for all frames; grep finds zero geolocation code; iOS does not support background location for web apps; Web Push cannot be triggered by location while the app is closed.
- **Wrong:** "We know when you're near the shop" is impossible twice over: the shipped security policy blocks geolocation, and the platform cannot observe background location in a PWA. A foreground geofence would require the app to be open and would still be blocked by that header. Any UI or copy implying location awareness is a lie that the app's own headers contradict.
- **Hurts:** the owner (sells a capability that does not exist), the customer (privacy expectation set wrongly).
- **Business impact:** the geofence is the flashiest promise in the video and the one most easily falsified. It is also the kind of claim that gets a local business criticized publicly.
- **Correct:** remove the claim everywhere. The honest mechanism is the owner's WhatsApp list and the 48h deadline — which is what Today exists for. If location is ever wanted, it must be a foreground, user-initiated "أنا في المحل" action with a visible permission prompt, not background tracking; and the CSP/Permissions-Policy must change first.

**H3 · P0 · Competitor interception**
- **Evidence:** no ad network, no third-party scripts (`next.config.ts` CSP `default-src 'self'`), no location, no identity of non-customers, no audience data. The product only knows people who scanned the shop's QR or gave a phone number.
- **Wrong:** "We'll target customers of the competitor near you" requires a data source and a delivery channel this stack does not have, plus legal/ethical problems (targeting people based on location near another business). The app cannot intercept, and the video should not imply it.
- **Hurts:** the owner's reputation, the customers' privacy, the product's honesty.
- **Business impact:** a claim that cannot be delivered and that a competitor could screenshot. In a local market, that is a reputational risk, not a growth tactic.
- **Correct:** delete the claim. The honest version of the same business goal: the showroom QR + 48h gift + one WhatsApp follow-up. The app wins walks-in that already entered the shop; it does not reach people who did not.

**H4 · P1 · "We'll remind you even if the app is closed"**
- **Evidence:** `components/store/push-opt-in.tsx`: push requires `PushManager`, a granted permission, VAPID keys, an installed PWA on iOS, and Play Services on Android; the live card shows the denied state; the owner's manual WhatsApp is the actual mechanism (`lib/domain/templates.ts`, `lib/actions/outreach.ts`).
- **Wrong:** Push is presented as a primary reminder channel but it cannot be guaranteed: permission is one-shot and often denied; iOS requires install; Android devices without Google services receive nothing; the code has no fallback promise for "push denied".
- **Hurts:** customers (expect a reminder that never comes), the owner (relies on it, stops calling).
- **Business impact:** the 48h loop is currently carried by push in the pitch's mental model and by cron in the code — both fail silently. The shop cannot trust its own reminder.
- **Correct:** promise only "الفريق يراسلك على واتساب"; make push an invisible optimization. Today must compute and display the work regardless of push/cron state.

**H5 · P1 · "The card works offline"**
- **Evidence:** `card/[token]/page.tsx` + `sw.js` cache card pages after a first online visit (`CardActions` caches the URL); the offline page has no way to reach the card (F9); a cleared cache or new device loses everything and the recovery needs network.
- **Wrong:** Offline is conditional on a correct first visit, the same browser, the same cache, and no data clearing — and even then the only visible entry point (home) shows a dead end offline.
- **Hurts:** customers in low-signal showrooms; the shop's staff demonstrating the card.
- **Business impact:** the offline claim is the easiest to demo and then fail in front of the owner.
- **Correct:** either guarantee a cached-card-first experience and design the entry around it (cache-first start route, offline page with card), or drop "offline" from the promise set. Half a promise is worse than none.

**H6 · P1 · "Real urgency, real countdown" is diluted by fake ones**
- **Evidence:** the real countdown exists on the voucher (`Countdown` + `remainingHoursLabel`), but the offer shows a static "48" badge (B7), the timeline is hours-only (C7), and nothing anywhere shows the absolute deadline; the pitch's "limited" language is otherwise supported only by the real DB expiry.
- **Wrong:** The one honest urgency mechanic is buried under a decorative timer and an ambiguous clock. COPY.md explicitly forbids fake countdowns; the UI has one real and one fake, on different screens, and the customer cannot tell them apart.
- **Hurts:** the customer's ability to act on the deadline; the shop's honesty claims.
- **Business impact:** the 48h mechanism only works if the customer knows exactly when it ends. Ambiguity extends the deadline in the customer's mind, then disappoints at the counter.
- **Correct:** one countdown in the whole product, on the customer's card, with an absolute end time and an expired state. Remove the static badge. The offer text states the rule once.

**H7 · P1 · "One-tap WhatsApp that the system tracks"**
- **Evidence:** links are real `wa.me` deep links with prefilled text (`lib/domain/whatsapp.ts`), but the tracking is `window.open` + a fire-and-forget `logOutreachAction` (`follow-up-button.tsx:25-36`): it records that a link was opened, not that a message was sent, delivered, or answered. There is no outcome (D3) and no WhatsApp Business API (`README.md:8`).
- **Wrong:** A "one-tap WhatsApp" that leaves no result and cannot know whether the owner actually sent the message. The UI presents it as a completed contact (the list can hide the row after "تم التواصل" without evidence).
- **Hurts:** owner (false sense of follow-up), customer (or the owner believing they called someone they didn't).
- **Business impact:** the process's integrity depends on the owner's honesty with himself; the data will be wrong and therefore unused.
- **Correct:** be explicit: tapping WhatsApp opens the app; then one tap records the outcome (or nothing is recorded). Never auto-mark as contacted. WhatsApp Business API is out of the $0 scope — say so in the owner's UI copy ("واتساب يفتح، والنتيجة انت تسجلها").

---

## 3. Keep / cut / hide

| Surface | Decision implied by the owner | Current state | Required |
| --- | --- | --- | --- |
| Marketing home (hero, offer, featured, steps, categories, proof, visit, final CTA) | cut from the app | 5,062 px, `start_url` | Remove from installed app; one purpose screen |
| Catalog (17,449 px / 38 products) | cut | fully shipped, in header + nav + setup import | Delete routes, nav, strings, setup import |
| Product pages | cut | fully shipped, consume claim entry | Delete |
| Points | cut | card tiles, admin redeem/adjust, i18n, privacy | Delete UI + data flow; keep DB for audit only |
| Referrals | cut | card code + share CTA + claim field + admin analytics | Delete UI + strings |
| Broadcasts / campaigns | cut | admin route + nav | Delete |
| Poster studio | cut | admin route + nav + dashboard empty-state CTA | Delete |
| Analytics dashboard (KPIs, chart) | cut | admin first screen | Delete; replace with Today |
| Birthday / care reminders | cut | claim field, cron, follow-up reasons, settings section | Delete UI; cron rows unused |
| Exports (.vcf/.csv/backup) | cut | settings data section | Move to a settings-only "بيانات" area if legally needed; not in the loop |
| Push opt-in | hide | permanent card panel, install banner | Optional, requested once, never an error panel |
| Install guide | cut from card | permanent card on card page | Platform install prompt only; no marketing card |
| Store footer | cut | every customer screen, 594 px, owner login link | Remove; owner entry elsewhere |
| Owner login | keep, but first-class | footer link at 4,468 px | Icon shortcut / dedicated entry, remembered device |
| Admin 8-nav | collapse | horizontally clipped strip | Today + "المزيد" |
| Customer panel 5 forms | collapse | 5 forms after every scan | Identity + gift + outcomes |
| QR card | keep, elevate | 96 px, shares space with referral | Full-screen counter mode |
| Gift + countdown | keep, make the card | below points/referral | The card's face |
| Today list | **build** | absent (notification-derived only) | Computed from vouchers/visits; outcomes inline |
| Outcomes | **build** | table exists in working tree, no UI | 4–5 one-tap states, timestamped, undo |
| Cash order (deposit/balance/delivery) | decide explicitly | "total/paid" form only | Either model honestly or don't log purchases |

---

## 4. What must be true after the redesign

Testable; each line is a gate, not an intention.

1. **Cold start is purpose, not marketing.** Installed app opens on one screen: claim (no card), card (returning customer), or Today (owner). Marketing content is unreachable from the installed start route.
2. **Three surfaces, no more.** Bottom tab bar with ≤3 destinations, 56 px targets, safe-area padding; no header navigation links, no footer inside the app shell, no "رجوع للمتجر" dead ends.
3. **Claim above the fold.** At 320×844 and 390×844: first input visible without scrolling; submit visible within one screen; no marketing card above the form; measured in CI with a Playwright assertion.
4. **Claim states the gift and the deadline in the headline,** not a loyalty card. "VIP" does not appear in any customer-facing string (grep = 0).
5. **Claim success is a counter screen.** Gift name, customer name, absolute expiry (`Africa/Algiers`), large QR, one instruction ("ورّيها للفريق"). No other content above it.
6. **Card face = identity + gift + deadline + QR.** Points, referral, birthday, push, install, token fragments, and "منذ" identifiers are absent; removed features have no UI, no strings, no nav, no route.
7. **Browser jargon is gone.** Zero occurrences of "المتصفح"/"browser"/permission-error copy in customer UI; every failure has one in-app recovery action.
8. **Today exists and cannot be empty when there is work.** It is computed from customers/vouchers (expiring within 24h + unresolved visits + due outcomes), independent of cron and notifications, sorted by expiry, server-rendered with a visible date. An empty state appears only when the computed list is genuinely empty.
9. **Today rows are actionable in one tap.** Each row: name, phone (LTR-isolated), gift state, hours left with absolute deadline, last outcome, and ≥3 one-tap outcomes (تم التواصل · جاء · شرا · ما جاءش) plus WhatsApp. Outcome persists with timestamp + actor, updates optimistically, and can be undone.
10. **Owner cold start ≤2 taps.** Long-press app shortcut / remembered entry → Today. A new device asks for the PIN once; "ابقني داخل" defaults on for 30 days; a one-tap "اقفل" exists on every owner screen; no per-IP lockout shared across staff devices.
11. **Every owner action has feedback in <100 ms.** Optimistic row updates and skeletons on navigation (`loading.tsx` for every route that queries), measured on a throttled profile; no blank screens.
12. **Nothing lies about platform capability.** No Wallet, no background location, no geofence, no competitor targeting, no guaranteed push, no "offline" without a visible card entry point. The promise set is exactly: card/QR on screen, 48h real deadline, staff WhatsApp, showroom in Chéraga.
13. **Offline resolves to the card.** With the app installed and a card cached: offline launch shows the card + gift + QR. Without a cached card: one action to open the last card. No screen that promises offline and offers only a dead link.
14. **Errors and 404s are branded, single-language, RTL, and actionable.** Zero Next.js default pages; no internal digest displayed; WhatsApp fallback offered.
15. **Arabic typography is correct.** Zero letter-spacing on Arabic (CI assertion on computed styles), no `uppercase` on Arabic, Arabic body leading ≥1.7/display ≥1.25, dates as `dd/MM/yyyy` or long Arabic (no bidi-reordered year-first strings), phone numbers and Latin codes in `<bdi dir="ltr">`.
16. **Touch and gestures are native.** 0 targets <44 px (56 for primary) across every screen at 320/390/768; `overscroll-behavior-y: contain`; no pull-to-refresh reload; all hover styles behind `(hover: hover)`; tap highlight normalized.
17. **The visual system is replaced, not adjusted.** No cream/terracotta/olive/gold token set as shipped; no rounded-card-as-only-composition; no gradients as art; no placeholder initials sold as products; at least the showroom and the real gift photographed by the shop, or no imagery.
18. **Trust is verifiable.** Every claim in `docs/COPY.md`'s register has an in-app proof surface with a real link or is deleted; no rating badge without the Google reviews destination; no test/demo records in the owner's numbers or in the video.
19. **Locale is complete.** Per-locale page titles, manifest name/description/start_url, `lang`/`dir` on every error and edge screen; no French title on an Arabic screen; no mixed-language sentence.
20. **The physical shop is in the app.** Name, address (canonical spelling), map action, phone/WhatsApp, and computed opening hours with today's status — reachable from the card and Today in one tap.
21. **The cash transaction is either modeled or explicitly out.** If purchases are logged: deposit, balance due, delivery date, model tried, and a WhatsApp confirmation to the customer. If not: outcomes say "شرا — سجّلو في الدفتر" and the UI does not pretend to be an accounting system.
22. **Evidence gates:** every screen shipped with screenshots at 320/390/768/1440, AR and FR, including empty, expired, offline, error, 404, permission-denied, first-run; axe/Lighthouse accessiblity and target-size audits pass; Lighthouse mobile ≥95 on a production build.

---

## Appendix — evidence index

Supplied: [`home-ar-mobile.png`](../screenshots/home-ar-mobile.png) · [`home-fr-mobile.png`](../screenshots/home-fr-mobile.png) · [`home-ar-desktop.png`](../screenshots/home-ar-desktop.png) · [`product-ar-mobile.png`](../screenshots/product-ar-mobile.png) · [`card-ar-mobile.png`](../screenshots/card-ar-mobile.png) · [`admin-dashboard-ar.png`](../screenshots/admin-dashboard-ar.png) · [`setup-live.png`](../screenshots/setup-live.png)

New (live, 2026-12-11): [`live-home-ar-390x844.png`](evidence/live-home-ar-390x844.png) · [`live-home-ar-full.png`](evidence/live-home-ar-full.png) · [`live-home-ar-320x844.png`](evidence/live-home-ar-320x844.png) · [`live-home-ar-1440x900.png`](evidence/live-home-ar-1440x900.png) · [`live-home-fr-390x844.png`](evidence/live-home-fr-390x844.png) · [`live-claim-ar-390x844.png`](evidence/live-claim-ar-390x844.png) · [`live-claim-ar-full.png`](evidence/live-claim-ar-full.png) · [`live-claim-fr-390x844.png`](evidence/live-claim-fr-390x844.png) · [`live-claim-ar-1440x900.png`](evidence/live-claim-ar-1440x900.png) · [`live-card-recover-ar-390x844.png`](evidence/live-card-recover-ar-390x844.png) · [`live-product-ar-390x844.png`](evidence/live-product-ar-390x844.png) · [`live-product-ar-full.png`](evidence/live-product-ar-full.png) · [`live-product-ar-1440x900.png`](evidence/live-product-ar-1440x900.png) · [`live-catalog-ar-390x844.png`](evidence/live-catalog-ar-390x844.png) · [`live-admin-login-ar-390x844.png`](evidence/live-admin-login-ar-390x844.png) · [`live-privacy-ar-390x844.png`](evidence/live-privacy-ar-390x844.png) · [`live-notfound-ar-390x844.png`](evidence/live-notfound-ar-390x844.png) · [`live-offline-ar-390x844.png`](evidence/live-offline-ar-390x844.png) · [`live-offline-catalog.png`](evidence/live-offline-catalog.png) · [`live-measurements.json`](evidence/live-measurements.json) (DOM measurements quoted above).

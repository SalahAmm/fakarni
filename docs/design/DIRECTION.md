# Visual direction — «بطاقة المحل» / The Counter Pass

**Status:** v1 direction, ready to implement. **Branch:** `focus/vip-loop`. **Scope:** the one loop that is left — the Walk-in VIP Pass (customer) and Owner Today / Follow-Up (shop). **Owner of this doc:** design. **No app code lives here.**

**This document supersedes `DESIGN.md`** for palette, type, layout, motion, and anti-patterns. `DESIGN.md` still describes the rejected v0 build; the palette and type sections of `DESIGN.md` must not be followed. The implementation task rewrites `DESIGN.md` from this document; until then, this file is the source of truth.

**Relationship to the sibling docs (read these before changing a screen):**

- [`PRODUCT-INTENT.md`](./PRODUCT-INTENT.md) owns **scope** — the one loop, the two features, what was cut.
- [`FLOWS.md`](./FLOWS.md) owns **flows, routes, states, and screen inventory** (C1–C7, S1–S2, O1–O9). This document does not re-route anything.
- [`BLUEPRINTS.md`](./BLUEPRINTS.md) owns **component structure, control sizes, states, and absences**. Its §0.1 and §0.6 explicitly defer colours, fonts, imagery, and radius to this document — where they differ on a *visual value* (radius, tab label size, indicator weight, column width, sheet radius), **this document wins**.
- This document owns **visual identity**: materials, palette, type, photography, icons/splash, motion, and the banned-pattern list.

The customer and owner tab labels, routes, and screen names below follow `FLOWS.md` §2 exactly; if `FLOWS.md` changes, this document's labels follow it, not the other way round.

**Evidence base:** every colour, crop, and byte figure below comes from the shop's own public site and its assets, read on **2026-12-11**. Sources are recorded with hashes and exact sizes in [`ASSETS.md`](./ASSETS.md). The screenshots in `docs/screenshots/` (`home-ar-mobile.png`, `card-ar-mobile.png`, `product-ar-mobile.png`, `setup-live.png`, `home-fr-mobile.png`, `home-ar-desktop.png`, `admin-dashboard-ar.png`) are the **rejected baseline**, kept only for before/after comparison.

**In one paragraph.** The app is a counter utility made of the shop's own materials: a claim ticket torn from a roll, a VIP pass sewn like a mattress label (chalk quilted face, ticking-blue seam and brand plaque, brass thread, a QR price-tag, a measurement-tape countdown), and an owner ledger of hairline rows with a coloured margin stripe. The palette is sampled from the shop's real logo, storefront, mattress cutaway, and parquet — royal blue `#1428A1`, night navy `#232840`, chalk `#ECEDE8`, brass `#C0A868`, ticker red `#A3202A`, walnut `#856149` — never cream and terracotta. One Arabic-first family (IBM Plex Sans Arabic, 400/600, zero tracking), a 480px app column at every width, no shadows, no gradients except one photo scrim, and one orchestrated motion (claim → pass). Every image is the shop's own. The scanner is the only dark, full-screen surface. If it is not one of those three objects, it does not exist in v1.

---

## 1. The current design, and why it is rejected

The current build is a warm editorial DTC landing page wearing a loyalty card. It is not a tool, and nothing in it could only belong to this shop.

| Current tell | Exact evidence | Why it fails here |
| --- | --- | --- |
| Warm cream ground | `--background: #FAF6F0` | The most common AI-generated surface; says "editorial brand" not "showroom counter". Matches the `frontend-design` calibration cluster item 1 (cream + terracotta). |
| Terracotta CTA | `--brand: #A9502B`, buttons on `#FFF9F4` | The default "warm clay" accent that appears regardless of subject. On this brief it could be a bakery, a ceramics studio, or a mattress shop. |
| One radius on everything | `--card` surfaces at 16–28px, chips, inputs, images | The SaaS-card kit: hierarchy is expressed only by size, never by material. |
| Tracked Latin labels | `MYLIFE VIP` at `letter-spacing` wide, uppercase | A Latin-centric tell. Arabic cannot be tracked without breaking joins; the label treatment announces "designed for an English template". |
| Identical card grid | 3 product cards of identical shape, identical 4:3 illustration, identical price row | Content chopped into a repeating component, so nothing is allowed to be the one important thing. |
| Hero template | Eyebrow + 2-line headline + sub + 2 CTAs + 3 trust rows | Marketing page structure in a 10-second in-shop utility. The user is standing in the shop, not reading a landing page. |
| Numbered step circles | `1 / 2 / 3` in tinted circles ("كيفاش تحجز هديتك؟") | Numbered markers used as decoration; the flow is a single claim, not a 3-step sequence page. |
| Invented product art | SVG mattress/bed illustrations (`product-art.tsx`) | The shop publishes its own storefront, bed, and mattress-cutaway photos. Drawing a mattress instead of using the shop's photo is the central miss of the current design. |
| Olive "visit us" block | `--primary: #2F4036` dark green panel | A fourth accent, unrelated to any material in the shop, added to break up the cream. |
| 1120px desktop layout | `max-width: 1120px` public shell | Treats the product as a website. This is a phone utility installed from a QR poster. |

**What survives and is not up for redesign:** the approved copy and claims register in `docs/COPY.md` (no invented values, no discount framing, no medical claims), the 48-hour real expiry, RTL correctness, WCAG AA, the performance budgets, the zero-third-party rule, and the Arabic-first default. The copy is good. The visual system around it is what failed.

---

## 2. The idea: one loop, three objects, one device

The app is the shop's own counter paperwork, turned into something you carry:

1. **The ticket** — the claim screen. A claim ticket torn from a roll at the counter: storefront photo, a notched top edge, ruled fields, a red 48-hour stamp on the stub.
2. **The pass** — the VIP card. Not a rounded fintech card: a **sewn mattress label on ticking**. Chalk quilted face, ticking-blue seam and brand plaque, brass thread on the name label, a QR in a white price-tag square, and a **measurement-tape countdown** along the bottom edge.
3. **The ledger** — Owner Today. A counter ledger: three plain counters, hairline-ruled rows, a coloured stripe in the margin for who needs action, and a bottom sheet that is the customer's docket.

The scanner is the only surface that is a *device* rather than an object: full-screen camera, dark chrome, four bracket ticks, no decoration. The owner is the only person who sees it.

**The one memorable element is the tape.** Everything else is quiet: no shadows, no gradients, no ornament. If a screen is not one of these three objects, it has no business being in v1.

### 2.1 Every material is sampled from the shop

Nothing in the palette is a mood-board invention. Each value is a pixel from the shop's own site or its own photography:

| Material | Where it comes from | Sample |
| --- | --- | --- |
| **Ticking Blue** `#1428A1` | The background of the shop's logo, pixel `(20, 40, 161)` — uniform across the file | `#1428A1` |
| **Night Ticking** `#232840` | The mattress side-wall in the shop's own bed photo | `#242A44`–`#2A2F4C`, normalised |
| **Chalk** `#ECEDE8` | The quilted ticking cover in the shop's mattress-cutaway photo | `#E9E9E9`–`#ECEDEA`, normalised |
| **Thread Brass** `#C0A868` | The gold Arabic lettering on the storefront fascia | `#C0A868` dominant |
| **Ticker Red** `#A3202A` | The red LED ticker in the shop's storefront photo | `#A00020`–`#982830`, normalised |
| **Parquet Walnut** `#856149` | The parquet floor / bed frame in the shop's family-room photo | `#856149` |

The white quilting, the blue side-wall, the yellow foam, the brass sign, the red ticker: this is what the shop actually looks like at night in Chéraga. The UI is built out of that, not out of a "premium bedding" category template.

### 2.2 Six principles

1. **One object per screen.** Claim = ticket. Pass = label. Today = ledger. Scan = camera. Never two objects competing.
2. **Colour is function, never decoration.** Blue = "this is yours". Red = "the clock is running". Brass = thread and label marks. Walnut = a structural rail. Nothing is coloured to fill space.
3. **Photos are the shop's, or there is no photo.** No stock, no AI images, no drawn mattresses. The claim screen, the Shop screen, and one optional construction photo on the card carry the shop's photography; the pass carries no photograph, because the QR needs a clean field.
4. **Paper, not cards.** Separation is a 1px hairline, a material change, or empty space — never a shadow.
5. **Arabic sets the metrics.** Sizes, line-heights, and box heights are designed on Arabic text first; French is a full second locale, not an afterthought dropped into Arabic boxes.
6. **Motion only answers an action.** One orchestrated moment (claim → pass). Everything else is instant or a 120–240ms state change.

### 2.3 What this is not

Not a marketing site (no hero, no trust badges, no feature grid). Not a fintech card (no rounded gradient pass, no holographic). Not a dark "premium" theme (the owner reads the ledger in daylight). Not a dashboard (no KPI cards, no charts, no sparklines). Not a catalog (removed in v1).

---

## 3. Palette

Six colours plus one derived paper tint. The ground is **Chalk**, a cool chalk-grey sampled from the quilted ticking — explicitly not cream. Usage shares are a hard budget: if a screenshot has more than ~10% blue, it is wrong.

| Name | Hex | Role | Budget | Never |
| --- | --- | --- | --- | --- |
| **Chalk** | `#ECEDE8` | App ground, app bar, tab bar, sheet base | 55–62% | Never as a card fill, never behind a photo |
| **Paper** *(derived from Chalk)* | `#F7F8F4` | Pass face, ticket, ledger sheet, sheets | 12–18% | Never as a second "card colour" — only as "a sheet of paper on the counter" |
| **Night Ticking** | `#232840` | All body and heading text; scanner chrome base (`#0F1119`, derived) | 20–25% | Never as a decorative dark panel, never behind the pass |
| **Ticking Blue** | `#1428A1` | The pass's seam and plaque, primary buttons, active tab, focus ring | 5–8% | Never as body text on Paper at small sizes, never as a section background |
| **Thread Brass** | `#C0A868` | Stitch dashes, label corner bartacks, 1px thread rules, docket checkbox marks | 1–2% | **Never as text** (1.97:1 on Chalk). It is thread, not ink. |
| **Ticker Red** | `#A3202A` | The 48-hour stamp, expiry text, the tape's deadline marker, destructive text link | ≤1% | Never as a button fill, never as a large surface, never twice on one screen |
| **Parquet Walnut** | `#856149` | 1px structural rails only: tab-bar top rule, the rule under the Today date, ledger day dividers | ≤1% | Never as text, never as a fill, never a second border on the same element |

**Why Ticker Red and not a generic signal red:** the red already exists in the shop, in the LED ticker above the door. Using it for the deadline is honest — it is the colour of the shop's own "happening now" sign. It is only ever a stamp or a mark, never a surface, so it reads as urgency without reading as an error state.

**Why brass is not gold:** the fascia lettering is muted brass, not metallic gold. `#C0A868` is a thread colour. It is deliberately below 2:1 on chalk, which is the point: it must never become text, so it can never become decoration that pretends to be information.

### 3.1 Semantic tokens (exact mapping)

Set the semantic layer; do not introduce new hues. Every value below is required.

| Token | Value | Notes |
| --- | --- | --- |
| `--background` | `#ECEDE8` | Chalk |
| `--foreground` | `#232840` | Night Ticking |
| `--card` | `#F7F8F4` | Paper |
| `--card-foreground` | `#232840` | |
| `--primary` | `#1428A1` | Ticking Blue |
| `--primary-foreground` | `#F7F8F4` | Paper on Blue = 10.65:1 |
| `--secondary` | `#F7F8F4` | outlined controls |
| `--secondary-foreground` | `#232840` | |
| `--muted` | `#E4E5E0` | Chalk one step darker (a step of the same neutral, not a new hue); disabled fills and inert surfaces only |
| `--muted-foreground` | `#5B5F6F` | Night Ticking at 72% on Chalk = 5.39:1 |
| `--border` | `#D4D5D4` | Night Ticking at 12% on Chalk |
| `--input` | `#C8CACA` | Night Ticking at 18% on Chalk |
| `--ring` | `#1428A1` | focus ring, 2px |
| `--destructive` | `#A3202A` | Ticker Red |
| `--radius` | `4px` | coss derives sm/md/lg from this; see §5.3 |
| `--font-sans` / `--font-heading` | IBM Plex Sans Arabic | see §4 |
| `--tape`, `--stamp`, `--thread`, `--rail` | `#1428A1`, `#A3202A`, `#C0A868`, `#856149` | the four material accents, used only by the components specified here |
| `--scanner-ground` | `#0F1119` | derived: Night Ticking over black, for the camera chrome only |

Delete the old hue tokens `--brand`, `--gold`, `--cream`, `--info`, and every chart token that no v1 screen uses.

### 3.2 Tints (alpha values, with the resulting hex on Chalk / Paper)

Tints are the only permitted variation. Do not create new light/dark variants.

| Use | Alpha of Night Ticking | On Chalk | On Paper |
| --- | --- | --- | --- |
| Secondary text, labels | 72% | `#5B5F6F` (5.39:1) | `#5E6272` (5.68:1) |
| Inactive tab icon/label, placeholders | 55% | `#7D818C` (3.31:1 — UI/icon only, not body copy) | `#828691` |
| Disabled label | 45% | `#92949C` (2.57:1 — disabled only) | `#92949C` |
| Field rule, hairline | 18% | `#C8CACA` | `#D1D3D4` |
| Structural hairline | 12% | `#D4D5D4` | `#DEDFDE` |
| Pressed fill | 6% | `#E0E1DE` | — |

### 3.3 Measured contrast (WCAG 2.2, sRGB, computed — not estimated)

| Pair | Ratio | Verdict |
| --- | --- | --- |
| Night Ticking on Chalk | **12.32:1** | AAA body |
| Night Ticking on Paper | **13.59:1** | AAA body |
| Ticking Blue on Chalk | **9.66:1** | AAA body |
| Ticking Blue on Paper | **10.65:1** | AAA body |
| Paper on Ticking Blue | **10.65:1** | AAA (button labels) |
| Chalk on Night Ticking | **12.32:1** | AAA |
| Ticker Red on Chalk | **6.38:1** | AA body, AAA large |
| Ticker Red on Paper | **7.04:1** | AAA body |
| Chalk on scanner ground `#0F1119` | **16.01:1** | AAA |
| Thread Brass on Chalk | 1.97:1 | **Non-text only** (threads, marks) |
| Walnut on Paper | 5.18:1 | 1px rule only, decorative |

Red text at any alpha below 100% fails (72% red on Paper = 4.08:1). Therefore: red text is always full Ticker Red; red tints are allowed only for 1px marks (the tape marker, a field rule in error state).

### 3.4 Colour laws

1. **One blue surface per screen, maximum.** A "surface" is a filled area. On the card the blue is the seam + plaque (one object moment); the active tab is blue ink, not a surface. On Today the active filter rule is ink; the only blue fill is inside the sheet.
2. **Red appears at most once per screen**, except the tape's marker plus the stamp on the same pass, which count as one "deadline" moment.
3. **Brass is 1–1.5px strokes and 6px dashes only.** No brass text, icons, or fills.
4. **Walnut is a hairline.** It replaces the generic grey border on structural rails (tab bar top, day divider) so the frame reads as wood, not as a CSS default.
5. **Gradients are allowed only as a scrim over a photograph** — one `linear-gradient`, Night Ticking at 15%→72%, and only where chalk text sits on the photo. No gradient on any non-photo surface, no gradient text, no blobs, no mesh.
6. **No shadows at all** except the bottom sheet's top edge (see §5.9). Depth is expressed by paper on chalk, not by elevation.
7. **Dark mode is not in v1.** The manifest and the app are light. The only dark surface is the scanner.
8. **No pure black and no pure white as UI colours.** `#FFFFFF` is allowed only inside the QR quiet zone (scanner reliability), and `#0F1119` only as the camera ground.

---

## 4. Typography

### 4.1 One family: IBM Plex Sans Arabic

**One family. Not two.** The face must carry Arabic and French in the same voice, at 12–30px, with tabular numerals — a second display family would only reintroduce an editorial voice the product does not need, and the performance budget allows one self-hosted family.

**Why this family:**

- **Verified coverage of both scripts in one file.** The shipped 400 face (v15, 219,592 B TTF) maps Latin `A–Z`, `a–z`, Western digits `0–9`, the Arabic block (252/256 codepoints), Arabic presentation forms A/B, the Arabic comma `U+060C`, and `€`. A mixed Arabic/French/digit UI needs no second family and no fallback flashing.
- **It is an engineering grotesque, not an editorial serif.** Low contrast, flat terminals, wide counters, a strong baseline: the register of a spec label, a docket, a measurement sticker — the three physical objects this product is made of.
- **It is not the current font.** Alexandria gave the v0 build its soft, generic "warm brand" tone. Changing the face is part of changing the argument.
- **It is not a default.** Noto Sans Arabic, Tajawal and Cairo are the faces a template reaches for; they are acceptable fallbacks only if Plex fails the verification in §4.5, never the first choice.
- **Licence:** SIL Open Font License 1.1 — self-hostable, subsettable, no external request. Load via `next/font` (build-time download and self-host), never a `<link>` to a font CDN.

**Weights: exactly two — 400 and 600.** (Plex ships 100–700; we load 400 and 600 only, in two subsetted `woff2` files, both preloaded.) Hierarchy comes from size and colour, not from a third weight. 700 is not loaded; if a design needs 700 to be legible, the size is wrong.

### 4.2 Type scale (Arabic-first, 390px reference)

Line-heights are set for Arabic first; Arabic needs more vertical room than Latin for its ascenders, descenders, and marks. Latin-only strings inherit the same line box so components never jump between locales.

| Token | Size / line-height | Weight | Use | Notes |
| --- | --- | --- | --- | --- |
| `type-pass-name` | 30 / 38 | 600 | The customer's name on the pass | The largest thing on the pass; never bold-700 |
| `type-counter` | 28 / 32 | 600 | Today's three counters | Tabular, `bdi` |
| `type-screen-title` | 20 / 30 | 600 | App-bar title | One line, truncates with ellipsis |
| `type-sheet-title` | 22 / 32 | 600 | Customer name in the Today sheet | |
| `type-price` | 22 / 28 | 600 | Money, when shown | `tnum`, `dir=ltr`, `bdi` |
| `type-row-title` | 16 / 24 | 600 | Ledger customer name | |
| `type-body` | 15 / 25 | 400 | Pass meta, ledger meta, paragraphs | Arabic 1.66 |
| `type-button` | 16 / 24 | 600 | All 56px buttons | Never uppercase, never tracked |
| `type-label` | 13 / 20 | 600 | Sewn-label line, field labels, stamp text | No tracking, no uppercase |
| `type-meta` | 12 / 20 | 400 | Hints, dates, offline note | Ink 72% |
| `type-tab` | 12 / 16 | 600 | Bottom-tab labels | |
| `type-tape` | 11 / 14 | 600 | Tape tick numerals | Tabular, ink 55% |
| `type-remains` | 15 / 22 | 600 | «باقي 40 ساعة» | Tabular |
| `type-stamp` | 13 / 18 | 600 | «48 ساعة», «انتهت» | Rotated −4°, Ticker Red |
| `type-link` | 13 / 20 | 400 | Privacy, recover, destructive text buttons | Underlined 1px |

Absolute rules:

- **`letter-spacing: 0` everywhere.** No `tracking-*` utility, no `tracking-wide`, no `uppercase` class. Arabic is a connected script; tracking breaks joins and kerning and instantly reads as a Latin design with Arabic poured in. The only "tracking" in the product is physical: the brass stitch dashes on the pass.
- **No italic, no synthetic bold.** `font-synthesis: none`; only real 400/600.
- **Tabular numerals only where numbers are compared or counted:** counters, tape, remaining time, prices, phone, dates. `font-variant-numeric: tabular-nums` on those elements; proportional elsewhere.
- **Every numeral that sits inside Arabic text is isolated** with `<bdi>` or `unicode-bidi: isolate`, and prices/phones use `dir="ltr"`.
- **Arabic body line length: 32–40 characters** (the 480px column enforces this). No justification, no hyphenation, no `text-align: justify`.
- **Headings are not balanced per-word.** One idea per line, written that way; `text-wrap: balance` is not used (it produces the see-saw headline shape that reads as generated).
- **Minimum text size 12px for copy.** 11px is allowed only for the tape's tick numerals and the customer top bar's second line, which are labels, not copy.

### 4.3 The display mark is the logo, not a typeface

There is no display font. The shop's own mark — the white script *My Life Mattress* with its yellow *M* and feather — appears as an image in exactly one place: the **blue plaque** on the pass's brand tape (§5.6). The app icons are its only other use. That is the only "hand-made" voice in the product, and it is the shop's real hand. On C3 Shop the Arabic name is set in 600, with the Latin name as a 12px meta line beneath it, not inline.

Never re-set the logo in type, never trace it, never recolour it.

### 4.4 Arabic and French coexistence

Arabic is the default locale and the reference for every dimension; French is a complete second locale, not a translation layer inside Arabic screens.

- **One script per line/phrase.** Do not mix Arabic and Latin inside a sentence unless the Latin run is a proper noun, an acronym, or a URL. `dir` switches whole screens, never half a paragraph.
- **The only Latin acronym in UI copy is `VIP`**, and it stays Latin in both locales (it is Latin in the approved Arabic copy). It gets no tracking and no special colour.
- **Proper nouns stay in their own script.** The shop is «ماي لايف ماتريس» in Arabic and *MyLifeMattress* in French; the gift is «ليلة هنية VIP» / *Nuit Sereine VIP*. Use the strings exactly as they exist in `lib/i18n/ar.ts` and `fr.ts`; never transliterate on the fly.
- **Numerals are Western Arabic digits (`0–9`) in both locales**, as is normal in Algeria. Prices: `14 800 دج` with a non-breaking space group separator and `دج` in Arabic, `14 800 DA` in French. Phone: `05 55 12 34 56`, isolated LTR, in `<bdi>`.
- **Dates:** `Intl.DateTimeFormat("ar-DZ", { weekday: "long", day: "numeric", month: "long", numberingSystem: "latn" })` in Arabic — «الخميس 11 ديسمبر», no year in the app bar; French «jeudi 11 décembre». Time zone is Africa/Algiers; times are displayed, never computed in the browser's zone.
- **French does not get its own visual system.** Same sizes, same weights, same line boxes. The line box is set from the Arabic requirement so FR/AR switching never shifts layout. French body copy may use line-height 1.5 inside the same 25px box.
- **RTL mirroring:** use logical properties only (`ms/me/ps/pe/start/end`). Mirror chevrons and the tape's direction. Never mirror the QR, the logo plaque, photographs, or the Arabic sign inside them.
- **No French string set in uppercase** as a label treatment — that is the tracked-Latin tell again, in another costume.

### 4.5 Font verification gate (run once in the implementation task)

1. Confirm the loaded `woff2` files are self-hosted and cover `U+0600–06FF`, `U+0041–005A`, `U+0061–007A`, `U+0030–0039` (already verified against the upstream 400 TTF: pass).
2. Confirm `tnum` produces equal-width digits in the 400 and 600 faces (compare `1111` and `8888` at 28px; widths must match).
3. Confirm a Darja string with diacritics or a long الأسماء (e.g. «عبد الرحمان بن عيسى») does not clip at `type-pass-name` on a 360px screen.
4. If any step fails: fall back to **Noto Sans Arabic** (same two weights, same scale) and record the swap in this document. No third family, no runtime Google Fonts link.

---

## 5. Layout

### 5.1 The app column

The product is a phone utility. There is **one column, 480px maximum, centred**, at every viewport width.

- Mobile: full width, 16px inline gutters; content inside the app bar and tab bar.
- Desktop/tablet (≥768px): the same 480px column on Chalk, with 1px Night-Ticking-12% vertical rules on both sides and 24px top/bottom margin. No 1120px marketing shell, no hero, no two-column anything.
- The app bar and tab bar inside the column, full column width.
- No horizontal scroll at 320–1440px. At 320px the pass loses its side margins to 12px; everything else holds.

### 5.2 Spacing and measures

4px base. Permitted steps: 4, 8, 12, 16, 20, 24, 32, 40, 56, 72. Gutters 16px. Screen vertical rhythm: app bar → 16px → content → tab bar. Section separation is 24px, or a single hairline — never both.

### 5.3 Radius hierarchy (this is how the design refuses the "rounded card kit")

| Element | Radius | Why |
| --- | --- | --- |
| Pass, ticket, ledger, sheets of paper | **4px** | Die-cut paper; not a card |
| Buttons, inputs, list rows, tab bar | **0px** | Utility controls are rectangular |
| Bottom sheet | **16px top corners only** | It is a native sheet, not paper |
| Tab-bar scan key | **12px** | A physical key, not a pill |
| Tags, stamps, chips | **2px** | Stamped ink |
| QR block and its crop marks | **0px** | A printed block |

Nothing else is rounded. A screenshot in which every surface shares one radius is rejected.

### 5.4 Screen inventory (routes and labels per `FLOWS.md` §2)

Four screens carry an object. Everything else inherits the shell and stays a plain list or form — it does not get its own visual conceit.

| Screen | Route | Object | Visual job |
| --- | --- | --- | --- |
| **C1 Claim** | `/` when no card, `/claim` | The ticket | The notched ticket edge, ruled fields, the red 48-hour stamp |
| **C2 Card** (tab 1) | `/card`, `/card/<token>` read-only | The sewn label | The pass object, then the gift docket, then the actions |
| **C3 Shop** (tab 2) | `/shop` | — (shell) | The shop's real storefront photograph, address, and the three ways to reach it |
| **C4 Account** (tab 3) | `/account` | — (shell) | A plain list: install, reminder, privacy, clear card |
| **C5 Recovery** | `/recover` | — (shell) | A single ruled phone field and one 56px action |
| **C6 Privacy** | `/privacy` | — (shell) | Plain prose, 15/25, no card containers |
| **C7 Invalid card** | `/card/<token>` invalid | — (shell) | One sentence and one way out |
| **S1 / S2** | overlays on C2 | — (sheet) | Install and reminder sheets, per `BLUEPRINTS.md` |
| **O1 Login / lock** | `/admin/login` | — (shell) | A PIN field and one keypad; no marketing inside the app |
| **O2 Today** (tab 1) | `/admin` | The ledger | The filter index, hairline rows, margin stripes |
| **O3 Outcome sheet** | overlay on O2/O5 | The customer docket | 56px actions, undo snackbar, no toast |
| **O4 Scan** (tab 2) | `/admin/scan` | The camera | Full-bleed camera, four bracket ticks, manual phone fallback |
| **O5 Customer sheet** | overlay on O4 | The customer docket | Same sheet as O3, more context |
| **O6 Settings** (tab 3) + subpages | `/admin/settings` | — (shell) | Plain list; the poster and gift terms live here |
| **O7 / O8 Setup** | `/setup?key=…` | — (shell) | Two steps, same forms and 56px controls |
| **O9 Poster** | `/admin/poster` | — (print) | A true A4/A5 print page; chalk on paper, big QR, no screen chrome |

No v1 screen gets a dashboard, a KPI card row, a catalog grid, a broadcast composer, or a points/purchase form. Those are cut by `PRODUCT-INTENT.md`; they must not reappear here as "extra polish".

### 5.5 Wireframes (inline-start edge on the right, RTL)

**C1 Claim** — ticket, not a form card. (The current build already has the notched edge, the red stamp, the ruled fields, and the brass check square; the storefront strip is the pending visual asset — `ASSETS.md` §3.)

```
┌──────────────────────────────────────────────┐
│ ماي لايف ماتريس            Français  ⌂       │  customer top bar: brand line,
│ بطاقة الزيارة                                 │  14/18 600 + 11/16 meta, 44px hits
├──────────────────────────────────────────────┤
│▒▒▒▒▒▒ storefront strip 132px ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│  store.webp, scrim 15→72%
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒ امسح، جرّب، احجز ▒▒▒▒▒▒▒▒▒▒▒▒▒│  12/20 chalk
├─── ○ ○ ○ ○ ○ ○ ○ ○ ○ ────────────────────────┤  notched ticket edge (8px, every 16px)
│ ╭───────────╮                                 │  stamp 1.5px Ticker Red,
│ │ 48 ساعة   │   ليلة هنية VIP                │  20/30 600; title 20/30 600
│ ╰───────────╯   هديتك محجوزة 48 ساعة، بدون    │  subtitle 12/20 72%
│                 تخفيض على السعر.               │
│  الاسم                                        │  label 13/20 600
│  أمين بن علي                                  │  value 16/24 600
│  ────────────────────────────────────────────│  1px ink 18%
│  رقم الهاتف                                    │
│  05 55 12 34 56                              │  dir=ltr, tabular
│  ────────────────────────────────────────────│
│  رقم جزائري يبدأ بـ 05 أو 06 أو 07.            │  meta 12/20 72%
│  ▢ موافق على تواصل المتجر معي بخصوص هديتي.     │  20px ink-55% check square
│  ┌───────────────────────────────────────┐   │
│  │            احجز هديتي                  │   │  56px, Ticking Blue
│  └───────────────────────────────────────┘   │
│  عندك بطاقة؟  استرجعها   شروط الهدية  الخصوصية │  links 13/20, 44px hits
│  بلا بطاقة بنكية. الاسم ورقم الهاتف فقط.      │  stub, meta 12/20 72%
└──────────────────────────────────────────────┘
```

**C2 Card** — the pass object, then the gift docket, then the actions, then the tab bar. Measured for a 390px screen; only the width changes on other phones.

```
┌──────────────────────────────────────────────┐
│ ماي لايف ماتريس            Français  ⌂       │  same top bar
├──────────────────────────────────────────────┤
│┌────────────────────────────────────────────┐│  margin 16
││▀▀▀▀▀▀▀ 3px Ticking Blue seam ▀▀▀▀▀▀▀▀▀▀▀▀▀││
││ [logo plaque 80×28]          زائر           ││  brand tape 48px
││ ┌─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐  ││  sewn label: dashed brass
││ │ بطاقتك                              │  ││
││ │ أمينة بن علي                        │  ││  name 30/38 600
││ │ 05 55 12 34 56                      │  ││  phone 15/22 tabular LTR
││ └─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘  ││
││                 ┌──────────────┐            ││  QR 176×176, white quiet
││                 │     QR       │            ││  zone 12, 4 crop marks
││                 └──────────────┘            ││
││            ورّي هذا QR للفريق في المحل.      ││  hint 12/20 72%
││  48 ────────────┬───────────────┬───── 0     ││  tape 64px, 48 at start
││                  ▮                           ││  red marker at remaining
││                        باقي 48 ساعة          ││  15/22 600 tabular
││ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  ││  perforation ink 30%
││ VIP-XR7SY3                    نسخ رابط البطاقة││  stub 56px
│└────────────────────────────────────────────┘│
│  هديتك                                        │  13/20 600, 24px above
│  ليلة هنية VIP                    VIP-XR7SY3  │  title 20/30 + code meta
│  ▢ وسادة مريحة هدية مع أول مرتبة              │  brass hollow square
│  ▢ دليل العناية بالمرتبة                      │
│  ▢ تجربة المرتبة في المعرض                    │
│  ────────────────────────────────────────────│
│  بدون تخفيض على السعر: الهدية زايدة.           │  meta 12/20 72%
│  ▸ شروط الهدية                                │  native <details>
│  ┌───────────────────────────────────────┐   │
│  │            راسل المتجر                 │   │  56px outlined
│  └───────────────────────────────────────┘   │
│  ثبّت البطاقة                            58%  │  install row 64px + meta
│  ذكّرني قبل ما تنتهي هديتي                0 %  │  reminder row + switch
│  ────────────────────────────────────────────│
│  مسح البطاقة من الجهاز                        │  Ticker Red 13/20, last
│  البطاقة محفوظة على هذا الجهاز.               │  offline note, meta
├──────────────────────────────────────────────┤
│   بطاقتي        المتجر        حسابي           │  tab bar 64 + inset
└──────────────────────────────────────────────┘
```

**C3 Shop** — shell screen, one photograph. No new object:

```
┌──────────────────────────────────────────────┐
│  storefront photograph, 4:3, full column       │  storefront.webp
├──────────────────────────────────────────────┤
│  ماي لايف ماتريس                              │  20/30 600
│  MyLifeMattress                               │  12/20 meta, separate line
│  الشراقة، الجزائر العاصمة                      │  15/25
│  ┌───────────────────────────────────────┐   │
│  │  افتح الخريطة                          │   │  56px rows, hairline split
│  ├───────────────────────────────────────┤   │
│  │  اتصل بنا                              │   │
│  ├───────────────────────────────────────┤   │
│  │  راسلنا على واتساب                     │   │
│  └───────────────────────────────────────┘   │
│  [cutaway photograph, optional, lazy]         │  16:9, caption 12/20
│  ورّي بطاقتك عند الدخول.                      │  meta 12/20 72%
├──────────────────────────────────────────────┤
│   بطاقتي        المتجر        حسابي           │
└──────────────────────────────────────────────┘
```

**O2 Today** — the counter ledger. Five counts double as the filter index (per `FLOWS.md` §4.1); the return rate is a single ledger number, not a KPI card:

```
┌──────────────────────────────────────────────┐
│  اليوم                            ⟳ (44)  ⌂   │  owner top bar 56
│  الجمعة، 11 ديسمبر                            │  date 12/20 meta
│  الرجوع في 48 ساعة · 38% · 5 من 13            │  rate line 12/20; % 20/28 600
├──────────────────────────────────────────────┤
│ سجّلوا اليوم  تنتهي قريباً  ما رجعوش  رجعوا…   │  scrollable filter index,
│    12           3            24        5     │  number 20/28 600 + label
│  ▔▔▔▔▔                                       │  active = 2px blue rule
│▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁│  1px Walnut rail
├──────────────────────────────────────────────┤
│▌ أمينة بن علي                  باقي 6 ساعات   │  stripe Ticker Red (urgent)
│  05 55 12 34 56               آخر تواصل 18:40 │  phone + last contact meta
│  ┌──────────────┐  ┌──────────────────────┐  │
│  │   واتساب      │  │   سجّل النتيجة        │  │  56px pill + 56px outline
│  └──────────────┘  └──────────────────────┘  │
├──────────────────────────────────────────────┤
│▌ ياسين مرابط                   باقي 31 ساعة   │  stripe Night Ticking (new)
│  06 61 90 22                  جديد             │
├──────────────────────────────────────────────┤
│  سارة بلقاسم                  ما رجعوش من 4 أيام│  no stripe (waiting)
│  07 70 22 11                  آخر تواصل 10:05  │
└──────────────────────────────────────────────┘
```

Rules for the index: numbers are the filter, labels are 12/20 600, the strip scrolls horizontally with snap and **never** paginates or shows dots; the active cell gets a 2px Ticking Blue rule. When a filter is active, the top bar's end control changes to «الكل» (13/20) to return to the default list. Three counters are not enough — five counts and one rate are the whole Today header by `FLOWS.md`; any extra number is a cut, not a card.

**O4 Scan** — the camera is the screen; the tab bar is the only chrome over it (per `BLUEPRINTS.md` §0.3):

```
┌──────────────────────────────────────────────┐
│  ✕                                        ⌂   │  transparent bar, chalk on dark
│                                               │
│           ┌                  ┐                │  camera full-bleed, dark
│           │                  │                │  frame 264×264
│           │                  │                │  4 brackets 28×28, 2px chalk
│           │                  │                │  5 tape ticks on start edge
│           └                  ┘                │
│      وجّه الكاميرا لبطاقة العميل.              │  chalk 13/20
│  ┌───────────────────────────────────────┐   │
│  │  ضوّ           │   بحث برقم الهاتف      │   │  torch 56 + manual row
│  └───────────────────────────────────────┘   │
├──────────────────────────────────────────────┤
│   اليوم          مسح           الإعدادات      │  tab bar stays visible
└──────────────────────────────────────────────┘
```

### 5.6 The pass, measured

| Part | Spec |
| --- | --- |
| Container | Inline margin 16px (12px at 360px), Paper `#F7F8F4`, 1px `#D4D5D4` border, 4px radius, no shadow, `overflow: hidden` |
| Blue seam | 3px Ticking Blue full width, flush to the top border, inside the radius (the mattress's side-wall) |
| Brand tape | 48px tall, 10px inline padding, 28px-tall logo plaque (≈80px wide, real crop — see `ASSETS.md`) at the start edge + «زائر» meta at the end edge. **The plaque is an image of the real logo; the brand name is never re-set in type.** |
| Name label | Inset 12px; dashed 1px brass outline (`stroke-dasharray: 6 4`); 4 corner bartacks 6×6, 1.5px brass; internally: meta 12/20, name 30/38 600, phone 15/22 tabular `dir=ltr` |
| Quilt band | 24px, between the seam and the name label: 32×32 tile, 1px Night Ticking at 6%, two diagonals forming a diamond stitch. Nowhere else. Never behind text or the QR |
| QR block | 176×176 CSS px, `#FFFFFF` field + 12px quiet zone, QR modules in Night Ticking (12.3:1 — scans reliably), 1px `#D8D9D8` frame, four 12×12 crop marks in ink 45% placed 8px outside the corners |
| Hint | `card.showQr` «ورّي هذا QR للفريق في المحل.» 12/20, ink 72%, centred under the QR |
| Tape | 64px; base rule 1px ink 18%; 24 minor ticks (one per 2h) 1px × 6px; 7 major ticks at 48/40/32/24/16/8/0, 1px × 14px, numerals 11/14 600 ink 55%; ticks grow from the top; direction RTL (48 at the start/right edge, 0 at the end/left edge) |
| Tape marker | 2px × 26px Ticker Red at `remaining/48` of the tape width, with a 6×6 red square head at the top; no animation |
| Remaining | `type-remains`, end-aligned under the marker: «باقي 40 ساعة», «باقي أقل من ساعة»; Ticker Red when < 24h; «انتهت» at zero |
| Perforation | 1px dashed Night Ticking at 30%, full width, 0 margin |
| Stub | 56px tall; the gift voucher code (label 11/16 ink 55% + value 15/22 600 tabular) + a 56px text button «نسخ رابط البطاقة» (`card.copyLink`) |
| Expired state | No marker on the tape; the remaining text becomes «انتهت» in Ticker Red and the stamp «انتهت» appears rotation −4° in the stub. The QR stays fully legible |

**Tape direction check (the one place a builder can get it backwards).** The tape measures *time remaining*, not progress: at the moment of claim the marker sits at the **start edge, under the 48 label (right in RTL)**; at 24 hours remaining it is at the centre; as the deadline approaches it moves toward **0 at the end edge (left)**. Expired: no marker, «انتهت». The current build shows the marker at 0 while 48 hours remain — that is inverted and must be fixed before ship. The tape has 24 minor ticks (one per 2 hours) and 7 labelled majors; it does not animate between positions.

The pass fills the first viewport. Below it, in this order and nothing else: the gift docket (§5.5 C2); `راسل المتجر` (56px outlined, `card.shopWhatsapp`); an install row (64px, `card.install`) shown only when not installed; a reminder row (64px, `card.pushTitle`); the offline note (`card.offline`, 12/20 ink 72%) when offline; `مسح البطاقة من الجهاز` (`card.clear`) as a 13/20 Ticker-Red text button, last, 24px above the tab bar.

**Backgrounds, explicitly** (this answers "what is behind the claim and the card"):

| Screen | Background | Behind the form? |
| --- | --- | --- |
| Claim | Chalk `#ECEDE8`. The storefront strip is a **132px header band only**, above the ticket, with the scrim. The ticket itself is Paper, edge to edge of the column. | Never a photo behind the fields |
| Pass | Paper `#F7F8F4` inside a 1px hairline, 3px Ticking Blue seam at the top, 48px brand tape with the real logo plaque, a 24px quilt band, then the label and the QR. **No photograph anywhere in the pass.** | — |
| Gift docket (card) | Chalk ground behind it; the docket itself is Paper with hairlines; the cutaway photograph, if kept, sits *below* the docket, never behind text | Never |
| Shop | The storefront photograph is the header itself (top of the page, full column width); everything below is Chalk; the showroom photograph is a separate block lower down | Never |
| Today | Chalk ground; the ledger has no Paper container at all, only hairlines; Paper appears only inside the bottom sheet | Never |
| Scan | The camera feed is the background. No image, no pattern, no decoration over it except the frame and the chrome | — |

### 5.7 Top bar

Two variants, one 56px geometry:

**Customer top bar (C1–C4)** — a quiet brand line, not a marketing header:
- 56px + `env(safe-area-inset-top)`; Chalk; 1px bottom hairline only when content scrolls under it.
- Start: shop name `settings.shopName[locale]` at 14/18 600, and `owner.brandSubline` «بطاقة الزيارة» at 11/16 meta underneath. Two lines, truncating.
- End: locale switcher + team-access control, 44×44 hit areas, 20px icons, no filled background.
- No logo image in the top bar (the only place the logo appears is the pass plaque), no menu, no breadcrumbs.

**Owner top bar (O2, O4)** — a title bar:
- Title `type-screen-title` 20/30 600 at 16px from the start edge; the Today date as a second line (`type-meta`).
- End: at most one 44px contextual control (Today: refresh). No back control on a tab root.
- Scan: the bar is transparent over the camera, chalk on dark, one close control.

The tap targets: 44px minimum for tertiary top-bar controls (`BLUEPRINTS.md` §0.1), 56px for every primary action.

### 5.8 Bottom tabs (labels per `FLOWS.md` §2)

- Height 64px + `env(safe-area-inset-bottom)`; Paper background; 1px Walnut top rule; fixed, never scrolls away; content padding-bottom = 64 + inset + 16.
- 3 tabs, 24px inline-SVG icons, 12/16 600 labels.
- Active: Ticking Blue icon and label, plus a 2px Ticking Blue rule at the top edge of the tab cell (this supersedes `BLUEPRINTS.md` §0.3's 11px label and 3px indicator). Inactive: ink 55%. **No pill background, no tinted circle, no bounce, no badge dots** — counts belong in the ledger header, not on a tab.
- **Customer:** «بطاقتي» · «المتجر» · «حسابي» (C2 / C3 / C4)
- **Owner:** «اليوم» (`copy.today.title`) · **scan key** · «الإعدادات» (`copy.settings.title`). The scan key is a 56×56 Ticking Blue square, 12px radius, flush inside the bar, white 24px viewfinder icon, no label, `aria-label` `copy.scan.title`. The tab bar stays visible on Scan (the camera is inset above it, `BLUEPRINTS.md` §0.3).
- Tabs push routes with no page-slide animation (§6). The tab bar itself does not animate; only the colours change, 120ms.
- Hidden on pushed screens (C5, C6, O1, O6 subpages, O7, O8, O9) and on the claim screen, which has no card yet.

### 5.9 Bottom sheet — outcome and customer sheets (O3, O5)

- coss **Drawer** only. No `Sheet`, no modal dialogs for the follow-up flow, no toast library.
- Height: content-driven, max 90dvh (`BLUEPRINTS.md` §0.6), 16px top radius, Paper, scrim Night Ticking at 42%.
- Grabber 32×4, ink 30%, 16px above the content; 40px grab zone.
- Padding: 20px inline, 16px top, `max(16px, env(safe-area-inset-bottom))` bottom.
- Content: customer name (`type-sheet-title`), then three docket rows — label `type-meta` ink 72% + value `type-body` at 600 — for phone (`card`/customer), the gift state/countdown, and `copy.today.lastContact`; then a 12px gap, then the actions.
- Actions: one 56px Ticking Blue filled button, `copy.today.whatsapp` «واتساب»; then a 2-column grid of 56px outlined outcome buttons from `lib/i18n/owner.ts`: `contacted` «تم التواصل», `returnedAction` «رجع», `boughtAction` «شرا», `giftAction` «استعمل الهدية», `lostAction` «ما رجعش». No filled red, no destructive styling for "lost" — it is a record, not a punishment.
- The sheet's only shadow is its top edge: `0 -1px 0 rgba(35,40,64,.12)`.
- After an action: the sheet closes (240ms), the row updates in place, and **exactly one undo snackbar** appears above the tab bar for 4s with a single «تراجع» action (`BLUEPRINTS.md` §0.7). No success toast, no confetti, no confirmation modal.

### 5.10 Install, standalone, safe areas

- `display: "standalone"`, `orientation: "portrait"`, root `dir=rtl` for Arabic.
- Manifest exact values in `ASSETS.md` §5. `theme_color` = Chalk `#ECEDE8`; the scanner route overrides `<meta name="theme-color" content="#0F1119">` at runtime.
- Safe areas: `viewport-fit=cover` (already set); app bar padding-top, tab bar padding-bottom, sheet padding-bottom all use `env(safe-area-inset-*)`. No action is ever placed within 16px of the home indicator.
- Dynamic viewport: full-height screens use `100dvh`/`100svh`, never `100vh`; the scanner's camera fills `100dvh` so the URL-bar collapse never resizes the reticle.
- Standalone detection (`display-mode: standalone`) hides the install row; the install guide is a 1-row disclosure on the pass, never a modal on first load.
- No pull-to-refresh (`overscroll-behavior-y: contain` on the shell). Today refreshes via the 44px top-bar control.
- Offline: the pass and its QR render from cache; a 1-line offline note (`card.offline`) sits under the app bar, chalk with a 1px rule, no modal. Today and Scan require network: show the plain line «بلا شبكة» and disabled actions — never cached fake data.
- Splash and icons: exactly the files in `ASSETS.md`; no spinner in any splash.

### 5.11 Inputs and the 10-second claim

The ticket's top edge is a **torn-from-the-roll edge**: 8px-radius notches every 16px, cut from the Paper with a CSS mask so the Chalk page shows through; no shadow under the edge, no torn-paper texture image.

- Fields are **ruled lines**, not boxes: 56px tall, no fill, no radius, label `type-label` above, value `type-body` at 600, 1px bottom rule `#C8CACA`. Focus: the rule becomes Ticking Blue 2px and the label becomes Ticking Blue.
- Input font-size ≥16px (prevents iOS zoom). Phone: `inputmode="tel"`, `autocomplete="tel"`, `dir="ltr"`, 05/06/07 validation text from `claim.phoneHelp` in `type-meta`.
- Errors: 13/20 600 Ticker Red directly under the field, the rule turns Ticker Red 1px, `aria-describedby` wired. Errors do not apologise and do not use an icon.
- Submit: 56px, full width, Ticking Blue, `type-button`, label `claim.submit`. Submitting: label becomes `claim.submitting` and the button is disabled (Paper, ink 45%) — no spinner, no shaking.
- Consent: one checkbox only if legally required — a 20px square with a 1.5px ink-55% outline (`#7D818C`, 3.31:1, meets the 3:1 non-text minimum), turning Ticking Blue when checked with a Paper check mark; not a pill toggle, not brass (brass is 1.97:1 and fails boundary contrast). Text `claim.consent` 12/20.
- Recover: `claim.haveCard` as a 56px text button under the primary action, `claim.recover` as the underlined link.
- The claim screen has **no bottom tabs**; tabs appear only once a pass exists.

---

## 6. Motion

Motion answers an action. It is never used to decorate, to reveal content, or to entertain. Allowed properties: `transform`, `opacity`, `background-color`, `color`, `border-color`. Never animate layout, width/height, filters, or `box-shadow`.

| Interaction | Spec | Easing |
| --- | --- | --- |
| Press (any control) | background shift to 6% ink for 90ms; blue buttons go to `#162895` (`Ticking Blue` 88% + `Night Ticking` 12%); full-width buttons also `translateY(1px)` | linear 90ms |
| Release | back to rest in 140ms | `cubic-bezier(.2,0,0,1)` 140ms |
| Tab change | colour + top rule only, 120ms | linear |
| Sheet open | `translateY(100%) → 0`, 240ms; scrim 0 → 42%, 160ms | `cubic-bezier(.2,0,0,1)` |
| Sheet close / drag | 1:1 finger tracking; release hands off to the nearest snap point (0 or closed); no overshoot beyond 4px | spring-like, no bounce |
| Claim success → pass | **the one orchestrated moment:** the ticket's stub detaches (translateY 8px, opacity → 0, 140ms), then the pass enters (opacity 0→1, translateY 16px→0, 220ms). No exit animation on the claim screen, no scale | `cubic-bezier(.2,0,0,1)` |
| Route change (tabs, push) | **instant.** No page slide, no fade. Native utility apps switch fast; an animated route is the website tell | — |
| Scan: code found | brackets inset 8px and turn Ticking Blue, 120ms; then the sheet opens after 60ms | ease-out |
| Scan: camera starting | a single 120ms opacity fade of the reticle; **no scanning laser, no pulsing frame** | linear |
| Countdown | none. The number changes once per minute; the tape marker jumps to its new position. No per-second tick, no pulse | — |
| Undo snackbar (after an outcome) | in from 12px below, 160ms; out 120ms; auto-dismiss 4s | `cubic-bezier(.2,0,0,1)` |
| Online → offline | the notice line fades in, 160ms | linear |

Haptics: `navigator.vibrate(8)` on claim success and on a successful scan, guarded, Android only. Never on scroll, tab change, or timer update. No sound anywhere.

`prefers-reduced-motion: reduce`: all translations become 0ms; only opacity at 100ms; the claim→pass moment becomes a 120ms crossfade; the sheet appears instantly with the scrim fading.

No hover effects on touch: wrap any desktop hover in `@media (hover: hover) and (pointer: fine)` and limit it to a 1px border-colour change. `-webkit-tap-highlight-color: transparent`; the app's own pressed state replaces the browser's flash.

---

## 7. Accessibility

- AA minimum, AAA for body text (the palette already clears it, §3.3). Any new pair must be measured before use.
- 56px controls for every primary action (buttons, inputs, WhatsApp, outcome buttons); tab cells 64px; ledger rows min 64px; top-bar and icon controls 44×44 minimum (`BLUEPRINTS.md` §0.1). Icon-only controls: 24px glyph inside the hit area with an `aria-label`.
- Visible focus: 2px `#1428A1` ring, 2px offset; on blue surfaces a 2px Paper ring. `outline: none` is never allowed without a replacement.
- Keyboard: every action reachable in DOM order; the sheet traps focus and restores it on close; Escape closes the sheet; the ledger rows are buttons/links, not `div` click handlers.
- Screen reader: QR has an accessible name (`card.showQr`); the remaining time is text, not only a graphic; the tape is `aria-hidden` with the remaining time exposed as text; the timer is not an `aria-live` region (it would announce every minute) — `role="timer"`, `aria-live="off"`.
- Scanner: permission-denied copy `scan.denied` and a permanently available manual phone search (`scan.manual`), never a dead end. Announce the found customer with `aria-live="polite"` in the sheet title.
- Errors: adjacent text, tied to the field, announced once; not colour-only (red text + red rule + wording).
- Colour is never the only carrier of status: the Today stripe is paired with the reason text and remaining time.
- RTL testing at 320, 360, 390, 430px; Arabic VoiceOver on the pass, the claim, and the sheet.
- Zoom allowed (`maximumScale: 5`); no `user-scalable=no`; no text baked into images except the logo plaque, which carries the shop's name in its `alt`.

---

## 8. Performance budget for this direction

- Images in v1: **three photographs and the logo**, shipped as five optimised files (the storefront has a second 2.5:1 crop so the claim's LCP stays small). Claim LCP is the 680×272 storefront strip (28KB target, explicit `width/height`, `fetchpriority="high"`); the card carries the 12KB logo plaque and no photograph; the Shop photographs are lazy.
- Fonts: two self-hosted `woff2` (Plex Arabic 400/600, subset to Arabic + Latin + digits), preloaded; no third weight; `font-display: swap`; no font CDN ever.
- Public first-load JS ≤100KB gzip stays the target; no animation, chart, date, or icon-barrel libraries; icons are inline SVG paths; the QR decoder stays admin-only and lazy.
- CLS ≤0.05: the storefront strip reserves its 680×272 box; the ledger counters reserve the numeral box; the tape's ticks are drawn from fixed geometry, not from data.
- Zero third-party requests: no map iframe (the map is an `<a>` out), no analytics, no CDN, no avatar service, no QR web service.

---

## 9. Implementation notes (no code)

- **Tokens:** the palette in §3.1 is **already wired** in `app/globals.css` (`--chalk`, `--paper`, `--night`, `--tape`, `--thread`, `--stamp`, `--rail`, `--scanner`, `--radius: 0.25rem`). Two cleanups remain: delete `--brand` (a duplicate of `--stamp`), `--info`, and the unused chart tokens, and remove the `.dark` block's non-palette values (there is no dark mode in v1).
- **Font:** `app/[locale]/layout.tsx` still loads Alexandria. Replace it with IBM Plex Sans Arabic 400/600 per §4, keep `--font-sans`/`--font-heading` pointing at it, and delete `--font-alexandria`.
- **Column:** the customer shell currently uses `max-w-2xl` (672px) in `app/[locale]/(store)/layout.tsx`; the owner shell uses 480px. Both become **480px** per §5.1 — the app must not widen into a website on tablets.
- **Primitives:** coss (`components/ui`) stays the primitive layer. Owner sheets use `drawer`, not `sheet`. No Sonner. Public screens stay server components with small client islands (claim form, tape, scanner, install row) — the design does not add client weight.
- **Delete, do not restyle:** the catalog/product routes, `components/store/product-art.tsx`, `product-card.tsx`, `offer-card.tsx`, `trust.tsx`, the image upload path, and `components/store/store-header.tsx`/`store-footer.tsx` — the focus build has already deleted most of these; `ASSETS.md` §7 is the checklist. No owner-uploaded product photos in v1.
- **Shared components:** `app-top-bar` and `admin-bottom-nav` exist; the visual system still needs `pass` (seam, plaque, sewn label, QR block, tape, stub), `pass-tape` (geometry + direction check, §5.6), `stamp`, `ledger-row`, `rule`, `action-bar`. These are the whole system; anything else is a one-off to be challenged.
- **Routes:** follow `FLOWS.md` §2 exactly — C1 `/` and `/claim`; C2 `/card`, `/card/<token>`; C3 `/shop`; C4 `/account`; C5 `/recover`; C6 `/privacy`; O1 `/admin/login`; O2 `/admin`; O4 `/admin/scan`; O6 `/admin/settings`; O7/O8 `/setup`; O9 `/admin/poster`. No `/admin/today`, no `/card/[token]/gift`.
- **Strings:** the focus copy lives in `lib/i18n/owner.ts` and already carries `claim.*`, `card.*`, `today.*`, `scan.*`, `settings.*`, `poster.*`, `common.*`, `errors.*`. **Do not invent new copy.** The only labels this document needs that do not exist there yet are the three customer tab labels — «بطاقتي» / «المتجر» / «حسابي» — and a clear-filter label «الكل»; add them to `owner.ts` (both locales) and to `docs/design/COPY.md`, and one spelling fix («الشراقة» in the address, see `ASSETS.md` §3.2).
- **Dates:** Africa/Algiers, `ar-DZ` with `numberingSystem: "latn"`; Today's date line uses `formatDate` as the build already does.

---

## 10. Banned patterns

Each item has been seen in the current build or is a default this direction refuses. If a screen needs one to work, the screen is wrong.

| Banned | Why | Instead |
| --- | --- | --- |
| Cream/terracotta palette, warm beige gradients | The exact generated default; it erases the subject | Chalk `#ECEDE8`, Paper `#F7F8F4`, the shop's blue |
| One radius on every surface, soft shadow under each | SaaS card kit; no material hierarchy | Radius by material (§5.3); hairlines; no shadows |
| Tracked, uppercase Latin eyebrow labels | Latin-centric; breaks Arabic; template tell | Weight and colour for labels; zero tracking |
| Numbered step circles (`1 2 3`) | Decoration pretending to be sequence | A single claim screen; numbering only on the tape, where it is a real scale |
| Hero headline + subhead + two CTAs + trust chips | Marketing page in a 10-second utility | The ticket is the whole screen |
| Middle-dot meta strings (`A · B · C`) | Generated-page punctuation habit | Separate lines, or a 1px rule |
| `WORD — fragment` labels with spaced em dashes | Same | Plain Arabic label + value |
| Monospace font for "data" | Aesthetic costume, not measurement | Tabular numerals in the one family |
| Rounded fintech card with a gradient, a glow, or a holographic sheen | Fintech slop; the pass is a mattress label | Paper + seam + thread + tape |
| Glass/blur, backdrop-filter, frosted panels | The v0 direction already banned it; still banned | Flat paper, 1px rules |
| Gradient blobs, mesh gradients, noise overlays, glow | Decoration with no information | One flat colour per surface |
| Pill badges for status and counts | Turns information into furniture | A margin stripe + text; counts as numerals |
| Tinted icon circles behind every icon | The default component look | A bare 24px glyph in a 56px hit area |
| Any stock photo, any AI-generated image, any drawn mattress | The shop publishes its own photos; fake imagery breaks trust | Shop photography, or no photograph |
| Owner-uploaded product photos (v1) | Catalog is removed | The shop's own source images only (`ASSETS.md`) |
| Carousels, auto-rotating testimonials, marquees | Motion without an action; classic template furniture | Static content, or nothing |
| Confetti, success modals, stacked toasts | Celebration instead of confirmation | The row or the pass changes in place; at most one 4s undo snackbar (`BLUEPRINTS.md` §0.7) |
| Skeleton shimmer screens | Fake loading theatre | Reserved boxes with «—» or the real previous value |
| Sticky action bars over content on the pass | Hides the object it exists to show | Actions below the object |
| Floating action button with a coloured circle and shadow | Generic Material-era pattern | The 56px scan key in the tab bar |
| `hover`-only affordances, hover lifts, scale-on-hover | This is a touch product | Pressed states only |
| Emoji as icons, sparkle/AI icons, sticker sets | Amateurish, and Arabic emoji rendering is inconsistent | Inline 24px SVG glyphs |
| Two families, a display serif, or a script face for headings | Multiplies load and reintroduces editorial voice | One family; the shop's logo is the display element |
| Uppercase Arabic labels | Arabic has no case; it is a machine-translation tell | 600 weight at 13px |
| Fake urgency, resetting countdowns, invented values, medical claims | Forbidden by `docs/COPY.md` and by the shop's own reality | Real 48h expiry, real gift, real terms |
| Gradient text, coloured numbers for decoration | Aesthetic noise | One ink; red only for the deadline |
| Desktop marketing layout at 1120px | This is an installed phone utility | The 480px app column at every width |
| Inline Arabic/French in one sentence | Breaks bidi and looks untranslated | One language per line, whole-screen locale switch |

---

## 11. Acceptance checklist

A reviewer can reject any screen that fails one of these. All are binary and measurable.

1. No cream, terracotta, gold, olive, or purple anywhere; the only hues are the six in §3.
2. The screen is one of the three objects (ticket, label, ledger) or the scanner. Nothing else.
3. At most one blue surface and at most one red moment per screen.
4. Not more than two radii on the screen, and no two surfaces share a radius for different materials.
5. Zero shadows except the sheet's 1px top edge.
6. No uppercase class and no `tracking-*` utility on any text node.
7. One family, two weights only (400/600), self-hosted.
8. All primary controls ≥56px, ledger rows ≥64px, tab bar 64px + safe area; tertiary top-bar controls 44px.
9. No hover-only behaviour; pressed state present on every control.
10. Arabic sets the box; French does not change any height at 390px.
11. Nothing animates on a data change: the tape jumps, the counters swap. The only orchestrated motion is claim → pass.
12. Photos: the card's pass has no photograph; elsewhere at most two (the Shop screen's header plus one lower block), always the shop's own file, always with `alt`.
13. Screen works offline if it is the pass; screens that need network say so in one line.
14. At 320px there is no horizontal scroll, no clipped Arabic, and no control under the home indicator.
15. Nothing in the screen appears in §10.

---

## 12. Decision log (alternatives considered and rejected)

- **A dark "night showroom" theme.** Rejected: the owner reads the ledger in daylight at the counter, and a dark pass with a QR loses contrast and scannability.
- **A script Arabic display face for the pass.** Rejected: a second family costs bytes and reintroduces editorial voice; the shop's own logo already provides the hand-made mark at zero font cost.
- **A photo background for the pass.** Rejected: the QR needs a clean field, and the pass is an object, not a poster. The C1 claim header and C3 Shop carry the photography.
- **Keep Alexandria and change only colour/layout.** Rejected: the face is half of why the v0 build reads as a warm brand template. Plex's engineering register matches the label/docket/ledger argument.
- **A phone mockup or hero illustration for the claim.** Rejected: the claim is a ticket at the counter; it is shown at full size, not inside a device frame.
- **Blue and yellow as equal brand colours** (the logo's blue + the feather's yellow). Rejected as a 50/50 scheme: on screen it becomes a toy/website combination. The blue is the object; the yellow survives inside the logo plaque and nowhere else.
- **Foam butter `#F8EDCC` from the cutaway as a UI tint.** Rejected: it is exactly the warm cream this direction exists to remove. The warmth stays inside the photograph.

*If a future screen cannot be described as one of the three objects, the next step is to delete it, not to style it.*

---

## 13. Appendix — current build vs this direction (read-only audit, 2026-12-11)

Evidence: `docs/screenshots/focus2-claim-ar.png`, `focus2-card-ar.png`, `focus2-today-ar.png`, `focus2-scan-ar.png` and the source read during this session. The focus branch is mid-build; this appendix records what already matches and what must change. Nothing here is a request to restyle a screen from scratch.

**Already matches** (keep it): the whole `:root` palette and the `--chalk/--paper/--night/--tape/--thread/--stamp/--rail/--scanner` tokens; `--radius: 0.25rem`; the notched ticket edge with the red «48 ساعة» stamp; ruled 56px submit and `rounded-none` inputs; the brass hollow bullet; the pass seam, sewn label, QR crop marks and tape; the gift docket inside the card; owner bottom tabs with the 56px blue scan key, 2px active rule and safe-area padding; the 480px owner column; the 12/20 date line; the counter row.

**Must change, in priority order:**

| # | Finding | Where | Fix (per this document) |
| --- | --- | --- | --- |
| 1 | **Tape is inverted**: at «باقي 48 ساعة» the red marker sits at the 0 end (left) | `components/app/pass-tape.tsx`, `focus2-card-ar.png` | Marker = `remaining / total` measured from the start/right edge: full time → marker under 48; half → centre; expired → no marker. §5.6 |
| 2 | **Brand tape re-sets the logo in type** («My Life Mattress» in blue text) | card screen | The tape shows the real logo plaque image (80×28) from `ASSETS.md` §3; never re-set, trace, or recolour the mark. §4.3, §5.6 |
| 3 | **Today rows carry five equal-weight outcome buttons** (واتساب / استعمل الهدية / رجع / شرا / ما رجعش) | `focus2-today-ar.png` | Two actions per row: 56px filled WhatsApp + 56px outlined «سجّل النتيجة»; outcomes live in the O3 sheet. A row is a ledger line, not a POS toolbar. §5.5 O2, §5.9 |
| 4 | **Today header shows 3 counters**, `FLOWS.md` §4.1 defines 5 counts + one return-rate number; the labels are hardcoded Arabic in the page instead of `copy.today.*` | `app/[locale]/admin/(protected)/page.tsx` | Scrollable ledger index of the five counts (numbers as filters, 2px blue rule on the active one) + one rate line under the date. Labels come from `lib/i18n/owner.ts`. §5.5 O2 |
| 5 | **Customer shell has no bottom tabs and is 672px wide** (`max-w-2xl`); owner shell is 480px | `app/[locale]/(store)/layout.tsx` | 480px column for both shells; three tabs «بطاقتي» / «المتجر» / «حسابي» once a card exists. §5.1, §5.8 |
| 6 | **Font is still Alexandria** | `app/[locale]/layout.tsx` | IBM Plex Sans Arabic 400/600 per §4; delete `--font-alexandria`. |
| 7 | **Claim inputs are 44px**, not 56px; the error is a tinted side-bordered panel instead of inline text; the consent box is 16px | `components/app/app-claim-form.tsx` | 56px ruled fields; error text 13/20 600 Ticker Red under the field with the rule turning red; 20px consent square. §5.11 |
| 8 | **Locale switcher is a 36px rounded bordered pill** with a hover fill | `components/store/locale-switcher.tsx` | 44px text control, 2px radius or no box, no hover-only affordance. §5.7 |
| 9 | **Claim header has no storefront strip** (text-only brand header) | claim screen | Add the 132px storefront strip with the scrim (`ASSETS.md` §3); if LCP is at risk, shorten to 96px — do not drop it for an illustration. §5.5 C1 |
| 10 | **Dev-overlay screenshots** («1 Issue Compiling») are in `docs/screenshots/focus2-*.png` | docs | Re-capture against a production build for the before/after set; the overlay is not part of the design. |

Two of these are correctness bugs, not taste (1 and 4). The rest are one screen each.

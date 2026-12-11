# Asset plan — MyLife VIP v1

**Status:** ready to implement. **Companion to:** [`DIRECTION.md`](./DIRECTION.md). **Rule:** v1 ships the shop's own images, optimised and committed. No stock, no AI images, no drawn mattresses, no external requests.

Everything below was fetched from the shop's own public site on **2026-12-11**, measured, hashed, and cropped. The URLs are used **once, at implementation time, to copy the files into the repo**. Nothing here is hotlinked at runtime.

---

## 1. Principles

1. **Only the shop's own published imagery.** The shop pays for these photos; they are the most credible thing it owns.
2. **No stock photography, no AI-generated product imagery, no SVG mattress illustrations.** The v0 build drew mattresses while the shop was publishing real ones; that stops here.
3. **No owner-uploaded product photos in v1.** The catalog is removed, so the upload/transform pipeline is removed with it (§7).
4. **Four source images, five shipped files** (`public/brand/`), plus icons. Each has one job and one screen.
5. **Same-origin only.** The existing CSP already enforces this: `img-src 'self' data: blob:`, `font-src 'self'`, `connect-src 'self'`. Never relax it for an image or a font CDN.
6. **Every image has explicit `width`/`height`**, an Arabic and a French `alt`, and a loading strategy. No content images as CSS `background-image` except the scrim overlay on the same element.
7. **No image is a link to an external host.** Where a map or WhatsApp is needed, it is an `<a>` navigation, not an embed.

---

## 2. Source inventory (shop's public site)

Base: `https://mylife-mattress.vercel.app`

| Source URL | Bytes | Dimensions | Format | SHA-256 | Verdict |
| --- | ---: | ---: | --- | --- | --- |
| `/images/store.webp` | 75,886 | 680 × 510 | webp | `ffe9ab55bdb661c8d51f03fb2fe821474766b9c8e255e140731dfc4e82119b08` | **USE** — the real storefront at night: black fascia, white script lettering, the brass Arabic sign on the fascia, the red/colourful LED window sign, lit windows. Gritty, local, unmistakable. |
| `/images/mattress-cutaway.webp` | 16,996 | 800 × 457 | webp | `0635330c1f30dfa72caa4548c27512c998b3b89fa1ab423797dbc58be9565abf` | **USE** — the mattress cutaway: quilted cover, navy side-wall, foam, springs. It is the source of the palette (§2 of `DIRECTION.md`). |
| `/images/logo.jpg` | 77,354 | 2048 × 2048 | jpeg | `b76327744a510d021e5d81d18a735dcd6603b94a089094c451454d578d0b20b7` | **USE** — the lockup on a uniform `#1428A1` field (pixel `(20, 40, 161)`). Source of the pass plaque, the app icons, and the splash. |
| `/images/1.png` | 2,042,324 | 1024 × 1024 | png | `c883b3e86b4d29c87e5ac5c9c1e945be7657f497a9feaba79946c33aba403271` | **USE (convert)** — a real bed + mattress shown in the room, navy ticking with an «ORTHO REST» label. 2MB PNG must never be shipped; convert to webp once, before committing. |
| `/images/bed.jpg` | 347,059 | 1600 × 1200 | jpeg | `004cf44f41e1dc8cea52251154133d5017df50ed613a468ace4619c2b1b83877` | **EXCLUDE** — a family snapshot of a sleeping child under blankets, not a product or brand photo. No release, and privacy outweighs authenticity. |
| `/images/2.png` … `/images/5.png` | — | 1024 × 1024 | png | not fetched | **NOT USED** — additional product shots, and v1 has no catalog. Do not ship them; they add megabytes for no loop value. |

Other facts from the same site, for the record:

- The shop's site declares `<meta name="theme-color" content="#0b3c85">`. We do **not** adopt that chrome colour: the brand blue stays in the mark (`#1428A1`), while the app chrome is Chalk, because the app is paper and the mark is the object.
- The site uses `viewport-fit=cover`, Arabic-first `og:locale ar_DZ`, and no icon/manifest files worth reusing (all 404). Icons are ours to build from the logo.
- The site publishes the shop's own product claims (made to order, 30–50% deposit, free delivery for some wilayas). Those are copy, governed by `docs/COPY.md`; they are not assets.

**Permission:** these files are the shop's own published material. The owner confirms reuse once, during setup, and the confirmation is recorded in the `docs/COPY.md` claims register. If the owner withdraws reuse, delete `public/brand/*` and fall back to §9 — never substitute another image.

---

## 3. Assets shipped in v1 (`public/brand/`)

Five files, from four sources. Every other image on a screen is a mistake.

**Build note (2026-12-11):** the focus build's card currently sets the brand name in blue type on the tape. The plaque image below is the pending swap (`DIRECTION.md` §13, finding 2); until it ships, the card's brand tape is not finished.

| Path | Derived from | Transform | Output | Target bytes (measured) | Used on | Loading |
| --- | --- | --- | --- | ---: | --- | --- |
| `public/brand/storefront-strip.webp` | `store.webp` | crop `(0, 0, 680, 272)` — the 2.5:1 band that keeps the fascia, the Arabic sign, and the top of the windows; webp quality 74 | 680 × 272 | **27,896** | Claim header only | `priority`, `fetchpriority="high"` — it is the claim LCP |
| `public/brand/storefront.webp` | `store.webp` | full frame; webp quality 72 | 680 × 510 | **52,020** | C3 Shop header | `loading="lazy"` |
| `public/brand/plaque.webp` | `logo.jpg` | crop `(154, 730, 1893, 1340)` = 1739 × 610; webp quality 82 | 640 × 224 | **11,878** | Pass brand tape, displayed at 80 × 28 CSS px (≈4× for the smallest phones) | `loading="eager"`; precached for offline |
| `public/brand/cutaway.webp` | `mattress-cutaway.webp` | no resize; webp quality 78 | 800 × 457 | **16,334** | C2 Card, below the gift docket (optional, only if the loop needs the construction note) | `loading="lazy"` |
| `public/brand/showroom.webp` | `1.png` | convert png → webp, quality 70, 1024w | 1024 × 1024 | **64,372** | C3 Shop, second image | `loading="lazy"` |

Two optional variants exist only if the implementation uses responsive `srcset`: `plaque-320.webp` (320 × 112, 5,406 bytes) and `showroom-512.webp` (512 × 512, 19,334 bytes). Neither is required: the single 640 plaque is 4× at its display size, and `sizes` on the showroom image can serve the 1024 file to every phone. Ship them only if the measurement in `docs/PERFORMANCE.md` says so.

`storefront-strip.webp` and `storefront.webp` are the same photograph at two crops on purpose: the claim screen's LCP must stay under ~30KB, and CSS-cropping the 4:3 file would cost 52KB before the first paint on the screen that has to load in a shop doorway. Document this in the code comment so nobody "deduplicates" them.

### 3.1 Exact crop — logo plaque

From the 2048 × 2048 source:

- Lettering bounding box (measured from non-blue pixels): `x 236–1812`, `y 812–1260` (11.5%–88.5% × 39.6%–61.5%).
- Crop with 4% padding (82px): **`(154, 730, 1893, 1340)` → 1739 × 610** (2.85:1).
- Resize to **640 × 224**. Keep the blue field (it is the logo's own background) — do not key it out, do not add transparency, do not recolour.
- The plaque on the pass is the real lockup on its real blue: the shop's woven brand label, not a re-drawn logo.

If a tighter mark is needed for tiny sizes (see favicon), the measured yellow clusters are:

- The **script M** with its descending swash: `x 982–1216`, `y 908–1240` (234 × 332).
- The **feather**: `x 1648–1776`.

### 3.2 Alt text (exact, both locales)

| Asset | Arabic `alt` | French `alt` |
| --- | --- | --- |
| `storefront-strip.webp`, `storefront.webp` | واجهة متجر ماي لايف ماتريس في الشراقة | Façade du magasin MyLifeMattress à Chéraga |
| `cutaway.webp` | مقطع في المرتبة يوضح الغطاء القماشي والرغوة وقاعدة الدعم | Coupe d'un matelas montrant la housse, la mousse et le socle de soutien |
| `showroom.webp` | سرير ومرتبة معروضان في صالة العرض | Lit et matelas présentés en showroom |
| `plaque.webp` | My Life Mattress | My Life Mattress |
| tape ticks, thread, seam, crop marks | `alt=""` / `aria-hidden="true"` | same |

`plaque.webp` is an image of text: its `alt` is the name, and it is never used as a control label.

**Spelling check before shipping the alt text:** the Arabic name of Chéraga is «الشراقة». The current app string in `lib/i18n/ar.ts` (`home.visitBody`) writes «الشراغة» with a غ. One of them is wrong; the shop's map listing spells Chéraga, which is «الشراقة». Fix the app string in the implementation task so the address, the alt text, and the footer agree.

### 3.3 Markup rules

- `<Image>`/`<img>` carries `width` and `height` (or an `aspect-ratio` box + `fill`) — CLS must stay at 0.
- The claim strip is `358 × 143` CSS px on a 390px screen: explicit box, `object-fit: cover`, `object-position: 50% 0%`.
- Only the claim strip is priority. Everything else lazy.
- The scrim over the strip (and only there) is `linear-gradient(180deg, rgba(35,40,64,.15), rgba(35,40,64,.72))`, flat-coloured by Night Ticking. It is a legibility tool, not decoration, and it is the only gradient in the product.
- No `background-image` for content. No `<picture>` with external sources. No CDN resizing (`/_next/image` is local and fine).

---

## 4. Icons, favicon, badge, splash

All icons are built from `logo.jpg` once, at implementation time. Files live in `public/icons/` and replace the existing placeholders (same filenames where possible so `app/manifest.ts`, `app/[locale]/layout.tsx`, and `public/sw.js` keep working).

Base composition, for every square icon:

- Canvas filled with **`#1428A1`** (the logo's own field, seamless with the plaque).
- The 640 × 224 plaque, centred horizontally and vertically, scaled to the width below. No padding colour, no border, no rounding baked in.

| File | Size | Plaque width | Purpose | Notes |
| --- | ---: | ---: | --- | --- |
| `public/icons/icon-192.png` | 192 × 192 | 78% (150px) | `any` | Android home, in-app |
| `public/icons/icon-512.png` | 512 × 512 | 78% (399px) | `any` | Store listing, splash on Android |
| `public/icons/maskable-512.png` | 512 × 512 | 56% (287px) | `maskable` | Lettering must stay inside the 80% safe circle; verified: corner distance 152px < 205px radius |
| `public/icons/apple-touch-icon.png` | 180 × 180 | 78% (140px) | iOS home screen | Flattened on blue (no alpha), iOS applies its own mask |
| `public/icons/badge-72.png` | 72 × 72 | — | Notification badge | **Alpha-only silhouette** of the plaque lettering, white, trimmed with 6px padding. Android masks by alpha; colour values are ignored |
| `public/icons/icon-32.png` (add) | 32 × 32 | — | Favicon | Blue tile + the **yellow script M** (crop `x 982–1216`, `y 908–1240`, scaled to 70% of the canvas height, centred). The full lockup is illegible at 32px; the M is the brand's most distinctive single mark |

Rules:

- No rounded corners baked into any icon. No drop shadow. No white background variant. No second icon style for "dark mode" (there is no dark mode).
- Keep the existing `icon-192`, `icon-512`, `maskable-512`, `apple-touch-icon`, `badge-72` filenames; add `icon-32` to the metadata `icons.icon` array.
- `apple-touch-icon` must have no transparency: iOS composites transparent pixels on black.

### Splash

iOS startup images, chalk ground with the blue plaque, no text, no spinner:

| File | Size | Composition |
| --- | ---: | --- |
| `public/brand/splash-1170x2532.png` | 1170 × 2532 | `#ECEDE8`, plaque 240px wide, centred horizontally, centre at 44% of height |
| `public/brand/splash-1284x2778.png` | 1284 × 2778 | same, plaque 264px |
| `public/brand/splash-1179x2556.png` | 1179 × 2556 | same, plaque 242px |

Wire them with `apple-touch-startup-image` links in the root metadata, media-queried by device.

**Fallback (acceptable):** if startup images are not wired in the implementation task, the manifest `background_color: #ECEDE8` still produces a plain chalk launch screen on Android and a blank chalk screen on iOS. A blank chalk screen is on-brand; a spinner or a downloaded splash is not. Do not block v1 on splash wiring.

---

## 5. Manifest and theme colour (exact)

`app/manifest.ts` keeps its current `id`, `scope`, `start_url`, `display`, `orientation`. Change the rest to:

| Field | Value |
| --- | --- |
| `name` | `ماي لايف ماتريس VIP` |
| `short_name` | `MyLife VIP` |
| `description` | `بطاقة VIP، هدية 48 ساعة، وموعد زيارتك في المعرض. Carte VIP et cadeau réservé 48 h.` |
| `lang` | `ar` |
| `dir` | `rtl` |
| `background_color` | `#ECEDE8` |
| `theme_color` | `#ECEDE8` |
| `categories` | `["shopping", "lifestyle"]` |
| `icons` | `icon-192.png` (`any`), `icon-512.png` (`any`), `maskable-512.png` (`maskable`) |
| `shortcuts[0]` | `{ name: "بطاقتي", url: "/ar/card" }` |
| `shortcuts[1]` | `{ name: "امسح", url: "/ar/admin/scan" }` |

- Root metadata: `appleWebApp.statusBarStyle: "default"` (chalk bar, dark content), `apple-touch-icon` at `/icons/apple-touch-icon.png`, `icon-32` added.
- `viewport.themeColor` changes from `#faf6f0` to `#ECEDE8`; `colorScheme: "light"` stays.
- The **scanner route overrides** the theme colour with `#0F1119` for its own viewport metadata. That is the only route that does.
- No `screenshots`, no `related_applications`, no store metadata in v1.

---

## 6. Offline cache (service worker)

`public/sw.js` precache list becomes:

```
/icons/icon-192.png
/icons/icon-512.png
/icons/apple-touch-icon.png
/brand/plaque.webp
/ar/offline
/fr/offline
```

- Do **not** precache `storefront-strip.webp`, `storefront.webp`, `cutaway.webp`, or `showroom.webp`: the claim needs the network to POST anyway, and the C3 Shop screen may be opened online. Cache storefront only after it has been viewed (runtime cache, not precache).
- The C2 card must render offline from the card cache, and the QR with it. The offline notice is the existing `card.offline` string.
- Bump the SW `VERSION` constant when the new icons and plaque ship, so old caches are purged.

---

## 7. Removal plan (catalog imagery and uploads)

v1 has no catalog and no owner-uploaded product photos. Delete — do not restyle:

| Path | Why |
| --- | --- |
| `app/api/images/` (and `[id]`, `[id]/[variant]` route folders) | The image upload/serve pipeline exists only for catalog products |
| `components/admin/product-image-uploader.tsx` | Same |
| `components/store/product-art.tsx` | The drawn mattress/bed placeholders (also banned by `DIRECTION.md` §10) |
| `components/store/product-card.tsx`, `components/store/product-actions.tsx` | Catalog components; delete with the catalog routes |
| `public/file.svg`, `public/globe.svg`, `public/next.svg`, `public/vercel.svg`, `public/window.svg` | Next.js scaffolding, unreferenced; they are the only other images in `public/` |
| The existing `public/icons/*.png` | Replaced by the set in §4 (same filenames) |

Keep: `public/sw.js`, `app/manifest.ts`, `public/icons/` (new files), `public/brand/` (new files).

If any of those files are still imported after the cut, the build fails loudly — that is the intended check, not a reason to restore them.

---

## 8. No external requests

- Banned hosts in any shipped file: `fonts.googleapis.com`, `fonts.gstatic.com`, `unsplash.com`/`images.unsplash.com`, `cdn.jsdelivr.net`, `api.qrserver.com`, `chart.js`/any CDN, `maps.googleapis.com`, `mylife-mattress.vercel.app` (asset source only — never referenced at runtime), any analytics or image CDN.
- Allowed external behaviour is **user-initiated navigation only**, via `<a>`:
  - `https://wa.me/213550668793` (WhatsApp)
  - `tel:+213550668793`
  - `https://www.google.com/maps/place/My+life+mattress+ch%C3%A9raga/...` (the existing link in `docs/COPY.md` claims register)
  - `mailto:` only if the owner adds an email
- No `<iframe>`, no map embed, no video embed, no third-party font, no third-party avatar, no third-party QR service. The QR is generated locally (the project already has a QR encoder; do not replace it with a URL service).
- Keep the CSP in `next.config.ts` exactly as is. Do not add `images.remotePatterns`.

---

## 9. Fallback plan

The direction must survive a missing image. There is never a substitute photo.

| If this is unavailable | Do this | Never do this |
| --- | --- | --- |
| `store.webp` (claim strip) | **Type-only masthead**: 132px Chalk header, «ماي لايف ماتريس» 22/30 600 + «MyLifeMattress» 12/20 meta, a 1px brass thread rule under it; the ticket below is unchanged | Use a stock storefront, an illustration, or a gradient block |
| `store.webp` (Shop header) | Reuse `storefront-strip.webp` full-width (2.5:1) above the address block | Stretch or upscale the strip |
| `cutaway.webp` | Drop the construction strip; the C2 gift docket is text alone; the loop does not need the image | Draw layers, use a render, or reuse a competitor image |
| `showroom.webp` | C3 Shop keeps only the storefront; remove the second image slot entirely | Use `bed.jpg` (excluded) |
| `logo.jpg` (any icon) | Typographic fallback: Chalk tile with «م» in 600 at 40% of the canvas height, Ticking Blue; document it in `app/manifest.ts` and in this file. Wordmark on the pass becomes text: «ماي لايف ماتريس» 600 + «MyLifeMattress» meta | Trace, recolour, or re-draw the logo |
| The owner withdraws image reuse | Delete `public/brand/*`, use the type-only fallbacks for all screens, and keep the icons (the logo is the shop's identity, not a photograph) | Ship the images anyway |
| Font fails its verification gate (`DIRECTION.md` §4.5) | Swap to Noto Sans Arabic 400/600, same scale, same subsets; record it in `DIRECTION.md` | Load a font from a CDN |

The C2 pass has no photographic fallback because it has no photograph: chalk, seam, plaque, thread, QR, tape. If the plaque fails, the text fallback in the table above applies and the pass still works.

---

## 10. Provenance and verification

### 10.1 Provenance

| Item | Value |
| --- | --- |
| Source site | `https://mylife-mattress.vercel.app` (the shop's own public site) |
| Fetch date | 2026-12-11 |
| Source hashes | See §2 (SHA-256 per file) |
| Transformation | Documented per file in §3–§4; no colour grading, no retouching, no cropping of people, no AI upscaling |
| Files committed | `public/brand/*.webp`, `public/icons/*.png`, `public/brand/splash-*.png` |
| Runtime dependencies | None — all same-origin static files |

Do not re-fetch the sources on deploy. The committed copies are the source of truth. If the shop's site changes, that is a new, owner-approved task.

### 10.2 Verification checklist

Run in the repo root after implementation:

1. **Files and sizes** — `Get-ChildItem public/brand, public/icons | Select-Object Name, Length`. Expected: storefront strip ≤30KB, storefront ≤55KB, plaque ≤13KB, cutaway ≤18KB, showroom ≤70KB; every icon present at its exact size.
2. **No external hosts shipped** — `Get-ChildItem app, components -Recurse -Include *.ts, *.tsx | Select-String -Pattern "googleapis|gstatic|unsplash|jsdelivr|qrserver|maps\.googleapis|mylife-mattress\.vercel\.app"` returns **0 matches**.
3. **CSP untouched** — `img-src 'self' data: blob:`, `font-src 'self'`, `connect-src 'self'` still present in `next.config.ts`.
4. **Claim LCP** — load `/ar/claim` on a production build, throttled Slow 4G: LCP is the storefront strip, ≤2.0s; its bytes ≤30KB; no CLS from the image box.
5. **Icons** — install to the home screen on Android (Chrome) and iOS (Safari): icon renders as the blue plaque tile, maskable icon is not clipped by the circular mask, status bar is light with dark content, splash is chalk (with or without plaque).
6. **Theme colour** — the claim/pass/Today views show a chalk status bar; the scanner shows the dark `#0F1119` bar.
7. **Offline** — turn off the network after opening the pass: the pass and QR still render, the offline note appears, no broken image, no blank screen.
8. **Removal audit** — `app/api/images`, `product-image-uploader`, `product-art`, and the five Next scaffolding SVGs no longer exist; the build passes.
9. **Alt text** — every shipped image has the Arabic and French `alt` from §3.2; decorative geometry is `aria-hidden`.
10. **Performance** — re-run the Lighthouse command from `docs/PERFORMANCE.md`; keep 0 third-party requests and LCP ≤2.0s.

### 10.3 Asset budget summary

| Screen | Image bytes | Images |
| --- | ---: | ---: |
| C1 Claim | ~28KB | 1 (LCP: the storefront strip) |
| C2 Card | ~12KB | 1 (the logo plaque on the brand tape) |
| C2 gift docket | ~16KB | 0–1 (optional cutaway strip below the docket) |
| C3 Shop | ~116KB | 2 (both lazy; the storefront strip may already be cached from the claim) |
| O2 Today / O4 Scan | 0KB | 0 |

Total shipped brand imagery: **~172KB** across the whole app — three photographs (one of them in two crops) and one logo, all the shop's own.

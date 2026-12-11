# Fakarni — MyLife VIP

A deliberately small PWA for **MyLifeMattress** (Chéraga, Alger): one loop, two features, no loyalty-suite bloat.

**Live:** https://fakarni-gray.vercel.app  
**Owner entry:** `/{ar|fr}/admin` · header key icon on every customer screen · PWA shortcut “لوحة المتجر”

## The one loop

> Capture every showroom visitor with a 48-hour VIP pass, ask when they will come back, then make sure the owner is waiting.

1. **Walk-in VIP Pass** — one QR at the counter/entrance, name + phone + consent, a real 48-hour gift, a digital card with QR and countdown.
2. **«الوعد» The Promise** — after the claim, one question: “نستناك إمتى؟” with three options. One tap; the card confirms the hold; the owner sees the promise in Today; one push 60 minutes before (or the owner’s WhatsApp when push is unavailable); arrived/no-show in one tap.
3. **Owner Today** — promises and visitors needing follow-up, one-tap WhatsApp, scanner/phone lookup, outcomes (`gift used`, `returned`, `bought`, `lost`), and the 48-hour return rate.

No points. No referrals. No catalog. No broadcasts. No birthday/care automations. No native Wallet. No geofenced push. No competitor interception. The video’s impossible promises are documented in [docs/design/PRODUCT-INTENT.md](docs/design/PRODUCT-INTENT.md).

## Screens

- Customer: claim (`/{locale}/claim`) → pass (`/{locale}/card/{token}`) → promise question/confirmation → recovery/privacy/offline.
- Owner: login → Today (`/admin`) → Promises (`/admin/promises`) → Scan (`/admin/scan`) → Visitors (`/admin/visitors`) → Settings (`/admin/settings`) → A4/A5 poster (`/admin/poster`).
- Removed: catalog, product pages, points, referrals, broadcasts, campaigns, dashboard charts, customer CRM, exports UI, poster studio, image uploads.

## Security

- PIN required on cold launch; auto-lock after 5 minutes in the background / 15 minutes idle.
- 6-digit keypad (existing 4-digit PINs remain valid until changed); no PIN reset.
- “Remember this device” is off by default; 7 days if enabled; otherwise 12 hours.
- Re-auth is required for CSV export, delete visitor, and PIN change.
- The owner app caches the last Today/Promises/Visitors snapshot for offline viewing; lock/logout clears it. Offline actions are currently read-only; the outcome queue is the next step.

## Offline and performance

- The customer pass, QR, promise confirmation and offline guide work offline.
- The owner shell and last snapshot are cached for 24 hours; offline banner shows the state.
- Static assets, fonts and brand images are cache-first/immutable; claim/pass use stale-while-revalidate.
- Repeat-visit LCP target ≤0.8s; initial claim LCP ≤1.5s.

## Stack

- Next.js 16.5 App Router, React 19, TypeScript 5.9, Tailwind CSS 4
- Neon Postgres + Drizzle (`neon-http` reads, serverless Pool transactions)
- PIN auth with `scrypt`, JWT HttpOnly cookie, 30-day remembered device / 12-hour default, safe `next`
- PWA: standalone manifest, shortcuts, offline card, service worker; no push opt-in in v1 (manual WhatsApp is the channel)
- $0: Vercel Hobby, Neon Free, GitHub Actions; no paid APIs, no WhatsApp API, no SMS/OTP, no Apple/Google Wallet

## Install-first customer experience

- After the pass, a prominent install card appears with a real home-screen preview.
- Android: one tap opens the native install prompt.
- iPhone: a visual 3-step Add to Home Screen guide.
- WhatsApp/Instagram in-app browsers: copy the link and open in Safari; no fake prompt.
- Installed: install UI disappears. Dismissed: no nag for 7 days; a small “تثبيت” link remains in the top bar.
- Install never blocks the claim, QR, gift, WhatsApp, or promise.
- Dedicated `/{locale}/install` page for sharing/instructions.

## Design

The current visual world is **«The Quiet Room»**: midnight ink, moonstone, linen, brushed brass, sage, deadline red; Noto Kufi Arabic headings, IBM Plex Sans Arabic body; full-bleed shop photography; owner console rows instead of a card kit. The old paper/ticket world is replaced.

## Performance

Measured on the production build against the test database, Lighthouse 13 mobile, Slow 4G, Casablanca:

| Page | Performance | LCP | TBT | CLS |
|---|---:|---:|---:|---:|
| Claim | **99** | **1.4s** | **100ms** | 0 |
| Card | manual | — | — | 0 |

The card is a dynamic personal page; the claim form is a progressive-enhancement server form (no client hydration for the form). First-load JS is dominated by React/Next (~110KB gzip floor); third-party requests are zero. Fonts are self-hosted IBM Plex Sans Arabic 400/600. Brand photos are the shop’s own, optimised WebP under `public/brand/`.

## Commands

```bash
pnpm dev
pnpm build
pnpm start
pnpm typecheck
pnpm lint
pnpm test
pnpm db:generate
pnpm db:migrate
```

## Setup and owner access

- Fresh install: `/{locale}/setup?key=<SETUP_KEY>` — 2 steps, 6-digit PIN, no catalog step, setup locks permanently.
- Owner login: header key icon or `/{locale}/admin`; “remember this device 30 days” default; lock button; PIN change invalidates all sessions.
- PWA: install from the browser; long-press the icon for **لوحة المتجر** and **الماسح**.
- Lost PIN: no reset/backdoor; contact the app operator.
- Customer data: export CSV from Settings; soft-delete a visitor from the scan customer sheet.

## Docs

- [docs/design/PRODUCT-INTENT.md](docs/design/PRODUCT-INTENT.md) — video promise vs honest reality
- [docs/design/DIRECTION.md](docs/design/DIRECTION.md) — «بطاقة المحل» visual system
- [docs/design/FLOWS.md](docs/design/FLOWS.md), [BLUEPRINTS.md](docs/design/BLUEPRINTS.md), [COPY.md](docs/design/COPY.md)
- [docs/business/CORE.md](docs/business/CORE.md), [METRIC.md](docs/business/METRIC.md), [OFFER.md](docs/business/OFFER.md)
- [docs/audit/BACKEND.md](docs/audit/BACKEND.md), [UI.md](docs/audit/UI.md), [PERF.md](docs/audit/PERF.md), [BASELINE.md](docs/audit/BASELINE.md)
- [docs/runbook.md](docs/runbook.md), [docs/QA.md](docs/QA.md)

## Limits

- Vercel Hobby is not a commercial SLA; move to a small VPS/Render if the shop depends on it daily.
- iOS push requires Add to Home Screen (16.4+); WhatsApp is the primary follow-up and works everywhere.
- The app never sends WhatsApp itself; it opens a prefilled chat. “Sent” is a human action.
- No native Wallet, background geofencing, automated campaigns, points, or referrals. Those are not built and must not be promised.
- The free-tier app cannot fix low showroom traffic. If the shop has fewer than ~5 serious visitor conversations/day, fix traffic first.

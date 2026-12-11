# Fakarni — MyLife VIP

A deliberately small PWA for **MyLifeMattress** (Chéraga, Alger): one loop, two features, no loyalty-suite bloat.

**Live:** https://fakarni-gray.vercel.app  
**Owner entry:** `/{ar|fr}/admin` · header key icon on every customer screen · PWA shortcut “لوحة المتجر”

## The one loop

> Capture every showroom visitor with a 48-hour VIP pass, then make sure the owner follows up before they buy elsewhere.

1. **Walk-in VIP Pass** — one QR at the counter/entrance, name + phone + consent, a real 48-hour gift, a digital card with QR and countdown.
2. **Owner Today + Follow-up** — a single Today ledger: visitors not returned, one-tap WhatsApp, scanner/phone lookup, one-tap outcomes (`gift used`, `returned`, `bought`, `lost`), and one honest number: **48-hour return rate over the last 30 completed claims**.

No points. No referrals. No catalog. No broadcasts. No birthday/care automations. No native Wallet. No geofenced push. No competitor interception. The video’s impossible promises are documented in [docs/design/PRODUCT-INTENT.md](docs/design/PRODUCT-INTENT.md).

## Screens

- Customer: claim (`/{locale}/claim`) → pass (`/{locale}/card/{token}`) → recovery/privacy/offline.
- Owner: login → Today (`/admin`) → Scan (`/admin/scan`) → new visitor (`/admin/new`) → settings (`/admin/settings`) → one A4 poster (`/admin/poster`).
- Removed: catalog, product pages, points, referrals, broadcasts, campaigns, dashboard charts, customer CRM, exports UI, poster studio, image uploads.

## Stack

- Next.js 16.5 App Router, React 19, TypeScript 5.9, Tailwind CSS 4
- Neon Postgres + Drizzle (`neon-http` reads, serverless Pool transactions)
- PIN auth with `scrypt`, JWT HttpOnly cookie, 30-day remembered device / 12-hour default, safe `next`
- PWA: standalone manifest, shortcuts, offline card, service worker; no push opt-in in v1 (manual WhatsApp is the channel)
- $0: Vercel Hobby, Neon Free, GitHub Actions; no paid APIs, no WhatsApp API, no SMS/OTP, no Apple/Google Wallet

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

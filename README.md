# Fakarni — MyLife VIP

A $0, Arabic-first (RTL) loyalty, conversion and WhatsApp follow-up PWA for **MyLifeMattress**, Chéraga, Alger.

- **Live:** https://fakarni-gray.vercel.app
- **One-time setup:** `/ar/setup?key=<SETUP_KEY>` (the key is stored in Vercel; it is not committed)
- **Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, coss UI on Base UI, Neon Postgres, Drizzle ORM, Web Push (VAPID), custom service worker, GitHub Actions cron.
- **Cost:** Vercel Hobby + Neon Free + GitHub Actions + Web Push. No paid APIs, no WhatsApp Cloud API, no SMS/OTP, no native wallets, no App Store account.

## What it does

- 48-hour VIP visitor card: claim in seconds, recover by phone, live voucher countdown.
- Product QR pages with size/price selection and one-tap WhatsApp inquiry.
- Staff scanner (camera + manual phone), voucher redemption, purchase logging, points, referrals, manual point adjustments.
- Owner dashboard: conversions, referral orders, push vs no-push, order value, 14-day chart.
- Follow-up queue for undecided visitors, expiring gifts, birthdays and 6-month mattress care.
- `.vcf` / `.csv` exports for WhatsApp Status and Broadcast Lists; JSON backup.
- Catalog CRUD, image uploads, A4/A5 poster and product-tag print studio.
- Segmented push broadcasts with a free-tier-safe delivery queue.
- Arabic default with French toggle; light-first warm Algerian visual system.

## Screenshots

| Arabic home | VIP card | Admin dashboard |
| --- | --- | --- |
| ![Home](docs/screenshots/home-ar-mobile.png) | ![Card](docs/screenshots/card-ar-mobile.png) | ![Dashboard](docs/screenshots/admin-dashboard-ar.png) |

## Quick start

```bash
pnpm install
vercel env pull .env.local --environment=production -y   # or create .env.local from .env.example
pnpm db:migrate
pnpm dev
```

For local demo data (PIN `123456`, demo visitor and buyer cards):

```bash
pnpm db:seed
```

> The seed script is for the development database only. Never run it against production.

## Commands

```bash
pnpm dev              # Next dev server
pnpm build            # production build
pnpm start            # production server
pnpm lint             # ESLint
pnpm typecheck        # tsc --noEmit
pnpm test             # Vitest unit tests
pnpm db:generate      # generate a Drizzle migration
pnpm db:migrate       # apply migrations
pnpm db:seed          # seed development demo data
pnpm format           # Prettier
```

## Architecture

- `app/[locale]/` — localized root layout and routes. Arabic is the default locale.
- `app/[locale]/(store)/` — public storefront, claim, card, privacy.
- `app/[locale]/admin/` — PIN-protected owner/staff area.
- `app/api/` — cron, push subscription, first-party events, exports, images, health.
- `lib/db/` — Drizzle schema, Neon read/write clients, queries, seed.
- `lib/domain/` — pure phone/money/points/time/voucher/template/export logic.
- `lib/auth/` — scrypt PIN hashing, signed HttpOnly sessions, guards.
- `lib/automation/` — idempotent lifecycle jobs and campaign worker.
- `lib/push/` — Web Push/VAPID delivery.
- `config/` — prefilled shop identity and starter Algerian catalog.

Public HTML is request-rendered so the setup lock is always correct; public settings/catalog are cached with `unstable_cache` and invalidated with `updateTag`. Card pages are `no-store` and intentionally cached only by the service worker for offline use.

## Security

- PIN is hashed with scrypt (N=32768, r=8, p=1) and never leaves the server.
- Admin session is a signed HttpOnly `SameSite=Lax` cookie; `pin_version`/`session_version` invalidate old sessions on PIN change.
- Setup requires `SETUP_KEY`; after setup `/setup` returns 404 and there is no reset endpoint.
- Rate limits are DB-backed and hashed by IP; claims are generous for shared showroom Wi-Fi.
- Card tokens are opaque (80-bit), QRs never contain phone numbers, and staff can rotate a card token.
- Phone-only recovery is an accepted $0 trade-off; staff verifies identity at gift redemption.
- CSP, HSTS, frame denial, nosniff, Permissions-Policy, `noindex` admin/setup/card.
- No third-party analytics or tracking cookies.

## Free-tier reality check

Vercel Hobby is not a commercial SLA. The app is deliberately small and cached, but when the shop depends on it daily, move the Next.js app (or at least the functions and database) to a cheap VPS/Render plan as noted in [docs/runbook.md](docs/runbook.md). Neon Free, GitHub Actions and Web Push remain $0.

## Documentation

- [AGENTS.md](AGENTS.md) — commands, conventions, skill routing
- [GLOSSARY.md](GLOSSARY.md) — domain vocabulary
- [DESIGN.md](DESIGN.md) — design tokens, typography, RTL rules
- [docs/COPY.md](docs/COPY.md) — sales copy deck, research, claims register
- [docs/runbook.md](docs/runbook.md) — owner operations and troubleshooting
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md) — measured Lighthouse results and budgets
- [docs/QA.md](docs/QA.md) — QA record and what still needs a real phone
- [docs/adr/](docs/adr/) — decisions that should not be silently reversed
- [docs/agents/](docs/agents/) — issue tracker and domain-doc setup for the engineering skills

© MyLifeMattress · Powered by Fakarni

See [docs/PERFORMANCE.md](docs/PERFORMANCE.md) for the measured Lighthouse audit.

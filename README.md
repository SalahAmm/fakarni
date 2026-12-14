# Fakarni — MyLife VIP

A deliberately small, Arabic-first PWA for **MyLifeMattress** (Chéraga, Alger). It does one loop: a walk-in shopper scans the counter QR, claims a real 48-hour gift pass with a name and phone, gets one push and one WhatsApp reminder before it expires, and the owner works a four-tab counter console to bring them back and record the outcome.

**Live:** https://fakarni-gray.vercel.app
**Owner entry:** `/{ar|fr}/admin` · Settings and lock live in the nav bar · PWA shortcut «اليوم»

## The loop

1. **Counter Pass (customer).** One QR at the counter. Name + phone, no account, no app store. The pass shows a QR, the real absolute expiry, the gift state, and one primary WhatsApp action. One push at expiry−12 h if installed and allowed, one WhatsApp at expiry−6 h (the shop team sends it from the queue by default; the optional Meta Cloud adapter can automate it when configured).
2. **Owner Pulse (owner).** Four tabs: **Today** (next-up + at-stake counts + today's arrivals), **Queue** (one follow-up at a time, WhatsApp + confirm), **Scan** (camera → customer sheet → outcome in two taps, 4s undo), **Visitors** (server search, Arabic folding, last-9 phone). Settings, lock and poster sit in the nav bar.
3. **One metric.** The 48-hour return rate: last 30 completed cards, 60-minute floor, 48-hour ceiling. Gift redemptions and reminder reach are companions, not headlines. No revenue dashboard.

No catalog, points, referrals, birthday/care automation, broadcasts, dashboard charts, native app, Wallet, geofence, SMS/OTP, or unofficial WhatsApp automation. The honest limits are in [docs/design/v2/README.md](docs/design/v2/README.md) and [docs/adr/0006-reminder-engine.md](docs/adr/0006-reminder-engine.md).

## Reminder engine

| Moment | When | Channel | Default |
| --- | --- | --- | --- |
| Push | expiry − 12 h | Web Push | automatic if installed + opted in; quiet hours 21:00–09:00 |
| WhatsApp | expiry − 6 h | WhatsApp | one owner-queue task; Cloud adapter only when env + flag + approved template |
| Promise | slot − 60 min | Web Push | existing promise reminder |

- Two automated touches per voucher, versioned idempotency keys, no reset, no campaign.
- Manual WhatsApp is `queued` until the owner confirms; Cloud acceptance is not delivery. The app never claims a push was displayed or a message was read.
- The owner queue is the source of truth for manual outreach. The push opt-in lives on the pass and asks only inside a tap; iOS requires Add to Home Screen first.
- Scheduler: GitHub Actions every 30 minutes; Vercel daily cron is a backup; the cron route returns 200 when the lease is held.

## Design — «نهار» (Nahar)

iOS-native grouped surfaces, one deep-brand sign plate, brand blue, a brass gift accent, Inter + Noto Sans Arabic, one moving number. Cards are white, separators are hairlines, shadows only on the sheet and toast, radii 8/10/14/20/26/34, targets 44/56/64, safe areas, 16px inputs, RTL-first. The claim route loads no owner kit and no Motion. Full system: [DESIGN.md](DESIGN.md); screen map: [docs/design/v2/README.md](docs/design/v2/README.md).

## Copy

The copy is a gated artefact, not an afterthought:
- [docs/COPY.md](docs/COPY.md) — approved AR/FR deck, voice, claims register, banned words, QA rubric.
- [.agents/product-marketing.md](.agents/product-marketing.md) — audience, offer, objections, voice, proof.
- `lib/i18n/v2` — typed, shape-identical implementation; `tests/copy.test.ts` gates parity, banned terms, claims and lengths.
- Installed skills: `copywriting`, `copy-editing`, `product-marketing`, `offers` (global `~/.agents/skills`). Use them before a new surface; no unconfirmed proof, no discount framing, no automatic-WhatsApp claim while the Cloud flag is off.

## Screens

- Customer: `/claim` → `/card/{token}` (pass) → `/card/{token}/gift` → `/recover`, `/privacy`, `/start`; one error/offline surface.
- Owner: `/admin` (Today), `/admin/queue`, `/admin/scan`, `/admin/visitors`, `/admin/settings` (+ subpages), `/admin/new`, `/admin/poster`, `/admin/login`, `/setup`.
- Shipped as an optionally installed PWA; `start_url` is `/start`, which resolves owner → Today, customer → pass, else claim.

## Stack

- Next.js 16.5 App Router, React 19.3, TypeScript 5.9, Tailwind CSS 4
- shadcn/ui **base-nova** on Base UI, coss segmented control/OTP, Motion only in owner/pass islands
- Neon Postgres + Drizzle (`neon-http` reads, serverless Pool transactions); additive migration `0003`
- PIN auth with `scrypt`, HttpOnly JWT, auto-lock (5 min background / 15 min idle), 6-digit new PIN (legacy 4–6 verify), no reset backdoor
- PWA: standalone manifest, offline pass/owner snapshot, Web Push (VAPID), service worker; zero third-party requests
- $0: Vercel Hobby, Neon Free, GitHub Actions; WhatsApp manual-first, Cloud optional and env-gated; no paid APIs by default

## Security and data

- PIN required on cold launch; auto-lock; lock clears the owner snapshot cache. No PIN reset, no backdoor.
- Customer data: name, phone, gift state, outcomes, consent, optional push subscription. No location, contacts, payment data, photos or third-party analytics.
- CSV export and delete are in Settings/customer sheet. Production data is never reset or seeded by an agent.
- Public settings never include PIN hashes, session versions or secrets.

## Offline and performance

- The pass and the last owner snapshot are cached; the pass is read-only offline, writes are visibly disabled with a reason.
- The QR is generated server-side and cached; the service worker version is bumped on each release.
- Budgets: claim Lighthouse mobile ≥95, LCP ≤2.0s, CLS ≤0.05, INP ≤200ms on Slow 4G; claim first-load JS near the React/Next floor; zero third-party requests; two preloaded font families.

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

- Fresh install: `/{locale}/setup?key=<SETUP_KEY>` — two steps, 6-digit PIN, no catalog step, setup locks permanently.
- Owner login: `/{locale}/admin`; Settings and lock are in the nav bar; changing the PIN invalidates every session.
- PWA: install from the browser; long-press the icon for **اليوم** and **المسح**.
- Lost PIN: no reset/backdoor; contact the app operator. Reminder/WhatsApp operations: [docs/runbook.md](docs/runbook.md).

## Docs

- [DESIGN.md](DESIGN.md) — «نهار» design system and QA gate
- [docs/design/v2/README.md](docs/design/v2/README.md) — loop, IA, screens, timeline, success criteria
- [docs/COPY.md](docs/COPY.md) — AR/FR copy deck and claims
- [docs/adr/0006-reminder-engine.md](docs/adr/0006-reminder-engine.md), [docs/adr/0007-nahar-design-system.md](docs/adr/0007-nahar-design-system.md)
- [docs/design/PRODUCT-INTENT.md](docs/design/PRODUCT-INTENT.md) — v1 promise-vs-reality mapping
- [docs/business/CORE.md](docs/business/CORE.md), [METRIC.md](docs/business/METRIC.md), [OFFER.md](docs/business/OFFER.md)
- [docs/runbook.md](docs/runbook.md), [docs/QA.md](docs/QA.md)

## Limits

- Vercel Hobby is not a commercial SLA; move to a small VPS/Render if the shop depends on it daily.
- iOS Web Push needs Add to Home Screen (16.4+). WhatsApp is the channel that works everywhere.
- Manual WhatsApp is a human action; the app prepares the message and records the confirmation. Cloud WhatsApp costs money and requires Meta approval.
- The free-tier app cannot fix low showroom traffic. If the shop has fewer than ~5 serious visitor conversations/day, fix traffic first.

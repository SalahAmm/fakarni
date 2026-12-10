# QA record

Date: **2026-12-10** (Africa/Algiers)

## Automated

- `pnpm typecheck` — pass.
- `pnpm lint` — pass (0 errors; vendored coss components are ignored).
- `pnpm test` — 22 unit tests pass (phone, money, points, vouchers, time, templates, codes, vCard/CSV).
- `pnpm build` — pass on Next 16.5.1 Turbopack.
- GitHub Actions CI — pass on `main` (install, typecheck, lint, test, build).
- GitHub Actions `cron` manual dispatch — pass against production.
- Lighthouse mobile (local production build) — Performance 100, Accessibility 100, Best Practices 100, SEO 100; LCP 0.9 s, CLS 0, TBT 60 ms.
- Live production smoke: `/api/health` 200, `/ar/setup` with key renders the wizard, `/ar` redirects to setup while unconfigured, service worker active, no console errors, cleared CSP.

## Manual / scripted E2E (development database)

- Claim a new visitor: `<30 s`, card created, 48h voucher active, cookie set.
- Recover/claim existing phone: no duplicate, returns the same card.
- Staff login with PIN, scan by phone, customer panel loads.
- Log purchase with active voucher: voucher used, points credited, buyer stage, idempotent retry safe.
- Follow-up queue: cron creates `queued_whatsapp` notifications for due visitors; second and third cron runs create no duplicates.
- First-run setup: keyed wizard, prefilled identity, starter catalog import (38 products), proof confirmation, PIN, auto-login, dashboard; setup route returns 404 afterward.
- Push subscribe/unsubscribe API round-trip with a synthetic subscription.
- All admin routes (dashboard, scanner, customers, follow-ups, catalog, broadcast, posters, settings) render with 0 console errors in production mode.

## Not yet automated (needs a real device/account)

- Real Web Push delivery to Android Chrome and installed iOS Safari PWA.
- Camera scanning on physical iPhone/Android hardware.
- Printing physical posters and scanning them with a phone.
- WhatsApp deep links opening the installed app with prefilled Darja/French text.
- `.vcf` import in the owner's actual phone Contacts app.

These are listed in the owner runbook and should be tested once on the owner's device after setup.

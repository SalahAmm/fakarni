# QA — focused v1

## Gates

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` pass.
- Test DB only: claim → card, owner login → Today, new visitor → scan → outcome, setup lock, CSV export, delete, offline card.
- No production data mutation during QA.

## Core loop

1. Claim with name/phone/consent → card; card shows name, gift, 48h tape, QR, WhatsApp.
2. Owner login (remembered cookie 30d; lock; PIN change invalidates).
3. New visitor → redirects to scan customer sheet.
4. Outcome buttons: gift used requires an active unexpired voucher; bought sets buyer; lost/returned terminal; no duplicate terminal outcome.
5. Today: three counters, open rows, WhatsApp hidden when consent is absent, rolling return rate only at ≥10 completed claims.
6. CSV export with admin cookie; delete soft-deletes and removes from Today.
7. Offline card: load online twice, go offline, reload; card renders from cache.
8. PWA manifest: standalone, shortcuts to `/ar/admin` and `/ar/admin/scan`, start URL `/ar/claim`.

## Security

- Setup page 404 after setup; setup key required.
- Admin routes redirect to login; login rate-limited per IP and shop-wide.
- `next` redirect rejects external/admin-escaping paths.
- Server actions validate FormData with Zod; customer data export requires admin.
- No secrets in client bundles; CSP self-only; camera allowed; geolocation denied.

## Device checks

- iPhone Safari standalone: safe areas, install guide, no input zoom, card offline.
- Android Chrome: install, camera scan, WhatsApp deep link, back button.
- 320px: no horizontal scroll; 56px primary actions; 200% zoom.
- Push is optional; do not block the loop on it.

## Known limits

- Camera and WhatsApp require a real phone; automated browser tests mock or skip them.
- Lighthouse card measurement is unstable in this environment; claim is measured at 98 mobile.
- Vercel Hobby is not a commercial SLA.

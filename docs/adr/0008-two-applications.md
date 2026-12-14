# ADR 0008 — Separate customer and shop applications

- Status: Accepted
- Date: 2026-12-14
- Supersedes: the single shared root layout/manifest/session model in ADR 0007 and the owner IA in `docs/design/v2/README.md`.

## Context

The v2 build shares one `app/[locale]/layout.tsx`, one `app/manifest.ts`, one `public/sw.js` and one origin between the customer pass and the owner console. The owner installs an app named “MyLife VIP” with customer shortcuts, the customer service worker can cache owner HTML, `/start` opens the owner Today for a device holding an owner cookie, and every owner URL is duplicated under a locale. The owner asked for two clearly separate products so a non-technical shop owner cannot be mixed into the customer experience.

## Decision

Run two applications from one codebase and one deployment:

- **Customer:** `/{locale}/claim`, `/card`, `/gift`, `/recover`, `/privacy`; customer root layout under `app/(customer)/[locale]`. `/start` is customer-only (active pass or claim). One customer manifest at `/manifest.webmanifest`, id `/`, start `/start`, scope `/`, no admin shortcuts.
- **Shop:** bare **`/shop`**, no locale in the URL, under `app/(shop)/shop`. Owner language is a staff/profile preference (Arabic default, French optional). `/shop` is login or Home; `/shop/login`, `/shop/setup`, `/shop/onboarding`, `/shop/{people,scan,messages,insights,settings,team}`. Own manifest `/shop.webmanifest`, id/start/scope `/shop`, distinct name “المحل — ماي لايف” and ink/brass icons.
- **One-time migration:** `/admin` and `/{locale}/admin/*` 307 to `/shop/*`; old `/setup?key` to `/shop/setup?key` only while unconfigured; `/start` never resolves to an owner screen. Old owner shortcuts land on the PIN wall, not Today.
- **Sessions:** `fakarni_customer` path `/`, Lax, 180 d; `fakarni_shop` path `/shop`, Strict, 12 h/7 d, separate audience and optional secret; legacy `fakarni_admin` cleared at cutover; both HttpOnly/Secure in production.
- **Service workers:** customer `/sw.js` scope `/`, early-return for `/shop*`/`/api/shop*`, deletes legacy admin caches; shop `/shop/sw.js` scope **`/shop`** with `Service-Worker-Allowed:/shop` (no trailing slash, so the worker also controls the `/shop` start URL); cache version v6. The scope decision is invariant-tested in `tests/pwa-config.test.ts`/`tests/service-worker.test.ts`.
- **Shared code:** one `RootDocument` component, fonts, tokens, UI kit, domain and DB. No `(customer)` import of owner components/admin session reads; no shop mount of the customer install provider. The boundary is enforced by lint/depcruise tests.
- **Subdomain later:** every owner URL goes through `shopUrl()` and `SHOP_HOST`; a future `shop.example.com` proxy changes host/cookies without a second route migration.

## Consequences

- Navigating between apps is a full document reload (desired).
- Two root documents must be kept in sync through `RootDocument`; `global-error`/`global-not-found` must be per-app.
- Old installed PWAs cannot have their shortcuts changed remotely; they are redirected to the shop PIN wall and shown a one-time reinstall prompt.
- `/{locale}/admin` bookmarks and QA scripts migrate once; the claim Lighthouse budget must be re-proven after the split.
- The v2 README’s “owner at /{locale}/admin, four tabs, no campaigns” is no longer current.

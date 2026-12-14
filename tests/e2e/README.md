# E2E release harness (E10)

Playwright smoke + axe gate for the v2.1 release. It is deliberately semantics-first:
selectors use ARIA roles, accessible names and `<html lang/dir>` — never CSS classes or
DOM shape — so the `/shop` split (E1), the checkout rework (E6) and the «نهار» visual
work can move markup without rewriting the suite.

## Commands

```bash
pnpm test:e2e                       # full suite: Chromium + WebKit × 390/320
pnpm test:e2e --project=chromium-390
pnpm test:e2e --grep @a11y          # axe only
pnpm test:e2e --list                # validate the config and import graph, no server
pnpm exec playwright show-report    # after a failure (playwright-report/)
```

The `webServer` block starts `pnpm dev` locally and `pnpm start` in CI (or with
`E2E_WEB_SERVER=start`, which requires a prior `pnpm build`) on **port 3100**. Use
`PLAYWRIGHT_BASE_URL` to run against an already-running server instead.

## What runs

| Spec                              | Covers                                                                                                                           | Needs a DB?           |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `smoke.spec.ts` → readiness probe | `/api/health` contract: 200 + `db`/`schema` true when a DB is configured, 503 otherwise, `no-store`                              | no                    |
| `smoke.spec.ts` → customer claim  | `/{ar,fr}/claim` renders, `<html lang/dir>`, heading + both textbox labels + consent checkbox + submit CTA by role               | yes                   |
| `smoke.spec.ts` → error surface   | unknown card token `/ar/card/<16 chars>` renders the customer error surface with its claim/recover links                         | yes                   |
| `smoke.spec.ts` → two-app split   | `/shop/login` renders and does **not** show customer claim copy (DB-gated); `/admin` + `/ar/admin` redirect to `/shop` (DB-free) | yes for `/shop/login` |
| `a11y.spec.ts`                    | axe WCAG 2.0/2.1 A/AA on the claim page and the error surface; **critical** violations fail the build                            | yes                   |

`/shop` and the legacy-redirect specs `test.skip` themselves while the split has not
landed, so the suite is green before and after E1 and automatically starts covering the
owner app when it ships.

## Test-database contract

The suite never runs against a development or production database. A test database is
opt-in, resolved from the first of these variables that is set:

| Variable            | Use                                                      |
| ------------------- | -------------------------------------------------------- |
| `E2E_DATABASE_URL`  | CI secret / explicit target (preferred)                  |
| `TEST_DATABASE_URL` | local override                                           |
| `DATABASE_URL`      | last resort, still subject to the safety gate            |
| `.env.test`         | local-only file (gitignored) holding the fallbacks above |

The safety gate (`tests/e2e/support/env.ts`) refuses to continue when:

1. `NODE_ENV` or `VERCEL_ENV` is `production`;
2. the database name does not contain a `test` / `e2e` / `ci` token — so the database
   must be created as `fakarni_test`, `fakarni_e2e`, `neondb_e2e…` etc.;
3. the name is reserved (`fakarni`, `fakarni_dev`, `fakarni_prod`, `neondb`, `postgres`, …);
4. host + database match a URL found in `.env.production.local`, `.env.production` or `.env.local`.

Recommended setup: a **dedicated Neon branch** with its own database named
`fakarni_e2e` (branches share the project but not the data). Never point
`E2E_DATABASE_URL` at the primary branch.

Migrations and demo data are applied automatically before the run
(`globalSetup` → `scripts/test-db.ts prepare`, skipped with `E2E_DB_PREPARE=0`):

```bash
pnpm exec tsx scripts/test-db.ts guard     # validate the target, no network
pnpm exec tsx scripts/test-db.ts check     # read-only: reachable? tables? settings row?
pnpm exec tsx scripts/test-db.ts prepare   # drizzle-kit migrate + TRUNCATE + demo seed
pnpm exec tsx scripts/test-db.ts seed      # seed only
```

The seed is `scripts/seed-demo.ts`: starter settings (so `/claim` renders instead of
307-ing to `/setup`), starter catalog, two demo customers and their cards, owner PIN
`123456`. It truncates the isolated test database only.

**Never** use `pnpm db:seed` / `pnpm db:migrate` for E2E: they load `.env`, which points at
the development database. Always go through `scripts/test-db.ts`, which pins
`DATABASE_URL` and `DATABASE_URL_UNPOOLED` to the guarded test target.

## Safety properties

- **DB-less mode is safe by construction.** With no test database the web server is
  started with `DATABASE_URL=""`. Next.js treats an explicitly empty variable as unset
  and does not re-read it from `.env*`, so a local `.env`/`.env.local` cannot attach the
  development database behind the suite's back. The global setup then _requires_
  `/api/health` to answer 503 and fails the run if a database is somehow connected.
- **No real sends.** The web server env pins `WHATSAPP_*`, `VAPID_*` and `CRON_SECRET` to
  empty, so the Cloud adapter, webhook and push provider are disabled and the cron route
  fails closed. The `page` fixture aborts (and fails the test on) any request leaving the
  local origin: no third-party request and no outbound tracking/send from a test.
- **Remote runs are read-only.** Setting `PLAYWRIGHT_BASE_URL` to a non-local server
  requires `E2E_ALLOW_REMOTE=1`, skips the database fixture and never seeds.
- **Determinism.** `locale=ar-DZ`, `timezoneId=Africa/Algiers`, `colorScheme=light`,
  `reducedMotion=reduce`, service workers blocked, `trace`/`screenshot` on failure only.

## CI

`.github/workflows/ci.yml` → `verify` job: migration drift gate → typecheck → lint →
unit tests → build → Playwright browsers → `pnpm test:e2e` → upload traces/screenshots on
failure (`playwright-artifacts`). CI runs the production build (`pnpm start`), never `dev`.

Without a repository secret the E2E step runs in DB-less mode: the readiness probe and
the legacy-redirect checks run, the claim/error/shop-login/axe specs skip with an explicit
reason, and the job is green. To activate the full smoke + axe gate, add a repository
secret:

```text
E2E_DATABASE_URL = postgresql://…@…/fakarni_e2e?sslmode=require
```

`tests/e2e/global-setup.ts` then migrates and seeds that branch on every run.

Current blockers / expected skips:

- `E2E_DATABASE_URL` secret is not configured yet → DB-less CI, DB-backed specs skip.
- The `/shop` split and its 307s are landing in E1; `/shop/login` and the legacy-redirect
  checks activate automatically once the branch typechecks/builds green (they self-skip,
  they never fail the suite while the split is incomplete).
- The v2.1 schema is landing in E2; the harness migrates the test database on every run, so
  a schema change that is not generated into `drizzle/` still fails the migration drift gate
  first — that is intended. `scripts/seed-demo.ts` owns the seed and must be updated
  alongside schema changes that add required columns.
- Local note (2026-12-14): `fakarni_test` is reachable, migrated to 0004 and has the settings
  row (`pnpm exec tsx scripts/test-db.ts check` → ready). E2's `0005` migration is generated
  but not yet committed, so run `... prepare` after E2 lands to apply it to the test DB.

## Release-gate follow-ups

1. **Lighthouse mobile ≥95 on claim** (LCP ≤2.0s, CLS ≤0.05, INP ≤200ms) — blocked on the
   E2E database secret (the claim route redirects without settings) and on adding
   `@lhci/cli` + `lighthouserc.json` (no new client third-party scripts are allowed, so
   this has to be a CI-only `lhci` run against `pnpm start`). Placeholder job:
   `.github/workflows/ci.yml` → `lighthouse` (`if: false`).
2. **Visual regression** — run `pnpm test:e2e --update-snapshots` once the «نهار»/checkout
   surfaces freeze, commit `tests/e2e/__screenshots__/`, then gate `toHaveScreenshot`
   with a `maxDiffPixelRatio` budget. Not enabled now because baselines would be generated
   against a moving tree (E1/E6 in flight).
3. **Tighten axe** — the gate currently fails on `critical` only; `serious` violations are
   attached as `axe-*.json` artifacts. Raise to `serious` (including colour contrast) after
   the D4 visual-system pass.

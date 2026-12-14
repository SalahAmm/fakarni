# E2E release harness (E10)

Playwright smoke + axe gate for the v2.1 release. It is deliberately semantics-first:
selectors use ARIA roles, accessible names and `<html lang/dir>` — never CSS classes or
DOM shape — so the `/shop` split (E1), the checkout rework (E6) and the «نهار» visual
work can move markup without rewriting the suite.

The CI release gate (ADR 0011) runs this suite **against a migrated + seeded isolated
database**, never in DB-less mode. Setup and the full RC checklist live in
[`docs/audit/V2-1/RELEASE.md`](../../docs/audit/V2-1/RELEASE.md).

## Commands

```bash
pnpm test:e2e                       # full suite: Chromium + WebKit × 390/320
pnpm test:e2e --project=chromium-390
pnpm test:e2e --grep @a11y          # axe only
pnpm test:e2e --list                # validate the config and import graph, no server
pnpm exec playwright show-report    # after a failure (playwright-report/)

pnpm exec tsx scripts/test-db.ts guard     # validate the target, no network
pnpm exec tsx scripts/test-db.ts prepare   # migrate + seed the isolated test DB
```

The `webServer` block starts `pnpm dev` locally and `pnpm start` in CI (or with
`E2E_WEB_SERVER=start`, which requires a prior `pnpm build`) on **port 3100**. Use
`PLAYWRIGHT_BASE_URL` to run against an already-running server instead.

## What runs

| Spec                              | Covers                                                                                                             | Needs a DB?          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------- |
| `smoke.spec.ts` → readiness probe | `/api/health` contract: 200 + `db`/`schema` true when a DB is configured, 503 otherwise, `no-store`                | no                   |
| `smoke.spec.ts` → customer claim  | `/{ar,fr}/claim` renders, `<html lang/dir>`, heading + both textbox labels + consent checkbox + submit CTA by role | yes                  |
| `smoke.spec.ts` → error surface   | unknown card token `/ar/card/<16 chars>` renders the customer error surface with its claim/recover links           | yes                  |
| `smoke.spec.ts` → two-app split   | `/shop/login` renders and does **not** show customer claim copy; `/admin` + `/ar/admin` redirect to `/shop`        | yes                  |
| `a11y.spec.ts`                    | axe WCAG 2.0/2.1 A/AA on the claim page and the error surface; **critical** violations fail the build              | yes                  |
| `offline.spec.ts`                 | both service workers, manifests, cache isolation, shop offline shell (Chromium only)                               | no (needs the build) |

Specs that need seeded rows call `test.skip(!database.ready, …)` **only in DB-less
mode**. In CI a configured database that is not ready is a failure, not a skip
(`requireDatabase`), and `E2E_REQUIRE_DB=1` makes a missing database fatal.

## Test-database contract

The suite never runs against a development or production database. A test database is
resolved from the first of these variables that is set:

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

### CI is stricter: mandatory, explicit, branch-scoped

When `CI` is set (GitHub Actions), the harness **fails instead of skipping**:

- a database is mandatory; `E2E_REQUIRE_DB=1` enforces the same locally;
- it may only come from the explicit **`E2E_DATABASE_URL` repository secret** — the
  `TEST_DATABASE_URL`/`DATABASE_URL`/`.env.test` fallbacks are refused in CI;
- the database name must carry an **`e2e` or `ci`** token, i.e. the dedicated Neon
  **branch** database (`fakarni_e2e`), never the shared local `fakarni_test` on the
  development endpoint;
- the same contract is asserted for the Vitest integration suites by
  `tests/support/integration-db.ts` and `tests/integration-db.test.ts`.

Recommended setup: a **dedicated Neon branch** with its own database named
`fakarni_e2e`, set as `E2E_DATABASE_URL`. Exact steps (branch creation, secret, branch
protection): [`docs/audit/V2-1/RELEASE.md`](../../docs/audit/V2-1/RELEASE.md) §1. Never
point `E2E_DATABASE_URL` at the primary branch.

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

- **No accidental database.** With no test database the web server is started with
  `DATABASE_URL=""`. Next.js treats an explicitly empty variable as unset and does not
  re-read it from `.env*`, so a local `.env`/`.env.local` cannot attach the
  development database behind the suite's back. The global setup then _requires_
  `/api/health` to answer 503 and fails the run if a database is somehow connected.
  In CI the DB-less mode does not exist: the run fails before Playwright starts.
- **No real sends.** The web server env pins `WHATSAPP_*`, `VAPID_*` and `CRON_SECRET` to
  empty, so the Cloud adapter, webhook and push provider are disabled and the cron route
  fails closed. The `page` fixture aborts (and fails the test on) any request leaving the
  local origin: no third-party request and no outbound tracking/send from a test.
- **Remote runs are read-only.** Setting `PLAYWRIGHT_BASE_URL` to a non-local server
  requires `E2E_ALLOW_REMOTE=1`, skips the database fixture and never seeds.
- **Determinism.** `locale=ar-DZ`, `timezoneId=Africa/Algiers`, `colorScheme=light`,
  `reducedMotion=reduce`, service workers blocked, `trace`/`screenshot` on failure only.

## Safe local production builds (production-DB trap)

`next start` loads `.env.production.local` first, so a plain `pnpm start` on a machine
that has pulled the Vercel environment can read the **production** database
(`PERF.md` §9.7; QA-RUN-2 hit this). Use the wrapper instead:

```bash
pnpm build
pnpm start:dev -- --port 3100
```

`scripts/start-dev.mjs` pins the database from `.env.local`, refuses production-looking
targets and refuses when the target equals `.env.production.local`, without changing
production behavior. CI does not use it: the `e2e` job pins `DATABASE_URL` through the
harness and the `lighthouse` job exports it explicitly. Never run a bare `pnpm start`
locally when `.env.production.local` exists.

## CI

`.github/workflows/ci.yml` (see `docs/audit/V2-1/RELEASE.md` §2):

| Job           | Runs                                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `verify`      | migration drift → typecheck → lint → production build (no DB)                                                                         |
| `integration` | preflight secret → `test-db.ts guard` → `prepare` → `pnpm run test -- --no-file-parallelism` (includes the DB suites + boundary test) |
| `e2e`         | preflight secret → Playwright browsers → `prepare` → build → `pnpm test:e2e` (`E2E_WEB_SERVER=start`, `E2E_REQUIRE_DB=1`)             |
| `lighthouse`  | preflight secret → `prepare` → build → `pnpm start` against the test DB → 3 Lighthouse runs per claim route → gate                    |

`pnpm test:e2e` runs against the production build in CI, never `dev`. Without the
`E2E_DATABASE_URL` secret the DB jobs **fail with an explicit message** — that is the
intended release-gate behavior (never add an `if:` guard to make CI green). Required
secret and branch setup: `docs/audit/V2-1/RELEASE.md` §1.

Current blockers / expected skips:

- `E2E_DATABASE_URL` is not configured yet → `integration`, `e2e` and `lighthouse` fail
  by design until the branch database secret exists.
- `playwright-artifacts` is uploaded on failure; `lighthouse-artifacts` always.
- Local note: `.env.test` points at `fakarni_test` on the shared Neon endpoint, which is
  fine for **local** runs only. CI rejects that target.

## Release-gate follow-ups

1. **Lighthouse ≥95 / TBT ≤200 ms** — CI now measures the claim routes and enforces the
   hard budgets (LCP/CLS/a11y/third-party, perf floor 90; `scripts/perf/lighthouse-gate.mjs`).
   The aspirational ≥95 + TBT budget is still a documented known gap (TBT 282–653 ms,
   `PERF.md` §9.5). Flip `LIGHTHOUSE_STRICT=1` in the `lighthouse` job once the TBT/JS
   work lands. Keep the 5-run median procedure for RC acceptance.
2. **Visual regression** — run `pnpm test:e2e --update-snapshots` once the «نهار»/checkout
   surfaces freeze, commit `tests/e2e/__screenshots__/`, then gate `toHaveScreenshot`
   with a `maxDiffPixelRatio` budget. Not enabled now because baselines would be generated
   against a moving tree (E1/E6 in flight).
3. **Tighten axe** — the gate currently fails on `critical` only; `serious` violations are
   attached as `axe-*.json` artifacts. Raise to `serious` (including colour contrast) after
   the D4 visual-system pass.
4. **Ephemeral database per run** — the CI branch database is reset per job and the DB jobs
   are serialized with a job-concurrency group; a truly per-run Neon branch (create/delete
   with the Neon API) would remove the serialization and is the next isolation step.
5. **Positive cross-app session E2E** (valid customer cookie on `/shop`, valid staff
   cookie on `/card`) — required by the launch acceptance; currently source/unit-proven
   only (MP review B-P2-6).

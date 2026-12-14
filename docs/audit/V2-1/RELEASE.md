# Fakarni v2.1 — release-candidate gate (E22)

- Status: implemented in CI, blocked on repository configuration (see §0.2)
- Owner: E22 (release-gate engineer) · Date: 2026-12-14 (Africa/Algiers)
- Branch: `feat/v2-1-production` · Basis: ADR 0011, `docs/audit/V2-1/QA.md` §0/§10/§11, MP review `CODE-REVIEW.md` P1 (S-P1-1, S-P1-2, B-P1-2)
- Scope: `.github/workflows/ci.yml`, `scripts/test-db.ts`, `scripts/start-dev.mjs`,
  `scripts/perf/lighthouse-gate.mjs`, `tests/boundaries.test.ts`,
  `tests/integration-db.test.ts`, `tests/support/integration-db.ts`,
  `tests/e2e/support/env.ts`, the four DB integration suites' CI guards, this file,
  `tests/e2e/README.md`. No app/source/auth/schema edits, no production writes, no sends.

This document is the RC gate contract: what CI proves, what it requires, what is
still a known gap, and the exact checklist to run on a frozen release SHA.
**A green local tree is not evidence; evidence is the CI run + artifacts from a
clean, committed SHA** (QA §0).

## 0. Verdict

### 0.1 What the gate now proves

| Gate                                                                                                                         | Where                                    | Fail-not-skip rule                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Migration drift, typecheck, lint, production build                                                                           | `verify` job                             | normal failure                                                                                  |
| Unit + integration suites (role/action 403+audit, segments/filters, staff identity, automations) on a real migrated database | `integration` job                        | a missing/unmigrated DB **fails** the suite and `tests/integration-db.test.ts`, it never skips  |
| Playwright smoke + axe (Chromium + WebKit × 390/320, AR/FR) against the production build and seeded DB                       | `e2e` job                                | missing `E2E_DATABASE_URL` fails the job before Playwright starts                               |
| Lighthouse mobile on `/ar/claim` + `/fr/claim`, 3-run median, production build and seeded DB                                 | `lighthouse` job                         | missing secret fails; hard budgets fail; the known TBT gap is reported explicitly, never hidden |
| Two-app boundary (customer ↛ owner/shop session; shop ↛ customer install provider/claim; redirect map)                       | `pnpm test` → `tests/boundaries.test.ts` | normal failure                                                                                  |
| No production sends                                                                                                          | all DB jobs                              | send env pinned empty; E2E page fixture aborts non-local requests                               |

### 0.2 Current blockers / known gaps (must be closed before launch)

1. **Repository secret `E2E_DATABASE_URL` is not configured yet.** Until a
   maintainer creates the dedicated Neon branch database and sets the secret
   (§1), `integration`, `e2e` and `lighthouse` fail by design with an explicit
   "Missing E2E_DATABASE_URL repository secret" annotation. This is the intended
   fail-closed behavior of a real gate, not a bug. Do not add an `if:` guard to
   make it green.
2. **Claim performance is still over the aspirational budget (P1, E14/E9):**
   the measured Lighthouse performance is 92–94 (AR) / 84 (one noisy FR run),
   TBT 282–653 ms vs the 200 ms budget, first-load JS 162.6 KiB vs the 130 KiB
   budget. LCP (≈1.06 s) and CLS (0) pass. The CI gate enforces the QA §10 P1
   floor (≥90) plus LCP/CLS/a11y/zero-third-party, and reports the ≥95 + TBT gap
   as a named warning (`PERF.md` §9.5). This does not make ≥95 true.
3. **Known boundary exceptions** (tracked, not fixed here): the customer privacy
   page still renders a `/shop` link (`PERF.md` §6.6 — a link, not a redirect;
   customer-surface owner); bare `/admin/:path*` is still unimplemented redirect
   row `B-P3-2`, pinned in `tests/boundaries.test.ts`.
4. **Visual regression** and **axe serious-severity** gates are still follow-ups
   (see `tests/e2e/README.md` → "Release-gate follow-ups"), as are the E21/E20
   P2 items (recovery, export test rows, cron cadence, logout, 200 % login).
5. Concurrency limitation: one branch database is shared by all workflow runs.
   The three DB jobs are serialized with a GitHub job-concurrency group
   (`fakarni-isolated-test-db`), so concurrent runs queue instead of truncating
   each other's fixtures. A truly per-run database needs Neon API automation
   (§3.4); that is a follow-up, not a silent risk.

## 1. Required configuration (one-time, human)

Create a **dedicated Neon branch** off the migration head — never the primary
branch, never the development database, and **never the shared local
`fakarni_test`** (that database lives on the same endpoint as dev/prod; see
`CODE-REVIEW.md` B-P1-2).

### 1.1 Neon branch and database

Neon console or CLI:

```bash
# 1. Create a CI-only branch from the branch that already has the v2.1 schema.
neonctl branches create --project-id <project-id> --name ci-e2e --parent main

# 2. On that branch, create a database whose name carries an e2e/ci token
#    (the harness rejects a name that only says "test" in CI).
CREATE DATABASE fakarni_e2e;

# 3. Copy the branch's DIRECT (non-pooler) connection string, e.g.
#    postgresql://<role>:<password>@<branch-endpoint>.neon.tech/fakarni_e2e?sslmode=require
```

Requirements enforced by the tooling:

- the database name must contain an **`e2e` or `ci`** token in CI
  (`tests/e2e/support/env.ts`, `tests/support/integration-db.ts`,
  `scripts/test-db.ts`); `fakarni_test` is rejected in CI;
- the target must be a test-shaped, non-reserved database and must not match
  `.env.production.local` / `.env.production` / `.env.local`
  (`tests/e2e/support/env.ts` guard);
- use the **direct** Neon endpoint so `drizzle-kit migrate` and advisory locks
  behave normally; CI pins both `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to
  the same secret.

### 1.2 GitHub secret

Settings → Secrets and variables → Actions → **New repository secret**:

```text
E2E_DATABASE_URL = postgresql://<role>:<password>@<branch-endpoint>.neon.tech/fakarni_e2e?sslmode=require
```

- Repository secrets (not environment secrets): all three DB jobs run on
  `pull_request` without an environment gate.
- The secret is read-only for the app; the CI job **migrates and seeds** the
  branch on every run (`scripts/test-db.ts prepare` → `drizzle-kit migrate` +
  `scripts/seed-demo.ts`), so the branch must be disposable.
- Rotate the credential if it is ever printed; no job prints the URL (only
  `host/database`).
- **Branch protection:** after the secret exists, mark `verify`, `integration`,
  `e2e` and `lighthouse` as required status checks for `main`. Do not enable
  them as required before the secret is configured — every PR would be red.

### 1.3 Local-only test database (unchanged)

Local runs may still use `.env.test`/`TEST_DATABASE_URL` (for example a local
Neon database such as `fakarni_test`). Local runs are allowed to skip the
integration suites when no test DB is configured; **CI is not**. See
`tests/e2e/README.md` for the local contract.

## 2. What each CI job runs

| Job           | Steps (in order)                                                                                                                                                          | Artifacts                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `verify`      | install → migration drift (`pnpm db:generate` + `git diff --exit-code -- drizzle`) → typecheck → lint → production build                                                  | —                                 |
| `integration` | install → preflight secret → `tsx scripts/test-db.ts guard` → `prepare` (migrate + seed) → `pnpm run test -- --no-file-parallelism`                                       | —                                 |
| `e2e`         | install → preflight secret → `guard` → Playwright browsers → `prepare` → build → `pnpm test:e2e` (`E2E_WEB_SERVER=start`, `E2E_REQUIRE_DB=1`)                             | `playwright-artifacts` on failure |
| `lighthouse`  | install → preflight secret → `guard` → `prepare` → build → start `pnpm start` with the test DB → 3 × Lighthouse per claim route → `node scripts/perf/lighthouse-gate.mjs` | `lighthouse-artifacts` always     |

Every DB job starts with the preflight.sh snippet: an empty secret prints a
GitHub `::error` annotation that names the missing secret and this document, then
exits 1. The E2E harness additionally hard-fails on a missing database
(`E2E_REQUIRE_DB=1`) so a mistyped secret cannot silently turn the suite into a
DB-less green run.

## 3. Test-database isolation contract

### 3.1 CI rules

- CI (`CI=true`, set by GitHub Actions) **requires** a database.
- In CI the database may only come from the explicit `E2E_DATABASE_URL` secret.
  `.env.test`, `TEST_DATABASE_URL` and `DATABASE_URL` fallbacks are refused
  (`tests/e2e/support/env.ts`, `tests/support/integration-db.ts`) so CI can
  never inherit a developer database through a stray env var.
- The name must carry an `e2e`/`ci` token — i.e. a dedicated branch database, not
  the shared `fakarni_test`.
- `scripts/test-db.ts guard` validates all of the above without touching the
  target; `prepare` then migrates and seeds it. The seed truncates the isolated
  target only (never a deployment database; the guard refuses those).
- The four database suites (`staff-db`, `segments-db`, `rbac-actions`,
  `automations`) call `assertIntegrationDatabaseAvailable(...)`: local + no DB =
  skip; **CI + no DB/migrated schema = fail**.
- `tests/integration-db.test.ts` asserts the same contract (source, branch-name
  token, reachable, v2.1 tables present, settings row seeded) and fails the
  `integration` job with one actionable message.
- `--no-file-parallelism` serializes test files so the four DB suites do not race
  on shared fixtures.

### 3.2 What "isolated" means here

The app is single-tenant and the E2E harness only ever runs against an
explicitly-named branch database that CI re-seeds. No job points at the primary
branch or production credentials, and the E2E web server is started with
`DATABASE_URL` pinned by `tests/e2e/support/env.ts` (send providers are pinned
empty at the same time).

### 3.3 Concurrent runs

Job-level concurrency group `fakarni-isolated-test-db` (jobs `integration`, `e2e`,
`lighthouse`, `cancel-in-progress: false`) serializes every job that touches the
branch database across workflow runs. A second PR waits instead of truncating the
first PR's fixtures.

### 3.4 Follow-up

Automate an ephemeral branch per run (`e2e-<sha>`, created/deleted by a workflow
step with a Neon API key) and drop the shared-branch serialization. Until then,
the shared branch is reset per job and never used by dev/prod.

## 4. Local production builds: the production-database trap (fixed by a guard)

`next start` sets `NODE_ENV=production` and therefore loads
`.env.production.local` **before** `.env.local`. On a workstation that has pulled
the Vercel environment, that file points `DATABASE_URL` at the production
`neondb` database — a plain `pnpm start` for a perf run or a visual check reads
live data (`PERF.md` §9.7 caveat 2; QA-RUN-2 hit exactly this).

**Use the safe wrapper for local production builds:**

```bash
pnpm build
pnpm start:dev                # http://127.0.0.1:3000, dev DB from .env.local
pnpm start:dev -- --port 4555 # perf runs: node scripts/perf/measure.mjs --base-url http://127.0.0.1:4555
```

`scripts/start-dev.mjs`:

- pins `DATABASE_URL`/`DATABASE_URL_UNPOOLED` from `.env.local` before spawning
  `next start` (Next never overrides an already-set variable);
- refuses to run when `VERCEL`/`VERCEL_ENV` is set, when `.env.local` is missing,
  when the database name is production-looking (`neondb`, `fakarni_prod`, …), or
  when the pinned target equals the host+database in `.env.production.local` /
  `.env.production`;
- prints only `host/database` (never credentials);
- is a local/CI helper only; **it does not change production behavior**.
  Vercel keeps injecting its own environment.

CI jobs never use `.env*` files: the `lighthouse` job exports `DATABASE_URL`
from `E2E_DATABASE_URL` explicitly before `pnpm start`, and the E2E job gets the
same pin from `webServerEnvironment()`. Never run a bare `pnpm start` on a
machine that has a `.env.production.local`.

## 5. Lighthouse gate

### 5.1 What runs

`npx -y lighthouse` (no `@lhci/cli`/`lighthouse` in `package.json` or the
lockfile; no client third-party script) against `pnpm start` on
`127.0.0.1:3100` with the seeded branch database. Mobile defaults (simulated
throttling), categories performance/accessibility/best-practices, 3 runs per
route, median reported by `scripts/perf/lighthouse-gate.mjs`. The RC acceptance
still runs the 5-run median procedure from QA §0 (`docs/audit/V2-1/PERF.md`).

Artifacts (14 days): `docs/audit/V2-1/perf/lighthouse-{ar,fr}-claim-ci-{1,2,3}.json`,
`lighthouse-ci-summary.md`, `lighthouse-server.log`, `health.json`.
The summary is also appended to the job's GitHub Step Summary.

### 5.2 Thresholds

| Check               | Threshold                   | Failure mode                                           |
| ------------------- | --------------------------- | ------------------------------------------------------ |
| LCP                 | ≤ 2.0 s                     | hard fail                                              |
| CLS                 | ≤ 0.05                      | hard fail                                              |
| Third-party origins | 0 (loopback is first-party) | hard fail                                              |
| Accessibility score | ≥ 95 (measured 100)         | hard fail (regression floor)                           |
| Performance score   | ≥ 90                        | hard fail (QA §10: Lighthouse < 90 = P1)               |
| Performance score   | ≥ 95 (agreed target)        | **known-gap warning** until TBT work lands             |
| TBT (lab INP proxy) | ≤ 200 ms                    | **known-gap warning** (React/Next hydration floor)     |
| Claim JS            | ≤ 130 KiB                   | **known-gap warning** (E14: 162.6 KiB; `PERF.md` §9.2) |

The ≥95/TBT conditions are aspirational today and are reported as
`KNOWN GAP — not a regression` warnings; they are not silently treated as a
pass. When the TBT/JS work closes the gap, tighten the gate by setting
`LIGHTHOUSE_STRICT=1` in the `lighthouse` job (target 95 and TBT ≤ 200 ms become
hard failures). Do not delete the reporting to get a green check.

A missed claim route (final URL redirects to `/shop/setup`) or a report missing
the expected audits fails the gate: those mean the test database was not seeded,
so the scores would be meaningless.

## 6. Two-app boundary gate (`tests/boundaries.test.ts`)

Machine-enforced version of ADR 0008's "lint/depcruise tests" promise (MP review
S-P2-3):

- no `app/(customer)/**` or `components/customer/**` import of
  `components/owner|admin`, staff/shop auth (`lib/auth/guard|staff|roles|…`,
  shop session readers), owner actions/queries, owner copy, or the owner tab bar;
  no shop session import in the customer app;
- the claim route imports no owner kit and no Motion (AGENTS.md claim budget);
- no `app/(shop)/**`, `components/owner/**` or `components/admin/**` import of
  customer components/claim actions, and neither shop layout mounts the customer
  install provider;
- `next.config.ts` redirects are exactly the documented map (D5 §7 + customer
  compatibility URLs), all temporary (307), never from `/shop` to customer
  surfaces, `/start`/claim/card/privacy/recover never land in `/shop`;
- route-code `redirect()` calls: the customer app may only redirect to
  `/shop/setup` through the unconfigured-instance gate (three documented call
  sites), and the shop app may only use the legacy `/${locale}/setup` detour;
- the one unimplemented documented row (`/admin/:path*`, B-P3-2) is pinned as a
  known gap: adding/fixing it requires touching the documented map consciously.

## 7. RC gate checklist (freeze → accept)

Run on a **frozen, committed SHA** (dirty worktree = no acceptance, QA §0):

1. **Clean SHA** — `git status --porcelain` empty and the CI run is for that
   commit; record the SHA in the release issue.
2. **Secret configured** — `integration`, `e2e`, `lighthouse` all run (not
   skipped); the preflight is green and `pnpm exec tsx scripts/test-db.ts guard`
   printed the branch `host/database` (no credentials).
3. **Migrate** — migration drift gate green; the branch database was migrated by
   `scripts/test-db.ts prepare`; the production migration plan has a fresh
   backup, a copy rehearsal and a written rollback (ADR 0011; no production
   reset, no agent-run production migration).
4. **Typecheck / lint / unit+integration / build** — all green on the SHA
   (`verify` + `integration`).
5. **E2E + axe** — Playwright Chromium + WebKit × 390/320, AR/FR, axe critical =
   0; run twice consecutively on the SHA; `playwright-artifacts` retained.
6. **Lighthouse** — `lighthouse-artifacts` summary: hard gates pass. Record the
   known TBT/JS gap in the release issue with the artifact path and the plan
   (`PERF.md` §9.5; ≥95 is not proven until TBT/JS work lands). RC acceptance
   repeats the 5-run median procedure.
7. **Backup / rollback** — fresh Neon PITR + encrypted `pg_dump`; restore drill
   into a scratch branch with `/api/health` + smoke E2E; rollback rehearsal
   (Vercel rollback + forward-fix migration); RPO/RTO recorded in the release
   issue.
8. **No production sends** — CI has no `WHATSAPP_*`/`VAPID_*` secrets; the E2E
   harness pins send env empty, the cron route fails closed, the page fixture
   aborts any non-loopback request, and Lighthouse exports empty send vars.
   Artifacts/logs must contain no provider URL, phone, token or customer data.
9. **Owner sign-off** — live loop signed off on real devices; zero open
   P0/P1/P2 (or a written owner waiver for a specific P2, default zero);
   launch/rollback steps rehearsed from `docs/runbook.md`.

## 8. Evidence from this implementation

Validated locally (2026-12-14, Windows, branch `feat/v2-1-production`, HEAD
`80af899` + the shared uncommitted integration tree — **not an RC SHA**):

- `pnpm typecheck` → exit 0 (repo-wide).
- `pnpm exec vitest run tests/boundaries.test.ts` → 9/9 pass.
- `pnpm run test -- --no-file-parallelism tests/boundaries.test.ts tests/integration-db.test.ts`
  → boundaries pass, integration contract skips locally (correct local mode).
- `CI=true` + no `E2E_DATABASE_URL` → `tests/integration-db.test.ts` fails with
  the actionable secret message; `tests/e2e/support/env.ts` and
  `scripts/test-db.ts guard` refuse the fallback/local `fakarni_test` target
  (verified message paths).
- `node scripts/perf/lighthouse-gate.mjs --json-dir <fixtures>` → median gate
  passes with known-gap warnings on the E14 reports; missing runs / sub-90
  performance / wrong final URL fail (verified pass and fail paths).
- Workflow YAML parsed and formatted by Prettier; no GitHub syntax validation
  (needs a CI run) — **the first real run is the acceptance evidence**.
- No CI run was executed from this session (no GitHub Actions trigger, no
  repository secret configured yet). That is the remaining evidence gap.

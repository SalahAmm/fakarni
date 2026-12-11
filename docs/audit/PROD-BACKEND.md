# Production backend incident — missing `outcomes` migration

Task: `task-9`. Author: `prod-be`. Date: 2026-12-11. Baseline commit: `594e601`
("docs: live production screenshots").

- Incident: the live owner **Today** page (`/ar/admin`) threw Next.js error
  digest `553301725` because the production Neon database was missing
  `public.outcomes`; the migration had been applied to the wrong database.
- Status: table applied and verified in production; the guards below are in
  place so the same deploy/operator mistake cannot stay silent.
- Scope changed by this task: `app/api/health/route.ts`, `package.json`,
  `.github/workflows/ci.yml`, `docs/runbook.md`, this file. No app behavior
  outside the health route was changed and no production data was mutated.

## Timeline (2026-12-11)

1. The owner Today surface shipped together with the `outcomes` table in
   `lib/db/schema.ts:334` and the queries in `lib/db/queries/today.ts`, but the
   production database still only had the `0000_*` schema. The migration
   `drizzle/0001_green_callisto.sql` existed locally; the deploy only needs JS,
   so the build stayed green.
2. `/ar/admin` rendered `getTodayData()` -> `SELECT ... FROM outcomes` ->
   Postgres `42P01 relation "outcomes" does not exist` -> digest `553301725`.
   Customer-facing pages were unaffected; the shop's follow-up queue was down.
3. The operator ran the migration with
   `vercel env run -e production -- pnpm db:migrate`. The Vercel CLI printed
   `VERCEL_ENV=production`, but the migration also ran against
   `fakarni_dev` — the stripped-down dev database on the same Neon branch,
   which already had the table. Production was still missing it.
4. The migration was applied to `neondb` and verified; the Today page loads.

## Root cause

Two independent failures; either one alone would have prevented the incident.

### 1. Nothing tied a schema-changing deploy to a schema-applying step

The page was deployed before the migration reached production. `outcomes` is
only referenced by raw SQL and TypeScript types, so `next build` cannot detect
that the deployed code needs a table the target database does not have. There
was no deploy-time migration step and no readiness check that distinguished
"DB down" from "DB up, schema behind".

### 2. `vercel env run` did not make the migration target production

`vercel env run` downloads the linked project's variables and then loads the
repository's local env files; the local values win. This box's `.env.local` and
`.env` both point at `fakarni_dev`, while production is the `neondb` database
on the same Neon endpoint. Reproduced on Vercel CLI 68.5.0:

```text
$ vercel env run -e production -- node -e "console.log(new URL(process.env.DATABASE_URL_UNPOOLED).pathname)"
Loaded env from D:\fakarni\.env.local
Loaded env from D:\fakarni\.env
/fakarni_dev            # while VERCEL_ENV=production
```

`drizzle.config.ts` prefers `DATABASE_URL_UNPOOLED` and imports
`dotenv/config`, so a shell that does not pin the URL explicitly inherits the
dev value. The CLI output looked correct (`VERCEL_ENV=production`); only the
database name was wrong.

Why the failure surfaced so late: `/api/health` only ran `SELECT 1`, so it
reported healthy while the schema was unusable.

## Fix

1. **Real readiness probe** — `app/api/health/route.ts`. One round trip:
   `select to_regclass('public.outcomes') is not null as has_outcomes`.
   - `200 {"ok":true,"service":"fakarni","db":true,"schema":true}` only when the
     database answers and the table exists.
   - `503 {"ok":false,"service":"fakarni","db":false,"schema":false}` when the
     database is unreachable / `DATABASE_URL` is missing.
   - `503 {"ok":false,"service":"fakarni","db":true,"schema":false}` when the
     database answers but `public.outcomes` is missing.
   - `Cache-Control: no-store, max-age=0`; the driver error is swallowed so no
     host, credentials or stack trace can leak in the response.
2. **Migrations before the build on Vercel** — `package.json` gains
   `"vercel-build": "drizzle-kit migrate && next build"`. The `@vercel/next`
   builder picks `vercel-build` before `now-build` and `build`
   (`getScriptName(pkg, ['vercel-build', 'now-build', 'build'])`, see
   <https://github.com/vercel/vercel/blob/main/packages/next/src/index.ts>), so
   Vercel runs migrations using the deployment's `DATABASE_URL_UNPOOLED`
   (falling back to `DATABASE_URL`). A failed migration now fails the deploy
   instead of shipping code against an old schema. The plain `pnpm build`
   script is unchanged, so local builds never touch a database.
3. **Schema drift gate** — `.github/workflows/ci.yml` adds a step after
   `pnpm install --frozen-lockfile`: run `pnpm db:generate` (offline; no
   `DATABASE_URL` needed) and fail when `drizzle/` changes
   (`git add --intent-to-add --all -- drizzle` then
   `git diff --exit-code -- drizzle`, so new untracked migration files are
   caught too). A schema edit can no longer merge without its generated
   migration, snapshot and journal.
4. **Operator procedure** — `docs/runbook.md` gains a "Production migration"
   section: the safe PowerShell recipe pulls production variables to a temp
   file outside the repo, pins `DATABASE_URL_UNPOOLED`, preflights that the
   target database is exactly `neondb` before running `pnpm db:migrate`, and
   verifies with `/api/health`. It documents the `vercel env run` trap with the
   observed output.

## Verification (2026-12-11)

Run from the repo root on branch `main` with this change set:

| Command                       | Result                                                              |
| ----------------------------- | ------------------------------------------------------------------- |
| `pnpm typecheck`              | pass                                                                |
| `pnpm lint`                   | pass                                                                |
| `pnpm build`                  | pass (no DB migration; plain `next build`)                          |
| `pnpm db:generate`            | "No schema changes, nothing to migrate"; `git status drizzle` clean |
| `pnpm exec prettier --check`  | pass on the changed files                                           |
| `/api/health` (local, dev DB) | `200 {"ok":true,...,"schema":true}`                                 |

The production health endpoint can only be confirmed after this branch is
deployed; the expected result is
`200 {"ok":true,"db":true,"schema":true}` from
`https://fakarni-gray.vercel.app/api/health` (domain from `NEXT_PUBLIC_APP_URL`).
The runbook step 3 preflight was executed against the pulled production values
and printed `target ok: <production host>/neondb`, without printing the URL.

## Residual risks (open)

- **P0 — destructive migrations now run automatically on deploy.** The CI gate
  proves the migration is committed, not that it is additive. Any generated
  `DROP TABLE` / `DROP COLUMN` will execute during the Vercel build. Keep the
  policy from `docs/audit/BACKEND.md` (P0-2): additive, nullable/defaulted
  changes only; add a review gate for destructive SQL before relying on this.
- **P1 — preview deployments migrate too.** `vercel-build` runs for every
  deployment. If a Preview environment has a `DATABASE_URL`, preview builds
  apply migrations to that database (or to production if the Neon variables
  are shared across environments). Verify the Preview scope, or set a
  branch-specific migration strategy before allowing destructive changes.
- **P1 — production migrations depend on the Vercel build environment.** If
  `DATABASE_URL_UNPOOLED` / `DATABASE_URL` are not exposed to the build for the
  environment being deployed, or Neon is suspended/network-blocked, the build
  fails closed. That is intended, but it makes deploys depend on DB
  availability; consider moving `db:migrate` to a dedicated release step if
  build reliability degrades. `drizzle-kit` is a devDependency: today Vercel
  installs devDependencies (see "Install Command" in Vercel docs); changing the
  install to production-only would break `vercel-build`.
- **P1 — the Vercel dashboard can still bypass `vercel-build`.** A `buildCommand`
  in `vercel.json` or the project's Build Command override wins over the
  package.json script. `vercel.json` has no `buildCommand`; verify once in
  Project Settings that the Override toggle is off, and check the build log for
  the `drizzle-kit migrate` output.
- **P2 — the `vercel env run` footgun still exists.** The runbook documents the
  safe procedure, but nothing prevents a future operator (or agent) from
  running `vercel env run -- pnpm db:migrate` and hitting `fakarni_dev` again.
  A wrapper script that refuses non-`neondb` targets, or making migrations
  CI/deploy-only, would remove the manual path.
- **P2 — no post-deploy smoke check.** GitHub Actions does not call
  `/api/health` after a deployment. An uptime monitor or deploy hook against
  the production endpoint would close the gap between "build green" and
  "schema ready".
- **P2 — the probe checks one table.** `public.outcomes` was the incident
  table; other required tables can still be missing while `/api/health` is
  green. Extend the query with the rest of the owner-surface tables when the
  canonical list changes.
- **P2 — sensitive env vars cannot be pulled.** `vercel env pull` writes
  `[SENSITIVE]` placeholders for `CRON_SECRET`, `SESSION_SECRET`, `SETUP_KEY`
  and `VAPID_PRIVATE_KEY`. The runbook recipe only needs
  `DATABASE_URL_UNPOOLED`; if that value is ever marked sensitive the
  preflight fails closed (URL parse error) rather than migrating the wrong DB.

# Runbook — MyLife VIP

## Daily (owner)

1. Open the installed app or `/{ar|fr}/admin`. If the session is locked, enter the 6-digit PIN.
2. **Today** shows three counters and the open visitors. Tap **واتساب** to open a prefilled chat in the customer’s language; tap **سجّل النتيجة** to record `gift used`, `returned`, `bought`, or `lost`.
3. Use **زائر جديد** at the counter to create a pass for a walk-in: name, phone, consent. Then send the card link from the customer sheet.
4. **Scan** reads the customer’s card QR; the phone lookup is the fallback.
5. Read the bottom line once a week, not every hour: **آخر 30 زائر مكملين**. Do not use the percentage before 10 completed cards.

## Setup

- Fresh install only: `/{locale}/setup?key=<SETUP_KEY>`.
- Two steps: shop + 6-digit PIN, then the gift. There is no catalog step.
- Setup locks permanently. There is no PIN reset; keep the PIN safe.

## Owner access

- Header key icon on claim/card; `/admin` short URL; PWA long-press shortcut “لوحة المتجر”.
- “Remember this device 30 days” is checked by default; use the lock button on a shared counter phone.
- Changing the PIN signs out every device.

## Data

- Settings → **تحميل CSV** exports the visitor list (admin only).
- Scan a customer → **حذف الزائر** soft-deletes them and removes them from Today.
- Production data must never be reset or seeded by an agent.

## PWA

- Install from the browser. On iPhone: Safari → Share → Add to Home Screen.
- There is no push opt-in in v1; WhatsApp is the primary follow-up. Legacy subscriptions may still receive an expiry reminder.
- The card works offline after one online load. Clear it from the card page on a shared phone.

## Cron / infrastructure

- `GET /api/cron/run` with `Authorization: Bearer CRON_SECRET`; GitHub Actions hourly.
- The app is on Vercel Hobby + Neon Free; no SLA. If the shop depends on it daily, move to a small VPS/Render.
- Neon is in `us-east-1`; Vercel functions in `cdg1`. This is the main latency trade-off. Moving the Neon project to an EU region is the next performance step.

## Production migration

The production database is Neon database `neondb`. On the dev machine, `.env`
and `.env.local` point at `fakarni_dev`, `.env.test` at `fakarni_test` — all on
the same Neon branch as production — and `drizzle.config.ts` imports
`dotenv/config`, which loads the repo's `.env` when a variable is not already
set. A migration run from the repo folder therefore targets `fakarni_dev`.

**Warning: `vercel env run` is not safe for migrations here.** It downloads the
project variables and then loads the repo's `.env.local` and `.env`; the local
values win. On 2026-12-11 `vercel env run -e production -- pnpm db:migrate`
reported `VERCEL_ENV=production` and applied `drizzle/0001_green_callisto.sql`
to `fakarni_dev`, leaving production without the `outcomes` table. Pulling to
`.env.production.local` does not help either: `drizzle-kit` only reads the
process environment and `.env`. Always print the target database before
migrating.

Safe command (PowerShell, from the repo root). It pins
`DATABASE_URL_UNPOOLED` from a pulled file; `dotenv` never overwrites an
already-set variable, so local `.env*` cannot redirect it:

```powershell
# 1. Pull production variables into a file outside the repo.
vercel env pull --environment=production --yes "$env:TEMP\fakarni-prod.env"

# 2. Pin the unpooled production URL for this shell only.
$env:DATABASE_URL_UNPOOLED = (Select-String -Path "$env:TEMP\fakarni-prod.env" -Pattern '^DATABASE_URL_UNPOOLED=').Line.Split('=', 2)[1].Trim('"')

# 3. Refuse to migrate anything except the production database.
node -e "const u=new URL(process.env.DATABASE_URL_UNPOOLED);if(u.pathname!=='/neondb'){console.error('REFUSING: '+u.host+u.pathname);process.exit(1)}console.log('target ok: '+u.host+u.pathname)"

# 4. Apply the committed migrations, then verify readiness over HTTP.
pnpm db:migrate
curl.exe -fsS https://fakarni-gray.vercel.app/api/health
```

`/api/health` returns `200 {"ok":true,"db":true,"schema":true}` only when the
database answers and `public.outcomes` exists. It returns
`503 {"ok":false,"db":false,"schema":false}` when the database is unreachable,
and `503 {"ok":false,"db":true,"schema":false}` when the database answers but
the table is missing. The probe is `Cache-Control: no-store` and exposes no
errors or secrets.

Deploys run migrations before the build **only in production**. Vercel executes
the `vercel-build` script, which runs `pnpm db:migrate` when
`VERCEL_ENV=production`, then `pnpm build`. Preview and local builds skip
migrations. A failed migration fails the production deployment instead of
shipping a page that needs the new schema. If Vercel Project Settings has a
custom Build Command override, it takes precedence — keep it empty so
`vercel-build` is used.

CI gate: `pnpm db:generate` runs on every push/PR and the job fails if the
generated output in `drizzle/` differs from the committed files, so a schema
edit cannot merge without its migration.

CI gate: `pnpm db:generate` runs on every push/PR and the job fails if the
generated output in `drizzle/` differs from the committed files, so a schema
edit cannot merge without its migration.

## Failure modes

- App down: capture on paper, enter within 24h; the Today metric will undercount that day.
- WhatsApp not installed on the counter phone: use the customer’s phone or copy the card link.
- Camera denied: type the phone number in Scan.
- Gift out of stock: do not promise it; update the offer before capturing.

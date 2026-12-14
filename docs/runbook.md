# Runbook — MyLife VIP / Fakarni v2

## Daily (owner)

1. Open the installed app or `/{ar|fr}/admin`. If the session is locked, enter the 6-digit PIN.
2. **Today** shows the next-up card, the at-stake strip (expiring <24h, not contacted, promises today), and today's arrivals. Start with the next-up card.
3. **Queue** is the follow-up screen. Tap **واتساب** to open a prefilled chat in the customer's language, send it, come back and confirm «تواصلت مع {name}؟». One person at a time. The queue is the source of truth for manual WhatsApp.
4. **Scan** reads the customer's pass QR; phone search is the fallback. Record one outcome: **خذا الهدية / رجع / شرا / ما رجعش**. A 4-second **تراجع** toast reverses a mistake; after that, correct it with a new outcome.
5. **Visitors** is the searchable directory and the place to open a customer, add a note, or delete.
6. Read the return-rate line once a week: last 30 completed cards. Do not use the percentage before 10 completed cards.
7. Record what happened after every follow-up. The app measures whether the loop works; it does not measure revenue.

## Reminders

- **Push at expiry − 12 h.** Only if the customer installed the app and allowed notifications. Quiet hours 21:00–09:00 are respected; the reminder shifts to 09:00 if needed and is skipped if it would land after expiry − 1 h.
- **WhatsApp at expiry − 6 h.** By default this is a queue task: the app prepares the message, the owner sends it from the shop WhatsApp and confirms. If the Cloud adapter is enabled, the app sends a template message and the queue shows the provider status.
- **Promise at slot − 60 min.** Push only; the owner marks arrived or no-show.
- Hard cap: two automated touches per voucher. No third reminder, no reset, no campaign.
- The owner screen shows `إشعار ✓`, `واتساب: معلّق`, `واتساب: تم`, `فات`; never assume "sent" means "delivered".
- If the queue is not cleared, the app does not silently send WhatsApp. The pass still shows the real expiry.

## WhatsApp Cloud setup (optional, human-only)

The default is manual WhatsApp and costs nothing. Enable Cloud only if the shop wants automatic WhatsApp and accepts Meta's requirements:

1. Decide the number. A number used in the WhatsApp Business app can be registered on Cloud API, but confirm coexistence with a BSP first; the app on that number may stop working.
2. Payment instrument: Meta bills per delivered template message outside the free service window. No card, no paid path.
3. Create the Meta Business portfolio and complete business verification (days to weeks).
4. Create the WABA + Meta app, add a system user, generate a permanent token with `whatsapp_business_messaging` and `whatsapp_business_management`.
5. Register the phone number, approve the display name, add billing with a spend cap.
6. Submit a **utility** template in `ar` and `fr` for the expiry reminder. Keep promotional wording out or Meta re-categorises it as marketing.
7. Set the env vars from `.env.example` (`WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_WABA_ID`), add the template name in Settings, then turn on the Cloud flag.
8. Send a test template to the shop's own number and confirm the `delivered` webhook. Only then enable automation.
9. Name the person who answers replies within 24 hours. Unanswered replies damage the quality rating.
10. Keep the kill switch and spend cap on; check the run log and the queue status page weekly.

## Setup

- Fresh install only: `/{locale}/setup?key=<SETUP_KEY>`.
- Two steps: shop + 6-digit PIN (with the no-recovery acknowledgement), then the gift/reminder defaults.
- Setup locks permanently. There is no PIN reset; keep the PIN safe.
- Fixed product durations: the gift window is 48 hours in v2; the reminder lead is 12 h and the final WhatsApp is 6 h by default.

## Owner access

- `/admin` or `/start`; Settings and lock are in the nav bar. The install shortcuts are **اليوم** and **المسح**.
- Lock after 5 minutes in the background / 15 minutes idle. The lock clears the owner snapshot cache; offline stays locked until the network returns.
- Changing the PIN signs out every device.
- No PIN reset backdoor. Lost PIN = operator recovery, per the original no-recovery trade-off.

## Data

- Settings → **حمّل الزوار CSV** exports the visitor list (admin only).
- Scan/Visitors → open a customer → **حيّد الزائر** soft-deletes them and removes them from Today.
- Consent: WhatsApp consent is captured at claim (optional); push consent is captured on the pass. Opt-out stops pending work.
- Production data must never be reset or seeded by an agent.

## PWA and offline

- Install from the browser. On iPhone: Safari → Share → Add to Home Screen. Push requires installation on iOS 16.4+.
- The pass works offline after one online load; it is read-only offline. The owner snapshot is cached for viewing; writes are disabled offline with a visible reason.
- Clear the card from the Privacy screen on a shared phone. Lock clears the owner cache.
- The service worker version is bumped per release; a stale cache is cleared on activate.

## Cron / infrastructure

- `GET /api/cron/run` with `Authorization: Bearer CRON_SECRET`; GitHub Actions every 30 minutes. Vercel's daily cron is a backup only.
- The route returns 200 when the lease is held; a non-200 means a real failure, not a lock.
- The app is on Vercel Hobby + Neon Free; no SLA. If the shop depends on it daily, move to a small VPS/Render.
- Neon Free has a monthly compute-hour budget. The 30-minute cadence is chosen to stay inside it; a 5-minute cron would break the $0 constraint.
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

`drizzle/0003_fine_vision.sql` is additive: it creates the reminder tables,
adds consent/install columns, adds the outcome cycle/attribution/undo columns,
sets the gift window to 48 hours, backfills consent timestamps, and does not
drop or rename anything. Review it before applying; the partial unique index on
`outcomes.voucher_id` is safe because existing rows have `NULL` voucher ids.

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

`/api/health` should report the database and schema readiness. Add a check for
`public.reminder_plans` when the health route is next touched; until then,
verify the table manually after a migration.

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

## Failure modes

- App down: capture on paper, enter within 24h; the Today metric will undercount that day.
- WhatsApp not installed on the counter phone: use the customer's phone or copy the card link; the queue still records the task.
- Camera denied: type the phone number in Scan.
- Push denied / iOS not installed: the reminder row becomes a status line + WhatsApp fallback; never claim the reminder is armed.
- Cron delayed: reminders can be up to ~30 minutes late; the final WhatsApp is an owner task, not a scheduled send.
- Gift out of stock: do not promise it; update the offer before capturing.
- Cloud WhatsApp disabled or token expired: the queue falls back to manual; the copy must not claim automation.
- Duplicate scan / wrong customer: the customer sheet shows the name and last-4 phone; «ماشي هو؟» writes nothing.

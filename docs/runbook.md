# Runbook — MyLife VIP / Fakarni v2

## Daily (owner)

1. Open the installed app at `/shop`. If the session is locked, pick your name and enter your 6-digit PIN.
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

- Fresh install only: `/shop/setup?key=<SETUP_KEY>` (the old `/{locale}/setup` URL 307s there).
- Two steps: shop + 6-digit PIN, then the gift/reminder defaults.
- v2.1 does **not** generate or print a recovery code; the setup screen does not promise one. Recovery is operator-only (see “Owner/staff recovery” below). Keep the PIN safe.
- No UI PIN reset backdoor. Staff recovery is “ask the owner”; lost owner PIN = operator recovery.
- Fixed product durations: the gift window is 48 hours in v2; the reminder lead is 12 h and the final WhatsApp is 6 h by default.

## Owner access

- `/shop` (owner app). Old `/admin` and `/{locale}/admin` URLs 307 to `/shop`; `/start` is customer-only.
- Staff sign in at `/shop/login` by picking their name and entering their own PIN. Settings and lock are reachable from More and the header.
- Lock after 5 minutes in the background / 15 minutes idle. The lock clears the session cookie and the owner snapshot cache; offline stays locked until the network returns.
- **Lock** («اقفل درك») is the fast path when a customer is watching: it clears the session but keeps the device row so unlock is quick. **Logout** («خروج», More) revokes the device row as well; the next PIN entry registers a new device. Both require the PIN to return.
- Changing the PIN signs out every device.
- No PIN reset backdoor. Lost PIN = operator recovery (see below).

## Data

- Settings → **حمّل الزوار CSV**, or More → «حمّل الزوار CSV» (`/shop/export/contacts`), exports the visitor list. Manager+ (the `visitors.export` capability); deletion stays owner-only. The CSV excludes soft-deleted and `is_test` rows and records an audit row.
- Scan/Visitors → open a customer → **حيّد الزائر** soft-deletes them and removes them from Today.
- Consent: WhatsApp consent is captured at claim (optional); push consent is captured on the pass. Opt-out stops pending work.
- Production data must never be reset or seeded by an agent.

## PWA and offline

- Install from the browser. On iPhone: Safari → Share → Add to Home Screen. Push requires installation on iOS 16.4+.
- The pass works offline after one online load; it is read-only offline. The owner snapshot is cached for viewing; writes are disabled offline with a visible reason.
- Clear the card from the Privacy screen on a shared phone. Lock clears the owner cache.
- The service worker version is bumped per release; a stale cache is cleared on activate.

## Cron / infrastructure

- `GET /api/cron/run` with `Authorization: Bearer CRON_SECRET`; GitHub Actions runs it **every 5 minutes** (`.github/workflows/cron.yml`, `08-messaging-engine.md:25`). Vercel's daily cron is a backup only.
- The route returns 200 when the lease is held; a non-200 means a real failure, not a lock.
- The app is on Vercel Hobby + Neon Free; no SLA. If the shop depends on it daily, move to a small VPS/Render.
- **Neon Free compute trade-off:** GitHub Actions is free, but a 5-minute tick keeps the Neon database warm far more often than the old 30-minute tick, so the monthly compute-hour allowance can run out. Watch the Neon usage panel weekly. The documented fallback is one line — `cron: "*/30 * * * *"` in `cron.yml` — which accepts up to ~30 minutes of reminder/campaign lateness (OBSERVABILITY SLO-D allows 60 min). Do not change it silently: update this runbook and the owner-facing ETA copy with it.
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

`/api/health` reports database and schema readiness for the v2.1 tables,
including `public.reminder_plans`, `public.staff`, `public.message_deliveries`
and `public.system_errors`. It returns `200 {"ok":true,...}` only when the
database answers and every required table exists, and `503` with the same
boolean shape otherwise. See “Uptime and alerts”.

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
- Cron delayed or mid-run: reminders can be up to a few minutes late (up to ~30 min if the 5-minute cadence was rolled back); the final WhatsApp is an owner task, not a scheduled send.
- Gift out of stock: do not promise it; update the offer before capturing.
- Cloud WhatsApp disabled or token expired: the queue falls back to manual; the copy must not claim automation.
- Duplicate scan / wrong customer: the customer sheet shows the name and last-4 phone; «ماشي هو؟» writes nothing.

---

# Operator sections (developer / on-call)

Everything below is for the developer or on-call operator. It is not shown to
the shop owner or the customer; the owner-facing instructions above stay the
canonical ones. SLOs, alert routing and launch gates live in
[`docs/audit/V2-1/OBSERVABILITY.md`](audit/V2-1/OBSERVABILITY.md).

## Owner/staff recovery (operator CLI)

The **only** shipped owner recovery path is the operator CLI, `pnpm staff:recover`
(`scripts/staff-recover.ts`, ADR 0010). v2.1 does not generate or print a
one-time recovery code, there is no `/shop/recover` route, and the Security
screen says so instead of asking the owner to print a code. Implementing the
printable code means adding `settings.recovery_code_hash`, generating it at
setup and shipping `/shop/recover`; until then this section is the truth.

Prerequisites: an interactive shell with the production `DATABASE_URL` pinned by
the same guard as “Production migration”, plus `SHOP_RECOVERY_KEY` (operator
secret, ≥32 chars, never committed; documented in `.env.example`). Do not run it
from a machine whose `.env` could redirect `DATABASE_URL` — print the target
database first.

```bash
# Set a new owner PIN (6 digits, common PINs rejected). Never echoed by the tool.
pnpm staff:recover -- --staff "<owner name or uuid>" --pin 654321 --confirm

# Keep the PIN but force every owner device to sign in again.
pnpm staff:recover -- --staff "<owner name or uuid>" --rotate --confirm

# No owner row yet (shop configured before the staff migration): same command
# creates the founding Owner; --staff is still required.
```

What it does: bumps `pin_version` (only with `--pin`) and `session_version`,
revokes **every** owner `staff_devices` row, and writes one `audit_log` row with
`actor_staff_id = NULL` and `meta.source = "operator_cli"` (metadata only, never
the PIN). It refuses without `--confirm`, without `SHOP_RECOVERY_KEY`, for
ambiguous names, and for non-owner staff — reset a manager/counter PIN from
Team → the member → «إعادة تعيين الرمز» as the owner.

After recovery: tell the owner every device must sign in again with the new PIN
(this is expected, not an outage), and never send the PIN over WhatsApp or a
GitHub issue. Suspected leaked `SHOP_RECOVERY_KEY`: treat as SEV1, rotate the
secret in Vercel before using the CLI again.

## Uptime and alerts

### What `/api/health` proves

`GET /api/health` is the readiness probe. It returns
`200 {"ok":true,"service":"fakarni","db":true,"schema":true}` only when Neon
answers **and** every table the loop needs exists: `outcomes`, `promises`,
`reminder_plans`, `whatsapp_outbox`, `staff`, `message_deliveries`,
`system_errors`.

| Response | Meaning |
| --- | --- |
| `200`, all booleans true | Ready. |
| `503`, `db:false`, `schema:false` | Neon unreachable, `DATABASE_URL` missing/wrong, TLS/timeout, or the probe exceeded 5 s. |
| `503`, `db:true`, `schema:false` | The database answers but a v2.1 table is missing: the migration ran on another database/branch, or the deploy predates the migration. |

The body carries booleans only — never a table name, driver error, host or
connection string — and responses are `Cache-Control: no-store`. `schema:false`
after a migration is a migration/target problem, not a reason to reset
anything: re-read “Production migration”.

```bash
curl -fsS https://<production-domain>/api/health
# {"ok":true,"service":"fakarni","db":true,"schema":true}
```

### Enable the scheduled uptime probe (one-time, human)

`.github/workflows/uptime.yml` runs every 10 minutes, probes a secret URL,
opens/comments a GitHub issue labelled `uptime` on failure, closes it on
recovery, and makes the workflow run red so the alert survives a missed
notification. It uses only `curl` and the preinstalled `gh` CLI — no
third-party monitoring service and no third-party client dependency.

1. Repository → Settings → Secrets and variables → Actions → **New repository
   secret**: `HEALTH_PROBE_URL` = the full `https://…/api/health` URL. It must
   be `https` (the probe refuses plain `http`). Keep it a secret, not a
   variable: the URL may carry a deployment-protection value.
2. Optional: `HEALTH_PROBE_BYPASS` = a Vercel “Protection Bypass for
   Automation” value. The probe sends it as `x-vercel-protection-bypass` so a
   Vercel-Authentication-protected deployment still answers.
3. Settings → Actions → General → Workflow permissions: allow the default
   `GITHUB_TOKEN` to **read and write** (the workflow requests `issues: write`).
4. Merge to the default branch — scheduled workflows only run there — then
   Actions → **uptime** → **Run workflow**. Confirm a green run and no open
   `uptime` issue. Test the failure path in a scratch repository with a wrong
   URL; never point the probe at a URL that could be logged.
5. Settings → Notifications: enable Actions failure notifications (email or
   mobile) for this repository.

Honest limits: GitHub schedules can be several minutes late, GitHub pauses
scheduled workflows in a repository with no activity for 60 days, and Vercel
Hobby + Neon Free have no SLA. The probe is early warning, not a guarantee.

### Alert routing

| Signal | Route | First responder | Acknowledge by |
| --- | --- | --- | --- |
| `uptime` issue + red run | GitHub issue, `uptime` label | Developer on-call | 30 min during shop hours (09:00–19:00 Africa/Algiers), next morning outside |
| Owner says “the app is down” | Open an issue yourself and link the owner report | Developer on-call | Immediately |
| Error-rate spike | Weekly `system_errors` review and after every deploy (manual until automated) | Developer on-call | Next working day, same day for a spike |
| Suspected data loss / wrong customer message | SEV1, freeze sends, open a `SEV1:` issue | Developer on-call + owner | 15 min |

Never put customer names, phones, card tokens, message bodies, customer
screenshots or secrets into a GitHub issue. Booleans, HTTP status, UTC
timestamps, digests and file paths are fine.

### Server error capture (`system_errors`)

Unexpected server errors are written by `lib/observability/errors.ts`
(server-only, ADR 0011). Rows carry a **stable digest**, a normalized route
`path`, a scrubbed `message`, an optional scrubbed `stack` and `created_at`.
The writer never throws, so a Neon outage cannot break a customer or owner
request, and it is capped at 60 rows/minute per server instance so an error
storm cannot exhaust the free plan. Safe structural metadata (method, status,
route type, Next's per-render `nextDigest`) is folded into `message`; the
current table has no `meta` column yet.

```sql
-- newest failures
select created_at, digest, path, message
from system_errors
order by created_at desc
limit 25;

-- repeated failures in the last 24 h
select digest, path, count(*) as hits, max(created_at) as last_seen
from system_errors
where created_at > now() - interval '24 hours'
group by digest, path
order by hits desc
limit 20;
```

Weekly hygiene until a retention job exists:

```sql
delete from system_errors where created_at < now() - interval '90 days';
```

PII check: sample the newest 20 rows and confirm the markers (`[phone]`,
`[email]`, `[token]`, `[id]`, `[redacted]`, `[name]`) replace real values. If a
real phone/name appears, treat it as a security incident, delete the rows and
fix the caller before adding more metadata.

> Wiring gap: the root `instrumentation.ts` (`onRequestError`) hook is not part
> of this slice. Until it lands, production server errors do **not** reach
> `system_errors`. The adapter (`captureRequestError`) and the launch check are
> in `docs/audit/V2-1/OBSERVABILITY.md`.

## Backups and restore drill

Three layers; only the first two are data backups.

| Layer | Protects against | Window |
| --- | --- | --- |
| Neon point-in-time restore (branch history) | bad migration, accidental delete/update, corrupted rows | the plan's history window — verify it in the Neon console (Free is the shortest) |
| Encrypted `pg_dump` artifact, stored off Neon | project loss, plan lapse, history window exceeded | weekly artifact: 8 weeks + 3 monthly |
| Vercel instant rollback | a bad deploy (code only) | previous deployments |

Targets (internal; no vendor SLA): **RPO** ≤5 min inside the PITR window,
≤7 days when only the dump remains; **RTO** ≤60 min for a PITR restore to a
verified `200`, ≤4 h for a full dump restore. Drill before launch, then
quarterly and after any production schema change.

### Produce the encrypted artifact (weekly, human)

Prerequisites: PostgreSQL client tools (`pg_dump`, `pg_restore`) matching the
Neon server major version, plus `openssl` (bundled with Git for Windows). Never
put the dump, the passphrase or the decrypted file in the repo, Vercel or a
chat. Commands are Git Bash:

```bash
# 1. Pull production variables outside the repo (same guard as Production migration).
vercel env pull --environment=production --yes "$TEMP/fakarni-prod.env"

# 2. Pin the unpooled production URL for this shell only.
DATABASE_URL_UNPOOLED="$(grep -E '^DATABASE_URL_UNPOOLED=' "$TEMP/fakarni-prod.env" | cut -d= -f2- | tr -d '"')"
export DATABASE_URL_UNPOOLED

# 3. Refuse anything except the production database.
node -e "const u=new URL(process.env.DATABASE_URL_UNPOOLED);if(u.pathname!=='/neondb'){console.error('REFUSING: '+u.host+u.pathname);process.exit(1)}console.log('target ok: '+u.host+u.pathname)"

# 4. Dump (custom format, compressed), encrypt with a passphrase prompt,
#    checksum, then delete the plaintext dump.
stamp="$(date -u +%Y%m%d-%H%M)"
dump="$TEMP/fakarni-$stamp.dump"
pg_dump --dbname "$DATABASE_URL_UNPOOLED" --format=custom --no-owner --no-acl --file "$dump"
openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -in "$dump" -out "$dump.enc"
sha256sum "$dump.enc" | tee "$dump.enc.sha256"
rm -f "$dump"

# 5. Prove the artifact decrypts and is a readable dump before uploading.
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in "$dump.enc" | pg_restore --list | head -5
```

Upload the `.dump.enc` and `.sha256` to the private encrypted drive folder
`fakarni-backups`. Custody: passphrase in the operator password manager, a
second custodian holds a sealed copy. Losing the passphrase loses the artifact;
rotate the passphrase yearly and re-encrypt the newest artifact.

### Restore drill (definition of done)

Never restore onto the production branch. Restore into a new Neon branch or
database named `restore-drill-YYYYMMDD`, verify, then delete it.

1. **PITR:** Neon console → project → Branches → restore → pick the UTC
   timestamp → name `restore-drill-YYYYMMDD` → do **not** promote. Record the
   timestamp: that is the RPO point under test.
2. **Dump:** create an empty branch/database and stream the decrypted dump into
   it without writing plaintext to disk:
   `openssl enc -d … -in "$dump.enc" | pg_restore --dbname "$RESTORED_URL" --no-owner --no-acl --single-transaction`.
3. **Migrations:** if the artifact predates the current schema, run
   `DATABASE_URL="$RESTORED_URL" pnpm db:migrate`, then `pnpm db:generate` must
   report no drift.
4. **Integrity** (compare with the recorded production counts):

   ```sql
   select
     (select count(*) from customers) as customers,
     (select count(*) from vouchers) as vouchers,
     (select count(*) from outcomes) as outcomes,
     (select count(*) from staff) as staff,
     (select count(*) from system_errors) as system_errors;
   -- orphan check: must be 0
   select count(*) from vouchers v
   left join customers c on c.id = v.customer_id
   where c.id is null;
   ```

5. **Readiness:** point a throwaway local run at the restored branch
   (`DATABASE_URL="$RESTORED_URL" pnpm start`) and `curl -fsS localhost:3000/api/health`;
   it must be `200` with every boolean true. Never repoint production at a drill
   branch.
6. **Measure RTO** from “start” to the verified `200`, then clean up: delete the
   drill branch/database, keep the console timestamp, counts and RTO.
7. **Log the drill:**

   | Date | Operator | Method | RPO point | RTO achieved | Verification | Cleanup |
   | --- | --- | --- | --- | --- | --- | --- |
   | _before launch_ | _pending_ | PITR + dump | _pending_ | _pending_ | _pending_ | _pending_ |

### Restore during an incident

1. Freeze writes: pause the `cron.yml` workflow and use the owner kill switch so
   no queued message is sent while the database is replaced.
2. Record the current time and the last known-good time in UTC.
3. Restore into a **new** branch, verify with the drill queries, then update
   `DATABASE_URL` / `DATABASE_URL_UNPOOLED` for Vercel **Production** and
   redeploy. Environment changes apply to new deployments, not the running one.
4. Re-run `curl -fsS https://<production-domain>/api/health`; it must be `200`.
5. Reconcile what was written between the restore point and the freeze (paper
   notes, WhatsApp confirmations) per “Failure modes”; never invent rows.

## Production rollback drill

A production migration needs a fresh backup, a copy rehearsal and a written
rollback (ADR 0011). Forward-fix is the default; a destructive down-migration is
not supported and must not be improvised during an incident.

**Before applying**, record on the migration issue:

- A fresh PITR timestamp plus a verified encrypted dump (see above).
- Rehearsal: restore this morning's production copy into a
  `migrate-rehearsal-*` branch, run `pnpm db:migrate` against it, then
  `pnpm db:generate` (no drift) and load `/api/health` from a deployment pointed
  at the rehearsal branch. Never rehearse against production.
- The rollback plan: which Vercel deployment to roll back to, which forward-fix
  migration covers the regression, and who decides.

**If the production migration fails:**

1. Stop. Do not re-run blindly, do not reset, do not drop tables.
2. Capture the exact error, the `drizzle.__drizzle_migrations` rows and the
   current schema (`pg_dump --schema-only`) on the issue.
3. Code: Vercel → Deployments → previous deployment → **Promote/Rollback**
   (instant, and safe only because migrations are additive).
4. Schema: prefer a new forward-fix migration; if data must be corrected use
   the PITR restore procedure. Do not hand-edit production rows.
5. Re-check `/api/health`; `schema:false` means deployment and schema disagree —
   fix that before closing the incident.
6. Postmortem within 72 h: what the rehearsal missed and which gate should have
   caught it.

## Incidents and severity

| Severity | Definition | Examples | Response | Owner comms |
| --- | --- | --- | --- | --- |
| **SEV1** | The live loop is broken or data is unsafe. | Claim/pass/owner app down, `/api/health` failing >15 min, a wrong customer receives an automated message, data loss or suspected exposure, failed production migration | Acknowledge in 15 min, freeze sends and deploys | Call/WhatsApp the shop owner within 30 min in Arabic or French; state what is known, never guess |
| **SEV2** | A core path is degraded but manual work exists. | Reminder cron delayed >2 h, `schema:false`, checkout errors spiking for one locale, a campaign stuck in `claimed` | Acknowledge in 30 min, fix or fall back to manual WhatsApp | Same-day message with the workaround |
| **SEV3** | Contained bug, no loop impact. | One owner screen erroring, a wrong filter count, a broken export | Next business day | Release note only |
| **SEV4** | Cosmetic or documentation. | Wording, spacing, a stale doc line | Normal triage | None |

**First 15 minutes:**

1. Acknowledge the `uptime` issue (or open one) and write UTC timestamps.
2. `curl -fsS https://<production-domain>/api/health` — read `db` vs `schema`.
3. Vercel → Deployments (last deploy time) and → Logs (5xx, `system_error_*`).
4. Newest `system_errors` digests; compare with the last deploy time.
5. Neon status/history; `cron_runs` for the last successful run.
6. Freeze risky moves: pause `cron.yml`, owner kill switch, no deploy churn.
7. Assign a severity, open `SEVn: <symptom>`, capture evidence (status,
   booleans, digest, timestamps) — no customer data.
8. Notify the owner only per the table above; never forward raw error text.

**Rules:** never reset or seed production; never “fix” data by hand without a
backup; never call the app healthy before `/api/health` is `200`; never promise
delivery or performance without evidence (ADR 0011). Rotate `CRON_SECRET` /
`SESSION_SECRET` only through a planned redeploy, and treat a leaked secret as
SEV1.

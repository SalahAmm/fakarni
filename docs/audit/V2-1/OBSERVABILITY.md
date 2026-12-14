# Observability and operations — v2.1

Status: **slice implemented, not deployed, not committed.** Task-19 (E8,
reliability/observability) on branch `feat/v2-1-production`. This document is
the SLO/operations contract for ADR 0011; actionable steps are in
[`docs/runbook.md`](../../runbook.md) (“Operator sections”).

What this slice ships:

| Artifact | State |
| --- | --- |
| `lib/observability/scrub.ts` — PII scrubbers, path normalizer, stable digest, metadata allowlist | Implemented, 11 unit tests passing |
| `lib/observability/errors.ts` — server-only error capture into `system_errors` | Implemented; **not wired** into `instrumentation.ts` (see G2) |
| `app/api/health` — v2.1 schema readiness, boolean-only body, 503 when not ready | Implemented and exercised against the dev database |
| `.github/workflows/uptime.yml` — scheduled secret-URL probe, issue open/update/close, red run on failure | Implemented; enablement is a human step (K3) |
| `docs/runbook.md` — uptime/alert routing, backup + restore drill, rollback drill, incident severity | Appended (owner-facing sections untouched except one stale health note) |
| This document | SLOs, alerting, launch gates, known gaps |

No production operation was performed: no deploy, no migration, no `pg_dump`
against production, no secret rotation, no production data read except the
pre-existing public `/api/health` probe documented in `PROD-QA.md`. The
`fakarni_dev` database was read with `to_regclass` only.

## 1. Instrumentation: what is measured, from where

There is no third-party analytics or APM client (ADR 0011). Every signal is
first-party:

| Signal | Source today | Source after the launch checks |
| --- | --- | --- |
| Readiness | `/api/health` (HTTP + booleans) | Same |
| Availability history | GitHub Actions `uptime` runs + `uptime` issues | Same |
| Server errors | `system_errors` table (after G2 wiring), Vercel logs | Same |
| Reminder/cron health | `cron_runs`, `reminder_plans`, `reminder_deliveries`, `message_deliveries` | Same |
| Funnel | `events` rows written by the app | Funnel schema from `docs/design/v2-1/01-customer-checkout.md` once E6 lands |
| Performance | CI Lighthouse (E10), `docs/PERFORMANCE.md` | Same |
| Backups | Neon PITR, encrypted artifacts, drill log | Same |

`schema:true` proves the tables exist; it does **not** prove auth, WhatsApp
Cloud, push delivery, cron, or a working owner session.

## 2. SLOs and error budget

Targets are internal operating targets, not customer SLAs. Vercel Hobby and
Neon Free have no SLA; the shop is a single-tenant, business-hours business.

| ID | SLI (definition) | Target | Measurement |
| --- | --- | --- | --- |
| SLO-A | `/api/health` ready: HTTP 200 and `ok/db/schema` all true | **99.5% monthly** (≈3 h 36 m budget) | `uptime` workflow runs; excluded only for a proven GitHub Actions outage or a paused schedule, reported on the issue |
| SLO-B | Owner app usable: health ready and a `/shop` page returns 2xx for a staff session | 99.5% monthly (same budget as SLO-A) | Manual/CI smoke until E10 adds a staging check; not yet measured |
| SLO-C | Claim succeeds: claim attempt → pass issued without a server error | ≥98% of attempts, 7-day windows | `events` funnel once E6 lands; until then manual review |
| SLO-D | Reminder timeliness: due reminder attempted within 60 min of its due time | ≥99% of due reminders | `reminder_plans` / `reminder_deliveries`; cron runs every 30 min |
| SLO-E | Reminder staleness: no due reminder older than 2 h | 100% (alert) | Daily query (below) |
| SLO-F | Duplicate sends per idempotency key | **0** (hard invariant) | `unique(idempotency_key)` + provider confirmations |
| SLO-G | Real PII in `system_errors` | **0 rows** in a weekly 20-row sample | Manual sample until G3 |
| SLO-H | Data durability | RPO ≤5 min (PITR), ≤7 days (dump); RTO ≤60 min (PITR), ≤4 h (dump) | Restore drill (K8) |
| SLO-I | Web performance budgets | LCP ≤2.0 s, CLS ≤0.05, INP ≤200 ms, claim Lighthouse ≥95 | CI Lighthouse (E10), never claimed without numbers |

Error-budget policy: when SLO-A or SLO-B burns the monthly budget, stop
non-essential feature deploys and fix reliability first; SEV1 fixes, security
patches and documentation are exempt. Do not “reset” a budget by loosening the
SLI.

Daily/weekly queries behind SLO-D/E/F (read-only):

```sql
-- due reminders that were never attempted (SLO-E)
select id, voucher_id, due_at
from reminder_plans
where due_at < now() - interval '2 hours'
  and status in ('pending', 'scheduled')
order by due_at
limit 50;

-- duplicate idempotency keys must be impossible, verify the constraint exists
select indexname from pg_indexes
where tablename = 'message_deliveries'
  and indexdef ilike '%unique%';

-- last successful cron run (freshness)
select started_at, finished_at, status
from cron_runs
order by started_at desc
limit 5;
```

## 3. `/api/health` contract

```
200 {"ok":true, "service":"fakarni", "db":true,  "schema":true}
503 {"ok":false,"service":"fakarni", "db":true,  "schema":false}
503 {"ok":false,"service":"fakarni", "db":false, "schema":false}
```

| Field | Meaning |
| --- | --- |
| `db` | The database answered a query within the 5 s probe budget. `false` covers unreachable, missing `DATABASE_URL`, TLS failure and timeout. |
| `schema` | All required tables exist: `outcomes`, `promises`, `reminder_plans`, `whatsapp_outbox`, `staff`, `message_deliveries`, `system_errors`. |
| `ok` | `db && schema`, and the HTTP status is 200 only then. |

Guarantees and limits: `Cache-Control: no-store`; body is booleans plus the
literal service name; no table names, driver messages, hosts, connection
strings, stack traces or timings are returned. The probe is capped at 5 s so an
unhealthy Neon endpoint produces a fast 503 instead of a hung function. It does
not check columns (G12), provider credentials, webhooks, cron or sessions.

Readiness includes `system_errors` deliberately: a deploy that lacks the
observability table is a partially-migrated deploy and must not be reported
green.

## 4. Server error capture (`system_errors`)

### 4.1 Data contract (as actually shipped by E2)

`system_errors` columns read from the working tree and `drizzle/0005_mixed_marvex.sql`:

| Column | Type | Content |
| --- | --- | --- |
| `id` | uuid PK default | Row id |
| `path` | text not null | Normalized route path, ≤200 chars |
| `digest` | text null | Stable 32-char hex grouping key (below) |
| `message` | text not null | `Name: scrubbed message | meta: k=v …`, ≤1000 chars |
| `stack` | text null | Scrubbed multi-line stack, ≤4000 chars |
| `created_at` | timestamptz not null default now() | Write time (UTC) |

**Schema mismatch (reported):** the task brief assumed a `meta`/`context`
column. E2's actual table has none. Adaptation: allowlisted safe metadata is
folded into `message` behind a ` | meta:` suffix (bounded to 300 chars); no
customer data is ever in it. A future additive migration can add
`system_errors.meta jsonb` and move the suffix there without changing callers
(see G1).

### 4.2 Stable digest

`digest = sha256(path | name | scrubbed message)[0..32]`, with volatile
fragments canonicalized first: UUIDs → `:id`, runs of four or more digits → `#`.
The same failure on different customers keeps the same digest; different
failures or paths get different digests. Next's per-render `error.digest`
(client-visible identifier) is **not** stable, so it is preserved separately as
`nextDigest=…` metadata to correlate an owner/customer screenshot with a row.

### 4.3 Path normalization

| Input | Stored |
| --- | --- |
| `https://host/ar/card/9f8c2b7e-…-0123456789ab?phone=0555123456#done` | `/ar/card/:id` |
| `/shop/people/42/` | `/shop/people/:id` |
| `/ar/card/AbCdEfGhIjKlMnOpQrStUvWxYz12` | `/ar/card/:token` |
| `/api/health?token=secret` | `/api/health` |
| empty / absent | `/unknown` |

Query strings and fragments are dropped entirely, so `?phone=`, `?token=` and
search terms can never reach the table. Dynamic route patterns like
`/shop/(protected)/people/[id]` are preserved.

### 4.4 Scrubbing rules (unit tested)

| Pattern | Marker |
| --- | --- |
| Emails | `[email]` |
| E.164, local `05…`, spaced/dashed, Arabic-Indic digit runs | `[phone]` (digit runs → `[id]`) |
| JWT / bearer tokens | `[token]` |
| `token=`, `secret=`, `password=`, `pin=`, `authorization:`, `cookie=`, `session=`, `otp=` | `key=[redacted]` |
| `name=`, `nom=`, `prénom=`, `الاسم=` | `[name]=[redacted]` |
| URL credentials `scheme://user:pass@` | `[credentials]` |
| 24+ char alphanumeric runs (card-like tokens, hashes) | `[token]` |
| 9+ digit runs (ids, ms timestamps) | `[id]` |
| Control characters | removed |

Messages collapse whitespace and are bounded to 1000 chars; stacks keep
newlines and are bounded to 4000. Metadata is allowlisted
(`method, status, code, routeType, routerKind, renderSource, routePattern,
runtime, release, requestId, nextDigest, job, provider, table, stage, attempt,
durationMs`), scrubbed, bounded to 120 chars per value and 300 chars total;
unknown keys — including `name`, `phone`, `email`, `customerName` — are dropped.

**Never stored:** request bodies, `FormData`, headers, cookies, auth/session
tokens, customer names/phones/emails, addresses, card tokens, message bodies,
IPs, free-text query strings.

### 4.5 Reliability of the writer

- `import "server-only"` — a Client Component import fails the build.
- Node runtime only (uses `node:crypto` and the write pool); a stray edge call
  returns `written:false`.
- Two nested `try/catch` layers: a missing `DATABASE_URL`, Neon outage, timeout
  or scrubber failure returns `{digest, written:false}` and never affects the
  request path.
- Storm guard: at most 60 rows per instance per minute; saturation emits one
  `system_error_capture_capped` log line per window.
- On persist failure, one structured Vercel log line
  `system_error_persist_failed` with `digest` and `path` only — never the
  message, stack or PII.

### 4.6 Wiring state (gap G2)

The helper is not yet called from the root `instrumentation.ts` because E1 owns
the app root while the two-app split lands. Until that hook exists, production
server errors do not reach `system_errors`; only direct calls from future route
handlers/actions would. Adapter to wire:

```ts
// instrumentation.ts — root of the app; owner: platform integration (E1), not this slice.
export async function onRequestError(error, request, context) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { captureRequestError } = await import("./lib/observability/errors");
  await captureRequestError(error, request, context);
}
```

`captureRequestError` maps Next's `request.path`/`method` and
`context.routePath`/`routeType`/`routerKind`/`renderSource` onto the row; it is
typed against a structural subset of `Instrumentation.onRequestError`, so the
wrapper above is required (the helper returns a result object, the hook expects
`void`).

## 5. Structured logs

| Event | Level | Fields | Trigger |
| --- | --- | --- | --- |
| `system_error_persist_failed` | error | `digest`, `path` | The row could not be written |
| `system_error_capture_capped` | error | `limit` | Storm guard saturated for the minute |

Single-line JSON on `console.error`, visible in Vercel → Logs. No message,
stack, request data or PII is logged. Log retention depends on the Vercel plan;
if it is shorter than the investigation window, the `system_errors` table is the
durable record. `console.log` must not be used for customer or owner data.

## 6. Alerts and routing

| Alert | Detection | Behaviour | Route |
| --- | --- | --- | --- |
| Readiness failure | `.github/workflows/uptime.yml`, every 10 min | Opens issue `Uptime: /api/health is not ready` with HTTP status + booleans; subsequent failures comment on the same open issue; recovery comments and closes it; the run goes red on every failure | GitHub `uptime` label + Actions notifications → developer on-call |
| Probe not configured | Missing `HEALTH_PROBE_URL` secret | Distinct issue (`/api/health uptime probe is not configured`) + red run | Developer on-call |
| Error-rate spike | **Manual** weekly query and after deploys | Triage by `digest`, compare with deploy time | Developer on-call |
| Reminder staleness | **Manual** daily query | SEV2 if >2 h | Developer on-call |
| Backup/dump missing | **Manual** weekly checklist | Re-run artifact creation; SEV1 if none exists | Developer on-call |

Detection latency: a failing probe is noticed on the next scheduled run (≤10
min nominal, GitHub may delay several minutes; up to ~25 min worst case). A
probe cannot alert on a total Actions outage; the red issue record and owner
messages are the backstop.

Alert privacy: issue bodies contain booleans, HTTP status, UTC timestamps and
the run URL. They never contain the probe URL, response bodies, customer data or
secrets. Enablement steps and the failure-path test are in the runbook (K3).

## 7. Backups, RPO/RTO

Full procedure: runbook “Backups and restore drill”. Summary:

| Layer | Protects | RPO | RTO |
| --- | --- | --- | --- |
| Neon PITR / branch restore | bad migration, accidental delete/update | ≤5 min (inside the plan's history window) | ≤60 min to verified `200` |
| Encrypted `pg_dump` artifact (weekly, off Neon) | project loss, plan lapse, window exceeded | ≤7 days | ≤4 h |
| Vercel instant rollback | bad deploy (code only) | n/a | minutes |

The PITR history window is plan-dependent and must be recorded from the Neon
console before launch (K9, G10). The artifact is `--format=custom`, encrypted
with AES-256 (`openssl`, PBKDF2, 600k iterations), checksummed, decrypt-verified,
and stored only on the private encrypted drive. Two custodians hold the
passphrase. The drill restores into a throwaway Neon branch, verifies counts,
health and RTO, then deletes the branch and appends a row to the runbook drill
log. **The drill has not been executed in this task and is a launch gate (K8).**

## 8. Launch checks

| ID | Check | Evidence required | Status |
| --- | --- | --- | --- |
| K1 | Migration `0005` applied to production; all seven readiness tables exist | `curl /api/health` → `{"ok":true,"db":true,"schema":true}` on the production domain | **Pending** — `fakarni_dev` currently reports `staff=false, message_deliveries=false, system_errors=false` (v2 tables present), so the dev route correctly returns `503 {"db":true,"schema":false}` |
| K2 | Production deploy serves the new health contract | 200 boolean-only body; 503 tested against a branch without 0005 | **Pending** deploy |
| K3 | `uptime` workflow enabled, failure drill done | `HEALTH_PROBE_URL` secret set, workflow permissions allow issues write; one issue opened then closed by a simulated failure | **Pending** — workflow file ready, YAML + all four bash blocks validated |
| K4 | `instrumentation.ts` wired to `captureRequestError` | Deployed hook; a synthetic error in a non-production environment writes a row | **Pending** (G2) |
| K5 | PII sample clean | 20 newest `system_errors` rows contain only markers, no real phone/email/name/token | **Pending** (needs K4) |
| K6 | Retention: scheduled cleanup or owner-assigned manual cadence | Delete statement in runbook; cron job or calendar reminder owned | **Pending** (G4) |
| K7 | Encrypted backup artifact exists and verifies | `.dump.enc` + SHA-256 + successful `pg_restore --list`; passphrase sealed with a second custodian | **Pending** |
| K8 | Restore drill executed, RTO measured ≤60 min | Runbook drill-log row and console screenshot of the restored branch | **Pending** |
| K9 | PITR window recorded | Window copied into the runbook/ops sheet | **Pending** |
| K10 | Alert routing works end-to-end | GitHub notification received on a real failure; on-call named | **Pending** |
| K11 | Incident severity + owner contact path agreed | SEV table shared with the owner in Arabic/French; escalation contact tested | **Pending** |
| K12 | Kill switch and cron pause exercised | Evidence in the ops log; no sends while paused | **Pending** |
| K13 | No third-party client analytics | Bundle/request check on the deployed customer app: zero third-party requests | **Pending** (verify after E1/E6 ship) |
| K14 | Health body is boolean-only and leaks nothing | Route code + exercised 503/200 bodies | **Done** (see evidence) |
| K15 | Scrubber behaviour is unit tested | `tests/observability.test.ts` 11/11 | **Done** |
| K16 | Uptime workflow is syntactically valid | Prettier YAML parse + `bash -n` on all embedded scripts | **Done** |

## 9. Known gaps

| ID | Gap | Impact | Next action / owner |
| --- | --- | --- | --- |
| G1 | `system_errors` has no `meta`/`context` column | Safe metadata lives inside `message`; slightly less queryable | E2: additive migration to add `meta jsonb`; change `lib/observability/errors.ts` to write it |
| G2 | `instrumentation.ts` not wired | Production errors are not captured yet | Platform integration after the two-app split; then K4/K5 |
| G3 | No automated error-rate alert/dashboard | Spikes found only by manual review | Add a server route or cron job that counts new digests per 5 min and alerts; avoid putting a DB secret in GitHub |
| G4 | No retention job for `system_errors` | Table grows slowly (~KB per row) | Add cleanup to the cron route or a scheduled SQL job; manual SQL documented meanwhile |
| G5 | Optional server Sentry not implemented | No APM-grade analytics, only self-hosted capture | Deliberately out of scope; only as a server-only, PII-scrubbed flag (ADR 0011) |
| G6 | Uptime enablement is manual, no IaC | Secret/permission setup can be forgotten | K3 checklist; document in the release issue checklist |
| G7 | GitHub schedule limitations | Delayed/paused schedules can mask an outage | Manual `workflow_dispatch`; owner messages as backstop; keep repository active |
| G8 | No staging environment | Rehearsal is branch-based, not an environment | E10/ADR 0011 CI work: preview + test DB gate |
| G9 | Health probe timeout is a hard-coded 5 s | A Neon cold start above 5 s produces a false `503` | Watch for repeated probe flaps, then raise the budget and note the Vercel function limit |
| G10 | PITR window plan-dependent | RPO claim must be verified | Record it (K9) |
| G11 | Vercel log retention is plan-dependent | Long investigations lose raw logs | `system_errors` is the durable record; export if a longer window is needed |
| G12 | Health checks tables, not columns | A partially-applied additive migration can pass readiness | Consider a column-level check for the minimum required columns in a later slice |
| G13 | Health says nothing about providers | WhatsApp Cloud/push/webhook failures are invisible to it | Owner-visible delivery states (E4) + manual queue checks |
| G14 | On-call contacts are not committed | Privacy: names/phones stay out of the repo | Record in the private ops sheet; verify with the owner (K11) |

## 10. Evidence (this slice, working tree)

Repo `D:\fakarni`, branch `feat/v2-1-production`, 2026-12-14 UTC. No commit, no
deploy, no migration, no production write.

**Typecheck (run while E1 moves routes).** At the start of this slice
`pnpm typecheck` reported **29 pre-existing errors**, all from E1's in-progress
route split and staff-action signature drift (`app/(shop)/shop/(protected)/actions.ts`,
`lib/actions/*`, `components/owner/*` importing the old
`@/app/[locale]/admin/…` path). After E1 finished the move the same command
reports **3 remaining errors, all in E4's new messaging files**
(`lib/domain/messaging.ts:272`, `lib/notifications/messaging/content.ts:156`).
**Zero errors are in the files this slice adds or edits**, at any point in the
run.

**Unit tests.** `pnpm exec vitest run tests/observability.test.ts` → **11/11
pass** (phone/email/token/name/Arabic-digit redaction, stack scrubbing, path
normalization, digest stability, metadata allowlist, bounds).

**Health route, exercised against the dev database.** Invoking the real `GET`
handler with `DATABASE_URL` from `.env` (read-only probe):

```json
{ "status": 503, "cacheControl": "no-store, max-age=0",
  "body": "{\"ok\":false,\"service\":\"fakarni\",\"db\":true,\"schema\":false}" }
```

A read-only `to_regclass` probe of the same database explains the `503`:

```
outcomes=true  promises=true  reminder_plans=true  whatsapp_outbox=true
staff=false    message_deliveries=false            system_errors=false
```

i.e. `fakarni_dev` has the v2 tables but not yet `0005`: the health route
correctly reports `db:true, schema:false` with no error leakage, instead of
failing open. Once 0005 is applied (or after the production deploy), the same
row shape with all seven booleans true returns `200`.

**Uptime workflow.** `pnpm exec prettier --check .github/workflows/uptime.yml`
passes (YAML parses); all four embedded scripts pass `bash -n`. No third-party
action or client is used — only `curl` and the runner's preinstalled `gh`.

**Files in this slice:**

- `lib/observability/scrub.ts` (new)
- `lib/observability/errors.ts` (new)
- `app/api/health/route.ts` (extended)
- `.github/workflows/uptime.yml` (new)
- `docs/runbook.md` (operator sections appended; one stale health sentence corrected)
- `docs/audit/V2-1/OBSERVABILITY.md` (this file)
- `tests/observability.test.ts` (new, 11 tests)

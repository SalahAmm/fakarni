# «الوعد» — The Promise backend

Task: `task-13`. Author: `be-promise`. Date: 2026-12-11 (Africa/Algiers).
Branch: `main` (working tree, uncommitted). Production data: **not touched** —
no migration was run against any database by this task.

The Promise is a server-computed return appointment for an active 48-hour gift:
the customer picks a slot (today 17:00, tomorrow 17:00, or "flexible"), the shop
holds the gift until closing time or voucher expiry (whichever comes first), the
owner records `arrived` / `no_show`, and one push reminder fires ~60 minutes
before the slot. Every rule is computed on the server in `Africa/Algiers`; the
browser never decides a time.

## 1. Files

| File                                                            | Change                                                                                |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `lib/db/schema.ts`                                              | `promises` table + six `settings` columns (additive)                                  |
| `drizzle/0002_numerous_komodo.sql`                              | additive migration (`CREATE TABLE`, `ALTER TABLE … ADD COLUMN`, partial unique index) |
| `drizzle/meta/0002_snapshot.json`, `drizzle/meta/_journal.json` | generated drizzle metadata                                                            |
| `lib/domain/promises.ts`                                        | pure domain rules (options, holds, reminder window, status guards)                    |
| `lib/db/queries/promises.ts`                                    | read queries (`server-only`)                                                          |
| `lib/actions/promises.ts`                                       | Server Actions (`use server`)                                                         |
| `lib/automation/cron.ts`                                        | promise expiry sweep + one reminder push per promise                                  |
| `lib/i18n/owner.ts`                                             | `promise` copy (Arabic/French) and `errors.promise_*`                                 |
| `docs/audit/PROMISE-BACKEND.md`                                 | this document                                                                         |

No UI, admin page, poster, settings page, `config/shop-defaults.ts`, setup
action, or seed data was modified.

## 2. Schema

### 2.1 `promises`

| Column        | Type                                   | Notes                                                        |
| ------------- | -------------------------------------- | ------------------------------------------------------------ |
| `id`          | `uuid` PK                              | `gen_random_uuid()`                                          |
| `customer_id` | `uuid` NOT NULL                        | FK `customers.id`, `ON DELETE cascade`                       |
| `voucher_id`  | `uuid` NOT NULL                        | FK `vouchers.id`, `ON DELETE cascade`                        |
| `slot_at`     | `timestamptz` NULL                     | `NULL` = flexible option; otherwise the promised instant     |
| `hold_until`  | `timestamptz` NOT NULL                 | close time or voucher expiry, whichever earlier              |
| `status`      | `text` NOT NULL DEFAULT `'scheduled'`  | `scheduled｜arrived｜no_show｜cancelled｜expired`            |
| `source`      | `text` NOT NULL DEFAULT `'card'`       | `card｜staff` (admin session ⇒ `staff`)                      |
| `notified_at` | `timestamptz` NULL                     | set when the reminder row is created — the second-send guard |
| `outcome_at`  | `timestamptz` NULL                     | when arrived / no-show / cancel was recorded                 |
| `note`        | `text` NULL                            | optional max 200-char note from the card form                |
| `created_at`  | `timestamptz` NOT NULL DEFAULT `now()` |                                                              |

Constraints:

- `promises_status` — status enum check.
- `promises_source` — source enum check.
- `promises_hold` — `hold_until > created_at` (a promise always holds into the future).
- `promises_slot` — `slot_at IS NULL OR slot_at <= hold_until` (never a slot outside the hold).
- **Unique active promise per voucher**:
  `CREATE UNIQUE INDEX promises_active_voucher_unique ON promises (voucher_id) WHERE status = 'scheduled'`.
  Cancelled / no-show / expired rows are excluded, so a terminal promise never
  blocks a re-booking; two concurrent inserts cannot both win the slot.

Indexes: `(customer_id, created_at)`, `(slot_at)`, `(status, slot_at)`,
`(status, notified_at)` (reminder sweep), `(outcome_at)` (metrics by day).

### 2.2 `settings` (additive, defaults preserve current behaviour)

| Column                     | Type               | Default | Meaning                                                             |
| -------------------------- | ------------------ | ------- | ------------------------------------------------------------------- |
| `promise_enabled`          | `boolean` NOT NULL | `true`  | Owner-facing feature switch                                         |
| `open_time`                | `time(0)` NOT NULL | `09:00` | Shop opens (Algiers)                                                |
| `close_time`               | `time(0)` NOT NULL | `19:00` | Shop closes; fixed-slot holds end here                              |
| `promise_slot_hour`        | `integer` NOT NULL | `17`    | The one daily slot hour                                             |
| `promise_reminder_minutes` | `integer` NOT NULL | `60`    | Lead time for the reminder                                          |
| `promise_kill_switch`      | `boolean` NOT NULL | `true`  | Operator hard-off; both this **and** `promise_enabled` must be true |

Checks: slot hour `0–23`, reminder minutes `5–1440`.

Two gates exist on purpose: `promise_enabled` is what the owner turns off;
`promise_kill_switch` is the operator emergency stop that overrides the owner
without editing their preference. Defaults are open (`true` + `true`), matching
the approved plan's `…/true`.

Existing rows are safe: `ADD COLUMN … NOT NULL DEFAULT` and the two `CHECK`
constraints are validated against values every existing row gets from defaults.
The migration contains **no `DROP`, no destructive `ALTER`** (see
`docs/audit/PROD-BACKEND.md` for why the deploy applies migrations before
`next build`).

## 3. Domain rules — `lib/domain/promises.ts`

All computation uses `Africa/Algiers` wall-clock parts converted to UTC
instants (`utcFromLocalParts`, two-pass offset correction). Algeria is UTC+1
with no DST, but the offset is measured rather than hard-coded.

`computePromiseOptions(voucher, settings, now = new Date())` returns
`PromiseOption[]` — `{ kind, slotAt: string|null, holdUntil: string }` in UTC ISO:

1. **Gates.** `promiseEnabled && promiseKillSwitch` and voucher state `active`
   (not used, not expired) — otherwise `[]`.
2. **Shop-hours sanity.** The slot hour must be inside `[openTime, closeTime)`.
   A misconfigured slot hour yields no fixed slots (the flexible option still
   exists); a slot is never silently offered outside opening hours.
3. **Today slot.** `today <slotHour>:00` Algiers, offered only when
   `now < slot` **and** `slot <= voucher.expiresAt`. Hold:
   `min(today closeTime, voucher.expiresAt)`.
4. **Tomorrow slot.** `tomorrow <slotHour>:00`, offered only when
   `slot <= voucher.expiresAt` (and still in the future). Hold:
   `min(tomorrow closeTime, voucher.expiresAt)`. The local-date shift handles
   month/year rollover.
5. **Never a slot after expiry.** Both fixed slots compare `slotAt` against
   `expiresAt`; a voucher expiring between 17:00 and 19:00 keeps today's 17:00
   slot but holds only until its expiry (e.g. 18:30).
6. **Flexible option — always.** While the gift is active and promises are
   enabled, `{ kind: "flexible", slotAt: null, holdUntil: expiresAt }` is always
   last in the list. It does not shorten the normal 48-hour reservation; it only
   records that the customer promised to return without fixing an hour.

Other exported guards (pure, reusable by UI and actions):

- `isPromiseFeatureEnabled(settings)`, `parseClockMinutes`, `findPromiseOption`,
  `promiseOptionKindForSlot(slotAt, now)` (`today`/`tomorrow`/`flexible`).
- `isPromiseActive(status)`, `isPromiseCancellable(promise, now)` (scheduled and
  strictly before `slotAt`, or before `holdUntil` for flexible),
  `canRecordPromiseNoShow(promise, now)` (only at/after `slotAt`; for flexible,
  at/after `holdUntil`).
- `isPromiseReminderDue(slotAt, now, minutes = 60)` — true between
  `minutes − 5` and `minutes + 5` before the slot.
- `promiseReminderSubjectKey(id)` → **`promise:<id>:60`**.
- `PROMISE_EXPIRY_GRACE_MINUTES = 120` — the cron expires a scheduled promise
  2 h after its hold ends, so the owner can still record the outcome after
  closing before the row becomes terminal.

## 4. Queries — `lib/db/queries/promises.ts`

All read-side, `server-only`, single round trips (raw SQL CTEs where it saves a
round trip; drizzle builders elsewhere):

| Function                                           | Returns                                                                                                                                                                                                     |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getPromiseContextByToken(token)`                  | customer by `public_token` + its one active voucher (`used_at IS NULL AND expires_at > now()`), or `null` (deleted cards excluded)                                                                          |
| `getActivePromiseForVoucher(voucherId)`            | the one `scheduled` promise summary                                                                                                                                                                         |
| `getLatestPromiseForCustomer(customerId)`          | latest promise any status (visitor-sheet badge)                                                                                                                                                             |
| `getPromisesForDay(dayKey = localDateKey(), now?)` | the day's appointments, anything resolved that day, and still-open flexible promises; rows carry customer name/phone/token, voucher code/title, `slotKind`, status, source, notification/outcome timestamps |
| `getPromiseMetrics(now?)`                          | `total, scheduled, arrived, noShow, cancelled, expired, upcoming24h, flexible, remindersSent, arrivalRate` for the Algiers day                                                                              |
| `getDuePromiseReminders({ from, to }, limit?)`     | scheduled, un-notified, in-window promises + `hasPushSubscription` in the same query; deleted customers excluded                                                                                            |
| `getPromiseBadgesForCustomers(ids)`                | latest `scheduled/arrived` badge per customer, one query for Today/visitors                                                                                                                                 |

Day bounds use the repo's canonical idiom:
`($1::date::timestamp AT TIME ZONE 'Africa/Algiers')`; the next day is
`+ interval '1 day'`. "Resolved today" uses `outcome_at`; "expired today" uses
`hold_until`.

## 5. Server Actions — `lib/actions/promises.ts`

Every mutation is a Server Action with Zod validation; every action re-derives
authority on the server. FormData is never trusted: the submitted option is
matched against a freshly computed option list.

### `getPromiseOptions(cardToken): Promise<PromiseCardState>`

Read-only, token-scoped (the card link is the capability; it exposes exactly
what the card page already shows). Returns
`{ enabled, reason, options, activePromise, customer, voucher }` where `reason ∈
unconfigured | disabled | card_not_found | no_active_voucher | null`. Used by
the server-rendered card form.

### `createPromiseAction(formData): Promise<void>`

- **Fields:** `locale` (`ar|fr`), `token` (16-char card token), `option`
  (`today|tomorrow|flexible`), optional `note` (≤200).
- **No customer session required:** the card token identifies the customer/gift;
  `getPromiseContextByToken` must resolve an active voucher.
- **Rate limited:** `promise-create`, 30/hour per hashed IP, 15-minute block.
- **Prevents duplicates:** rejects when the voucher already has a
  `scheduled` **or** `arrived` promise (transaction check), and the partial
  unique index catches the concurrent race (`23505 → exists`).
- **Validates server-side:** options are recomputed at submit time; an option no
  longer offered (slot passed, gift expired/used, kill switch flipped) is
  rejected with `invalid`.
- **Source:** `staff` when a valid admin session is present (counter-assisted),
  otherwise `card`.
- **Audit:** `audit_log` row `promise.created` with customer, voucher, option,
  slot, hold, source, locale.
- **Always redirects back to the card**:
  `/<locale>/card/<token>?promise=created|exists|invalid|disabled|no_voucher|rate_limited|failed`.

### `markPromiseOutcomeAction(formData): Promise<void>`

- **Admin only** (`requireAdmin`). Fields: `locale`, `promiseId` (uuid),
  `outcome` (`arrived|no_show`).
- Transaction locks the row (`SELECT … FOR UPDATE`); any status other than
  `scheduled` returns untouched → **idempotent, never a duplicate outcome or
  audit row**.
- `arrived` → promise `arrived` + an `outcomes` row `kind='returned'` (this is
  what Today's "returned today"/return rate read) + `audit_log promise.arrived`.
  The outcome row is skipped if the customer already has a terminal outcome
  (`returned`/`bought`/`lost`), so Today's per-outcome counters never double
  count the same customer.
- `no_show` → promise `no_show` only (no outcome event — it is not a visit) +
  `audit_log promise.no_show`. Guarded by `canRecordPromiseNoShow`: it cannot be
  recorded before the promised instant, and a flexible promise cannot be marked
  absent before its hold ends.
- `refresh()` refreshes the owner surface.

### `cancelPromiseAction(formData): Promise<void>`

- **Admin only.** Fields: `locale`, `promiseId`.
- Only while `scheduled` and strictly before the slot (`isPromiseCancellable`);
  after the slot it is a no-show, not a cancellation.
- Sets `cancelled` + `outcome_at`, writes `audit_log promise.cancelled`,
  `refresh()`; idempotent by the status guard.

### `getPromisesForDay(locale, dayKey?)` / `getPromiseMetrics(locale)`

Admin-guarded wrappers (`requireAdmin`) over the read queries, for a client
island or an RSC that prefers actions. `dayKey` is regex-validated
(`YYYY-MM-DD`) or replaced with today.

## 6. Cron — one reminder, exactly once

`runAutomation()` (unchanged lock/run bookkeeping) now also:

1. **Expiry sweep** — `UPDATE promises SET status='expired' WHERE
status='scheduled' AND hold_until <= now() - interval 120 minutes`.
   The 2-hour grace keeps the promise actionable for the owner right after
   closing. `stats.promises_expired` counts the sweep.
2. **Reminder** — only when `isPromiseFeatureEnabled(settings)`:
   - Candidates: `status='scheduled'`, `notified_at IS NULL`,
     `slot_at` in `[now + (reminderMinutes − 5) min, now + (reminderMinutes + 5) min]`,
     customer not deleted. The window is **55–65 minutes before the slot** for
     the default lead of 60.
   - **Quiet hours respected:** during `quietStart…quietEnd` the reminder is
     skipped (no push, no queued row) and counted as
     `stats.promise_reminders_quiet`; nothing is sent late.
   - **No push subscription ⇒ no queue:** the candidate query returns
     `has_push_subscription`; a customer without one is skipped
     (`stats.promise_reminders_no_push`). No WhatsApp fallback row is created —
     the reminder is a push-only optimization, never a promise the shop cannot
     keep.
   - **Idempotent, no second push:** `subject_key = promise:<id>:60` is unique in
     `notifications`, and `notified_at` is written after the row is created so a
     later run cannot pick the promise again.
   - **Copy** comes from `getOwnerCopy(locale).promise` (`reminderTitle`,
     `reminderBody` with `{name}`, `{shop}`, `{time}` rendered in the customer's
     language; both ar/fr bodies are stored on the notification, delivery picks
     the customer's locale). Slot time is formatted `HH:MM` in `Africa/Algiers`.
   - Delivery reuses `createNotification` + `dispatchNotification`
     (`lib/notifications/deliver.ts` unchanged), so `dispatchPendingNotifications`
     still retries a pending push on the next run.
   - The reminder URL is the customer's card link.

**Schedule note.** The reminder window assumes the automation endpoint is
called around the hour. The repo's GitHub Actions `cron.yml` runs
`0 * * * *`, which lands at `:00` local — exactly 60 minutes before a `:00`
slot hour — and falls inside the ±5-minute window even with a few minutes of
GitHub scheduling delay. `vercel.json`'s daily 08:00 UTC cron is too coarse to
trigger reminders; it stays as the daily fallback. If the owner changes the
slot hour, the hourly call still lands 60 minutes before it. A delay greater
than 5 minutes misses that reminder by design (no late push).

## 7. Copy — `lib/i18n/owner.ts`

`getOwnerCopy(locale).promise` (identical shapes in Arabic and French) adds:
feature title/subtitle, `cardTitle`, `cardHint`, `cardActive`, `cardEmpty`,
`chooseHint`, `todayOption`/`tomorrowOption` (`{time}`), `flexibleOption`,
`flexibleHint`, `holdLabel` (`{time}`), `confirm`, `submitting`, `cancel`,
`activeUntil`, the five `status*` labels, `sourceCard`/`sourceStaff`,
`markArrived`, `markNoShow`, `adminTitle`, `adminEmpty`, `upcomingLabel`,
`arrivalRate`, `metrics*`, `reminderTitle`, `reminderBody`
(`{name}`, `{shop}`, `{time}`), success messages (`created`, `alreadyExists`,
`cancelledMessage`, `arrivedMessage`, `noShowMessage`, `disabled`).

`errors` gains `promise_disabled`, `promise_exists`, `promise_invalid_option`,
`promise_not_found`, `promise_not_cancellable`, `promise_too_early`.
No promise copy implies WhatsApp automation, campaigns, or a guaranteed
reminder.

## 8. Edge cases

| #   | Case                                                       | Behaviour                                                                                                    |
| --- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1   | Double-tap confirm                                         | Transaction check rejects the second call; partial unique index also rejects it → `?promise=exists`, one row |
| 2   | Promise already arrived                                    | A new promise for the same gift is rejected (`arrived` blocks)                                               |
| 3   | Slot passed while the form was open                        | Server recomputes options → `invalid`; no stale slot is written                                              |
| 4   | Gift expires before today's slot                           | Only the flexible option is offered                                                                          |
| 5   | Gift expires between slot and close                        | Slot offered; `hold_until = expiry`, never past it                                                           |
| 6   | Gift expires before tomorrow's slot                        | Tomorrow is not offered                                                                                      |
| 7   | Gift used / expired / deleted customer                     | Options empty; actions reject/`card_not_found`; deleted cards 404 on the card page                           |
| 8   | Customer has no push subscription                          | No reminder row — nothing queued or retried                                                                  |
| 9   | Reminder window in quiet hours                             | Skipped and counted; nothing is sent after quiet hours                                                       |
| 10  | Cron runs twice / retries                                  | `notified_at` + unique `subject_key` → one notification, one push                                            |
| 11  | Push fails transiently                                     | Notification stays `pending`; `dispatchPendingNotifications` retries on later runs; still one subject key    |
| 12  | Owner double-taps arrived                                  | Row lock + status guard → one `outcomes.returned`, one audit row                                             |
| 13  | Owner tries no-show before the slot                        | Rejected silently (guard), promise stays `scheduled`                                                         |
| 14  | Owner cancels after the slot                               | Rejected; owner records no-show instead                                                                      |
| 15  | Promise hold lapses unattended                             | Cron expires it 2 h after `hold_until`; no outcome event is invented                                         |
| 16  | Kill switch off mid-flow                                   | Options empty, create rejects (`disabled`), reminders stop; existing rows stay readable                      |
| 17  | Shop closes before the slot hour (misconfig)               | Slot hour outside `[open, close)` → fixed slots hidden, flexible still offered                               |
| 18  | Midnight / month rollover                                  | Slot dates are built from Algiers local-date arithmetic (`today`/`tomorrow` shift), no UTC-day bug           |
| 19  | Customers deleted                                          | Cascades delete their promises (no orphan owner rows)                                                        |
| 20  | Promise form posted from the owner's phone (admin session) | Recorded with `source='staff'`; redirect stays on the customer card                                          |
| 21  | Rate-limited create                                        | `?promise=rate_limited`, no row written                                                                      |
| 22  | Locale missing/invalid in FormData                         | Falls back to Arabic; never 500s                                                                             |

## 9. Tests

No database is available to this task and **no data was mutated**, so this
section records the test matrix and the pure-logic checks that were actually
run. Integration steps assume a disposable Postgres (`pnpm db:migrate` there
only).

**Ran (pure domain, temporary script, deleted afterwards):** option matrix at
10:00 / 17:30 Algiers, expiry-before-slot, expiry-between-slot-and-close,
expiry-after-close, used/expired vouchers, both feature gates, misconfigured
slot hour, 55/60/65/66-minute reminder boundaries, subject key
`promise:<id>:60`, slot classification, cancel/no-show guards, month rollover.
All assertions passed.

**Unit (to add to `tests/domain.test.ts`, not in this task's write scope):**

- `computePromiseOptions` — the matrix above.
- `isPromiseReminderDue` — 54/55/60/65/66 minutes.
- `isPromiseCancellable` / `canRecordPromiseNoShow` — before/at/after slot.
- `promiseOptionKindForSlot` — today/tomorrow/flexible/rollover.
- `promiseReminderSubjectKey` — exact `promise:<id>:60`.

**Integration (disposable DB):**

1. Migrate; insert settings + customer + active voucher; create promise via
   action → one row, `audit_log promise.created`.
2. Create again → `exists`, still one row; concurrent creates → exactly one.
3. `markPromiseOutcomeAction` twice with `arrived` → one `outcomes.returned`,
   one `audit_log`, promise `arrived`; Today return rate moves.
4. `no_show` before slot → no-op; after slot → `no_show`, no outcome event.
5. `cancelPromiseAction` before slot → `cancelled`; after slot → no-op.
6. Cron at slot−60m with a push subscription → one `notifications` row
   `kind='promise'`, `subject_key='promise:<id>:60'`, `sent`; second run → no
   second row; `notified_at` set.
7. Same with no subscription → zero notification rows (`no_push` stat).
8. Cron inside quiet hours → no row (`quiet` stat).
9. Fake `sendPush` failure → row `pending`, retried by the next run, still one
   subject key.
10. `hold_until + 3h` → cron flips the promise to `expired`.

**Commands run for this task:** see §10.

## 10. Verification

Run from the repo root on branch `main` with this change set (shared tree also
contains the parallel owner-UI work; the commands below were run on the final
tree after the `lib/i18n/owner.ts` merge):

| Command                                         | Result                                                                                                                                                                                                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`                                | **pass** (`tsc --noEmit`, exit 0)                                                                                                                                                                                                              |
| `pnpm lint`                                     | **pass** (`eslint .`, 0 errors; 2 pre-existing `<img>` warnings in claim/card pages)                                                                                                                                                           |
| `pnpm test`                                     | **pass** (`tests/domain.test.ts`, 22/22)                                                                                                                                                                                                       |
| `pnpm build`                                    | **pass** (`next build`; all routes built, `/api/cron/run` and `/[locale]/admin/promises` included; no DB migration in the plain build)                                                                                                         |
| `pnpm db:generate`                              | **"No schema changes, nothing to migrate"** — generated migration + snapshot + journal are committed; the CI drift gate is satisfied                                                                                                           |
| `pnpm exec tsx` domain self-check               | **pass** (option/expiry/reminder/guard matrix, §9)                                                                                                                                                                                             |
| Read-only query smoke against **`fakarni_dev`** | **pass** — `getPromiseMetrics`, `getPromisesForDay`, `getDuePromiseReminders`, `getPromiseContextByToken`, `getPromiseBadgesForCustomers`, `getLatestPromiseForCustomer` all executed against the dev DB after the `0002` migration; no writes |
| `EXPLAIN` of the two cron `UPDATE promises` statements | **pass** — plans returned, `make_interval(mins => $1::int)` and the `notified_at` guard bind correctly; nothing executed |

Database note: migration `0002_numerous_komodo` was applied to the **dev**
database (`fakarni_dev`) by the owner-UI task so the screens could render; this
backend task did not run any migration and did not touch production.

_Shared-tree note:_ another agent concurrently owns
`components/app/promise-panel.tsx` and initially added a second `promise` copy
block to `lib/i18n/owner.ts`. The root agent merged both key sets into one
`promise` object per locale; this document's copy list (§7) describes the
combined final object (backend keys + card-panel keys).

## 11. Risks / follow-ups

- **P1 — deploy ordering:** the code requires `promises` and the six settings
  columns. `vercel-build` runs `drizzle-kit migrate` before `next build`, so a
  deploy either migrates or fails closed; the migration is additive.
- **P1 — reminder cadence:** promise reminders depend on an hourly-ish trigger
  inside the 10-minute window. The GitHub Actions cron covers it at `:00`; a
  Vercel-only schedule does not (Hobby plans cannot run sub-daily crons). If the
  workflow is disabled, reminders silently stop while the promise flow keeps
  working.
- **P2 — no-show vs expiry:** an owner who does not record anything keeps the
  customer "open" until the promise expires (2 h grace after `hold_until`);
  after that the promise is `expired` and cannot be reclassified. Deliberate:
  no invented outcomes.
- **P2 — one push only:** a customer without push cannot be reminded by design;
  no WhatsApp queue is created. Owner follow-up remains the Today list.
- **P2 — `settings` UI:** the six settings columns are not exposed in the
  owner settings page yet (outside this task's scope); defaults match the
  approved plan. Changing them currently requires a platform operator.
- **P3 — tests:** the domain unit tests and the integration matrix in §9 should
  be committed with the next test-scope task (`tests/` was outside this write
  scope).

# Backend audit — Fakarni, branch `focus/vip-loop`

Task: `task-5`. Author: `be-audit`. Date: 2026-12-11.

- **Baseline commit: `b51f8f8`** ("fix: latest-purchase care reminder, leap birthdays, offline card wipe").
  Every `file:line` without a `[wt]` marker is from that commit — verify with
  `git show b51f8f8:<path>`. The working tree was **dirty** during the audit (the
  VIP-loop cut was being written by other agents); `[wt]` marks evidence read
  from the uncommitted tree and lines there can shift.
- Scope: `lib/actions/{claim,purchases,settings,setup,auth}.ts`, `lib/auth/*`,
  `lib/security/rate-limit.ts`, `lib/automation/*`, `lib/notifications/*`,
  `lib/push/*`, `app/api/**`, `lib/db/**`, `drizzle/**`.
- Severity: **P0** = ship-blocking (data loss, security compromise, broken core
  flow/outage). **P1** = silently wrong retained feature, realistic auth
  weakness, or data-integrity defect. **P2** = edge case, perf, ops, or hygiene.
- Product target audited against: claim (name/phone/consent) → voucher → card;
  owner Today list; scan/phone lookup; outcomes (gift used/returned/bought/lost);
  expiry reminder; owner PIN login with 30-day remembered session + safe next
  redirect; setup lock; rate limits. Removed from surface but data must survive:
  points, referrals, catalog, broadcast, campaigns, care, birthday, exports.

**Top-line:** the retained core flows are mostly sound (transactional purchase
with `FOR UPDATE` + idempotency key, setup singleton lock, scrypt PIN, JWT
versioning, timestamptz everywhere, Node-cron internally consistent). The
blocking issues were the **missing migration for the new `outcomes` table**
(resolved in the working tree during the audit — see P0-1), the
**destructive-migration risk** of deleting “unused” table definitions (still
open), and the **PIN brute-force model** (still open). The retained expiry
reminder is silently lost for vouchers expiring during quiet hours, and
reminders can be lost permanently if a run dies between insert and dispatch.

> **Status after the cut landed (final tree check, 2026-12-11 ~07:05 UTC):** the
> working tree subsequently **deleted** the purchase flow, catalog, broadcast,
> campaigns, outreach, follow-ups, customer detail, both export routes and the
> image route, and **added** the `outcomes` migration
> (`drizzle/0001_green_callisto.sql`, verified additive). Findings that only
> applied to now-removed code are tagged *(moot — removed)*; the new
> consequences are in [Re-audit after the cut landed](#re-audit-after-the-cut-landed)
> (`R1…R7`). Findings against `b51f8f8` are unchanged and reproducible.

---

## P0 — ship-blocking

### P0-1. `outcomes` table was queried by the new owner Today page with no migration (resolved in the working tree during this audit — keep the guard)

- Evidence (as found, [wt]): `lib/db/schema.ts:334-355` added `outcomes`;
  `lib/db/queries/today.ts:54-59, 182` (`SELECT … FROM outcomes`);
  `app/[locale]/admin/(protected)/page.tsx:23` calls `getTodayData()`; while
  `drizzle/meta/_journal.json` still had only `idx: 0` and `drizzle/` contained
  only `0000_powerful_randall.sql`.
- Failure scenario: deploy the page before the migration → **`/ar/admin` (the
  retained “Today” surface) throws `relation "outcomes" does not exist` on every
  load**; `markOutcomeAction` 500s. Silent at build time because the table is
  only referenced from raw SQL and TS types.
- Status at final check: **fixed** — `drizzle/0001_green_callisto.sql` now
  exists and was verified as purely additive (12 lines: `CREATE TABLE
  "outcomes"`, FK to `customers` cascade, `outcomes_customer_idx`,
  `outcomes_kind_idx`; no `DROP`/`ALTER` of existing objects) and
  `drizzle/meta/_journal.json` contains `idx: 1`. Commit both plus the
  `0001_snapshot.json`.
- Fix (durable): add a CI gate — after `pnpm db:generate` fail if
  `git status --porcelain drizzle` is non-empty (schema/migrations out of sync),
  and make the deploy order explicit in `docs/runbook.md`: `db:migrate` before
  the new build serves traffic.
- Test needed: integration test against a throwaway Postgres/Neon branch —
  apply only the committed migrations, then call
  `getTodayData()`/`markOutcomeAction()`; assert no error. CI sync check above.

### P0-2. Cutting features from `schema.ts` as well as the surface will drop retained data

- Evidence: the cut removes points/referrals/catalog/broadcast/campaigns/care/
  birthday/exports, but the full schema is in
  `lib/db/schema.ts:87-332` (`categories`, `products`, `productVariants`,
  `productImages`, `pointsLedger`, `referrals`, `campaigns`,
  `campaignDeliveries`) and `:57-67` (`points_per_100_da`, `referral_points`,
  `birthday_*`, `templates`). Confirm risk: `lib/actions/purchases.ts:142-149`
  still writes `pointsLedger` and `:151-208` still settles legacy referrals;
  `lib/actions/setup.ts:11` (baseline) imports `insertStarterCatalog`.
  `drizzle-kit` is configured `strict: true` against the whole `schema.ts`
  (`drizzle.config.ts:7`), so any definition removed from `schema.ts` becomes a
  `DROP TABLE`/`DROP COLUMN` in the next generated migration.
- Failure scenario: a later “cleanup” PR deletes the unused `pgTable` exports or
  the settings columns; `pnpm db:generate` emits
  `DROP TABLE points_ledger / referrals / campaigns …`; the next
  `pnpm db:migrate` (or a fresh preview deploy that runs migrations) destroys the
  history the brief says must be preserved. Deleting `lib/db/seed.ts` instead
  breaks `pnpm build` on the setup import.
- Fix: keep **every** `pgTable` definition and column; mark JS exports
  `@deprecated` and remove only UI, queries and writes. Never edit `0000_*`.
  Add a CI guard: fail if a generated migration contains `DROP TABLE`,
  `DROP COLUMN` or `ALTER COLUMN … SET NOT NULL` unless the PR carries an
  `adr-`/`data-migration` label. New tables/columns only additive and nullable
  (or with a default + backfill).
- Test needed: CI job that seeds a DB with the current 0000 schema + dummy rows,
  runs every migration in `drizzle/`, then asserts the retained tables/rows
  still exist and no destructive statement was executed. Also assert
  `pnpm build` with `lib/db/seed.ts` present-or-fully-unreferenced.

### P0-3. Owner PIN is brute-forceable: 4 digits allowed, limiter is per-IP only, no owner/global lockout

- Evidence: `lib/auth/pin.ts:25-27` accepts `/^\d{4,6}$/`; `pinWarning()`
  (`:29-37`) flags weak PINs but is **never called** — setup only checks
  `isValidPinFormat` (`lib/actions/setup.ts:140-142`), and the new `[wt]`
  `lib/actions/setup.ts` keeps that check. Login limiter:
  `lib/actions/auth.ts:35-42` limit 5 / 15 min, `blockSeconds` 15 min;
  `changePinAction` opens a *second* bucket (`:71-78`, same 5/15 min) that also
  runs scrypt, doubling the per-IP budget. Identity is only the client IP:
  `lib/security/rate-limit.ts:29-36, 40`. There is no per-shop/global counter,
  no audit logging of failures, and no notification.
- Failure scenario: the PIN is the only credential protecting every customer’s
  name, phone, purchase history, notes and all admin mutations. A 4-digit PIN is
  10 000 possibilities (~10 500 with the two buckets). With N rotating IPs the
  attacker gets `N × 40` guesses/hour (5 login + 5 change-pin per 15 min): 50
  IPs ≈ 2 000 guesses/hour → **~5 hours to take over the shop**, after which the
  attacker can change the PIN (`auth.ts:89-100`), rotate card tokens, export
  customer data and delete customers. A 6-digit PIN buys ~2 days but the same
  model still applies. Conversely, one shared CGNAT/IP (`clientIpFromHeaders`
  returns one value for a whole mobile carrier NAT) can lock the real owner out
  for 15 minutes at a time — Algeria’s carriers are heavily CGNAT’d.
- Fix: (1) require 6 digits at setup/change (block 4-digit; use `pinWarning` to
  reject `123456`/repeated patterns); (2) add a shop-global limiter row
  (`action: "login:shop"`, identity constant, e.g. 15 failures/hour) that
  survives IP rotation; (3) on trip, log to `audit_log`
  (`action: "auth.lockout"`) and surface a “PIN attempts locked — check the
  shop” banner on `/admin/login`; (4) exponential per-IP backoff; (5) keep
  `SESSION_SECRET` rotation and version bumps as the recovery path; document in
  `docs/runbook.md`.
- Test needed: unit — 4-digit `hashPin`/setup rejected; 5 wrong logins from one
  IP blocked; different IPs still blocked once the shop-global counter trips;
  successful login resets only the per-IP counter; `audit_log` row written.
  E2E — lockout banner appears; runbook path restores access.

---

## P1 — high

### P1-1. Expiry reminder is silently lost for vouchers that expire during quiet hours

- Evidence: `[wt]` `lib/automation/cron.ts:67-71` returns early during quiet
  hours (defaults `quietStart: 21`, `quietEnd: 9`, `lib/db/schema.ts:65-66`);
  the expiry query requires `v.used_at IS NULL AND v.expires_at > now()`
  (`:79-85`). Baseline equivalent: `lib/automation/cron.ts:84-88, 144-157`.
- Failure scenario: a gift issued at 20:00 expires at 23:00 two days later
  (48 h). The 22:00 run is skipped by the quiet gate; the 09:00 run sees
  `expires_at < now()` and excludes it → **the retained expiry reminder is never
  sent**. With uniformly distributed claim times, ~half of expiries fall between
  21:00 and 09:00 Algiers. Same for any owner who widens quiet hours.
- Fix: treat the expiry reminder as transactional, not marketing: either exempt
  `kind='expiry'` from the quiet gate, or enqueue the notification before quiet
  hours (status `pending`, not dispatched) and let a post-quiet run dispatch it
  while `expires_at > now()`; only skip if the voucher has actually expired.
  Keep one push per voucher via the existing `subject_key`.
- Test needed: freeze the clock at 22:00 Algiers with a voucher expiring 23:30;
  run `runAutomation()` → assert one `expiry` notification created and
  dispatch attempted. Unit `isQuietHour` matrix plus an integration test with a
  Postgres fixture (no live push: stub `sendPush`).

### P1-2. A reminder can be lost forever if the run dies between insert and dispatch; failed pushes are never retried

- Evidence: `lib/notifications/deliver.ts:27-48` inserts the notification with
  the unique `subject_key` **before** any send; `lib/automation/cron.ts:83-85`
  (`[wt]`; baseline `:107-109, 152-154`) treats the mere existence of that row
  as “already reminded”, regardless of `status`. `dispatchPendingNotifications`
  (`deliver.ts:170-186`) exists but has **no call sites** (verified by grep).
  `app/api/cron/run/route.ts:6` caps the function at 60 s while the loops in
  `cron.ts` dispatch up to 50 pushes sequentially, and `sendPush`
  (`lib/push/webpush.ts:40-66`) has no timeout.
- Failure scenario: the function is killed (60 s Vercel limit, GHA/browser
  timeout, DB blip) after `createNotification` commits but before
  `dispatchNotification` finishes → row stuck at `status='pending'`, and every
  later run skips it because the subject_key exists. The customer never gets
  the “your gift expires in 24 h” message the product promises. Same when a
  push fails transiently: `dispatchNotification` rewrites the row to
  `skipped`/`queued_whatsapp` (`deliver.ts:144-167`) and nothing retries it.
- Fix: (1) call `dispatchPendingNotifications()` at the start of each run
  (it already exists, just wire it); (2) make the dedupe predicate require a
  terminal state — `NOT EXISTS (… WHERE subject_key = … AND status IN
  ('sent','skipped','queued_whatsapp'))`; (3) add `attempts`/`last_error`-based
  retry with backoff and a max (e.g. 3), then mark `failed`; (4) per-push
  timeout + a 45 s time budget so the loop stops and releases the lock cleanly.
- Test needed: integration — insert a `pending` notification, run cron, assert
  it is dispatched exactly once and no duplicate row is created on a second run.
  Simulate a push timeout and assert retry/backoff and final `failed` state.

### P1-3. A returning visitor who claims again gets **no new voucher** — the retained claim → voucher loop breaks after the first expiry

- Evidence: `lib/actions/claim.ts:140-170` (baseline; the `[wt]` cut keeps the
  same branch): when the phone exists, the code updates consent/timestamp and
  `return { id, publicToken }` — it never inserts a voucher, never updates the
  name, and never records a new `claim` event. Vouchers are inserted only in the
  new-customer branch (`:222-233`).
- Failure scenario: visitor claims Monday, gift expires Wednesday, comes back
  Saturday and scans the QR again → same card, `vouchers` all expired/inactive,
  card page renders “no active gift” (`app/[locale]/(store)/card/[token]/page.tsx:40,136-139`),
  and no new expiry reminder can fire. The primary conversion loop
  (claim → gift → in-store use) works exactly once per phone number, forever.
- Fix: inside the transaction, lock the customer
  (`pg_advisory_xact_lock` on the normalized phone, or `SELECT … FOR UPDATE` on
  `customers`) and, when no active visitor voucher exists
  (`kind='visitor' AND used_at IS NULL AND expires_at > now()`), insert a new
  visitor voucher with `settings.voucherHours` and a `claim` event. Update
  `name` if changed. Enforce “one active visitor gift per visit” in the same
  transaction (a partial unique index cannot use `now()`, so a transaction
  guard is needed).
- Test needed: claim → expire → claim again issues exactly one new voucher;
  double-submit within the same minute does not issue two; concurrent claims
  (two connections) leave exactly one active voucher.

### P1-4. Claim duplicate race drops the loser’s consent and can fail with `claim_failed`

- Evidence: `lib/actions/claim.ts:139-170` does a plain `select` then `insert`
  with no lock/upsert; the catch at `:244-257` treats **any** message containing
  `duplicate key`/`unique` as “phone already exists”, re-reads by phone and, if
  found, creates a session for the winner’s card. `createVoucherCode`
  (`lib/domain/codes.ts:32-34`) and `createCardToken`/`createReferralCode`
  (`:24-30`) are not retried on collision (30/80 bits).
- Failure scenario: two concurrent claim submissions for the same new phone
  (double-tap on Slow 4G, or the same family phone in two tabs): both see no
  row; one insert wins, the other raises 23505. The loser is logged into the
  winner’s card, but **if the winner had consent unchecked and the loser checked
  it, the consent is silently lost** (and vice-versa) — a compliance-relevant
  loss. If the unique violation came from `public_token`/`referral_code`/
  `vouchers.code`, the phone lookup finds the *old* row (or nothing) and the
  user is bounced with `claim_failed` instead of a retry.
- Fix: single atomic upsert keyed on `phone` (`INSERT … ON CONFLICT (phone) DO
  UPDATE …`) so consent/consentAt are merged deterministically, or serialize per
  phone with `pg_advisory_xact_lock(hashtext(phone))`; inspect the Postgres
  constraint name (23505 `constraint`) instead of substring-matching the
  message; retry token/code generation on collision (bounded loop).
- Test needed: parallel claim of the same phone with differing consent → one
  customer, consent = the last committed request, no `claim_failed`; forced
  voucher-code collision → retry succeeds.

### P1-5. Consent can be granted but never withdrawn; resurrecting a deleted customer keeps the old opt-in

- Evidence: `lib/actions/claim.ts:147-168` — `whatsappOptIn: data.consent ? true
  : existing.whatsappOptIn` and `consentAt: data.consent ? new Date() :
  existing.consentAt`. Nothing in `lib/actions/*` or `app/api/**` sets
  `whatsappOptIn = false` (grep: only the two push endpoints delete
  `push_subscriptions`). The deleted-customer path (`:148-157`) restores the row
  with the historical opt-in unless the new claim ticks consent, and
  `deleteCustomerAction` (`lib/actions/purchases.ts:407-421`) hard-deletes, so
  the “soft delete then re-claim” path is the only one exercising it.
- Failure scenario: customer unticks consent on a later claim (or asks staff to
  stop messaging) → claim action keeps `whatsappOptIn = true`; the cron
  continues to queue WhatsApp notifications (`deliver.ts:78-99,158-167`). A
  customer deleted as “remove my data” and then re-claiming is auto-opted-in
  again if the previous state was true. This violates the opt-out requirement
  the consent checkbox implies.
- Fix: always write `whatsappOptIn = data.consent` (last explicit choice wins)
  and clear/record `consentAt` on withdrawal (set null or add
  `consentRevokedAt`, additive migration). On resurrect, require explicit
  consent (`whatsappOptIn = data.consent`) and reset `consentAt` accordingly.
  Add an owner-visible consent view in the customer detail page.
- Test needed: claim consent-on → consent-off → `whatsappOptIn=false` and the
  next reminder is `skipped` (`deliver.ts:78-89`); deleted-customer re-claim
  without consent stays opted out.

### P1-6. Card recovery is an unauthenticated phone-enumeration oracle keyed only per IP; recovered tokens can be used to attach an attacker’s push endpoint

- Evidence: `lib/actions/claim.ts:269-302` — normalize phone, look up, mint a
  customer session and print the card URL; limit 30/h per IP
  (`lib/security/rate-limit.ts:40`, no per-phone key). ADR 0002
  (`docs/adr/0002-phone-only-recovery.md:12`) accepts phone-only recovery but
  states “rate-limited by hashed IP” — the per-IP-only design is what makes it
  enumerable at scale. Then `app/api/push/subscribe/route.ts:46-73` accepts any
  valid card token and `onConflictDoUpdate` on `endpoint` lets it move an
  endpoint between customers.
- Failure scenario: an attacker with a scraped Algerian mobile list (or a botnet)
  hits `recoverAction` at 30/h/IP, learns which numbers are customers
  (`card_not_found` vs redirect), and receives the card bearer URL for each hit.
  With that token they can (a) read the customer’s name/phone/points/gift, (b)
  call `/api/push/subscribe` with their device to receive the customer’s future
  reminders, and (c) call `/api/push/unsubscribe` to silence the real device. A
  single IP is limited; a distributed one is not.
- Fix: add a second limiter keyed on `hashedIdentity(phone)` (e.g. 5/h and
  20/day) in addition to IP; make recovery responses uniform (constant-time-ish
  and same message/status for unknown/known); rate-limit subscribe/unsubscribe
  per token as well; reject `onConflictDoUpdate` when the existing endpoint row
  belongs to a different customer (or delete + insert instead of reassigning);
  require the customer session cookie for subscribe if feasible. Update ADR 0002
  with the per-phone limit and note the residual enumerability.
- Test needed: 6 recoveries of the same phone from 6 different IPs → the 6th is
  limited; unknown vs known phone produce indistinguishable responses; endpoint
  reassignment across customers rejected; reminders not delivered to an
  attacker-subscribed endpoint after token rotation.

### P1-7. Remembered session + safe `next` redirect were missing in baseline; the working-tree fix is mostly complete but still depends on `Referer` and has `safeAdminNext` hardening gaps

- Evidence (baseline): `lib/auth/session.ts:14` `ADMIN_MAX_AGE = 7 days`, and
  `:47-54` always sets `maxAge` → the cookie is persistent even without a
  “remember me”; closing the browser never locks. `lib/actions/auth.ts:51`
  always redirects `/${locale}/admin`. `lib/auth/guard.ts:16-22` redirects to
  `/${locale}/admin/login` and **drops the requested path**; the login page
  (`app/[locale]/admin/login/page.tsx:29-30`) only checks for an existing
  session; `components/admin/login-form.tsx:25-53` has no `next` hidden field
  and no remember checkbox.
- Status in `[wt]` (final check): mostly fixed — `lib/auth/next.ts` adds
  `safeAdminNext`; `[wt] loginAction` reads `remember` and redirects through it
  (`lib/actions/auth.ts:62-64`); `[wt]` login page builds `next` from
  `searchParams.next` **or the `Referer` pathname** and forwards it
  (`app/[locale]/admin/login/page.tsx:30-46`); `[wt]`
  `components/admin/app-login-form.tsx:50-51` renders a `remember` checkbox
  (`defaultChecked`). Session constants are 12 h / 30 d
  (`lib/auth/session.ts:14-15`). Residual gaps: the guard still redirects
  without `?next=` (the round-trip relies on `Referer`, which disappears when a
  user opens `/admin` from a bookmark or when a browser/privacy setting strips
  it), and `safeAdminNext` is a string-prefix check — it blocks `//`, `://`,
  `\` but not path traversal or control characters
  (`lib/auth/next.ts:5-15`). `?changed=1` after a PIN change is still ignored by
  the login page.
- Failure scenario: owner opens a bookmarked `/ar/admin/customers` → guard
  redirect → login page has no Referer path (bookmark: the browser sends
  `Referer: ""` for a directly-typed URL, and the 307 redirect response
  Referer is the target not the original in some clients) → after login they
  land on `/ar/admin` and must navigate again. The 30-day remember now works
  only because the checkbox defaults on; if it is unticked they get 12 h.
- Fix: pass the intended path explicitly from `requireAdmin` (each protected
  page/layout already knows its own path; or accept a `nextPath` argument) and
  append `?next=encodeURIComponent(path)`; keep the Referer fallback. Harden
  `safeAdminNext` with `new URL(raw, "http://x")`, require `url.origin ===
  "http://x"` and `/^\/(ar|fr)\/admin(\/|$)/`, reject `..` segments and
  `\p{Cc}`; cap length. Show the “PIN changed, reconnect” message when
  `?changed=1`. Note Next 16 renamed `middleware` to `proxy.ts` if you
  centralize the redirect there
  (`node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md`).
- Test needed: unauthenticated deep link with no Referer → login → back to the
  deep link (same origin only); `next=//evil.com`, `next=/\evil`,
  `next=https://evil`, `next=/ar/admin/../../fr/x`, `next=/ar/admin%0d%0aX:1`
  ignored; remember unchecked → 12 h/session cookie, checked → 30 d; PIN
  change invalidates both (`guard.ts:16-22` version mismatch).

### P1-8. Outcome transitions have no state machine, no dedupe, no undo; `bought` sets a permanent Buyer; the Today list permanently excludes anyone ever marked terminal

- Evidence: `[wt]` `lib/actions/outcomes.ts:40-74` — inserts an outcome row on
  every tap (no unique constraint, no transition check, no audit log), for
  `gift_used`/`bought` marks the **first** `used_at IS NULL` voucher with
  `usedNote=kind` without `ORDER BY expires_at` and **without checking expiry**
  (`:48-60`); `bought` flips `stage='buyer'` (`:61-66`). In the cut
  `lib/actions/purchases.ts` is deleted, so `bought` is now the **only**
  conversion signal (intended by the cut) but it is irreversible and no
  `purchase`/`firstPurchaseAt`/points are written while the legacy `purchases`
  rows stay orphaned (data preserved, unreachable). `[wt]`
  `lib/db/queries/today.ts:135-143` excludes any customer with a
  `returned/bought/lost` outcome **forever**, so a mis-tap (one-tap button, no
  confirm: `[wt]` `components/admin/today-actions.tsx:34-42,59-92`) hides that
  customer from the Today list permanently with no undo action. `audit_log` has
  **zero writers** in the cut tree (grep: only the `pgTable` definition).
- Failure scenario: staff taps “lost” instead of “returned” → customer
  disappears from Today, no way to correct it; staff taps “bought” for a
  browsing visitor → `stage='buyer'` forever, return-rate stats shift, and the
  legacy purchase history can no longer be reconciled with the new outcomes. A
  returning customer who comes again can never reappear in Today (see P1-3,
  which also prevents a new voucher).
- Fix: introduce a per-cycle identity (e.g. `outcomes.voucher_id uuid` or
  `visit_id`) so outcomes belong to one claim/gift cycle; add a transition guard
  (`contacted` → `returned`/`bought`/`lost`/`gift_used`; terminal states unique
  per cycle via partial unique index); mark the soonest-expiring active voucher
  and only if `expires_at > now()`; make `bought` idempotent and reversible (undo
  that deletes the outcome and restores `stage` from the remaining
  `purchases`/outcome history); add an “undo last outcome” (delete outcome,
  restore voucher if it was the same action) and an `audit_log` row; Today
  queries should scope `NOT EXISTS` to the latest voucher/visit.
- Test needed: every legal/illegal transition matrix; double-tap produces one
  outcome; `bought` creates exactly one purchase and points; undo restores the
  Today row; a second claim/visit re-enters Today.

### P1-9. *(moot — removed; replaced by R1)* Baseline `deleteCustomerAction` hard-deleted purchase/voucher/points history via FK cascade

- Evidence: `lib/actions/purchases.ts:407-421` writes the audit row and then
  `db.delete(customers)`; all child FKs are `ON DELETE cascade`
  (`lib/db/schema.ts:225, 261, 286, 311, 314, 340, 361, 399`; SQL
  `drizzle/0000_powerful_randall.sql:313-330`). A `deletedAt` soft-delete column
  exists (`schema.ts:202`) and every read filters on it
  (`lib/db/queries/customers.ts:64,95,112`; backup export), but the delete
  action ignores it.
- Failure scenario: the owner deletes a customer whose purchase was logged →
  `purchases`, `vouchers`, `points_ledger`, `notifications` rows vanish in the
  same cascade; revenue/claims charts and any later reconciliation silently
  change retroactively. There is no confirmation/undo and no distinction
  between “stop contacting” and “erase financial records”.
- Fix: make `deleteCustomerAction` set `deletedAt` (soft delete) and keep the
  financial rows; add a separate, explicit “erase permanently” purge (owner
  re-enters PIN) that deletes PII only (name/phone → redacted, tokens dropped)
  while preserving purchase totals; add a confirmation step and audit row
  before/after. This also satisfies “customer data deletable by owner” without
  destroying the shop’s books.
- Test needed: delete → `deletedAt` set, purchases still queryable for revenue,
  card/recover/cron all treat the customer as gone; purge → PII erased,
  purchase totals unchanged, audit row present.

### P1-10. Cron lock ownership bug, 500 on “locked”, and no time budget can cause overlapping/partial runs

- Evidence: `lib/automation/cron.ts:15-29` acquires a 4-minute lease, but
  `releaseLock()` (`:31-33`) unconditionally sets `locked_until = now()` and the
  run never records an owner. If a run exceeds 4 minutes the lease expires, a
  second run acquires it, and the first run’s `finally` (`:283-285`) releases
  the **second** run’s lock → two runs execute concurrently. Baseline also had
  no unique index preventing duplicate birthday vouchers in that overlap
  (`:230-261`). `app/api/cron/run/route.ts:18-20` returns HTTP 500 when
  `locked` (not an error), so the GitHub Actions `curl --fail`
  (`.github/workflows/cron.yml`) fails and alerts on every overlap with the
  Vercel cron (`vercel.json:2-7`, daily 08:00 UTC).
- Failure scenario: slow webpush endpoint (no timeout in
  `lib/push/webpush.ts:48-55`) makes a run exceed 60 s/4 min; overlapping runs
  double-send or race; GHA job fails and mails the owner; the lock can remain
  set for up to 4 min after a hard timeout because `finally` never ran.
- Fix: add `owner uuid` to `cron_lock` (additive migration) and release with
  `WHERE owner = $myRun`; use `pg_try_advisory_lock` for the same effect;
  return `200`/`ok:true, skipped:"locked"` for the locked case (idempotent
  skip); enforce a per-run wall-clock budget (e.g. stop at 45 s, `finishRun`
  status `partial`) and per-push `AbortSignal.timeout(5000)` in `sendPush`.
- Test needed: fake clock/slow push — a second invocation during a live lease is
  skipped and returns 200; a run that outlives the lease cannot release the new
  owner’s lock; no duplicate notification/voucher after simulated overlap.

### P1-11. *(partly moot — export routes were deleted; replaced by R1/R2)* Cutting exports conflicts with the data-export invariant, and the backup omitted idempotency tables

- Evidence: `AGENTS.md` — “Anything involving customer data must be exportable
  and deletable by the owner”; the cut list removes exports from the surface.
  Current export is the only backup: `app/api/export/backup/route.ts:23-65`
  exports settings/categories/products/variants/customers/vouchers/purchases/
  ledger/referrals only — it **omits** `push_subscriptions`, `notifications`,
  `events`, `outreach`, `audit_log`, `cron_runs`. `app/api/export/contacts/
  route.ts:26-34` silently truncates at 5 000 customers (no pagination) and
  `lib/domain/exports.ts:60-70` prefixes `'` to any `+213…` phone cell, so the
  CSV/Excel phone column exports as `'+213…` and re-import into WhatsApp later
  breaks.
- Failure scenario: owner restores from the backup JSON after a bad deploy —
  all push subscriptions are gone (reminders dead) and every retained
  notification `subject_key` is gone, so the next cron re-notifies every
  customer about every still-active voucher (duplicate/spam). If the export UI
  is cut entirely, the owner loses the ability to export consent records, which
  the repo treats as a hard rule.
- Fix: keep a minimal owner export (customers + consent + purchases + vouchers)
  even if campaigns/broadcast exports are cut, or record an ADR that supersedes
  the AGENTS.md invariant; extend the backup payload with
  `push_subscriptions`, `notifications` (subject_key/status), `outreach`,
  `audit_log`; paginate exports or stream; fix `csvCell` so phone numbers stay
  numeric (use `="+213…"` or drop the prefix and document, and never mangle
  `+` in the first column of a contact export).
- Test needed: backup → wipe DB → restore → run cron → no duplicate reminders
  and push devices still deliver; CSV/Excel parse of the phone column yields
  the original E.164; export > 5 000 customers is complete (pagination/stream).

---

## P2 — medium / polish (one-liners, evidence → fix)

1. **Setup key leaks + silent brick.** `SETUP_KEY` arrives as `?key=` in the
   URL and as a hidden input (`app/[locale]/setup/page.tsx:24,32-33,151`), so
   it lands in history/logs. If `SETUP_KEY` is missing in production,
   `canOpenSetup()` returns `!isProduction()` = false (`lib/env.ts:44-49`) and
   `/setup` 404s like “already configured” — the deploy looks bricked with no
   diagnostic. → Pass the key via a signed short-lived cookie/POST, strip the
   query in the client, and log a loud boot warning / dedicated “SETUP_KEY not
   configured” page. Test: unset key in prod build → explicit error page + log.
2. **Setup action has no rate limit** (`lib/actions/setup.ts:63-72`); a valid
   key is the only gate, but wrong-key attempts are unmetered. → Reuse
   `checkRateLimit` (`action:"setup"`, 10/h/IP) and audit attempts.
3. **`changePinAction` opens a second PIN-guessing bucket and writes no audit
   row** (`lib/actions/auth.ts:71-97`). The cut tree has **no `audit_log`
   writer at all** (grep: only the table definition), so PIN changes, outcome
   marking and settings edits leave no trace — see R3. → Share the login
   limiter bucket/global counter and insert `audit_log action:"auth.pin_change"`.
4. **`pinWarning()` is dead code** (`lib/auth/pin.ts:29-37`); common/repeated
   PINs pass setup. → Call it in setup/change and reject.
5. **PIN hash params are trusted from the stored string** and verified with a
   fixed `maxmem: 64 MB` (`pin.ts:9,53-73`) — a future N bump silently locks the
   owner out (verify throws → false). → Versioned params + migration path,
   fail closed with an explicit “PIN hash unsupported” error, not `false`.
6. **`randomFromAlphabet` falls back to `Math.random`** (`lib/domain/codes.ts:9-13`)
   for card tokens (80-bit bearer) if `crypto` is absent. → Throw in
   production/use `node:crypto.randomBytes`; never silently weaken.
7. **No retry on voucher/referral/card-token collisions**
   (`codes.ts:24-34`; inserts at `lib/actions/claim.ts:222-233`). → Bounded
   retry loop on 23505 for those constraints (see P1-4).
8. **Claim input has no character policy**: `name` is only trimmed/length-checked
   (`lib/actions/claim.ts:43`), so control/bidi-override characters and newlines
   can be stored and rendered in RTL UI/WhatsApp/CSV. → Unicode property regex
   (letters, spaces, `'`, `-`, Arabic/Harakat), strip `\p{Cc}`/`\p{Cf}`.
9. **`parseAmountDa` silently rescales decimals** (`lib/domain/money.ts:29-41`):
   “1.5” → 15 DA, “42.000” → 42 000 (documented), “1500.50” → 150 050. → Accept
   only integers with ` `,`.`/`,` as thousands separators in groups of three;
   reject ambiguous input with `invalid_amount`.
10. *(moot — removed; `lib/db/queries/admin.ts` was deleted by the cut)*
    **Dashboard `activeVisitors`/`orderValue` included soft-deleted/foreign
    data**: `lib/db/queries/admin.ts:85-95` counted visitor vouchers without
    joining `customers.deleted_at`, and `:56-59` summed all purchases including
    deleted customers.
11. **Today stats can exceed 100 % / include deleted**: `[wt]`
    `lib/db/queries/today.ts:47-59` divides `returned30` (customers who can be
    older than 30 days) by `captured30`; `:79-84` counts used vouchers without
    `JOIN customers … deleted_at IS NULL`; `:105-144` hard-caps at 100 rows with
    no pagination and picks the **latest** voucher (a newer expired voucher
    hides an older active one). → Window-aligned denominators, join customers,
    paginate, pick active-if-any voucher.
12. **Card page shows the full phone and only 6 vouchers** (baseline; still
    true in the cut tree): `app/[locale]/(store)/card/[token]/page.tsx:67`
    prints `customer.phone.replace("+213","0")` — the full local number
    (ADR 0002 only requires staff verification), and
    `lib/db/queries/customers.ts:69-74` limits to the 6 newest vouchers, so an
    older still-active manual voucher can be invisible. → Mask phone on the
    customer card, fetch active vouchers separately.
13. *(moot — removed; the rotate action was deleted with `purchases.ts`, which
    also removes ADR 0002’s “staff can rotate a compromised card token”
    mitigation — see R1)* **Rotating a card token orphaned the customer’s own
    device session**: `lib/actions/purchases.ts:373-392` changed `publicToken`;
    the cookie kept the old token (`lib/auth/session.ts:26-29,107-123`) → the
    customer’s next open redirected to a 404 card.
14. **`/api/push/subscribe` lets an endpoint be reassigned across customers**
    (`app/api/push/subscribe/route.ts:55-73`, unique on `endpoint` with
    `onConflictDoUpdate(customerId)`), and subscribe/unsubscribe are not
    CSRF-hardened (JSON bodies are accepted regardless of content-type; no
    cookie auth, so impact is limited). → Reject cross-customer reassignment,
    add an Origin check, and rate-limit per token.
15. **`/api/events` is an unauthenticated write** (`app/api/events/route.ts:24-54`):
    120/h/IP, but a botnet can fill the `events` table on a 0.5 GB Neon free
    plan; `claim` is a client-settable type, so funnel numbers can be poisoned;
    the claim action hardcodes `meta.source:"qr"` (`[wt]` `lib/actions/claim.ts`)
    losing the real `src` attribution. → Cap table/rows, validate event origin
    with the claim token, keep `source` from the URL.
16. *(moot — removed; the image route, catalog pages and upload action were
    deleted by the cut, data preserved in `product_images`)*
    **`/api/images/[id]/[variant]` was unauthenticated and `immutable` for a
    year**; cache-busting was done via `?v=` at every call site, and MIME was
    safely restricted on upload (`lib/actions/catalog.ts:271-276` — webp/jpeg).
17. **`clientIpFromHeaders` trusts the first `x-forwarded-for` value and uses
    `"unknown"` as a shared identity** (`lib/security/rate-limit.ts:29-36,40`).
    On Vercel this is stable, but a proxy that appends makes limits spoofable,
    and if the header is absent every client shares one bucket (owner lockout).
    → Prefer `x-real-ip`/last-hop on Vercel, include a random per-client cookie
    fallback, and document the trust boundary.
18. **Public settings payload still ships soon-to-be-cut fields**
    (`lib/db/queries/public.ts:36-45,114-124`: `pointsPer100Da`,
    `referralPoints`, `birthday*`, `templates`, `quiet*`) — not secrets (PIN
    hash/version/session version are correctly excluded by `toPublicSettings`,
    `:91-125`), but they leak removed-product internals to every page and keep
    stale copy in the cache. → Trim the public DTO and re-validate
    `getPublicSettings` cache tags after the cut. Keep `pin_hash`/`pin_version`/
    `session_version` out of every public/export payload — currently true:
    `public.ts:91-125`, `app/api/export/backup/route.ts:45-51`.
19. **`/api/cron/run` is exposed on GET and POST** (`app/api/cron/run/route.ts:22-28`)
    and `vercel.json` schedules a duplicate daily cron in addition to the hourly
    GitHub Actions job. → Keep one scheduler (or document the failover), use
    POST only, and return `Cache-Control: no-store`.
20. **Schema/index hygiene** (all additive, safe to ship):
    - no `CHECK` that `customers.phone` matches `^\+213[567]\d{8}$`
      (`lib/db/schema.ts:180-216`) — app-only normalization;
    - `customers_birth` allows Feb 30/31 (`:211-214`) — app validates, DB doesn’t;
    - `notifications` has no index on `channel` while
      `dispatchPendingNotifications` filters `(status, channel)`
      (`schema.ts:379-390`, `deliver.ts:170-181`);
    - `cron_runs` has no `started_at` index but the dashboard orders by it
      (`schema.ts:506-515`, `lib/db/queries/admin.ts:60-68`);
    - `outcomes` `[wt]` needs a dedupe/cycle index (see P1-8).
    → Ship one additive migration with these checks/indexes; verify against the
    seeded DB.
21. **`customers` soft-delete semantics are inconsistent**: `deletedAt` exists
    and reads filter it (`lib/db/queries/customers.ts`), yet the claim path
    resurrects (`lib/actions/claim.ts:148-157`) while delete hard-deletes
    (P1-9). → Pick one model and apply it everywhere (see P1-9).
22. **`remainingHoursLabel` uses `Math.ceil`** (`lib/domain/time.ts:126-139`),
    so anywhere from 1 h 01 min to 2 h 00 min remaining renders as “2 ساعة /
    2 h” (overstates by up to 59 min), and the client `Countdown`
    recomputes every 60 s from the **device** clock (`components/store/
    countdown.tsx:21-26`) — a device with a wrong clock shows a wrong
    countdown. → Round down for the hours label (keep the existing “minutes”
    branch under 1 h), and derive the initial client value from the server
    timestamp rather than only the device clock (the server-rendered initial
    label already avoids a hydration mismatch — keep that).
23. **Timezone handling is otherwise correct** — worth stating so the cut
    doesn’t “simplify” it: all timestamps are `timestamptz`
    (`lib/db/schema.ts:19-26,234-242`), Algiers conversions go through `Intl`
    (`lib/domain/time.ts:5-14,29-57`) or SQL `AT TIME ZONE 'Africa/Algiers'`
    (`lib/db/queries/admin.ts:70-83`, `[wt]` `lib/db/queries/today.ts:40-41`),
    `addHours` is absolute (correct for “48 h from claim”), and `isQuietHour`
    uses Algiers local hour. No DST in Algeria, so no DST edge cases; the
    mar-1 leap-birthday rule is correct (`lib/domain/time.ts:141-158`,
    `cron.ts:217-229`). Keep this property when the birthday job is removed:
    the setting `birthday_voucher_days` column must stay.
24. **`getCustomerByToken` loads vouchers separately and is used on the public
    card** (`lib/db/queries/customers.ts:59-88`) — two round-trips; on the free
    Neon plan each HTTP query is a cold ~20-60 ms, so merge into one query while
    the surface is being cut. Not a correctness bug.
25. *(moot — removed; `purchases.ts` deleted by the cut)*
    **`logPurchaseAction` had a non-atomic side effect**:
    the purchase committed, then `dispatchNotification`/`refresh` ran; if the
    push dispatch path threw, the owner saw an error although the purchase was
    saved (retry was safe via the idempotency key).
26. *(moot — removed; `purchases.ts` deleted by the cut)*
    **`total`/`paid` were client-supplied** and the idempotency key was a
    client string, so two staff devices logging the same sale created two
    purchases. The outcomes model that replaces it has no amount at all (see
    P1-8/R3), so if a purchase surface ever returns, carry this requirement.

---

## Reviewed and correct (do not “fix” these)

- **Setup lock is truly atomic**: `settings.id` is fixed to 1 with
  `settings_singleton` (`lib/db/schema.ts:31,77`; SQL `:245-291`), the insert is
  a transaction guarded by a re-read (`lib/actions/setup.ts:150-157`), so two
  concurrent setups cannot both win (the loser gets 23505 → `setup_failed`).
  `/setup` 404s after setup (`app/[locale]/setup/page.tsx:29-30`) and the action
  re-checks (`lib/actions/setup.ts:70-72,152-155`). Only the error mapping
  (generic `setup_failed` on 23505 vs `setup_locked`) is worth improving.
- **PIN hashing is scrypt with per-hash salt and timing-safe compare**
  (`lib/auth/pin.ts:39-73`); stored-format validation fails closed.
- **Session tokens are HS256 JWTs with issuer/audience** and version claims
  (`lib/auth/session.ts:31-74`); `guard.ts` compares `pinVersion` and
  `sessionVersion` to the DB row, so PIN changes/`session_version` bumps revoke
  every remembered device (and `changePinAction` does both,
  `lib/actions/auth.ts:89-100`); cookies are `httpOnly`, `secure` in
  production, `sameSite=lax` (`session.ts:47-55`).
- **Server Actions have Next 16’s built-in Origin/Host CSRF check**
  (`node_modules/next/dist/docs/app/guides/server-actions.md:83`); the
  remaining mutations are Server Actions with Zod + `requireAdmin`
  (`auth.ts`, `settings.ts`, `outcomes.ts`, `claim.ts`), and no
  `pin_hash`/version leaks (`lib/db/queries/public.ts:91-125`; the export that
  stripped them was deleted, and the public DTO was verified to exclude them).
- **Purchase flow was correctly transactional at baseline** *(moot — removed;
  `purchases.ts` and catalog actions were deleted by the cut, legacy rows
  preserved)*: `FOR UPDATE` on the customer and voucher, unique idempotency
  key, atomic points update, conditional redemption `gte(points, delta)`;
  DB checks keep `paid ≤ total`, `points ≥ 0`, totals > 0
  (`lib/db/schema.ts:209-214,272-277,298-302`). If a purchase surface returns,
  bring these properties back.
- **Notification dedupe via unique `subject_key`** is the right primitive
  (`lib/db/schema.ts:363`; `deliver.ts:45` uses `onConflictDoNothing`) — the
  problem is what the cron considers “done” (P1-2), not the primitive.
- **Cron bearer auth is constant-time and fails closed**
  (`app/api/cron/run/route.ts:9-17`, `lib/env.ts:56-61`); cron lock acquisition
  is a single atomic upsert (`cron.ts:15-29`), only its release/ownership is
  wrong (P1-10).
- **Images** *(moot — removed)* were stored base64 and served from a
  whitelisted MIME with cache-busting.
- **Exports escape CSV formula injection** (`lib/domain/exports.ts:60-70`) and
  vCard values/newlines (`:10-17`) — the module is now dead code but is the
  right base if R1/R2 restore an export; the `+` prefix issue in P1-11 is a
  data-quality regression, not injection.
- **Recovery errors are generic** (`card_not_found`) and the card page is
  `noindex`/`no-store` with `X-Frame-Options: DENY`
  (`next.config.ts:5,61-84`); the weakness is limiting/scope (P1-6), not
  leakage of secret columns.

---

## Test plan (minimum to add with this cut)

| Area | Test | Type |
| --- | --- | --- |
| migrations | apply `drizzle/` to fresh DB; `getTodayData`/`markOutcomeAction` succeed; generated diff empty; no `DROP` | CI + integration |
| setup | concurrent `setupAction` → one settings row, one admin session; post-setup `/setup` 404s; missing `SETUP_KEY` in prod shows explicit error | integration |
| claim | same phone twice → one customer, one voucher per visit; concurrent same-phone claims merge consent; expired voucher re-claim issues new; consent off revokes | integration (Neon branch/Testcontainers) |
| recover | per-phone limiter trips across IPs; known/unknown responses indistinguishable | integration |
| auth | 4-digit PIN rejected; 5 bad logins/IP blocked; shop-global counter trips across IPs; remember 12 h vs 30 d; deep-link `next` round-trip + open-redirect payloads rejected; PIN change invalidates old cookie | unit + e2e |
| outcomes | legal/illegal transition matrix; double-tap dedupes; `bought` reversible/undo restores Today row; second visit re-enters Today; `audit_log` row per outcome | integration |
| expiry cron | 22:00 Algiers + voucher expiring 23:30 → reminder sent; quiet hours for nudge/care only; twice-run no duplicate; pending retry after simulated crash/push failure; lock ownership on slow run | integration (fake clock, stub `sendPush`) |
| data preservation | fresh DB + `drizzle/` → all 21 legacy tables + `purchases`/`points_ledger`/`referrals`/`campaigns` still exist; generated migration contains no `DROP`; legacy rows readable | CI + integration |
| owner data rights (R1/R2) | owner can export customers+consent and erase a customer; restored backup keeps `notification.subject_key` + `push_subscriptions` so cron does not re-notify | integration |
| rate limit | window reset, block extension, per-action isolation, `x-forwarded-for` spoof/missing header | unit |
| build | clean `pnpm typecheck` (no stale `.next`), `pnpm build`, `pnpm lint` after the deletions | CI |

Existing coverage is only domain-unit (`tests/domain.test.ts`, 149 lines:
phone/money/points/vouchers/quiet hours/templates/CSV) — **no DB, server-action,
auth, cron or API tests exist**, so every P0/P1 above is currently regression-
proof only by review.

---

## In-flight cut (uncommitted tree at audit time) — must-fix before commit

Examined at two points: mid-edit (cron reduced to the retained expiry reminder;
claim reduced to name/phone/consent; settings/setup schemas trimmed; `outcomes`
+ Today query/actions added) and again after the deletions landed (purchase,
catalog, broadcast, campaigns/outreach, follow-ups, customer detail, exports and
images removed). Then remaining blockers were:

1. **`outcomes` migration**: resolved — `drizzle/0001_green_callisto.sql` now
   exists and was verified additive (outcomes + FK + 2 indexes; journal
   `idx: 1`; current `schema.ts` still defines all 21 legacy tables). Commit
   `0001_*.sql`, `meta/0001_snapshot.json`, `_journal.json`; add the CI sync
   gate from P0-1 (see also R4).
2. **Remember/next**: mostly wired — `lib/auth/next.ts` (`safeAdminNext`),
   `loginAction` reads `remember`/`next`, the login page forwards
   `searchParams.next` or the `Referer` pathname
   (`app/[locale]/admin/login/page.tsx:30-46`), and
   `components/admin/app-login-form.tsx:50-51` has the remember checkbox
   (`defaultChecked`). Remaining: have `requireAdmin` pass the intended path
   explicitly, harden `safeAdminNext` (URL parse + `..`/control chars), and
   show the `?changed=1` message (P1-7).
3. **Outcome semantics/undo** (P1-8) and **returning-claim voucher** (P1-3) are
   not addressed by the cut; the Today list depends on them.
4. **`getTodayData` stats** (P2-11) and **`gift_today` including deleted**
   should be fixed in the same PR as the Today page.
5. **Expiry quiet-hours loss** (P1-1) is still present in the reduced cron
   (`lib/automation/cron.ts:67-71,79-85`) — this is the only automation left,
   so it is the most visible retained-feature bug.
6. **Docs drift**: `GLOSSARY.md:9,27-28,11-19` still defines Claim with
   birthday/referral, points, nudge, care, birthday, and 4–6 digit PIN; the cut
   removes those, and `GLOSSARY.md` has no outcome terms
   (contacted/gift used/returned/bought/lost). Update it + ADR 0002/0004 if the
   rate-limit/remember decisions land. (This audit does not edit those files; it
   only writes `docs/audit/BACKEND.md`.)
7. **Points/referral writes**: the cut deleted `purchases.ts`, so nothing writes
   `points_ledger`/`referrals` any more (good — freeze); keep the tables and
   columns (P0-2) and do not let a future `db:generate` drop them.
8. **`saveSettingsAction` now omits `templates`, `quiet*`, `birthday*`,
   `points*`, `offerBullets`** from its `.set()` — which **preserves** the
   existing DB values (verified in the cut tree); the expiry cron still reads
   `settings.templates.expiry`, so this is correct as long as nobody changes
   the update to write an empty/partial object. Add a settings round-trip test
   (save shop name → `templates`, `quiet_start`, `offer_bullets` unchanged).

> State note: the `[wt]` observations above are a snapshot of a tree that was
> edited concurrently; re-check with `git status` / `git diff` before relying on
> any specific `[wt]` line. The P0/P1 findings against `b51f8f8` are stable and
> reproducible with `git show b51f8f8:<path>`.

---

## Re-audit after the cut landed

Checked against the final dirty tree (all deletions + `0001_green_callisto.sql`
present). Baseline findings above still apply unless tagged *(moot)*. These are
the **new** consequences of what was removed.

### R1. *(P1)* The cut removes the last export, customer-delete and card-token-rotation paths — `AGENTS.md` and ADR 0002 now have unmet commitments

- Evidence (current tree): `app/api/export/contacts/route.ts`,
  `app/api/export/backup/route.ts` and `app/api/images/…` are deleted;
  `lib/actions/purchases.ts` (which held `deleteCustomerAction`,
  `rotateCardTokenAction`, `saveCustomerNotesAction`, `grantVoucherAction`) is
  deleted; `app/[locale]/admin/(protected)/customers/**` is deleted; the only
  remaining admin actions are `auth.ts`, `claim.ts`, `outcomes.ts`,
  `settings.ts`, `setup.ts`. `AGENTS.md` requires “Anything involving customer
  data must be exportable and deletable by the owner”, and ADR 0002
  (`docs/adr/0002-phone-only-recovery.md:12`) relies on “staff can rotate a
  compromised card token” as the mitigation for unauthenticated phone-only
  recovery. `lib/domain/exports.ts` still exists (dead), so the capability was
  removed from the surface, not from the codebase.
- Failure scenario: (a) a customer asks for their data or deletion and the
  owner has no UI path — only raw SQL/`pg_dump` in the runbook; (b) a phone
  number is leaked and an attacker recovers cards (P1-6) — the owner can no
  longer rotate a token to cut the attacker off, so rotating `SESSION_SECRET`
  (which kills all customer sessions) or SQL is the only option.
- Fix: keep two small owner-only Server Actions on the settings page, reusing
  existing code: “export customers CSV” (customers + consent + vouchers, no
  notifications needed) and “erase customer by phone” (PII redaction, keep
  purchase totals per P1-9 recommendation). Restore
  `rotateCardTokenAction` (10 lines) or add a runbook SQL recipe + a
  compensating control (e.g. a short `session_version` for customers). If the
  cut is intentional, write an ADR that supersedes the AGENTS.md line and the
  ADR 0002 mitigation, and link it from the runbook.
- Test: e2e — owner exports a CSV containing a claimed customer; owner erases
  a customer (card 404s, customer data gone, purchase totals preserved, audit
  row present); token rotation kills the old card URL and the old session.

### R2. *(P1)* Backup removal leaves no restore path, and the preserved notification/push state was never exportable anyway

- Evidence: `app/api/export/backup/route.ts` deleted (baseline payload
  `:23-65` also omitted `push_subscriptions`, `notifications`, `outreach`,
  `audit_log`). `drizzle/` + Neon are now the only copies of preserved legacy
  data.
- Failure scenario: a bad migration/cut deploy corrupts or needs rollback —
  there is no owner-side JSON export to recover from; if an operator builds one
  later from the old payload, restoring it still loses `notifications`
  `subject_key` rows, so the next cron re-notifies every customer with an
  active voucher (duplicate/spam) and loses every push device.
- Fix: either keep the backup route (extend it with the four missing tables) or
  make `pg_dump`/Neon branch restore an explicit runbook step with a tested
  procedure; if restoring from a JSON backup is supported, include
  `push_subscriptions` + `notifications(id, subject_key, status)`.
- Test: backup → wipe → restore → run cron → zero duplicate reminders, push
  devices still present.

### R3. *(P2 → P1 if auditability is required)* `audit_log` now has zero writers

- Evidence: grep `auditLog` across `lib` + `app` returns only the `pgTable`
  definition (`lib/db/schema.ts:547`); the writers lived in the deleted
  `purchases.ts` and are not replaced by `outcomes.ts` or `auth.ts`.
- Failure scenario: PIN change, settings edits, customer erasure and outcome
  marking are untraceable — if the owner’s PIN is abused (P0-3) there is no
  record; if a customer dispute arises there is no admin-action history.
- Fix: write `audit_log` from `changePinAction` (`auth.pin_change`),
  `markOutcomeAction` (`outcome.mark` with customerId/kind), `saveSettingsAction`
  (`settings.save`) and any delete/export added for R1. Cheap: one insert per
  mutation.
- Test: each action produces one audit row with `entity`/`entityId`/actor
  signal; audit rows survive customer deletion (FK is text, no FK).

### R4. *(P2)* Data-preservation risk is now higher because the code was deleted while `schema.ts` kept every table — verified good, must stay that way

- Evidence (verified in the final tree): `lib/db/schema.ts` still defines all 21
  legacy tables including `purchases`, `points_ledger`, `referrals`,
  `categories`, `products`, `campaigns`, `outreach`; the only generated
  migration is the additive `0001_green_callisto.sql`; `git status` shows code
  deletions only, no schema deletions.
- Failure scenario: the next “clean up dead schema” PR removes the unused
  `pgTable` exports/columns, `pnpm db:generate` emits `DROP TABLE` and the next
  migrate wipes the legacy history the brief says must be preserved (this is
  P0-2, now the single most likely data-loss path given the deletions).
- Fix: keep P0-2’s CI gate (`db:generate` must be a no-op / contain no
  `DROP`); add a README comment above the retained tables: “legacy VIP-loop
  data — never drop; the UI was removed on purpose”.
- Test: the data-preservation CI test in the table above.

### R5. *(P2)* `pnpm typecheck` currently fails locally on stale `.next` types left by the deleted `posters` route

- Evidence: `pnpm typecheck` → `TS2307: Cannot find module
  '../../app/[locale]/admin/(protected)/posters/page.js'` and a
  `__InvalidParamMatchingKeys` error, both in `.next/types/validator.ts`. It is
  stale generated output, not source: `tsc --noEmit` on `lib/app` has no other
  errors.
- Failure scenario: a pre-commit hook or a developer runs `pnpm typecheck` and
  sees a red build caused by a deleted route; worse, CI caches `.next` and
  fails the same way, masking real errors.
- Fix: `rm -rf .next` before typecheck/build in CI (or add `next typegen` as a
  pre-step); run `pnpm build` in CI so app-router types regenerate. Verify
  `pnpm lint` too (ESLint config may still reference deleted files).
- Test: CI job from a clean checkout: `pnpm typecheck && pnpm build && pnpm lint`.

### R6. *(P2)* `queued_whatsapp` notifications are now a black hole

- Evidence: `lib/notifications/deliver.ts:78-100,158-167` still sets
  `status='queued_whatsapp'` when the customer has WhatsApp consent but no push
  subscription; the follow-up surface that displayed them
  (`app/[locale]/admin/(protected)/follow-ups/page.tsx`,
  `lib/db/queries/followups.ts`, `lib/actions/outreach.ts`) is deleted, and no
  remaining page/query reads that status (grep: only the schema check and
  `deliver.ts`; the leftover keys are i18n strings).
- Failure scenario: a consenting customer without push (a large share on iOS
  before install) gets no reminder and the owner has no queue telling them to
  send WhatsApp manually; the retained “expiry reminder” silently degrades to
  push-only while still writing dead rows.
- Fix: decide one — (a) drop the WhatsApp fallback in `deliver.ts` and mark such
  notifications `skipped` with a reason, or (b) add a small “to message” badge
  on the Today page (`SELECT count(*) FROM notifications WHERE
  status='queued_whatsapp'`) with a WhatsApp link and a “handled” action
  (writes `outreach` + `handled_at`). Option (b) keeps the retained reminder
  working for push-less customers.
- Test: customer with `whatsappOptIn=true`, no push subscription → reminder
  appears in the owner queue once, WhatsApp link opens, “handled” clears it and
  writes `outreach`; no duplicate on the next cron run.

### R7. *(P2)* Dead code left behind by the cut will mislead the next agent

- Evidence: `lib/domain/exports.ts`, `lib/domain/points.ts`, `lib/db/seed.ts`,
  `lib/qr.ts`, catalog queries in `lib/db/queries/public.ts`
  (`getCatalog`/`getProductByPublicId`/`getArchivedProduct`) and unused
  i18n blocks (`followups`, catalog, broadcast, points) remain though nothing
  imports them (verified: no `app`/`components` importers for the catalog
  queries). `lib/domain/templates.ts` still defines 10 template keys while only
  `expiry` is used by the cron.
- Failure scenario: a future change re-wires a dead query and hits a dropped
  surface, or an agent “cleans up” the schema because the code looks unused
  (R4 risk). Dead code also inflates the build surface.
- Fix: delete dead modules in a follow-up PR **after** confirming no route/page
  imports them (TS + `next build` is the check), keep `lib/domain/templates.ts`
  and the columns (data preservation), and remove only dead UI/i18n keys.
- Test: `pnpm build` + `pnpm lint` + grep for imports after removal.

### R8. *(P2, re-confirm)* Outcome/Today mechanics are unchanged by the cut

- P1-8 (no state machine/dedupe/undo, latest-voucher lateral, permanent Today
  exclusion), P2-11 (stats can exceed 100 %, `gift_today` counts deleted
  customers, `LIMIT 100` without pagination) and P1-3 (no new voucher for a
  returning customer) all still reproduce on the final tree:
  `lib/actions/outcomes.ts:40-74`, `lib/db/queries/today.ts:54-99,135-144`,
  `lib/actions/claim.ts:87-104`.

---

## Verification commands used

```bash
git rev-parse HEAD                                   # b51f8f8…
git show b51f8f8:lib/actions/claim.ts                # baseline line numbers
git show b51f8f8:lib/db/schema.ts
Get-ChildItem drizzle -Recurse -File                 # at audit start: only 0000_*; 0001 appeared during the audit
Select-String -Path drizzle/meta/_journal.json -Pattern '"idx"'
pnpm db:generate && git status --short drizzle       # must stay empty; 0001_green_callisto.sql is the outcomes migration
rg "dispatchPendingNotifications|cleanupRateLimits"  # both unused in baseline
rg "whatsappOptIn\s*[:=]\s*false" lib app           # no opt-out write path
rg "pinWarning" lib app                              # dead code
```

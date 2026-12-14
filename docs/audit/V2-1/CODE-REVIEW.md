# Fakarni v2.1 — independent pre-launch code review (Matt Pocock skills)

- **Reviewer:** mp-review (independent; did not write source code for this program)
- **Date:** 2026-12-14 14:0x Africa/Algiers (13:0x UTC)
- **Branch / fixed point:** `feat/v2-1-production`, review of `b61a39c..80af899` **plus the uncommitted integration tree** (HEAD `80af899`, 35 modified tracked files, 76 untracked paths at review time).
- **Tree is moving:** task-23 (E13 RBAC integration), task-24 (QA run 2), task-25 (E14 perf), task-26 (E15 automations), task-27 (E16 messaging settings), task-29 (E18 handoff) and task-30 (design QA) were still in progress while this review ran. Findings on their files are snapshot findings; the acceptance decision must be re-run on a frozen RC SHA (QA §0 "evidence-from-HEAD").
- **Skills loaded (vendored `.agents/skills`, bare names):** `code-review`, `tdd`, `diagnosing-bugs`, `codebase-design`, `domain-modeling`, `pr`, `writing-for-agents`. **Not invocable in this session:** `triage` and `retro` (the skill tool rejects them and no `mp-triage`/`mp-retro` equivalent exists on this machine). Their intent — severity triage + launch retro checklist — is covered by the P1/P2/P3 tables and §7 below. `docs/agents/skills-map.md` was skimmed; it is currently **untracked** and must be committed.
- **References read:** ADRs 0008–0011; `docs/design/v2-1/` README, 01, 02, 03, 05, 06, 07, 08; `docs/audit/V2-1/QA.md`, `PERF.md`, `OBSERVABILITY.md`, `QA-RUN-1.md`, plus `evidence/qa-run-2-results.json` (QA-RUN-2.md does not exist yet) and the untracked E14 perf artifacts.
- **Constraints honored:** read-only review. No source edits. No WhatsApp/push sends. No production DB writes. `pnpm build` was deliberately **not** re-run at the end (the shared `next dev` server on :3000 and the QA/E14 production servers were in use); existing build evidence was inspected instead (§6.2). My only write is this file.

## 0. Verdict

> **NO-GO as of this snapshot. Conditional GO** once the P1 list is closed, the tree is frozen/committed, and the launch gates in §8 are re-proven on a clean RC SHA.

| Severity | Count | Launch effect |
| --- | --- | --- |
| **P1** | 4 | Blocks RC/launch (QA §10: P1 blocks launch) |
| **P2** | 9 | Blocks launch unless a written owner waiver (default zero) |
| **P3** | 13 | Backlog; clean up before the integration checkpoint where cheap |

The engineering core is strong: the two-app boundary, staff/RBAC guard seam, claim transaction, messaging gates/worker, filter AST parameterization and observability scrubber are better than typical v2.1-scope work. The blockers are **evidence/gate authenticity and a handful of unimplemented or misleading promises**, not a rotten architecture.

---

## 1. Axis A — Standards findings

Standards sources: `AGENTS.md` (rules + performance budgets), ADRs 0008–0011, the `docs/design/v2-1/*` contracts, `docs/audit/V2-1/QA.md`. Smell baseline from the `code-review` skill is applied as judgement calls only (labelled).

### P1

**S-P1-1 — CI is a false-green release gate: the integration and claim/auth E2E suites skip in CI.**
`pnpm test` runs with no test database in CI, so `tests/staff-db.test.ts`, `tests/segments-db.test.ts` and `tests/rbac-actions.test.ts` degrade to `describe.skip`; `pnpm test:e2e` runs DB-less by default and the claim/auth/axe specs self-skip unless an optional `E2E_DATABASE_URL` secret exists; the Lighthouse job is hard-disabled.
Evidence: `.github/workflows/ci.yml:55` (`pnpm test`), `:65-75` ("DB-LESS MODE is the default in CI"), `:96-97` (`if: ${{ false }}`). Test skip logic: `tests/segments-db.test.ts:60-86` (`available` probe), `tests/staff-db.test.ts` same pattern. Locally, with `.env.test` configured, the same suite is **red** (§6.1): 2 failed test files / 2 failed tests.
Standard: ADR 0011:12 "CI runs migration drift, typecheck, lint, unit tests, build, Playwright E2E, axe, visual regression and Lighthouse on every PR/main"; QA §11.1–§11.2. A green CI here proves typecheck/lint/build + DB-less smoke only — it cannot prove auth, consent, claim or messaging.
Fix: make the isolated test DB a required CI service/branch; fail (not skip) when it is absent in `main`/RC; run the E2E DB specs and axe specs unconditionally; add a CI job that asserts the claim and `/shop` flows.

**S-P1-2 — The claim performance budget fails and Lighthouse is not measured.**
E14's after-build measurement (`docs/audit/V2-1/perf/claim-e14-after.md`, untracked; build `GxuU0Gvgp6wlhCoUBYfJT`, dirty tree) reports `/ar/claim` **JS 162.6 KiB vs the ≤130 KiB budget (FAIL)**, **TBT proxy 883 ms (866 ms FR) vs ≤200 ms (FAIL)**; LCP 1.29 s and CLS 0 PASS. `lighthouse`/`@lhci/cli` is not a dependency, and `PERF.md` §0/§6 says the ≥95 gate is **not proven**. `AGENTS.md` performance budgets: "Lighthouse mobile ≥95 … measure against a production build; do not claim performance without numbers"; ADR 0011:17.
This is also below the program's own RC contract (README acceptance "Lighthouse ≥95"; QA §10: Lighthouse <90 = P1).
Fix: add `@lhci/cli` + `lighthouserc` and enable `.github/workflows/ci.yml:96`; reduce claim JS (remaining route/client bootstrap; E14's lazy-boundary work took 176.2→162.6 KiB — still 32 KiB over) and the Noto Sans Arabic variable font (162.6 KiB, 52 % of claim transfer; `PERF.md` §3.1 recommendation); re-measure 5-run median on a clean production build.

### P2

**S-P2-1 — Unguarded, dead Server Action returns the full settings row, including `pin_hash` / `pin_salt`.**
`lib/actions/auth.ts:356-359`:
```ts
/** Kept for callers that still read the single-owner settings row (login page). */
export async function getLegacyOwnerSettings() { return getSettingsRow(); }
```
It has no guard and no callers (verified repo-wide). `"use server"` exports become invokable action endpoints; returning `Settings` exposes `pinHash`, `pinSalt`, `pinVersion`, `sessionVersion` and `recovery`-related fields. `AGENTS.md`: "Public settings must never include `pin_hash` … or other secrets."
Fix: delete the export (and the now-unused `readAdminSession`/`isLegacyShopSession` deprecated helpers if nothing imports them).

**S-P2-2 — Every staff mutation must audit with the actor; messaging audit is best-effort and outside the transaction.**
`lib/actions/campaigns.ts:111-133` inserts `audit_log` after the mutation in a `try/catch` and only logs on failure, so a campaign create/schedule/send/consent change can persist **without** an actor row. ADR 0010:21: "Every action checks `requireStaff(role)` and writes `audit_log.actor_staff_id`". Several onboarding actions (`lib/actions/onboarding.ts`: `createDemoPassAction`, `openDemoScanAction`, `startWhatsappTestAction`) mutate rows with **no audit row** at all (verified by a per-export guard/audit static audit).
Fix: move audit writes into the same transaction as the mutation (`auditValues` pattern already used in `lib/actions/staff.ts` and `lib/actions/settings.ts`), or make the audit insert part of a transactional outbox; audit the onboarding mutations.

**S-P2-3 — The two-app boundary is convention-only, not machine-enforced.**
ADR 0008:20 promises "No `(customer)` import of owner components/admin session reads … enforced by lint/depcruise tests". There is **no** `no-restricted-imports` rule in `eslint.config.mjs` and **no** `tests/boundaries.test.ts` in the suite. Today the boundary holds by discipline (verified by grep/QA), but the next import can silently cross it.
Fix: add ESLint `no-restricted-imports` zone rules (`app/(customer)/**` cannot import `components/owner/**`, `lib/auth/{guard,session}#readShop*`; `app/(shop)/**` cannot import customer providers) and a small source-invariant test like `tests/service-worker.test.ts` does for the SW.

### P3

**S-P3-1 — Duplicated `requireActor` plumbing (smell: Duplicated Code; judgement call).**
The same `ActionAuth` type + try/catch wrapper around `requireStaff` is copy-pasted in `lib/actions/outcomes.ts:45-59`, `lib/actions/promises.ts`, `lib/actions/reminders.ts:37-54`, `lib/actions/campaigns.ts:102-109`, `app/(shop)/shop/(protected)/actions.ts:61-78`. Extract one `requireActionActor(role)` seam in `lib/auth/guard.ts` (the module is already the right deep seam) and return a typed refusal.

**S-P3-2 — Duplicated CSV column lists (Duplicated Code / Shotgun Surgery).**
`app/api/export/contacts/route.ts:21-35` and `lib/db/queries/segments.ts:1907-1923` maintain two different CSV schemas — the route drops `marketing_*_opt_in`, `last_contacted_at` and `tags`; the file itself flags it (`segments.ts:1872` "TODO(E5/E7): dedupe the column list"). This is also the root of the test-row bug (B-P2-2). Extract one `contactsCsv(rows)` column contract.

**S-P3-3 — Stale guard comments / dead alias.**
`app/(shop)/shop/(protected)/people/page.tsx:39-40` still says "layout already calls `requireAdmin`; TODO(E3)" (it calls `requireStaffPage()`); `lib/db/queries/segments.ts:438-442` still says "TODO(E3): replace `role` from the session"; `lib/auth/guard.ts:176-183` keeps `requireAdmin` as an "owner-level alias" with no remaining call sites.

**S-P3-4 — Workspace hygiene before the integration checkpoint.**
76 untracked paths including 15 `.tmp-*` artifacts at repo root (`.tmp-e13-*.txt`, `.tmp-e16-*.png`, `.tmp-login-inspect.cjs`, `.tmp-r.cjs`), plus uncommitted deliverables (`docs/agents/skills-map.md`, `tests/rbac-actions.test.ts`, `tests/automations.test.ts`, `tests/messaging-settings.test.ts`, `tests/people-handoff.test.ts`, new settings/actions files). QA evidence is in the tree but uncommitted. Delete debug scripts/artifacts; commit the tests/docs with the integration checkpoint.

**S-P3-5 — `updateTag` / cache-tag discipline is good, but `settings_version` optimistic concurrency is absent.**
`lib/actions/settings.ts:147-156` documents the gap: same-section last-write-wins. D2 §7 requires a `settings_version` optimistic check. Acceptable as an explicitly recorded deviation only if the RC notes it.

---

## 2. Axis B — Spec findings

Spec sources: ADRs 0008–0011, `docs/design/v2-1/01–08`, `docs/audit/V2-1/QA.md` (release acceptance), QA evidence.

### P1

**B-P1-1 — Owner security page returns 500 in the latest owner-auth QA run.**
QA-RUN-2 (`docs/audit/V2-1/evidence/qa-run-2-results.json`, build `pP8zIlOG5mCYs_kljMuax`, production server on :3003): `A7 /shop/settings/security 500 (change-PIN form present=false)` and check `A-/shop/settings/security-errors` (500 resource). The page is a required owner flow (`06-staff-auth.md` §2.5/§1, D2 §7 Security) and, combined with the missing recovery path (B-P2-1), leaves an owner with no in-app PIN-recovery story. It may already be fixed by the later rebuild (`GxuU0G…` exists and `pnpm typecheck` is green), but per QA §0 it must be re-proven on the RC build: **reproduce → fix or downgrade with evidence**.
Repro: production build + seeded dev DB, sign in as owner, `GET /shop/settings/security`; expect the change-PIN form, not 500.

**B-P1-2 — The test database is not isolated per run, so the integration gate cannot be trusted.**
`.env.test` (untracked) points the suite at `fakarni_test` **on the same Neon project/endpoint as dev and prod** (credentials redacted here) rather than a per-run branch. Repeated/concurrent runs are not hermetic: with `.env.test` present, `pnpm test` is red —
```
FAIL tests/segments-db.test.ts > … > counts each field family against the fixture plan
FAIL tests/segments-db.test.ts > … > keeps count and list totals in agreement for every seeded segment
FAIL tests/staff-db.test.ts  > … > creates the founding Owner once under concurrent first logins   (full run)
```
`tests/staff-db.test.ts` passes in isolation; `tests/segments-db.test.ts` still fails 3/28 in isolation when the shared DB carries rows. QA §4 requires a Neon branch per CI run, `TRUNCATE` only in `globalSetup`, and a host/project ≠ production guard; `tests/segments-db.test.ts` only guards the **database name** (`:60-86`) and cleans only its own `+213777%` fixture rows (`:315-331`).
Impact: the only role/action/audit proof (`tests/rbac-actions.test.ts`, 16 tests) and the filter/consent proof (`segments-db`, 28 tests) are non-deterministic; CI hides this by skipping them (S-P1-1), local runs show red. This violates QA §0/§4 and blocks "unit+integration green" release acceptance.
Fix: create an ephemeral Neon branch/database per run and point `.env.test`/CI at it; add `describeTestDatabase` host/project guard (extend `tests/e2e/support/env.ts` to `pnpm test` DB suites); truncate + seed once per run; make the suites independent of leftover rows.

### P2

**B-P2-1 — Owner recovery code and `/shop/recover` are not implemented, yet the UI tells the owner to print the code.**
- `lib/auth/staff.ts:42-43`: "`settings.recovery_code_hash` — the printed recovery code is not persisted yet; operator recovery is the only shipped recovery path (`scripts/staff-recover.ts`)".
- No `recovery_code_hash`/`instance_id` column in `lib/db/schema.ts`; no `app/(shop)/shop/recover` route (shop directories: `(protected)`, `join`, `login`, `setup` only); setup (`lib/actions/setup.ts`) never generates/prints a code.
- `app/(shop)/shop/(protected)/settings/security/page.tsx:61` nevertheless renders `InfoRow label={copy.settings.security.recovery} value={copy.settings.security.recoveryHint}` where the hint is «اطبعو وحطّو في مكان آمن» ("print it and keep it somewhere safe") — a **false capability claim** to a non-technical owner.
Spec: ADR 0010:23 ("printable one-time recovery code at setup (hashed, rotates all sessions)"), `06-staff-auth.md:42-46,55-64` (recovery flow + `/shop/recover`), `05-separation-onboarding.md:19,116`, D5 acceptance "100 % of setups receive a printed recovery code".
Fix: either implement (additive `settings.recovery_code_hash`, generate at setup, `/shop/recover`, rotate sessions, audit) or explicitly de-scope in the ADR + remove/neutralize the misleading recovery UI row before launch.

**B-P2-2 — `/api/export/contacts` includes test rows and diverges from the bulk-export contract.**
`app/api/export/contacts/route.ts:21-35` selects customers `WHERE c.deleted_at IS NULL` only — no `is_test = false`, and no marketing-consent columns. Test rows are supposed to stay out of exports/queues/metrics (`05-separation-onboarding.md:156`, QA §4 "Test rows (`is_test`) excluded from queues, metrics, exports and campaigns"; D5 §16). The in-app bulk export does filter (`lib/db/queries/segments.ts:1496-1503`), so the two owner export paths disagree.
Fix: `AND c.is_test = false`; extract one shared CSV contract (S-P3-2); add a route test (missing tests §3).

**B-P2-3 — Campaign cron cadence is 30 min, not the contracted 5 min.**
`.github/workflows/cron.yml:5`: `*/30 * * * *`. `08-messaging-engine.md:25` specifies "`/api/cron/run` (every 5 min GitHub cron)"; campaign scheduling, quiet-window shifts and "send now" ETAs are derived from that. With 30-min ticks an owner's scheduled 10:00 campaign can sit queued up to 30 min while the UI shows an honest-but-worse ETA (and the daily-cap/spend interlocks act less often). If 30 min is the deliberate free-tier choice, the design doc, Settings copy and ETA need to say so.
Fix: restore `*/5` or record a deviation and make the UI ETA/copy match the real cadence.

**B-P2-4 — 200 % text on `/shop/login` overflows horizontally by 250 px.**
QA-RUN-2 `R-ZOOM-ar` / `R-ZOOM-fr`: "200% text /shop/login: overflow=250px". `02-owner-control.md` §15 and QA §3 require 200 % root text + 200 % zoom with zero horizontal scroll and no clipped labels; this is the staff gate, the first screen every employee sees.
Fix: responsive lock/login layout at 200 % text (icon/scale, wrap the shop name, `min-w-0`, allow vertical scroll); add the automated 200 % assertion to the E2E gate.

**B-P2-5 — No logout / sign-out affordance in the shop app.**
QA-RUN-2 `A8`: "no logout/sign-out affordance rendered in /shop, /shop/more, /shop/team or /shop/settings/security (logoutAction exists but is not wired to UI)". `logoutAction` (`lib/actions/auth.ts:281-286`) revokes the device and clears cookies — that is the staff/device revocation path on a shared counter phone; auto-lock only clears the cookie and keeps the device. `06-staff-auth.md:35-36` ties logout to device revocation. ADR 0010's device-revocation promise is incomplete from the UI.
Fix: wire «خروج» into More (all roles) and/or Settings → Security (owner), confirm + audit; keep «قفل للعميل» as the fast lock.

**B-P2-6 — Cookie-boundary tests do not cover the positive cross-app path.**
QA-RUN-2 §cookies proves negative cases (customer cookie on `/shop` → login; shop cookie on customer routes), and `lib/auth/session.ts` scopes cookies correctly (path `/shop`, Strict, separate audience — verified). A **valid** customer token opening `/shop` and a **valid** staff token opening `/card` were only source/unit-proven (QA-RUN-1 §2.5 limitation repeated in run 2). Given the "no cross-app session" launch gate (README acceptance), this needs one E2E with seeded sessions.

### P3

**B-P3-1 — SW scope drift: code `/shop` vs ADR 0008/D5 `/shop/`.**
`next.config.ts:140-160` implements and documents `Service-Worker-Allowed: /shop` (lead-approved 2026-12-14, `PERF.md` §4.2), but `docs/adr/0008-two-applications.md:19` and `05-separation-onboarding.md:70` still say `/shop/`. Update both docs (and the `pwa-config` invariant wording) so the ADR matches the shipped, tested behaviour.

**B-P3-2 — `/admin/login` (bare, no locale) has no 307.**
`next.config.ts:64-75` maps `/admin` and `/{locale}/admin/:path*`; bare `/admin/login` (an old owner bookmark, exactly the ADR 0008 cutover case) 404s. QA covered `/ar/admin/login` only. Add `/admin/:path*` → `/shop/:path*` or a specific redirect.

**B-P3-3 — Domain-model drift: `manual_pending` delivery status.**
`08-messaging-engine.md:35` says manual rows use `status=manual_pending`; the schema/implementation models manual as `channel='whatsapp_manual'` + `status='queued'` (`lib/db/schema.ts:1278-1280` check list has no `manual_pending`). The worker treats manual as a task and never auto-sends (good), but the status vocabulary in the contract, GLOSSARY and copy should be reconciled. `domain-modeling` discipline: one word, one meaning.

**B-P3-4 — Claim duplicate-insert fallback writes a customer session with the card token as `cid`.**
`lib/actions/claim.ts:426-447`: in the unique-key catch it selects only `publicToken` and calls `createCustomerSession(existing.publicToken, existing.publicToken)` — `customerId` is the card token, not the customer UUID. The normal path uses `result.customerId`. Current consumers only use `cardToken`/presence (`start/route.ts:36-40`), so impact is latent, but the rare double-submit branch is wrong and untested.
Fix: select `id` too and pass the customer id; add the rare-path test (mocking the unique violation) to `tests/claim.test.ts`.

**B-P3-5 — `cancelCampaign` leaves claimed rows resurrected to `queued` under a cancelled campaign.**
`lib/notifications/messaging/campaigns.ts:1080-1086` skips only `status='queued'`; the worker releases in-flight `claimed` rows to `queued` when `campaign.status !== 'sending'` (`worker.ts:233-237`, `queue.ts:309-317`). Those rows can never be claimed again (claim query requires `c.status='sending'`) and are never counted as `skipped` — orphan queue rows and misleading counters.
Fix: in `dispatchDelivery`, mark released rows `skipped` with `campaign_stopped` when the campaign is cancelled/paused, or have cancel also sweep `claimed` rows after the lease window.

**B-P3-6 — Undo idempotency check can race.**
`lib/db/queries/segments.ts:1784` checks for an existing `bulk.undo` audit row with the **outside-transaction** executor, then writes the undo inside the transaction; two concurrent undo clicks can both pass the check (effects are mostly idempotent, but duplicate audit rows result). Move the check inside the transaction (or add a partial unique index on `meta->>'originalAuditId'`).

**B-P3-7 — Design/evidence drift in committed docs.**
- `docs/audit/V2-1/OBSERVABILITY.md:13,195-213,273` says `instrumentation.ts` is **not wired**; it is wired (`instrumentation.ts`, committed at `80af899`, calls `captureRequestError`). Update K4/G2 status.
- `PERF.md:24` still reports claim JS 176.2 KiB and `:343-344` the privacy `/shop` owner link; the link is gone from the privacy page and E14 measured 162.6 KiB. Keep one current number per document.
- `QA-RUN-2.md` is missing (task-24 in progress); only the evidence JSON exists. Release notes must not cite a run that has no report.

---

## 3. Missing tests (tdd axis at the right seams)

Tests exist at good seams: pure domain resolvers (`claim`, `messaging`, `segments`, `reminders`, `owner-home`), a pure session-state matrix, a pure messaging worker with a fake port/providers, and a real-SW `node:vm` contract. 24 test files, ~350 `it()`s; 31 auth tests, 28 segment-DB tests, 16 RBAC action tests. That is the right shape. Gaps in priority order:

| # | Missing test | Why it matters | Severity |
| --- | --- | --- | --- |
| M1 | Route handlers: `/api/whatsapp/webhook` (HMAC valid/invalid, replay, STOP cancels reminder + marketing rows), `/api/funnel` (origin/Sec-Fetch-Site, allowlist, test-row drop), `/api/health` (200/503 contract, boolean-only body), `/api/export/contacts` (401, test-row exclusion) | Security-critical surfaces currently proven only by manual QA; webhook is the only source of "delivered" | P2 |
| M2 | A real acceptance E2E set (QA §2 L3 targets ~35 specs; only `smoke`, `offline`, `a11y` exist) — claim happy/error/reissue/used, owner setup→invite→counter-denied→revoke, composer→review→hold→send with fake provider, kill switch | The launch gate cannot be met by unit tests; also catches `/shop/settings/security`-class breakage | P2 |
| M3 | Visual regression baselines (320/390/430 × AR/FR × light/dark) and the 200 % text/zoom assertion in CI | The only current 200 % proof is the failing QA run (`R-ZOOM`) | P2 |
| M4 | Positive cross-app session E2E (valid customer cookie vs valid staff cookie on the other app) | Contract acceptance "zero cross-app sessions" | P2 |
| M5 | Claim duplicate-insert fallback (unique violation) | The `cid` bug (B-P3-4) is currently invisible | P3 |
| M6 | Coverage thresholds in `vitest.config.ts` (`coverage.include` exists, no `thresholds`) | QA §2 L1 targets ≥90 % lines on `lib/domain/**`, `lib/auth/pin.ts`, `lib/security/**`; currently unenforced | P3 |
| M7 | `settings_version` lost-update test | The optimistic check is missing by design (S-P3-5) | P3 |

Also: 4 new test files are **untracked** (`rbac-actions`, `automations`, `messaging-settings`, `people-handoff`, plus `tests/rbac-actions.test.ts` 1 034 lines): they must be committed with the code they cover, or the coverage is lost at the checkpoint.

---

## 4. What is verified and solid (do not regress)

- **Two apps / sessions:** customer and shop cookies are separate (names, paths `/` vs `/shop`, Lax vs Strict, separate audiences/secrets); legacy `fakarni_admin` is read-once, upgraded lazily, cleared on login, never trusted for role checks (`lib/auth/session.ts`, `session-claims.ts`, `session-state.ts`). QA-RUN-1 C1–C7 + QA-RUN-2 H13–H17/ENV1–ENV7 confirm the split and zero production mutation.
- **RBAC:** `requireStaff(role)` is the server-authoritative deep seam; every current shop page guard was audited (25/25 pages use the right minimum role or inherit `requireStaffPage()` in the layout), and every action export now passes through a guard — the only unguarded exports are intentionally public (`loginAction`, `joinAction`, `setupAction`, customer actions keyed by card token) or the dead `getLegacyOwnerSettings` (S-P2-1). Session validation re-reads staff/device/versions/role on every request; revocation is immediate; typed `ForbiddenError` → neutral 403 UX.
- **Claim:** one transaction with a phone advisory lock; pure five-outcome resolver; T−12/T−6 plans in the same commit; one-gift window; expired re-issue; used never re-issued; soft-delete reactivation with a new token; double-submit idempotent; consent untouched = absent; rate limits per phone/IP fail open with a logged reason (`lib/actions/claim.ts`, `lib/domain/claim.ts`, 19 tests).
- **Messaging honesty:** worker claims with `FOR UPDATE SKIP LOCKED` + 5-min lease + expired-lease recovery; re-checks consent/opt-out/deleted/test/frequency/loop/template/kill switch/window/daily cap/spend cap at dispatch; `sent` only on provider acceptance, `delivered/read` only from the signed webhook; never retries sent/delivered/read; manual is never auto-sent; unique idempotency key + unique provider id (schema `message_deliveries`). 13 worker tests cover kill switch, daily cap, spend cap, consent revocation, frequency, loop guard, retry ladder, 4xx pass-through.
- **Webhook:** raw-body HMAC verification, GET verify-token handshake, transactional STOP that clears transactional + marketing consent, cancels reminder work and queued/claimed marketing rows, and records an event; no inbound message body stored.
- **Filters/segments:** whitelisted Zod AST (caps 10 rules/3 groups/80-char search), every value parameterized through Drizzle `sql` (no interpolation found), shared `buildCustomerQuery` so count/list/selection cannot disagree, keyset pagination with full-precision cursor, capability matrix re-checked in the data layer, audit inside the mutation transaction, 30-s undo, CSV formula-injection guard. 28 integration tests + load tests at 10 k.
- **Observability:** PII scrubbers (emails/phones/tokens/names/URL credentials/JWT/control chars), path normalization, stable digest, allowlisted metadata folded into a bounded message, storm guard, never-throws writer, boolean-only `/api/health` with a 7-table readiness probe and 503 on not-ready, `instrumentation.ts` wired, no third-party client analytics, zero third-party requests measured on claim routes.
- **Migrations:** additive only. `drizzle/0000–0005`: no `DROP TABLE/COLUMN`, no destructive type change; the only `UPDATE`s target existing automation tables with `WHERE`; `customers.name` becomes nullable (D1 §2, backward compatible); new tables/indexes/checks are additive. Drift gate exists in CI (`db:generate` + `git diff --exit-code -- drizzle`).
- **PWA/SW:** 20 tests execute the real workers in `node:vm`; per-app cache purge matrix (customer activation no longer deletes the shop snapshot), 24 h snapshot TTL, `/shop` early-return, no secrets/third-party URLs in workers or offline shells, manifest id/start/scope pinned, header last-match-wins pinned (`tests/pwa-config.test.ts`).
- **Copy/claims:** 52 copy tests (AR/FR parity, banned terms, CTA lengths, claim rules) + contrast tests; no "one tap to 300", no guaranteed delivery, Cloud-off copy is explicit in the lane design.

---

## 5. Standards smell baseline (judgement calls, not violations)

| Smell | Where | Note |
| --- | --- | --- |
| Duplicated Code | `requireActor` helper ×5 (S-P3-1); CSV headers ×2 (S-P3-2) | Extract a shared guard seam and one CSV contract. |
| Speculative Generality | `requireAdmin` alias, `getLegacyOwnerSettings`, `isLegacyShopSession` | One-release compatibility shims that no caller uses; delete with the cutover notes. |
| Primitive Obsession | `isStaffRole(x) ? x : "counter"` repeated at every guard boundary | Normalize once in `requireStaff` and return a `StaffRole` (the type exists). |
| Data Clumps | `{ actorStaffId, actorLabel, role }` passed around messaging actions | Fine as a type; just centralize creation. |
| Middle Man | `lib/actions/*` thin wrappers over `lib/notifications/messaging/*` | Intentional and good (auth/audit boundary); keep. |

`codebase-design` verdict: the messaging engine (`worker.ts` port + `queue.ts` adapter + fake providers), the claim transaction seam and `lib/auth/guard.ts` are genuinely deep modules. The weakest seams are the duplicated action-guard wrappers and the settings/CSV contracts — improve, don't restructure.

---

## 6. Evidence log (read-only)

### 6.1 Commands run (from `D:\fakarni`, HEAD `80af899` + working tree)

```
pnpm typecheck        → exit 0 (tsc --noEmit, zero errors repo-wide, 13:0x UTC)
pnpm test             → exit 1: Test Files 2 failed | 26 passed (28); Tests 2 failed | 587 passed (589)
                         FAIL tests/segments-db.test.ts ("only includes test rows when the dev flag is on")
                         FAIL tests/staff-db.test.ts ("founding_owner_missing", concurrent first logins)
pnpm exec vitest run tests/staff-db.test.ts tests/segments-db.test.ts
                      → staff-db 6/6 pass; segments-db 25/28 (3 failures while the shared DB holds rows)
git diff / git ls-files --others --exclude-standard   → 35 modified tracked, 76 untracked
```

Test failures are caused by the shared, non-hermetic `fakarni_test` database (B-P1-2), not by the assertions being wrong: the same staff-db test passes in isolation, and the segments failures change count whenever another agent's run leaves rows.

### 6.2 Build

`pnpm build` was **not** re-run during this review to avoid disturbing the shared `next dev` server (:3000, QA/E14 in use). Build evidence available:
- `.next/BUILD_ID = GxuU0Gvgp6wlhCoUBYfJT`, written 2026-12-14 13:49 local (after E14's perf run at 12:49Z), i.e. the dirty integration tree **does** build.
- QA-RUN-2 ran a production server against build `pP8zIlOG5mCYs_kljMuax` on :3003 (`qa-run-2-results.json` ENV3), with `/api/health` 200.
- Per QA §0, neither is a clean RC artifact; re-run `pnpm build` from a clean HEAD.

### 6.3 Runtime QA evidence (not produced by this review)

- QA-RUN-1 (`7578df3`): 115 pass / 25 fail / 2 info, B1/B2/B4/B6 fixed after recheck; B5 resolved by the lead's scope decision.
- QA-RUN-2 evidence (`qa-run-2-results.json`, HEAD `80af899`, build `pP8…`): 130 pass / 10 fail / 5 info. Failures used here: `A7` security 500, `A8` no logout, `A9` device id literal appears in team HTML (the `fakarni_shop_device` value is rendered as a form value — treat as P3 privacy note, not a credential), `R-ZOOM-ar/fr` 250 px overflow, `D2` deep-link harness timeout (disabled-CTA artefact, not a product defect), `I2/I5` expected isolation negatives. `.tmp` screenshots remain untracked.
- E14 after-artifact: `docs/audit/V2-1/perf/claim-e14-after.md` (untracked) — JS 162.6 KiB, TBT 883/716 ms, LCP/CLS pass, 0 third-party, Lighthouse not installed.
- PERF.md §4.2: SW scope `/shop` decision approved by lead; ADR/D5 update outstanding.

---

## 7. Release recommendation

**NO-GO now. Conditional GO** when all of the following are true on a **frozen, committed RC SHA** (no dirty tree; QA §0), and re-verified independently:

1. **P1-1:** CI fails (not skips) without the isolated test DB; `pnpm test` and the claim/auth/axe E2E run green twice consecutively on that branch; Lighthouse job enabled and streaming an artifact.
2. **P1-2:** claim budget measured with 5-run median Lighthouse: ≥95, JS ≤ budget (162.6 KiB → work the E14 levers: Noto weight subset, remaining error-boundary chunks), TBT/INP proxy inside budget.
3. **P1-3:** `/shop/settings/security` reproduced/fixed on the RC build; owner PIN change + recovery story demonstrably works or is formally de-scoped by the owner in writing.
4. **P1-4:** test DB is per-run isolated (Neon branch), suites hermetic, and the role×action 403+audit matrix green in CI.
5. **P2s closed or explicitly waived (default zero):** recovery honesty (B-P2-1), export test rows (B-P2-2), cron cadence (B-P2-3), 200 % overflow (B-P2-4), logout (B-P2-5), positive cross-app session test (B-P2-6), unguarded `getLegacyOwnerSettings` (S-P2-1), transactional audit (S-P2-2), boundary lint (S-P2-3).
6. **Checkpoint hygiene:** delete `.tmp-*` (S-P3-4), commit the untracked tests/docs/evidence, update ADR 0008/D5 SW scope + OBSERVABILITY instrumentation status + PERF numbers (B-P3-1/B-P3-7), and write `QA-RUN-2.md`.
7. **Owner sign-off** on the live loop and the launch gates in QA §11 (no open P0/P1/P2; visual baselines approved; restore drill executed).

Would I let the *code* ship? The auth, claim and messaging cores are launch-quality. What I would not do is call this launch "proven" from the current CI/QA evidence: the gate that is supposed to prove it is skipping the tests, the performance number misses budget, and two owner-facing promises (recovery code, security page) are broken or unverifiable in the recorded run. Fix the evidence chain and the small set of P2s, then this is a credible v2.1 launch.

---

## Appendix A — Ordered fix list (owner handoff)

| # | Severity | Item | Primary files |
| --- | --- | --- | --- |
| 1 | P1 | CI must run isolated-DB tests + claim E2E + Lighthouse; no DB-less skip on RC | `.github/workflows/ci.yml`, `tests/e2e/support/test-db.ts`, `.env.test` strategy |
| 2 | P1 | Claim JS/TBT budget + Lighthouse measurement | error boundaries/fonts, `docs/audit/V2-1/perf/` |
| 3 | P1 | `/shop/settings/security` 500 re-verify/fix | `app/(shop)/shop/(protected)/settings/security/page.tsx`, `components/owner/settings-security.tsx` |
| 4 | P1 | Per-run isolated test DB (Neon branch) | `tests/segments-db.test.ts`, `tests/staff-db.test.ts`, `tests/rbac-actions.test.ts` |
| 5 | P2 | Owner recovery code + `/shop/recover` (or de-scope + remove misleading UI) | `lib/actions/setup.ts`, `lib/auth/staff.ts`, schema, security settings, docs 05/06 |
| 6 | P2 | Export route test rows / shared CSV contract | `app/api/export/contacts/route.ts`, `lib/db/queries/segments.ts` |
| 7 | P2 | Handlers tests: webhook/funnel/health/export | `tests/` |
| 8 | P2 | 200 % login layout + logout affordance | `components/owner/staff-login.tsx`, `pin-pad.tsx`, `more` page |
| 9 | P2 | Transactional audit + delete dead secret-returning action | `lib/actions/campaigns.ts`, `lib/actions/auth.ts` |
| 10 | P2 | Boundary lint + cross-app positive E2E | `eslint.config.mjs`, `tests/e2e/` |
| 11 | P2 | Cron cadence 5 min (or record deviation) | `.github/workflows/cron.yml`, `08-messaging-engine.md` |
| 12 | P3 | Docs drift, `.tmp-*` cleanup, stale comments, undo/cancel edge cases, cid fix | see §1–§2 |

## Appendix B — Findings not reproduced / limitations of this review

- The `/shop/settings/security` 500 and the 250 px 200 % overflow are **QA-RUN-2 evidence** (build `pP8…`, earlier than the current tree). I could not re-drive them read-only: `/shop` requires a PIN and I deliberately did not mint a session or write to the dev DB. Treat them as "verify on RC; if still reproducible they are P1/P2 respectively".
- No red-capable loop could be built for browser/runtime behaviour without auth or a production build of my own (diagnosing-bugs Phase 1 limitation); the report states the exact commands another agent can run.
- The repo-wide `pnpm test` result depends on the shared DB state at the moment of the run; the failing-then-passing staff-db test is the proof of non-determinism.
- `triage` and `retro` skills were not invocable in this session; their outputs (labels/retro checklist) were substituted with the ordered tables above.

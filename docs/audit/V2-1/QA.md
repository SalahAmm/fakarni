# Fakarni v2.1 — QA strategy, matrix and release gate

- Status: accepted for implementation · Owner: Q1 (QA lead) · Date: 2026-12-14 (Africa/Algiers)
- Branch: `feat/v2-1-production` · Basis: ADRs 0008–0011, specs `docs/design/v2-1/01`–`08`; `09-copy.md` pending.
- Scope: plans, gates, acceptance. No source edits here. Execution artifacts live in `tests/e2e/**`, `tests/visual/**`, CI and `docs/audit/V2-1/`.
- Supersedes `docs/audit/V2-QA.md` gates (94≠95, no E2E). The v2 report is a baseline only.

## 0. Evidence-from-HEAD (binds every claim)

1. Evidence = command + branch + commit SHA + artifact (JUnit XML, Playwright trace/video, screenshot, axe JSON, Lighthouse JSON) produced from a **clean, committed HEAD**. Dirty worktree, stash, hand-picked run or an older build is advisory, never acceptance.
2. Re-measure after every rebase; a new SHA invalidates prior numbers. No evidence is inherited from `docs/audit/*` or `docs/screenshots/*`.
3. Screenshots are the agreed matrix, not best-of. Lighthouse = 5 runs, median, production build. No perf claim without `next build` + `next start`.
4. No number enters a release note without its artifact path; no test row/phone/token in any artifact.

## 1. Current readiness — snapshot, not a QA candidate

Snapshot 2026-12-14 07:2x UTC, HEAD `b61a39c` + 54 uncommitted paths. Re-check before scheduling any run.

| Gate | Evidence now | Blocker | Owner |
|---|---|---|---|
| build/typecheck/lint | build fails (module-not-found into removed `app/[locale]/admin/(protected)/actions`); 75 TS errors; 2 lint errors (`tests/e2e/support/fixtures.ts` hooks rule) | E1 move mid-flight (`(protected)/(protected)`, deleted `fonts`) | E1 |
| `pnpm test` | green: 5 files, 106 tests, 1.9 s | no claim/staff/messaging/segment tests yet | feature agents |
| Playwright | no `playwright.config.ts`, no specs; only `tests/e2e/support/{env,fixtures,test-db}.ts` + `global-setup.ts` | harness partial | E10 |
| CI | `.github/workflows/ci.yml` = drift, typecheck, lint, test, build | no E2E/axe/visual/Lighthouse job, no test DB | E10 |
| test DB | `.env.test` → `fakarni_test` on the **same Neon endpoint** as dev (`fakarni_dev`) and prod (`neondb`) | not branch-isolated | E10/E2 |
| `/api/health` | asserts only 4 legacy tables (`outcomes`, `promises`, `reminder_plans`, `whatsapp_outbox`) | readiness would lie for staff/campaign/delivery tables | E8 |
| no-real-send | no fake/test-mode implementation behind the channel seam (`lib/notifications/channels/*`, `lib/push/webpush.ts`) | only E2E host abort exists | E4 |
| copy deck | `09-copy.md` absent | parity/claims gate blocked | copywriter |
| perf tooling | no Lighthouse/`@lhci/cli` dependency | gate not runnable | E10/E9 |

## 2. Test pyramid and ownership

| Layer | Tool / scope | Target | Author | Gate |
|---|---|---|---|---|
| L1 unit, no DB | Vitest: claim resolver/phone, PIN+role+session versioning, AST→parameterized SQL, exclusion buckets, quiet/cap/consent gates, lease/idempotency math, copy parity | ≥90% lines on `lib/domain/**`, `lib/auth/pin.ts`, `lib/security/**`; every P1 fix adds a regression test | feature agents | PR |
| L2 integration, test DB | Server Actions with real SQL: role×action 403 + audit, counts=list agreement, worker lease, migration idempotency | every action and query builder touched by specs | E3/E4/E5/E7 + Q1 cross-cutting | PR |
| L3 E2E, prod build | Playwright journeys on both apps, AR/FR, offline, both engines | ~35 acceptance specs | Q1 authors acceptance+smoke; module specs by E1/E3/E4/E5/E6/E7; config by E10 | PR + main |
| L4 a11y | `@axe-core/playwright` on every settled route state | 0 serious/critical, AR+FR × light/dark | Q1 | PR |
| L5 visual | agreed baselines 390/320/430 × AR/FR × themes | diffs approved | Q1 baselines; route owners fix | PR |
| L6 perf | Lighthouse CI on `/ar/claim`, `/fr/claim`; owner INP via E2E marks | ≥95, LCP ≤2.0 s, CLS ≤0.05, INP ≤200 ms | E9 measures, Q1 verifies | main + RC |
| L7 manual | real devices, camera, WhatsApp popup, radio, load, restore | matrix below + zero P1/P2 | Q1 + owner | RC only |

## 3. Tooling decisions

- **Projects:** `chromium-m390` (Pixel 7), `chromium-320` (320×568 DPR2), `chromium-430`, `webkit-i390` (iPhone 13), `webkit-320` (SE), `chromium-desktop-1280`; AR/FR contexts, light/dark via `colorScheme`, `hasTouch`/`isMobile` on phones, `reducedMotion:'reduce'` except the motion spec.
- **WebKit ≠ iOS.** Installed/standalone, keyboard, camera, popup/WhatsApp and push are manual gates; WebKit covers engine + layout only.
- Serve `next build && next start` on `127.0.0.1:3100` (Playwright `webServer`); never `next dev`; `reuseExistingServer:false` in CI. `--workers=4`, 0 PR retries, trace/video `retain-on-failure`, JUnit reporter. Quarantine a spec after 2 flakes in 10 runs; owner fixes or Q1 rewrites within 2 days (a quarantined acceptance spec is a gate failure, not a skip).
- **axe:** tags wcag2a/aa/21aa/22aa; fail on serious+critical; one scan per settled state (no mid-animation).
- **Visual:** baselines generated *and* compared in `mcr.microsoft.com/playwright:v1.65.2-noble` only (font parity); mask QR/token/clocks/staff names; `maxDiffPixelRatio:0.001`, `animations:'disabled'`; baseline changed only by Q1 in a reviewed commit with before/after.
- **200% text:** root font-size 200% + browser zoom 200%; assert `scrollWidth === clientWidth` and no clipped CTA/save.
- **Lighthouse:** `@lhci/cli`, mobile preset, budget assertions incl. zero third-party requests and claim JS ≤ React/Next floor (~110 KB gzip) + island ≤6 KB.

## 4. Isolated test DB and fixtures

- **A Neon branch per CI run** (`e2e-<sha>`, created from migration head, deleted after); `.env.test` may point at a local branch, never at production. No CI job may write to the production branch or project.
- **Hard guard:** fixture asserts `current_database()` ∈ `test|e2e|ci` **and** host/project ≠ production; refuse otherwise (extend `tests/e2e/support/env.ts`; `fixtures.ts` already aborts non-loopback hosts).
- `globalSetup` migrates + seeds settings/founding owner/manager/counter/staff devices/5 templates; specs seed own rows with a `qa_<runid>_` phone namespace; no cross-spec dependencies; `TRUNCATE` only in globalSetup, never during parallel run.
- Determinism: pinned `Africa/Algiers`, fixed clock for quiet/cap/schedule; DB times relative to `now()`; no `Date.now()` assertions; committed seed fixtures: 10k customers (filter load), 500-recipient campaign (worker), 12-month outcomes (insights).
- Test rows (`is_test`) excluded from queues, metrics, exports and campaigns; cleanup of `qa_` rows per worker.

## 5. No real WhatsApp / push — ever

- Transport seam `MESSAGING_TRANSPORT=fake`: fake Cloud (records request, returns accepted id; simulates 4xx/429/5xx/timeout), fake push (404/410), fake webhook sender (HMAC-signed), fake `wa.me` (`window.open` intercepted).
- CI env: `whatsappCloudEnabled=false`, **no** `WHATSAPP_*`/`VAPID_*` secrets, dummy `CRON_SECRET`; drain via test-only cron call with the fake transport, never a schedule.
- Proof per run: fake outbox count = expected, DB `sent` count = 0 for gated rows, zero external navigations (`wa.me`, graph.facebook.com), manual handoff asserts the prefilled URL only; a provider secret present in test env fails the run loudly.

## 6. Device / browser / manual matrix

| Target | Automated | Manual |
|---|---|---|
| iPhone Safari installed/standalone (iOS 17/18) | WebKit 390 layout, manifest, icons | install name «MyLife VIP», push inside gesture, relaunch, input no-zoom |
| iPhone Safari tab | WebKit 390 + keyboard layout | keyboard/sticky CTA, 200% text, safe areas |
| Android Chrome 390/430 installed | Chromium emulation | install, notification, back button, camera |
| Desktop Chrome/Safari/Firefox 1280 | Chromium desktop smoke | Safari pass; shop has no desktop dashboard |
| 320 / 390 / 430 | visual + overflow assertions | 320 real device: labels ≤9 chars, sticky CTA, 2×2 grid ≥56 px |
| AR / FR | every route (`lang`/`dir`, `bdi` phones/times, FR wrap) | copy read by owner |
| light / dark | screenshots | camera overlay contrast, QR print stays white-on-white |
| 200% text / 400% zoom | overflow + clip assertions | icon-only tabs, no hidden save |
| offline / slow 4G / CPU 4× | `context.setOffline`, CDP throttle | pass read-only snapshot, shop writes disabled with reason, skeletons not empty states |
| camera granted/denied/unavailable | Chromium fake media happy path | denied/no torch: manual phone search above the fold, one retry |
| WhatsApp handoff installed/none/popup blocked | popup-block stub | confirm survives lock, copy fallback, no lost «بعثت؟» |
| two installs + old shortcut + old SW | SW scope/cache assertions, 307 checks | old admin shortcut lands on PIN wall, two distinct icons |
| push denied/unsupported, in-app browsers | — | pass renders, `install.inApp`/`reminder.unsupported`, no staff push names |

## 7. Top 25 edge cases (spec-grounded)

| # | Case | Expected | Spec |
|---|---|---|---|
| 1 | Double submit / rapid tap | one voucher, same token, CTA busy+disabled, no duplicate plans | 01 §6 |
| 2 | Active voucher, second device / reused phone | same card; name and voucher untouched | 01 §6 |
| 3 | Expired unused | `reissued:true`, new token+plans, no `/claim`↔`/card` loop | 01 §6, §8 |
| 4 | Used gift | `gift_used` + usedNote + WhatsApp CTA, never a second voucher | 01 §6 |
| 5 | Soft-deleted + rotated token | new token, `reactivated`; old token → `cardGone`, no old data | 01 §6 |
| 6 | Rate limit 3/h/phone | `retryIn` from server seconds, input kept; DB error fails open + log | 01 §6 |
| 7 | Offline / lost response / bfcache | `errOffline`, values kept, no navigation; `pageshow` resets pending; idempotent | 01 §5, §12 |
| 8 | Consent untouched | absence, not `false`; reminder opt-in offered on success | 01 §4 |
| 9 | Invite expired/used/replayed | generic failure, rate-limited, owner reissues; atomic consume | 06 §3, 05 §9 |
| 10 | Staff deactivated / PIN changed mid-session | next action fails guard, neutral message, no stale render | 06 |
| 11 | Lost staff phone; owner lost PIN+code | device revoke kills session; recovery = printed code or operator CLI only | 06 §5 |
| 12 | Recovery code reuse | single use, rotates all sessions, new PIN, rate-limited | 05 §9 |
| 13 | Counter reaches Messages/settings/export/Cloud/kill | server 403 + audit actor, no UI hint, denial event; missing guard = P1 | 02 §9, 06 |
| 14 | Old shortcuts / two installs / old SW | `/admin*` 307 → PIN wall; two manifests; customer SW never caches `/shop`; legacy caches purged | 05 §6, §7, §13 |
| 15 | Handoff popup blocked; lock mid-handoff | in-app sheet + copy, no `location.assign`; lock suspended only while pending; 30 min → «عاود», never "sent" | 02 §10 |
| 16 | Two devices, one queue task | 10-min lease; second sees «عند {staff}»; no duplicate send | 02 §10 |
| 17 | Select-all preview | selected/excluded/sendable + bucket reasons; count re-checked server-side | 07 §6, 03 |
| 18 | Opt-out between review and send | row skipped `opted_out`, others continue, counters update; STOP cancels remaining marketing | 03, 08 |
| 19 | 0 results; tampered AST; back/forward | named empty state + clear; reject unknown field/>10 rules/>3 groups; no PII in URL/logs | 07 §10, §11 |
| 20 | Campaign 0 or 1 recipient | 0 sendable refuses with bucket breakdown; 1 still review + hold-to-send | 08 |
| 21 | Cloud accepted, no webhook | «ما عندناش تأكيد» forever, never auto-delivered; HMAC + replay rejected | 08 |
| 22 | Send-now at 21:30 / quiet conflict | refused in place → schedule 09:00; re-clamped at dispatch, never late | 08 |
| 23 | Frequency cap 14 d, loop guard, daily cap | excluded at preview and skipped at dispatch; cap pauses with reason | 08 |
| 24 | Retry/cancel/duplicate worker | retry failed only (never sent/delivered/read), cancel pending only, lease+unique key → one send, restart resumes | 08 |
| 25 | Test-to-self; template rejected after approval | first Cloud send blocked until test; rejected/re-categorised blocks with Meta reason; test row excluded | 03, 08 |

## 8. Security checks

- RBAC matrix, table-driven: every Server Action × {anonymous, counter, manager, owner, deactivated, bumped `pin_version`/`session_version`} → expected 403/success **and** audit row with actor. A missing guard is P1.
- Cookie scope/audience: `fakarni_shop` (path `/shop`, Strict) never sent on customer routes, `fakarni_customer` never opens shop, legacy `fakarni_admin` cleared and never trusted for role; revocation immediate.
- Zod on every action; AST parameterized (injection corpus); `next` accepts `/shop/*` only; webhook HMAC + replay window; rate limits (claim 3/h/phone, 600/h/IP, login 5/15 min, invite/recover); no UI PIN-reset backdoor (grep).
- Secrets/PII: no secret in public settings, manifests or built client bundles (grep `pin_hash|SESSION_SECRET|WHATSAPP_` in `.next/static`); no PII in `system_errors`, logs, push bodies, lock screen, URLs; export/delete verified.
- Headers asserted per route (CSP, HSTS, XCTO, frame-ancestors); zero third-party requests on every route; `pnpm audit`, lockfile pinning and secret scan in CI; cross-app assertions (0 owner-cookie requests on customer routes, 0 `/shop` links in customer HTML/manifest).

## 9. Load, migration and restore

- Load (`tests/load/`, pre-RC only): claim 20 rps/5 min on 10k seed → action p95 ≤800 ms, 0 duplicate vouchers, 5xx <0.1%; filter count/list 50 rps → count p95 <500 ms, list <300 ms with `EXPLAIN` using indexes for the top 5 segments; campaign 500 rows × 2 workers × 3 ticks → exactly 500 sends, 0 dupes; webhook 100 rps signed. Archive in `docs/audit/V2-1/LOAD.md` with SHA.
- Migration lint: additive only — no `DROP TABLE/COLUMN`, destructive `ALTER TYPE`, or `UPDATE` without `WHERE`; expand/contract; previous app version must run on the new schema (deploy-order test); drift gate green; founding-owner backfill idempotent on re-run.
- Backup/restore drill before launch: fresh PITR + encrypted `pg_dump`; restore into a scratch branch, migrate, run smoke E2E + row counts + `/api/health`; RPO/RTO recorded. Rollback rehearsal on a copy (Vercel rollback + forward-fix); 307s stay valid; **no production reset, no agent-run production migration**.

## 10. Bug severity, triage and fix loop

| Sev | Definition (examples) | Gate |
|---|---|---|
| P0 | data loss/corruption, security breach, cross-app leak, real WhatsApp/push from CI, claim/scan dead, prod down | stop everything; fix+verify ≤24 h; incident note |
| P1 | core loop or role/consent violation: valid claim fails, missing staff guard, scan/outcome broken, send without consent/quiet/cap, health lies, migration drift, Lighthouse <90 | blocks RC and launch |
| P2 | required spec behavior on an edge path or required viewport: reissue loop, handoff confirm lost, count mismatch, axe serious, 320/430/dark/FR break, misleading delivery label | blocks launch unless owner signs a written waiver in the release issue (default zero) |
| P3/P4 | cosmetic/typo with no claim risk; polish/idea | backlog |

Every bug = GitHub Issue (`SalahAmm/fakarni`) with canonical label + severity, spec §, env/SHA, repro, expected/actual and an artifact; `needs-triage`→`ready-for-agent` within one business day and assigned by scope (E1 platform, E2 data, E3 auth, E4 messaging, E5 filters, E6 claim, E7 owner backend, E8 ops, E9 perf, E10 harness, D4 visuals, copywriter copy). Fix loop: failing spec first (red on HEAD) → fix → spec + full suite + acceptance spec green on the same SHA → Q1 reruns independently from a clean checkout. "Fixed" only with an artifact; regressions reopen. Triage daily 09:30 Algiers; fix-freeze after RC accepts only P0/P1.

## 11. Release acceptance (all true at the RC SHA)

1. Clean HEAD: typecheck, lint, drift, build green; unit+integration green including coverage gates.
2. E2E green twice consecutively on Chromium+WebKit projects, 0 quarantined acceptance spec, traces retained.
3. axe 0 serious/critical across route × AR/FR × light/dark.
4. Visual baselines approved at 320/390/430, AR/FR, light/dark, regenerated from the RC build.
5. Lighthouse ≥95 + LCP ≤2.0 s + CLS ≤0.05 + INP ≤200 ms + claim JS budget + zero third-party requests.
6. Security checklist complete: RBAC matrix 0 unauthorized successes, no secret/PII leak, no backdoor.
7. Load targets met; migration rehearsal + restore drill passed on a copy; `/api/health` covers v2.1 tables.
8. No-real-send proof: fake providers only, outbox assertions, no provider secret in logs/artifacts.
9. Device matrix signed by the owner on real hardware (two installs, old shortcut, popup-block, camera denied, handoff, offline).
10. Kill switch proven in staging; manual batch cap 20 proven; Cloud gates block without consent/template/cap.
11. Owner sign-off on the live loop; launch/rollback steps rehearsed in the runbook; **zero open P0/P1/P2**, every artifact path in the release issue. Launch is a gate, not a push.

Dependencies: E1 green build → Q1 acceptance specs; E10 harness/config/CI; E2 schema; E3 guards; E4 fake transport; copy deck `09-copy.md`. Until then this doc is the plan, and §1 is a snapshot — not acceptance.

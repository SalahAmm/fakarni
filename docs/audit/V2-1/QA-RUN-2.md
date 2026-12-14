# QA Run 2 — owner auth / staff sessions (E3) on the v2.1 production build

**Date:** 2026-12-14 · **Run window (final valid pass):** 13:06:39–13:07:58 UTC (14:06–14:07 Africa/Casablanca)
**Branch:** `feat/v2-1-production` @ `80af899` (`80af89910067cd186ba5e0d91e9f9c1e94fa2ac7`, “integration checkpoint”)
**Working tree:** dirty (111 entries) — E13–E18 + design-qa were editing in parallel; this is a **pinned-build snapshot**, not a release gate
**Target:** `http://127.0.0.1:3003` — `next start` production build, **BUILD_ID `GxuU0Gvgp6wlhCoUBYfJT`** (built 13:49:54 local; E14-perf confirmed no further build during the run)
**DB:** `fakarni_dev` (migrations through `0005`; `/api/health` → `{"ok":true,"db":true,"schema":true}`)
**Report owner:** qa-runner-2 (task-24) · **No source edits were made by this run.**

> **Read-only + one allowed mutation.** This pass made exactly two owner logins with the dev setup PIN `123456` (main session + deep-link session): that created two `staff_devices` rows and two `staff.login` audit rows — nothing else. No invite was created, no claim submitted, no WhatsApp/push sent, no settings changed, no production system touched. All other requests were GET/HEAD. The only cross-environment DB access was a **read-only identity probe** of production `neondb` and `fakarni_test`.

---

## 1. Verdict

| Metric | Main run (`qa-run-2-results.json`) | With corrected DB recheck¹ |
| --- | --- | --- |
| Checks | **155** | 155 |
| Pass | **139** | **140** |
| Fail | **8** | **7** |
| Info | 8 | 8 |
| `/shop/login` render matrix (2 engines × 320/390 × light/dark × AR/FR) | **16 / 16** | 16 / 16 |
| Keypad order 1-2-3 (AR **and** FR, both engines, both widths) | **16 / 16** | 16 / 16 |
| Axe critical+serious clean | **18 / 18** page runs | 18 / 18 |
| Console/page errors (gated) | **0** on login matrix and authenticated pages² | 0 |
| Login → `/shop` with the dev PIN | **PASS (200)** | PASS |
| Cookie/flag contract (`fakarni_shop`) | **PASS** | PASS |
| Cross-app isolation (7 checks) | **7 / 7** | 7 / 7 |
| Lock for customer | **3 / 3** | 3 / 3 |
| Deep-link return (`/shop/messages → login → back`) | **FAIL** (B2) | FAIL |
| Owner CSV export via `/api/export/contacts` | **FAIL 401** (B1) | FAIL |
| 200% text reflow on `/shop/login` | **FAIL** (B3) | FAIL |

¹ `DB2` in the main run is a **false negative**: it reads the “latest 12 audit rows” snapshot, and after the final login the 08:22 migration row fell out of that window. `evidence/_qa2-db-recheck.mjs` queries the row directly and passes (`qa-run-2-db-recheck.json`).
² The only console error seen is `401` for the prefetched owner CSV link on `/shop/more` — the same defect as B1, reported once.

**Verdict: PASS for the owner-auth core** (login, staff PIN, keypad order, cookie contract, gate/redirects, cross-app isolation, lock, Team/invite UI, axe, 320/390 + AR/FR + light/dark). **Three defects block a clean owner-auth sign-off**: owner CSV export is dead (B1), deep links lose their target (B2), and the PIN-entry screen breaks reflow at 200% text (B3). Logout has no UI affordance (B4, P3).

---

## 2. Environment & safety verification

| ID | Check | Result | Detail |
| --- | --- | --- | --- |
| ENV1 | Production `neondb` untouched (before/after, read-only) | **PASS** | `staff`/`staff_devices`/`system_errors` tables absent; `settings.session_version=1` before **and** after the run. Zero production mutation. |
| ENV2 | `fakarni_test` untouched | **INFO** | `has_staff=true` (integration-test residue), `session_version=1` unchanged; not the serving DB. |
| ENV6 | Serving DB is `fakarni_dev` (not prod/test) | **PASS** | The login’s device row `2878ab2a-…` landed in `fakarni_dev`; Home shows the dev shop `ماي لايف ماتريس`. |
| ENV4 | Served build is coherent (chunks own the build) | **PASS** | Production build `GxuU0Gvgp6wlhCoUBYfJT`; first 4 JS chunks 200 `application/javascript`. |
| ENV8 | BUILD_ID stable for the whole run | **PASS** | `GxuU0Gvgp6wlhCoUBYfJT` at start and end. |

**Environment caveats (important for whoever re-runs this):**

1. `.env.production.local` points `DATABASE_URL` at the **production `neondb`** database. A plain `pnpm start` therefore serves the production DB. This QA server was started with `DATABASE_URL[,_UNPOOLED]` + `SESSION_SECRET` injected from `.env.local` (fakarni_dev, dev secret). E14-perf independently hit the same trap for their claim perf probes. **Recommendation (ops, out of scope for this run): a documented local-start wrapper or an env guard that refuses production DB for local `next start`.**
2. Port 3002 was a production-mode server started **before** the 13:38/13:49 builds. It served a stale mixture: `500 text/plain` on new chunks, owner error boundary on `/shop`. Do not QA against 3002 without restarting it after a build.
3. A first pass at 12:47Z was **invalidated**: a concurrent `next build` replaced `.next` mid-run (`ChunkLoadError`, missing client-reference manifest for `/shop/settings/security`). That produced spurious 500s/console noise — re-run against a pinned build fixes them. The final run’s `ENV8` check now fails such a run instead of quietly mixing builds.
4. The shared localhost login limiter keys on staff+client IP. Earlier QA logins exhausted the 5-attempt window; the rate-limited state was captured (screenshot `evidence/screenshots/run2-login-rate-limited-ar-390-light.jpg`, body includes `جربتي بزاف. عاود بعد 15 دقيقة.` and the page stays on `/shop/login`). Successful-login flows in the final pass send `X-Forwarded-For: 203.0.113.7` (documented QA client IP; production arrives via Vercel with real XFF) so the limiter identity was clean. `RATE1` in the final JSON is an INFO from a harness ordering bug, not an app result.

---

## 3. Login, session and cookie contract (L)

| ID | Check | Result | Evidence |
| --- | --- | --- | --- |
| L1 | `/shop/login` 200, keypad island hydrated | PASS | `status=200`, hydration probe moved the PIN status pill |
| L2 | Submit gating: disabled at 0/3 digits, enabled at 6 | PASS | `disabled@0=true`, `@3=true`, `@6=false`, dots `6 / 6` |
| L3 | PIN `123456` → `/shop` | PASS | **`http://127.0.0.1:3003/shop` 200**; POST 200; no error boundary |
| L4 | Owner Home renders, no customer claim copy | PASS | tabs `اليوم/الزوار/الرسائل/المزيد`; no claim h1/CTA/consent strings; no error copy |
| L5 | `fakarni_shop` flags | PASS | `Path=/shop`, `HttpOnly=true`, `SameSite=Strict`, `Secure=true` (production build), TTL ≈ **12 h**, JWT 3 segments, claims `role=owner,pv=1,sv=2,iss=fakarni,aud=fakarni-shop` |
| L6 | `fakarni_shop_device` | PASS | `Path=/shop`, `HttpOnly=true`, `SameSite=Strict` |
| L7 | Legacy `fakarni_admin` after login | PASS | absent (cleared/never set) |
| L8 | `document.cookie` cannot read the session | PASS | `""` |
| L9 | Live session skips the gate | PASS | `/shop/login` → `/shop` |
| L10 | DB side effects of login | PASS | `staff.last_login_at=2026-12-14 13:07:24.721Z`, device `2878ab2a-…` unrevoked, `staff.login` audit row written |

**Migration context.** `staff.legacy_owner.migrated` audit exists at **`2026-12-14 08:22:01.429Z`**; `settings.session_version` was bumped `1 → 2`; the founding Owner is `المالك` (`role=owner, active=true, session_version=2, pin_version=1`). An initial read-only probe early in this run still showed `staff=[]` / `session_version=1`, so the lazy owner migration happened *during* the QA window by a concurrent session — the pre-staff legacy PIN-pad screen is therefore no longer observable on this DB. **The legacy `123456` PIN still authenticates through the migrated staff path** (L3), which is the migration acceptance that matters.

---

## 4. `/shop/login` render matrix + keypad order (K/R)

16 cells = Chromium 1255 / WebKit 2388 × 320×568 / 390×844 × light/dark × AR/FR. All 16: status 200, correct `lang`/`dir`, `h1` = `دخول المحل` (AR) / `Connexion boutique` (FR), 10 digit keys + erase + submit, owner card preselected with role label, “remember this phone” label, shop manifest only (`/shop.webmanifest`, no customer manifest), **zero horizontal overflow**, **zero console/page errors**, **axe critical/serious 0**.

**Keypad order (the old QA finding “AR mirrored 3-2-1”) is fixed.** Runtime geometry shows digits left→right in every row in both directions, e.g. AR 390 light Chromium:

| Row | x positions (px) | y |
| --- | --- | --- |
| `1-2-3` | 74, 160, 246 | 430 |
| `4-5-6` | 74, 160, 246 | 512 |
| `7-8-9` | 74, 160, 246 | 594 |
| erase-`0`-`دخول` | 74, 160, 246 | — |

DOM order is `1234567890`; the digits grid carries `dir="ltr"`; static assertion also passes for `components/owner/staff-login.tsx` **and** `components/owner/pin-pad.tsx` (the legacy pad, for a pre-staff DB). The lock variant (`?locked=1`) renders the lock reason `قفلتها بيدك.` correctly.

**Limitation:** the shop has a single active staff (owner), so the member *list* and “ماشي أنا؟” path are not exercised; creating a second staff requires an invite (not safe in this read-only pass). This is the documented single-member-preselected behaviour, not a failure.

## 5. Authenticated owner surfaces (A)

| ID | Check | Result | Evidence |
| --- | --- | --- | --- |
| A1 | `/shop` Home 200, owner content, no claim copy | PASS | counters, next-action card, onboarding banner render; axe clean |
| A2 | `/shop/messages` (manager+) 200 | PASS | playbooks/campaigns surface renders |
| A3 | `/shop/team` 200, invite UI renders | PASS | invite title “زيد صاحبك”, CTA “اعمل دعوة”, role `<select>`; **not submitted** (`staff_invites` stayed 0) |
| A4 | Role labels | PASS | `المالك / مسؤول / كاشير` (AR) and `Propriétaire / Responsable / Vendeur` (FR) present; axe clean |
| A5 | FR team page (shop language is a preference cookie) | PASS | `lang=fr`, invite CTA `Créer l'invitation`, role `Propriétaire` |
| A5b | Team at 200% text | PASS | 0 px horizontal overflow (contrast: login fails this, B3) |
| A6 | `/shop/more` 200 | PASS | lock affordance, owner-only Team link, language toggle |
| A7 | `/shop/settings/security` 200 | PASS | change-PIN form present (earlier 500 was the mixed-build artifact, not a defect) |
| A8 | Logout / sign-out affordance | **FAIL (P3)** | `logoutAction` exists in `lib/actions/auth.ts` but **no UI wires it** on `/shop`, `/shop/more`, `/shop/team` or Settings→Security; only lock + per-device revoke are reachable |
| A9 | No secrets in rendered HTML | PASS | 7 samples: no `pin_hash`, no `SESSION_SECRET`, no `scrypt$`, no `pin_version`/`session_version`, no session JWT. Team HTML contains device-row UUIDs (React keys / “this device” marker) — by design **not credentials** (`lib/auth/session.ts`: the device cookie only reuses a row, PIN is always re-required) |
| A10 | No invite created | PASS | `staff_invites` rows = **0** before and after |
| A11 | Owner CSV export link works | **FAIL (P1)** | `/api/export/contacts` → **401** (both RSC prefetch and document navigation); `cookies applicable to /api = []` |

Screenshots: `evidence/screenshots/run2-home-ar-390-light.jpg`, `run2-team-ar-390-light.jpg`, `run2-team-fr-390-light.jpg`, `run2-more-ar-390-light.jpg`, `run2-team-200pct-fr-390.jpg`.

## 6. Cross-app isolation (I) — 7/7 pass

| ID | Check | Result |
| --- | --- | --- |
| I1 | `fakarni_shop` session on `/ar/claim` | PASS — 200 customer claim (`هديتك محجوزة 48 ساعة`); path-scoped cookie **not** sent to customer route |
| I2 | Shop session on a valid `/ar/card/<publicToken>` | PASS — 200 customer pass, **no owner console markers** |
| I3 | Shop session on an invalid card token | PASS — 404, no owner console |
| I4 | Shop session on `/start` | PASS — `/ar/claim` (customer-only, never `/shop`) |
| I5 | `fakarni_customer` (bogus) on `/shop` | PASS — 307 → `/shop/login`, console hidden, no console errors |
| I6 | `fakarni_customer` on `/shop/team` | PASS — 307 → `/shop/login` |
| I7 | Raw HTTP: real shop token on `/ar/claim`; customer cookie on `/shop` | PASS — claim 200; shop 307 login |

Also verified: `/admin`, `/ar/admin` → 307 `/shop`; `/ar/admin/login` → `/shop/login`; `/fr/admin/insights` → `/shop/insights`; `/shop/setup` after settings → 404; `/shop/login` sends `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `frame-ancestors` CSP; `next=` sanitizer drops `//evil…` and `https://…`, keeps `/shop/messages`.

## 7. Deep link and lock (D/K)

**Deep link — FAIL (B2).** `/shop/messages` unauthenticated → 307 → `http://127.0.0.1:3003/shop/login` with **no `?next=`**; the redirected document requests carry **no Referer** (all `null`); hidden form `next="/shop"`. After a valid PIN the owner lands on **`/shop`**, not `/shop/messages` (D1b/D2/D3 fail). The `next` mechanism itself works when supplied: `/shop/login?next=/shop/messages` yields hidden `next=/shop/messages` (H22) and `safeShopNext` is correct — the guard redirect simply does not preserve the requested path.

**Lock — 3/3 pass.** Header lock (`aria-label="اقفل"`) → `/shop/login?locked=1`; `fakarni_shop` cleared, `fakarni_shop_device` kept; lock copy `h1=دخول المحل`, sub=`قفلتها بيدك.`; `/shop` afterwards → `/shop/login` (session gone).

---

## 8. Top bugs (severity, repro, evidence)

### B1 — P1 — Owner CSV export is dead (401) · `app/api/export/contacts` vs `Path=/shop` cookie
**Repro:** log in as owner on a production build → `/shop/more` → tap “حمّل الزوار CSV” (link `a[href="/api/export/contacts"]`) → page navigates to `/api/export/contacts` and renders `Unauthorized` with **HTTP 401**. Also fires as a 401 prefetch on More.
**Evidence:** `A11` + `cookies.export = {linkCount:1, cookiesApplicableToApi:[], responses:[401 RSC, 401 document]}`; `evidence/screenshots/run2-more-ar-390-light.jpg`.
**Root cause:** `fakarni_shop` is `Path=/shop` by design (ADR 0008), so it is never sent to `/api/export/contacts`; `getValidAdminSettings()` therefore sees no session and returns 401. This is the only owner-auth API outside the `/shop` path.
**Fix direction:** move the export handler under the cookie scope (e.g. `/shop/api/export/…` or `/shop/export.csv`) or make it a Server Action/`/api` route with its own short-lived owner token; keep the cookie path unchanged (it is the app boundary). Add an e2e check that the More export link downloads `text/csv` with an owner session. Owner: platform/auth boundary + More (E1/E3/E7/E11).

### B2 — P2 — Shop deep links lose their target after login
**Repro:** signed out, open `http://127.0.0.1:3003/shop/messages` directly (link from WhatsApp/notification/bookmark) → redirect to `/shop/login` without `next` → enter owner PIN → land on `/shop` (not `/shop/messages`).
**Evidence:** D1b/D2/D3: login URL has no `?next=`, redirected document requests have `referer: null`, hidden `next="/shop"`; screenshot `run2-messages-deeplink-ar-390-light.jpg` (shows `/shop` after login). Contrast H22: `?next=/shop/messages` works when supplied.
**Root cause:** `requireStaffPage`/`getShopContext` redirect to bare `/shop/login` (`lib/auth/guard.ts`); the login page’s `safeShopNext(nextParam ?? refererPath)` cannot recover a top-level navigation because there is no referrer. Spec `05-separation-onboarding.md` §7/§15 expects deep links to survive the 307 and `next` to accept `/shop/*`.
**Fix direction:** append the current path/query to the login redirect (e.g. `redirect('/shop/login?next=' + encodeURIComponent(path))` in the guard/proxy), keeping `safeShopNext` authoritative; add an e2e for `/shop/messages`, `/shop/scan?token=…`, `/shop/people?filter=…`.

### B3 — P2 — `/shop/login` breaks reflow at 200% text (WCAG 1.4.4 / 1.4.10)
**Repro:** open `/shop/login` (AR or FR) at 390 px, raise text size to 200% (root font-size 200%): page gets **250 px horizontal overflow (scrollWidth 640 > 390)**; culprit is the PIN-dots row `div.mx-auto.mt-5.flex.w-fit.items-center.gap-2` — six `h-14 w-11` cells scale with rem to **88 px each + gaps = 608 px**. Keypad itself stays correctly ordered.
**Evidence:** `R-ZOOM-ar/fr` (overflow elements include the dot row and 3× `w-11` spans); screenshots `run2-login-200pct-ar-390.jpg`, `run2-login-200pct-fr-390.jpg`.
**Fix direction:** make the dot row elastic (e.g. `w-full max-w-[304px]` with `flex-1 min-w-0` cells / responsive smaller `w-8`), so 6 cells + gaps always fit the viewport at 200% text. Same pattern exists in `components/owner/pin-pad.tsx`; Owner: E3/owner UI.

### B4 — P3 — No logout/sign-out affordance
`logoutAction` (revokes the device row + clears the cookie) is implemented in `lib/actions/auth.ts` but nothing renders it; `/shop/more`, `/shop/team`, `/shop/settings/security` and `/shop` only expose lock («اقفل» / auto-lock) and per-device revoke. Users can end the session only by locking (cookie only) or revoking the device from Team (where the current device row is listed). Decide: wire logout into More/Settings→Security, or document lock + device revoke as the model and remove dead action. Owner: D2/E7/E11.

### Environment / process findings (not app defects)
- **O1 — `.env.production.local` → production DB:** a plain local `next start` talks to `neondb` (unmigrated, `session_version=1`); this run and E14 both had to inject dev env. Recommend a guard/wrapper (P2 ops risk; no source edit made here).
- **O2 — stale prod servers:** :3002 pre-dated the build and served 500/MIME-mixed chunks; always restart `next start` after a build (root cause of the earlier spurious `/shop/settings/security` 500).
- **O3 — login limiter counts successful logins and is keyed by IP:** repeated QA runs exhausted the window; the block is correct behaviour but makes shared-DB QA runs interfere. Consider a test-only limiter reset/allowlist for QA environments.
- **O4 — device UUIDs in Team HTML:** 16 device UUIDs appear as React keys / “this device” marker. Not credentials (PIN always required; session JWT is HttpOnly and absent), recorded for transparency, no action needed.

---

## 9. What held up (do not regress)

- Login gate and session cookie contract: PIN login → `/shop` 200; `Path=/shop`, `HttpOnly`, `SameSite=Strict`, `Secure` in production, 12 h, `document.cookie` blind, legacy cookie cleared, gate skipped with a live session.
- **Keypad order 1-2-3 in Arabic** — verified geometrically in AR and FR, Chromium + WebKit, 320/390, light/dark; source has `dir="ltr"` in both `staff-login.tsx` and `pin-pad.tsx`.
- Login render matrix 16/16 (no overflow, correct `lang`/`dir`/`h1`, shop manifest only, no admin links, no customer claim copy) and **axe critical/serious 0 on all 18 page runs**.
- Owner Team page: invite UI, role labels AR/FR, device list, current-device marker, no secrets; no invite created; `staff_invites` stayed 0.
- Cross-app boundary 7/7: customer cookie can never open `/shop`; shop cookie never reaches customer routes (path-scoped); `/start` stays customer-only; `/admin` 307s intact; `next` sanitizer blocks open redirects.
- Lock for customer: cookie cleared, device kept, correct copy, `/shop` relocked.
- Legacy `123456` keeps working after the lazy owner migration (`settings.session_version=2`, single owner, audit trail present).

## 10. Evidence index

| Artifact | Path |
| --- | --- |
| Full results (155 checks, pageRuns, cookies, db snapshots) | `docs/audit/V2-1/evidence/qa-run-2-results.json` |
| Console log (timestamped check lines) | `docs/audit/V2-1/evidence/qa-run-2-console.log` |
| Corrected read-only DB recheck (DB2 + prod/test identity) | `docs/audit/V2-1/evidence/qa-run-2-db-recheck.json` |
| Harness (re-runnable) | `docs/audit/V2-1/evidence/qa-run-2.mjs` |
| DB recheck script | `docs/audit/V2-1/evidence/_qa2-db-recheck.mjs` |
| Login matrix screenshots (16) + HTML snapshots (2) | `docs/audit/V2-1/evidence/screenshots/run2-staff-login-*` |
| 200% text | `…/run2-login-200pct-ar-390.jpg`, `…/run2-login-200pct-fr-390.jpg` |
| Lock / rate-limited login | `…/run2-lock-ar-390-light.jpg`, `…/run2-login-rate-limited-ar-390-light.jpg` |
| Home / Team / More / Messages | `…/run2-home-ar-390-light.jpg`, `…/run2-team-ar-390-light.jpg`, `…/run2-team-fr-390-light.jpg`, `…/run2-team-200pct-fr-390.jpg`, `…/run2-more-ar-390-light.jpg`, `…/run2-messages-ar-390-light.jpg` |
| Isolation / deep link | `…/run2-card-with-shop-cookie.jpg`, `…/run2-cookie-customer-on-shop.jpg`, `…/run2-messages-deeplink-ar-390-light.jpg` |

Session tokens and secrets are redacted from the evidence JSON; screenshots contain dev-only customer/staff data.

### Reproduce the final pass

```bash
# 1) Pin the current production build and serve it against fakarni_dev (never production neondb):
#    inject DATABASE_URL, DATABASE_URL_UNPOOLED and SESSION_SECRET from .env.local, then:
pnpm start --port 3003

# 2) Owner-auth QA pass (two owner logins with dev PIN 123456; everything else GET/HEAD):
QA_BASE=http://127.0.0.1:3003 node docs/audit/V2-1/evidence/qa-run-2.mjs

# 3) Corrected read-only DB recheck (no login):
node docs/audit/V2-1/evidence/_qa2-db-recheck.mjs
```

## 11. Caveats

- **Moving tree:** HEAD `80af899` but 111 dirty paths from in-flight E13–E18 + design-qa. The build is a pinned snapshot (`GxuU0Gvgp6wlhCoUBYfJT`); re-run after those tasks land before using this as a release gate. `ENV8` guards against mid-run rebuilds.
- **Concurrent migration:** the founding Owner was created at 08:22:01Z by another session while this QA run was starting; the pre-staff legacy PIN-pad state is no longer observable (the migrated PIN path and audit were verified instead).
- **Scope not exercised (read-only constraint):** multi-staff picker list, invite creation/join, counter/manager role UI limits, logout action (no UI), recovery code/operator CLI, auto-lock timers (unit-tested in `tests/auth.test.ts`), production cookie `Secure` over HTTPS (dev run is localhost/HTTP).
- **Axe** covers WCAG 2.0/2.1 A+AA automated rules only; it cannot judge the 200% reflow defect (B3) — that came from the text-scale stress pass.
- The earlier 12:47Z pass and several intermediate runs are superseded; all numbers in this report come from the final 13:06–13:07Z run plus the DB recheck.

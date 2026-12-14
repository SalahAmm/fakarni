# D5 — Two apps, sessions/PWA, and first-run

- Status: implementation spec (decision-complete) · Date: 2026-12-14 · Branch: `feat/v2-1-production`
- Owner: D5 · Implements ADR 0008 (two apps) and ADR 0010 (staff/RBAC); consumes D1 (customer checkout), D2 (owner IA), E1 (platform), E3 (auth). Scope: separation, app identity/PWA, sessions, redirects, staff onboarding/devices/recovery, first 60 seconds. No source edits in this task.

## 1. Decisions

Two root layouts on one deployment (customer `app/(customer)/[locale]`, shop `app/(shop)/shop`; full reload across the boundary). Shop URLs are bare `/shop/*`, no locale; shop language is a staff profile preference (ar default, fr optional). Customer URLs stay frozen — `/{locale}/claim`, `/card/[token]`, `.../gift`, `/recover`, `/privacy`, `/start` — because printed QR and stored push URLs depend on them. Two manifests, two SWs, two cookie names/paths, two install identities, no cross-links. `/start` is customer-only; legacy `/admin*` 307s to `/shop/*`; staff are first-class. New `/shop/onboarding`, `/shop/join`, `/shop/recover`; `/shop/more` and the six onboarding steps are D2's (`02-owner-control.md`).

## 2. Routes

**Customer (MyLife VIP), unchanged:** `/{locale}` → claim, `/{locale}/claim?src=poster`, `/{locale}/card/[token]` (+`?install=1`), `.../gift`, `/{locale}/recover`, `/{locale}/privacy`, `/{locale}/start` (active pass or claim), `/start` → `/ar/start`, `/offline.html`. No link to `/shop` anywhere in `(customer)`; remove `privacy.ownerLink`.

**Shop (المحل — ماي لايف):**

| Route | Purpose | Guard |
|---|---|---|
| `/shop` | Home; unauthenticated → `/shop/login` | staff |
| `/shop/login` · `/shop/setup` · `/shop/join` · `/shop/recover` · `/shop/offline` | gate + customer-safe lock variant, keyed one-time setup, invite accept, recovery code, SW fallback | public / key / code |
| `/shop/onboarding` | six steps (D2), resumable | owner |
| `/shop/people` | People, filters/segments, `?person=` sheet | counter+ |
| `/shop/scan` | Scanner, `?token=`/`?phone=` | counter+ |
| `/shop/messages` | Queue, manual batch, campaigns, playbooks | manager+ |
| `/shop/insights` | Return rate, funnel, campaign results | manager+ |
| `/shop/new` · `/shop/poster` | Staff-assisted claim, A4/A5 print | manager+ |
| `/shop/settings/**` | Grouped subpages (shop, offer, reminders, security, data, about) | owner |
| `/shop/team` · `/shop/team/invite` | Staff, invites; devices + PIN reset | owner |
| `/shop/more` | Role-filtered menu: Insights, Settings, Team, Poster, New, Export, Health & support, language, «قفل للعميل», install/version | role-filtered |

## 3. Root documents and code boundary

- New `components/system/root-document.tsx` renders `<html lang dir suppressHydrationWarning>` + `ThemeScript` + fonts + `globals.css`; props `{locale, dir, manifest, appleTitle, themeColor, bodyClass, children}`.
- `app/(customer)/[locale]/layout.tsx`: customer values, `generateStaticParams`, no shop providers. `app/(shop)/shop/layout.tsx`: shop values, `DirectionProvider` from staff locale, `TooltipProvider`/`Toaster`, shop SW registration, no install provider.
- No top-level `app/layout.tsx` (multiple roots; full reload across them). Per-root `error.tsx`/`not-found.tsx`; `app/global-not-found.tsx` stays customer-safe; `/shop/not-found.tsx` is shop-branded.
- Auth split: `lib/auth/customer-session.ts` and `lib/auth/shop-session.ts`; `lib/auth/guard.ts` exports `requireStaff(role)` and `requireCustomer()`; no shop file imports customer install/provider, no customer file imports `components/owner/**` or shop session.
- Enforce with ESLint `no-restricted-imports` + `tests/boundaries.test.ts`; build fails on violation. No cross-app `<Link>`; the only cross-app navigation is `shopUrl()` from server code (onboarding test-loop, help).

## 4. Sessions and cookies

| Cookie | Path | SameSite | TTL | Audience | Contents |
|---|---|---|---|---|---|
| `fakarni_customer` | `/` | Lax | 180 d | `fakarni-customer` | `cid`, `ct` (unchanged) |
| `fakarni_shop` | `/shop` | Strict | 12 h; 7 d with "remember this phone" | `fakarni-shop` | `sid`, `staffId`, `role`, `pv`, `sv` |
| legacy `fakarni_admin` | `/` | — | — | `fakarni-admin` | read once at first `/shop/login` per `06-staff-auth.md`, upgraded to a staff session, never trusted for role checks, cleared after migration |

- `SHOP_SESSION_SECRET` required in production (fallback `SESSION_SECRET` only with the distinct audience); both HttpOnly, Secure in production, no Domain attribute.
- `staff_sessions` row per login (`sid`, staff, device, created/last-seen/expires/revoked). Every `/shop` layout and Server Action validates `sid` + `staff.session_version` + `pin_version`; revocation is immediate.
- Cutover bumps `settings.session_version` ⇒ one forced owner login; customer sessions are never revoked.
- Auto-lock 5 min background / 15 min idle clears the cookie only (server `sid` stays until expiry) and shows `/shop/login?reason=…`.

## 5. PWA identity and install

| Field | Customer `/manifest.webmanifest` | Shop `/shop.webmanifest` |
|---|---|---|
| `id` / `start_url` / `scope` | `/` · `/start` · `/` | `/shop` · `/shop` · `/shop/` |
| `name` / `short_name` | MyLife VIP — ماي لايف / MyLife VIP | المحل — ماي لايف / المحل |
| Theme | `#1428A1` on `#F3F3F1` | ink `#14151A` + brass accent, own background |
| Icons | existing `/icons/*` | new `/shop/icons/*` 192/512/maskable/badge/apple (ink tile + «المحل» glyph) |
| Shortcuts | none (or «بطاقتي» only) | Home `/shop`, Scan `/shop/scan`, Messages `/shop/messages` |
| Metadata | `manifest`, `appleWebApp.title="MyLife VIP"` | `manifest="/shop.webmanifest"`, `applicationName`, `appleWebApp.title="المحل"` |

- Two installs must be distinguishable at arm's length by name, icon color and glyph; both dir `rtl`, lang `ar`.
- Customer install sheet unchanged (2nd pass view, 7-day dismiss). New `ShopInstallProvider` + install row in `/shop/more` and the onboarding pre-flight only; never a modal on Home after onboarding; iOS illustrated steps; no fake installed state.
- Shop manifest screenshots are owner screens only; never customer PII.

## 6. Service workers

| | Customer `/sw.js` | Shop `/shop/sw.js` |
|---|---|---|
| Scope | `/` (`Service-Worker-Allowed: /`) | `/shop` (`Service-Worker-Allowed: /shop`) |
| Version/caches | `fakarni-customer-v6` static/pass | `fakarni-shop-v6` shell + snapshot (24 h TTL) |
| Fetch | static cache-first; card/claim network-first; **early return for `/shop*`, `/api/shop*`, `/api/staff*`** | navigations network-first with snapshot; writes blocked offline with banner |
| Activate | delete every cache not `fakarni-customer-v6-*` (incl. `*-admin`, `fakarni-v5-*`) | delete every cache not `fakarni-shop-v6-*` |
| Push | customer reminders only; url `cardUrl`; customer icon | staff queue/summary/campaign-done only; deep link opens `/shop` and asks for the PIN; no names on lock screen; tag per type |
| Click | card URL only | `/shop*` only |

- Registration: customer SW from the card/pass shell; shop SW from the shop root layout (login included, prod only, `updateViaCache:"none"`). Both `skipWaiting`; pages do a one-shot `controllerchange` reload.
- Two SWs on one origin is legal; the shop worker scope `/shop` controls both `/shop` and its nested routes, while the customer early-return prevents the customer worker from caching or serving owner HTML when `/shop/sw.js` has not registered yet.
- CSP stays `worker-src 'self'`; no third-party worker.

## 7. Redirect matrix (all 307, query preserved)

| From | To | Condition |
|---|---|---|
| `/admin`, `/ar/admin`, `/fr/admin`, `/{locale}/admin` | `/shop` | always; the `/shop` gate handles login |
| `/{locale}/admin/visitors` | `/shop/people` | path rename |
| `/{locale}/admin/queue` | `/shop/messages` | path rename |
| `/{locale}/admin/{scan,new,poster,settings,settings/**}` | `/shop/{same}` | path preserved |
| `/{locale}/admin?welcome=1` | `/shop` | drop `welcome`; onboarding owns it |
| `/setup?key=…` | `/shop/setup?key=…` | only while `settings` is absent; after setup 404 |
| `/start`, `/{locale}/start` | unchanged | customer-only; never `/shop` |
| `/install`, `/{locale}/install`, `/offline` | unchanged (claim) | v2 rules kept |

- Static rows in `next.config.ts` `redirects()`; `/admin` host/method cases and legacy-cookie clearing in `proxy.ts`. `permanent:false`; flip to 308 only after 30 days with redirect hits ≈0.
- `safeAdminNext` → `safeShopNext`: accepts only same-origin `/shop/*`, rejects `//`, `://`, `\`, and cross-app referers. Queries survive, so `?person=`, `?filter=`, `?q=`, `?format=` keep working.
- `/shop` is excluded from every legacy rule (no loops).

## 8. First-run owner onboarding (D2 owns the six steps; D5 adds the readiness pre-flight)

- **Pre-flight (D5, not counted in 6/6):** a "phone ready" card before step 1 — customer icon vs shop icon side by side, install the shop PWA with the real `beforeinstallprompt`/iOS steps (own provider, never the customer sheet), and the handoff rule «هذا الهاتف للمحل؛ سلّمه غير بـ«قفل للعميل»». Dismissible, never blocks the loop.
- **Six steps (02 §8; completion derived from real rows, no local-only progress):** 1 اطبع البوستر · 2 جرّب بطاقة (`is_test` demo pass opens in a new tab) · 3 امسحها وسجّل نتيجة · 4 جرّب واتساب (handoff opened + confirmed) · 5 زيد صاحبك (invite) · 6 اقفل للعميل وافتح. Skip always; «2/6» on Home; completion timestamp stored once; first login after setup lands here once, later logins go Home.
- **D5 additions:** install completion counted (≥60% of owners), two-app orientation viewed; step 3 never creates a live customer (`is_test` excluded from queue/metrics/export/campaigns); no technical fields (E.164, quiet-hour numbers, template/Cloud flags, AR/FR pairs); language toggle lives in `/shop/more` (02), not onboarding.
- Setup at `/shop/setup?key=` creates shop + founding Owner + printed recovery code, then `/shop/onboarding`; `settings.instance_id` and `recovery_code_hash` are E2 additions.

## 9. Staff, invites, devices, recovery

| Capability | Owner | Manager | Counter |
|---|---|---|---|
| Home, Scan, People + outcomes, manual WhatsApp, add visitor/promise, Health & support | ✓ | ✓ | ✓ |
| Filters/segments/bulk, Messages/campaigns/automations/templates, New/poster/export, Insights | ✓ | ✓ | — |
| Shop/gift/messages settings, Team/invites/devices/reset, data delete/CSV, Cloud/spend/kill switch | ✓ | — | — |

- **Invite:** owner creates {name, role} → 6-digit code hashed in `staff_invites` (24 h, single use, atomic consume, rate-limited) + shareable `/shop/join?code=`; invitee sees shop name + role, sets name + own 6-digit PIN, receives `fakarni_shop` + a `staff_devices` row. No email/OTP/SMS.
- **Devices:** label defaults to «هاتف» + date, owner renames («هاتف الكاشير»), sees last-seen, revokes one/all; revoking marks that device/session revoked so its `sid` fails on the next request; deactivate or PIN change bumps `session_version` (all devices). Staff can revoke their own from `/shop/more`.
- **PIN reset:** owner resets a staff PIN (never the owner's) from Team via a temporary PIN or re-invite, audited; owner changes the owner PIN only from Settings with the current PIN.
- **Recovery:** printed 8-char recovery code at setup, hashed, single use; rotates all sessions and requires a new owner PIN, then shows a fresh code to print. `/shop/recover` = shop name + code + new PIN, rate-limited, audited. Lost code → operator CLI (`pnpm staff:recover`, `SHOP_RECOVERY_KEY`, DB access) in the runbook; no anonymous operator path, no UI reset.
- **Audit:** every staff mutation writes `audit_log` with `actor_staff_id`; outcomes store `staff_id`; `requireStaff(role)` is checked server-side, never UI-only.

## 10. Lock for customer and handoff

- «قفل للعميل» is a lock-screen variant, not a new route: one tap in the header/More locks instantly and renders the customer-safe variant of `/shop/login` (shop name only, no staff names, no admin actions, no links); auto-lock timers continue. Owned by E3/02.
- WhatsApp handoff: a pending-task marker (sessionStorage + `whatsapp_outbox` claim) suspends the hidden timer until «إيه»/«لا», max 30 min, then the app locks; on unlock the pending confirmation returns only if the 10-min lease still exists — never claim a message was sent (02 §10). Two devices lease one task for 10 min; the second sees «عند {staff}».
- After lock, offline shop navigation shows the last snapshot read-only («writes disabled»); no secrets cached; the customer pass stays read-only offline. Auto-lock never leaves an unlocked shop tab visible to a customer.

## 11. Customer first 60 seconds (boundary only; details in D1)

- 0–5 s: claim above the fold (shop, promise, 48 h, name+phone, consent, CTA); no cookie banner, no push prompt, no install prompt.
- 5–35 s: submit → `/card/[token]?install=1`; QR + real expiry first; 100% of errors preserve input (D1).
- 35–60 s: optional install (2nd view) and reminder opt-in only inside a tap; "how it works" 3-liner on the pass; help = shop WhatsApp; privacy/delete reachable.
- Consent stays transactional («تذكير واحد قبل ما تنتهي»); marketing consent is separate and never pre-checked; no claim of automatic WhatsApp while Cloud is off. The customer app has zero links to `/shop`, zero staff/PIN screens, zero owner push.

## 12. Never-see lists

- **The brother (shop) must never see:** customer claim/pass copy, the customer install sheet, «دخول الفريق», AR/FR field pairs, E.164 inputs, quiet-hour numbers, template/Cloud flags, unguarded export/delete/PIN change, version strings, raw URLs, stack traces, other customers' data. Owner 404/offline/error are shop-branded.
- **The customer must never see:** admin links, admin shortcuts, `/shop` in a manifest or install UI, `fakarni_shop` state, owner notifications, setup/PIN/staff screens, other customers' PII. Old installed icons land on the PIN wall, not Today.

## 13. Old PWA / SW cutover runbook

1. Ship both roots, v6 SWs, manifests, redirects; keep customer URLs and the customer cookie unchanged. Cutover migration: staff tables, recovery columns, `is_test`, `instance_id`, `onboarding_state`; bump `session_version`; founding Owner backfilled lazily on next login.
2. Verify on previously installed Android + iPhone: customer icon opens the pass (not `/shop`); shop icon opens `/shop/login`; an old admin shortcut hits the PIN wall; both SWs registered with correct scopes; old `fakarni-v5-*`/`*-admin` caches gone.
3. Two accepted misses: old manifest shortcuts cannot be revoked remotely (they land on the login wall), and one navigation into `/shop` may use the customer SW before the shop SW registers.
4. Rollback: revert the deploy; 307s stay valid; data is additive; no customer data touched. Do not flip to 308 until 30 days of ≈0 redirect hits.

## 14. Subdomain seam (later, no second migration)

- All owner URLs are emitted by `shopUrl(path)`; `SHOP_HOST` names `shop.<domain>`. `proxy.ts` (Next 16 renamed middleware, Node runtime): main host 307s `/shop*` to the shop host; shop host rewrites `/` → `/shop` and 404s non-`/shop` paths.
- Cookies keep name/path (host-scoped automatically), manifests become per-origin, and the customer manifest `scope:"/"` stops containing `/shop`. Only DNS + env + Vercel domain change; no route/cookie/redirect code. Seam test: grep forbids literal `"/shop` outside route files, `lib/domain/urls.ts`, `next.config.ts`, `proxy.ts`, SWs and manifests.

## 15. Edge cases

- Shared counter phone: customer uses it → lock-for-customer; owner icon/back → PIN wall; two realms may both be logged in, each app reads only its own cookie and links to neither.
- Lost staff phone → owner revokes the device; lost owner PIN + lost recovery code → operator CLI, never an online operator secret.
- Invite guessed/expired/reused → generic failure, rate-limited, owner re-issues; joining on the owner's own browser replaces the owner cookie (one shop identity per browser profile, documented).
- `beforeinstallprompt` fires once: capture only in the shop provider, never reuse the customer event.
- Offline during onboarding: steps 1–5 need network → «عاود كي ترجع الشبكة», resume at the same step; step 6 (lock/unlock) works offline; the pre-flight install card renders from cache.
- Test claim left behind: `«تجربة»` badge in People + one-tap delete; excluded from queue, metrics, export, campaigns; cleanup after 7 days.
- Deep links `?person=`, `?filter=`, `?q=`, `?format=` survive 307; `next` accepts `/shop/*` only; notification clicks never cross apps.
- FR poster → `/fr/claim` works; shop FR is profile-only; time zone and quiet hours unchanged. Push subscriptions are per SW registration and per realm table, so one phone can hold a customer pass and a staff subscription without cross-sends.

## 16. Acceptance and metrics

- **Zero cross-app:** 0 owner-cookie requests on customer routes, 0 customer-SW admin cache entries, 0 notifications pointing to the other app, two distinct installs measured by realm, old shortcuts land on the PIN wall.
- **Onboarding:** 6/6 completion ≥80% within 7 days (02), install pre-flight ≥60%, first shop open → first scan p50 ≤5 min, per-step drop-off and «جاهز» steps visible; progress derived from real rows, never local-only.
- **Customer first 60 s:** claim start→success 78% (program target); p50 claim→pass ≤25 s; install ≥35%; reminder opt-in ≥55%; pass viewed within 60 s ≥90%.
- **Sessions/trust:** 100% of staff mutations carry an actor; 0 unauthorized attempts succeed in the role-matrix test; 100% of setups receive a printed recovery code; cutover forced logouts are counted, not hidden.
- **Migration:** 307 hits/day →0 by day 14; SW v6 adoption ≥95% in 7 days; claim Lighthouse ≥95 and LCP ≤2.0 s / CLS ≤0.05 unchanged; no PII in any shop notification body.
- **Tests:** unit (redirect map, cookie scope, `safeShopNext`, role matrix); Playwright (two apps, `/start` never owner, legacy 307s, old-shortcut PIN wall, six onboarding steps, invite→device→revoke, lock-for-customer, SW scope/cache assertions).

## 17. Dependencies and out of scope

- E2: additive `staff`, `staff_sessions`, `staff_invites`, `staff_devices`, `staff_push_subscriptions`, `customers.is_test`, `settings.instance_id/onboarding_state/recovery_code_hash`, `audit_log.actor_staff_id`, `outcomes.staff_id`. E3: `requireStaff(role)`, per-user PIN, invite/recovery actions, audit. E1: `proxy.ts`, redirects, headers (`Service-Worker-Allowed`, noindex `/shop`, no-store), manifests/SW files, `SHOP_HOST`.
- Out of scope: claim/card UI (D1), owner screen IA (D2), campaign composition (D3), visual tokens (D4), infra/CI (ADR 0011). Customer URL renames are explicitly out of scope.

# D1 — One-screen customer checkout (claim + pass) — v2.1 implementation spec

- Status: accepted for implementation · Date: 2026-12-14 · Branch: `feat/v2-1-production` · Owner: D1 (customer completion)
- Inputs: D1 discovery brief; ADRs 0008/0009/0010/0011; `docs/design/v2-1/README.md`; `docs/COPY.md` §7.1–7.2, §12; current `claim`/`card` code.
- Supersedes the v2 claim/pass screens only. Keeps «نهار» tokens, the 48 h loop, and the reminder engine (ADR 0006).

## 1. Scope
In: `/{locale}/claim` (single screen), claim success, install + reminder beat, pass active/expired/used states, voucher re-issue, claim rate limits, first-party funnel, A/B.
Out: owner console, campaigns/composer, gift page content, recover redesign, the two-app route move (D5/E1 own it; paths below are post-split targets). Constraints: additive migrations only, no production reset, copy only from `lib/i18n/v2`, 44/56/64 targets, RTL-first, claim imports no owner kit and no Motion.

## 2. File map (target after the ADR 0008 split)

| Concern | Path | Notes |
|---|---|---|
| Claim page (RSC) | `app/(customer)/[locale]/claim/page.tsx` + `claim-summary.tsx` | shell, order summary, no-JS form, `after()` view event |
| Claim form island | `components/customer/claim-form.tsx` | `"use client"`, pending + inline errors |
| Claim domain | `lib/domain/claim.ts` (new) | pure `resolveClaimOutcome`, unit-tested |
| Claim action | `lib/actions/claim.ts` | returns `ClaimResult`; `claimFormAction` keeps the no-JS redirect |
| Copy | `lib/i18n/v2/customer.ts` | §9 keys + AR/FR parity + `displayCustomerName(name, locale)` for the nullable name |
| Migration | `drizzle/0005_customer_name_optional.sql` | `ALTER TABLE customers ALTER COLUMN name DROP NOT NULL` (backward compatible) |
| Funnel | `lib/funnel/{track,client}.ts`, `app/api/funnel/route.ts` (new) | §10 |
| Attempt/A-B cookie | `proxy.ts` (Next 16 file convention, new) | matcher `'/(ar|fr)/claim'` only |

## 3. One-screen layout (320 and 390, RTL-first)
Order: NavBar → eyebrow/address → h1 → compact order summary → field card (phone, then name) → trust line → consent row → sticky CTA. The «وش تحصل» bullets stay collapsed below the field card, above the trust line.

| Row | 320×568 | 390×844 | Rule |
|---|---|---|---|
| NavBar | 44 | 44 | existing `NavBar`, store name |
| eyebrow + h1 | ≤96 | ≤72 | h1 clamps to 2 lines at `text-title-1`; `claim.h1` unchanged |
| sub | ≤44 | ≤60 | 2 lines max, `line-clamp-2` |
| summary card | 96 | 112 | title + price badge + validity row; no clock time here |
| field card | 112 | 112 | 2 rows × 56, 16px inputs, one hairline divider |
| trust + consent | 64 | 64 | consent is a 44px row, never a gate |
| sticky bar | 56 + safe-area | 56 + safe-area | `position: sticky; inset-block-end: 0`, solid `bg-background`, top hairline |
| first paint | phone field fully visible at y≈356 | everything except the sticky bar | measured from `claim-320.png`/`claim-390.png` at DPR 2 |

- Sticky bar: the CTA is the only filled button; nothing above it is sticky; `padding-block-end: max(8px, env(safe-area-inset-bottom))`; `dvh` so the iOS keyboard cannot hide it; no gradient, no shadow.
- Attention budget: at most **one** secondary text link above the sticky bar (`claim.recover` under the trust line). Terms, privacy and conditions stay below the fold.
- FR: same grid; drop the fixed `w-20` label column and stack label above input when the FR string exceeds 12 chars.

## 4. Field and validation contract
- **Phone: required, first.** `type=tel`, `inputMode=tel`, `autoComplete=tel`, `enterKeyHint=go`, `dir=ltr` with `text-align: start`, `05…` placeholder, `claim.phoneHelp` under the row. Server normalizes via `normalizeAlgerianPhone` (`05/06/07`, 9-digit, `+213`, `00213`, Arabic-Indic digits, spaces/dashes).
- **Name: optional, second.** `autoComplete=name`, `maxLength=80`, placeholder `claim.nameOptional`. Server trims; empty or <2 optimistic chars ⇒ `null`; >80 ⇒ truncate. No name error state exists any more.
- Errors are field-scoped and never remove input: `invalid_phone` / `phone_empty` attach to the phone row (`aria-describedby` + `role="alert"` under the field); every other failure is a `role="alert"` banner in the sticky-bar region with inputs untouched.
- `claim.errName` leaves `ClaimFormLabels` and the deck; `claim.micro` becomes `claim.trustLine`; `claim.errOffline` becomes reachable (the island catches a thrown fetch and renders it without navigating).
- `rate_limited` renders `claim.retryIn` using the server's `retryAfterSeconds` through `formatMinutes(locale, …)`; no client timer guessing.
- Consent (ADR 0009, transactional only): unchecked means **absent**, not `false`. `claim.ts` must stop writing an opt-out when the box is untouched (it does today). Checked ⇒ `whatsappConsentPatch(true, now, "claim")` + `nextConsentVersion`. Marketing consent is never asked here.

## 5. Submit lifecycle

| State | Trigger | UI |
|---|---|---|
| `idle` | initial SSR | CTA `claim.cta` enabled |
| `pending` | submit | CTA disabled + `aria-busy` + `claim.pending`; inputs disabled; no double tap |
| `field_error` | `invalid_phone` / `phone_empty` | phone row error, focus phone, values kept |
| `blocked` | `rate_limited`, `gift_used` | banner with retry copy, or `claim.giftUsedNote` + WhatsApp CTA |
| `offline` | fetch/network throw | `claim.errOffline`, values kept, CTA re-enabled |
| `failed` | `claim_failed` / `invalid_claim` | `claim.errFailed` + WhatsApp escape hatch |
| `success` | `ok:true` | `router.replace('/{locale}/card/{token}?welcome=1')` |
| `no-JS` | form without island | `claimFormAction` POST → redirect; `?error=` banner; values lost (accepted, documented) |

`ClaimResult = { ok: true; token: string; reissued: boolean } | { ok: false; reason: "invalid_phone" | "invalid_claim" | "rate_limited" | "offline" | "claim_failed" | "gift_used"; fieldErrors?: { phone?: "empty" | "format" }; retryAfterSeconds?: number }`. The island calls `claimAction(fd)` and navigates itself; `claimFormAction` wraps it for the no-JS path only.

## 6. Re-issue, rate limits, double submit
Every claim runs in one transaction that starts with `SELECT pg_advisory_xact_lock(hashtext(<e164 phone>))`.

| Existing customer (same phone) | Action | New voucher | Result |
|---|---|---|---|
| none | create customer + voucher + T−12/T−6 plans | yes | `reissued:false` |
| active unused voucher (`expiresAt > now`) | open the existing card; do not overwrite name or voucher | no | `reissued:false` |
| expired unused | issue voucher + fresh plans; write name only when provided | yes | `reissued:true` reason `expired` |
| used (`usedAt` set) | never issue a second gift; return `gift_used` | no | pass with `pass.usedNote` + `claim.giftUsedNote` |
| soft-deleted | clear `deletedAt`, new `publicToken`, new voucher | yes | `reissued:true` reason `reactivated` |
| second device, active voucher | open the same card | no | `reissued:false` |

One-gift guard: never issue a second visitor voucher for a phone inside a rolling `settings.voucherHours` window, whatever the voucher state — this also makes a double submit idempotent (the second POST returns the same token). Plans are always written in the same transaction via `insertVoucherReminderPlans`; plans for a superseded voucher are never deleted but the cron must only send for active vouchers (E6 test). A rate-limit DB error fails **open** and logs `rate_limit_unavailable` (existing behavior, keep).

| Guard | Identity | Limit | Block | UX |
|---|---|---|---|---|
| claim | normalized phone (hashed) | 3 / h | 30 min | `claim.retryIn` |
| claim | client IP | 600 / h | 15 min | soft: banner, same copy |
| funnel beacon | IP | 120 / h | 1 h | 429 silently dropped |
| install report | IP | 10 / h | 1 h | unchanged |

## 7. Claim success beat (install + reminder at peak intent)
On `?welcome=1` the pass renders in order: success banner (`pass.welcome`) → pass card → **one** success block (`success.installTitle`/`success.installBody`) that opens the install sheet on tap → reminder row promoted to the top of the `ListGroup`. Replace the `views === 2` deferral in `install-provider.tsx` with a `?welcome=1` trigger; the 7-day dismissal still wins. No modal, no auto prompt: sheet and permission stay behind one tap (iOS permission only inside the sheet).
Consent fallback: if consent was not ticked, the success block also shows a one-tap WhatsApp reminder opt-in (existing reminder-preferences action, `consentSource: "card"`) using `reminder.cta`/`reminder.body`. No new install copy in components: the sheet keeps `install.*`, the new strings are `success.*` (§9).

## 8. Pass states

| State | Condition | Card body | Below card |
|---|---|---|---|
| active | unused, `expiresAt > now` | QR 190 + `pass.expiresLabel` + `formatRemainingHours` | success block (first view only), reminder, install, gift, privacy |
| expiring | ≤1 h left | same + `pass.remainingLessThanHour` | unchanged, QR still live |
| expired | unused, `expiresAt ≤ now` | QR dimmed, `pass.expired`, `bdi` time | `pass.expiredNote` + claim CTA (re-issue path) |
| used | `usedAt` set | `pass.used`, no QR emphasis | `pass.usedNote`, WhatsApp CTA, no claim CTA |
| offline | cached snapshot | cached card + `pass.offline` with last sync time | network rows disabled with a visible reason |

Label fix: render `pass.expiresLabel` (`{expiry}` ← `formatExpiry`) instead of a bare weekday/time; wrap phone and clock values in `<bdi dir="ltr">`. `/claim` → `/card` (and `/start`) may redirect only when an **active** voucher exists, so the expired CTA cannot loop.

## 9. Copy key additions (deck first, then `lib/i18n/v2`)

| Key | AR | FR |
|---|---|---|
| `claim.stepOne` | خطوة وحدة، 20 ثانية | Une étape, 20 secondes |
| `claim.summaryTitle` | الهدية | Votre cadeau |
| `claim.summaryPrice` | مجانا | Offert |
| `claim.summaryValidityLabel` | الصلاحية | Validité |
| `claim.summaryValidity` | 48 ساعة من وقت الحجز | 48 h à partir de la réservation |
| `claim.nameOptional` | الاسم (اختياري) | Nom (facultatif) |
| `claim.trustLine` | بلا دفع. بلا تحميل. رقمك مخفي في البطاقة. | Sans paiement. Sans installation. Votre numéro est masqué sur la carte. |
| `claim.errPhoneEmpty` | اكتب رقم هاتفك. | Entrez votre numéro. |
| `claim.retryIn` | عاود بعد {minutes} | Réessayez dans {minutes} min |
| `claim.recover` | افتح بطاقتك | Retrouver ma carte |
| `claim.reissueNotice` | هدية جديدة، 48 ساعة من اليوم. | Un nouveau cadeau, 48 h à partir d'aujourd'hui. |
| `claim.giftUsedNote` | هديتك استعملت. راسل المتجر إلا كان عندك سؤال. | Cadeau déjà utilisé. Écrivez à la boutique pour toute question. |
| `pass.expiresLabel` | تنتهي {expiry} | Expire {expiry} |
| `success.installTitle` | خلّي البطاقة معاك | Gardez la carte |
| `success.installBody` | زيدها للشاشة الرئيسية، وتلقاها بلا شبكة. | Ajoutez-la à l'écran d'accueil, elle marche hors ligne. |
| `common.unnamedVisitor` | زائر | Visiteur |

Rules: remove `claim.errName`; `claim.micro` → `claim.trustLine`; no `!` and no `—` in short keys; CTAs ≤28 code points; AR/FR deep-key parity and identical placeholders; `tests/copy.test.ts` updates in the same PR.

## 10. First-party funnel
Storage: existing `events(type, customer_id, meta jsonb)`; props live in `meta.v=1`; no PII (never name, phone, IP, UA); exclude `customers.is_test`; metrics dedupe `claim_view` by `meta->>'attemptId'`. Cookies: `proxy.ts` sets `fakarni_att` (32 hex, HttpOnly, SameSite=Lax, 30 min, path `/`) on `GET /{ar|fr}/claim`, and assigns `fakarni_ab` (`claim_v21.a|b`, 90 days) once, sticky; both no-ops when `FUNNEL_DISABLED=1`.

| Event | Emitted by | Props |
|---|---|---|
| `claim_view` | page via `after()` | `attemptId, locale, source, variant` |
| `claim_start` | island, first field focus, once | `attemptId, locale, variant, field` |
| `claim_submit` | island beacon before the action | `attemptId, locale, source, variant, hasName, durationMs` |
| `claim_error` | `claimAction` | `attemptId, reason, variant` |
| `claim_success` | `claimAction` | `attemptId, locale, source, variant, customerId, voucherId, reissued, reason?, durationMs` |
| `claim_blocked` | `claimAction` | `attemptId, reason: "used", variant` |
| `pass_view` | pass RSC via `after()` | `customerId, voucherState, locale, platform?` |
| `install_prompt` | install sheet open | `customerId, trigger: "claim_success" \| "pass", platform` |
| `install` | existing `/api/install/report` | add `trigger` to `meta` |
| `reminder_enabled` / `reminder_declined` | reminder island / success beat | `customerId, channel: "push" \| "whatsapp", platform` |

`app/api/funnel/route.ts`: POST only, same-origin, zod allowlist of the client event names, card token → customer, 120/h/IP, writes `events`. `lib/funnel/track.ts` wraps `after()` so a failed insert can never fail the claim.

## 11. A/B and acceptance metrics
Experiment `claim_v21`: variant A = today's v2 claim screen (behaviour frozen), B = this spec. Fixed horizon 240 succeeded claims (~120/arm, detects 60%→78% at α .05, power .8), no interim look, max 14 days, then decide on the table. Rollback = serve A again, no deploy.

| Metric | Definition | Baseline | Target |
|---|---|---|---|
| Primary | `claim_view → claim_success`, non-test, deduped | 55–65% (measure week 0; v2 was never instrumented) | **≥78%** (+18 pts in B vs A) |
| Error recovery | `claim_error` attempt that later succeeds ≤10 min | 0% (input destroyed today) | ≥85% |
| Time | `claim_view` → pass first paint, p50 | unknown | ≤25 s |
| Install | `install` within 7 d of `claim_success` | unknown | ≥35% |
| Reminder | `reminder_enabled` within 7 d | ≈0 at claim | ≥55% |
| Re-issue | expired customer completes a new claim | 0% (dead end) | ≥95% |
| Redeem | `pass_view` → `gift_used` ≤48 h | ~30% | ≥45% |
| Bounce | `claim_view` with no `claim_submit` | unknown | <35% |
| Performance | Lighthouse `/ar/claim`; LCP; CLS; island JS; claim action p95 | 94; 0.7–1.1 s; 0; — | ≥95; ≤2.0 s; ≤0.05; ≤6 KB gzip; ≤800 ms |

Ship B if the primary wins with p<0.05 and no guardrail regression (Lighthouse, CLS, `claim_failed` rate). Ship B non-inferior plus better error-recovery/install/reminder if the primary is within 3 pts.

## 12. Edge cases (tested, not assumed)

| Case | Expected |
|---|---|
| 320×568 + browser chrome | phone field at y≈356, sticky CTA always visible, no horizontal scroll |
| keyboard open (iOS/Android) | sticky bar above the keyboard; no fixed-position jump on focus |
| RTL / FR | logical properties only; `bdi` around phone/time; FR labels stack |
| Slow 4G | pending <100 ms after tap; CTA disabled; no double voucher |
| Offline submit | `claim.errOffline`, values kept, no navigation (no-JS: browser error page, accepted) |
| Duplicate/shared phone | per §6; never another person's name on the pass |
| Expired session or expired/used pass | re-issue or WhatsApp path; no `/claim`↔`/card` loop |
| Deleted customer holding a token | `error.cardGone` + claim CTA |
| bfcache / back button | pending resets to `idle` on `pageshow`; no ghost submit |
| iOS in-app (WhatsApp) browser | pass renders; install/push show `install.inApp` / `reminder.unsupported` |
| Consent untouched | no opt-out written; reminder opt-in offered on success |

## 13. Definition of done
Unit: `resolveClaimOutcome` (12 cases: none/active/expired/used/deleted/window guard/double submit), `displayCustomerName`, phone-error mapping, copy parity. Playwright: fresh claim at 320 + 390, invalid phone keeps input, rate-limit banner, shared-phone re-use, expired re-issue, used block, install sheet from `?welcome=1`, offline submit. Axe 0 serious/critical on `/ar/claim` and `/fr/claim`; visual evidence re-shot (`claim-320/390/dark/fr`, `pass-ar/fr`, success beat) to replace the contradictory v2 set. E2E and Lighthouse run in CI per ADR 0011.

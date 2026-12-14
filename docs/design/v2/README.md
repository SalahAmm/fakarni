# Fakarni v2 — «نهار» product & screen map

- Status: v2 visual language (current); the owner IA, campaign/role cuts and single-PWA model are superseded by **v2.1** (`docs/design/v2-1/`, ADRs 0008–0011). Keep this file for the design language and the 48h loop vocabulary.
- Date: 2026-12-11 (v2.1 note 2026-12-14)
- Related: `DESIGN.md`, `docs/COPY.md`, `docs/adr/0006-reminder-engine.md`, `docs/adr/0007-nahar-design-system.md`, `docs/design/v2-1/README.md`, `.agents/product-marketing.md`

## One sentence

A walk-in shopper scans one QR at the counter, claims a real 48-hour gift on a digital pass with a name and phone, gets one push and one WhatsApp reminder before it expires, and the owner works a four-tab counter console to bring them back and record what happened.

## The loop

```
QR at counter → claim (name + phone) → pass + 48 h gift
      ↑                                      │
      │                                      ▼
  outcome recorded ← owner scan/queue ← push T−12 h + WhatsApp T−6 h
```

1. **Capture.** The visitor scans the counter poster. No app store, no account, no password.
2. **Reserve.** The gift is held for 48 real hours on a pass that lives in the browser. The QR is the customer's identity in the shop.
3. **Remind.** One push at expiry−12 h (if installed and allowed) and one WhatsApp at expiry−6 h (owner queue by default; Cloud adapter when enabled).
4. **Close.** The customer returns, shows the QR, the owner records one outcome in two taps. A 4-second undo is available.
5. **Measure.** The 48-hour return rate (last 30 completed cards) is the only headline number.

## Customer screens

| Route | Purpose | Primary action |
|---|---|---|
| `/{locale}/claim` | 10-second claim: promise, name, phone, optional WhatsApp consent | «احجز هديتي» |
| `/{locale}/card/[token]` | The pass: QR, absolute expiry, countdown, gift, reminder, install, promise | «راسل المتجر» |
| `/{locale}/card/[token]/gift` | What's included, how to use, conditions | WhatsApp |
| `/{locale}/recover` | New device, phone only, no SMS | «افتح بطاقتي» |
| `/{locale}/privacy` | Stored/not stored, clear card, deletion request, owner entry | clear card |
| `/{locale}/start` | Resolution: owner → Today, customer → pass, else claim | redirect |
| one error/offline surface | Invalid token/card gone/404/cold offline | retry or claim |

**Customer rules:** one screen, no tab bar; no photo hero above the claim form; consent is a 44px optional row; permission is asked only inside a tap; the absolute expiry is shown before the relative countdown; the QR is ≥180px on white with a 4-module quiet zone; the voucher code is never shown; the phone is masked; the expired state is calm and offers a new claim, never a reset.

## Owner screens

| Route | Purpose | Primary action |
|---|---|---|
| `/{locale}/admin` | Today: next-up card, at-stake strip, today's arrivals | WhatsApp on next-up |
| `/{locale}/admin/queue` | Follow-up focus mode, segments, one WhatsApp at a time, confirm | واتساب |
| `/{locale}/admin/scan` | Full-bleed camera → customer sheet → outcomes + undo | state-appropriate outcome |
| `/{locale}/admin/visitors` | Server search (Arabic folding, last-9 phone), filters, sheet | open customer |
| `/{locale}/admin/settings` + subpages | Shop, gift/reminders, security, data, poster, about | one sticky save |
| `/{locale}/admin/new` | Staff-assisted claim, phone first, truth about existing cards | «سجّل الزائر» |
| `/{locale}/admin/poster` | A4/A5 print, QR Q + margin 4, terms | اطبع |
| `/{locale}/admin/login` | PIN pad, reasons, no recovery | دخول |
| `/{locale}/setup` | Two steps, keyed, PIN warning, one-time | ابدا |

**Owner rules:** four tabs only; settings and lock in the nav bar; 56px primary, 44px secondary; rows are one control; scan → outcome ≤10s; queue WhatsApp ≤30s; no `window.confirm`; destructive outcomes morph in place; one 4s undo toast; no charts, no revenue, no campaign builder.

## Reminder timeline

| Moment | When | Channel | Owner action |
|---|---|---|---|
| Claim | T0 | in-app pass | — |
| `voucher_expiry` | expiry − 12 h | push only if opted in; quiet hours shifted | none |
| `voucher_final` | expiry − 6 h | WhatsApp: Cloud if enabled, else one queue task; shop-hours clamped | one tap + confirm |
| `promise` | slot − 60 min | push | mark arrived/no-show |
| expired | expiry | in-app calm state; optional manual message only | — |

Hard cap: two automated touches per voucher. No third reminder, no reset, no campaign. The copy never claims automatic WhatsApp until the Cloud flag is on.

## Owner sales features

1. **At-stake strip.** Expiring <24h, not contacted, promises today. Each cell is a filter.
2. **Next-up + urgency order.** Deterministic reason (promise ≤60min, expiry <6h, no contact >20h, buyer) and a one-word reason chip.
3. **WhatsApp queue + 3 variants.** Focus mode one at a time; prefilled Darja/French; idempotent «sent?» confirmation.
4. **Post-visit note chips.** «مقاس 160», «قال غالي», «يرجع مع مراتو», «عندو شك»; stored in `outcomes.note`, prefilled into the next message.
5. **One comparison line.** Last 30 vs prior 30 counts; percentage only at n≥10; no arrows or colours.

## What v2 deliberately cut (now revisited in v2.1)

v2 cut catalog, product pages, purchase amounts, points, referrals, birthday, care automation, broadcasts, dashboard charts, native app, Wallet, geofence, SMS/OTP, unofficial WhatsApp automation, mass campaigns, roles, PIN recovery. **v2.1 restores campaigns/automations, staff roles, bulk/filters and the two-app split** (ADRs 0008–0010); the remaining cuts stay out of scope.

## Success criteria

- Customer: claim at 320×568 has the promise, fields, consent and CTA above the fold; pass opens with QR + real expiry; reminder opt-in works on Android and installed iOS; recover works by phone; offline read-only.
- Owner: PIN lock, next-up, queue WhatsApp, scan → outcome, undo, settings, dark mode, no data loss.
- Reminder: exactly one push at −12h, exactly one WhatsApp task at −6h, quiet-hour clamping, idempotent re-runs, no fake delivery.
- Perf: claim Lighthouse ≥95, LCP ≤2.0s, CLS ≤0.05, INP ≤200ms; zero third-party requests.
- Copy: `tests/copy.test.ts` green; no banned terms or unconfirmed proof; AR/FR parity.
- Data: additive migration, existing rows intact, export/delete verified.

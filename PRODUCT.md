# Product — Fakarni v3

## Who

- **Customer:** walk-in visitor at MyLifeMattress (Chéraga, Alger), standing in the showroom, phone in hand, deciding whether a mattress fits the budget. Time-poor, often with family. Arabic (Algerian dialect) first, French second.
- **Owner/counter:** one person running the shop floor (owner + counter are the same human most days). Needs the morning ritual done in 15–20 minutes on a phone, one thumb, sometimes mid-conversation with another customer.

## Job to be done

Capture every serious visitor in under 20 seconds, keep their gift reserved for a real 48 hours, remind them once by push and once by WhatsApp before expiry, and let the shop record the outcome in two taps — so more undecided visitors come back and buy a mattress or bed.

## The one metric

48-hour return rate: among the last 30 completed cards, share with a `returned`/`bought`/`gift_used` outcome recorded 1–48h after claim. Hidden until n≥10. Never a staff KPI. Gift-attached sales are a companion observation, never a revenue claim.

## Business constraints (non-negotiable)

- **$0 running cost. No Cloud API, no paid APIs, no analytics.** WhatsApp = manual tap from the owner queue (`wa.me` deep link, owner confirms). Push = free Web Push/VAPID.
- Gift: one physical item, cost ceiling 2,500 DA and ≤13% of gross margin, handed in store at purchase. Never a discount, never cash-equivalent, never a second gift. Stop pitching below 10 units in stock.
- The software's three jobs: keep the list, show one honest number, make WhatsApp one tap. If the shop has <~5 serious visitor conversations/day, fix traffic first — this app cannot rescue volume.
- No catalog, points, referrals, birthday, campaigns, broadcasts, Wallet, geofence, SMS, OTP, or native app in v3.

## Surfaces (mode: Operate)

1. **Claim** (`/{locale}/claim`) — phone-first, name optional target state; gift summary before the form; consent = transactional reminders only.
2. **Pass** (`/{locale}/card/[token]`) — QR, absolute expiry, gift state, promise (الوعد), push opt-in, install guidance.
3. **Owner Today** (`/{locale}/admin`) — next-up follow-ups, scan (camera + manual), outcomes with undo, visitors search, promises of the day, poster, settings, CSV export/delete.

## Design direction

Native-feel PWA on boring Saturday-morning conditions: iOS-style grouped surfaces, bottom sheets, 44/56/64px targets, safe areas, spring-like press feedback, dark mode. Both iOS Safari and Android Chrome are first-class; iOS Web Push requires Add-to-Home-Screen and copy says so honestly.

## Copy voice

Algerian dialect Arabic leads; French mirrors. Specific over clever: name the gift, the hours, the exact next step. No discount framing, no invented proof, no "automatic WhatsApp" claim (a person sends it), no fake urgency — the 48h countdown is real or it is removed.

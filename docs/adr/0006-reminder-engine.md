# ADR 0006 — Two-moment reminder engine with a manual-first WhatsApp channel

- Status: Accepted
- Date: 2026-12-11
- Supersedes: the "no automated WhatsApp, no Cloud API" paragraph of ADR 0001. ADR 0001 still governs the manual fallback and the follow-up queue.

## Context

The focused v1 shipped one best-effort expiry push (within 24 h) and a manual WhatsApp button. Three problems surfaced:

1. No client ever subscribed to Web Push, so `push_subscriptions` was empty and every notification degraded to `queued_whatsapp` or `skipped`.
2. `queued_whatsapp` was written but never read by any owner screen; the fallback was a dead end.
3. The customer's 48-hour gift is the product's only real deadline, and the owner needed one place to see who to contact and what happened.

The user's v2 requirement is explicit: the customer scans the QR, claims the 48-hour gift, and receives a reminder by notification and WhatsApp before it expires. The shop must get more return visits without a marketing department.

## Decision

Use **two reminder moments per voucher**, both idempotent and cancellable:

| Moment | When | Channel | Default behavior |
| --- | --- | --- | --- |
| `voucher_expiry` | expiry − 12 h | Web Push | Automatic if the customer installed and opted in; shifted out of quiet hours; skipped if no consent/subscription |
| `voucher_final` | expiry − 6 h | WhatsApp | Owner queue by default; Cloud API only when the env flag and approved template are configured; clamped into shop hours |
| `promise` | slot − 60 min | Web Push | Existing promise reminder, kept |

Implementation rules:

- Three tables: `reminder_plans` (one row per moment, unique `subject_key`), `reminder_deliveries` (one row per plan+channel with attempts and provider status), `whatsapp_outbox` (manual/cloud queue with a consent snapshot and a 10-minute owner claim).
- Push reuses `notifications` for content/dedupe; manual WhatsApp writes an outbox row and is **never** marked sent until the owner confirms. Cloud acceptance is not delivery; the webhook updates provider status.
- Quiet hours are 21:00–09:00 Algiers for push; owner WhatsApp tasks respect shop hours 09:00–19:00. No message after expiry.
- Subject keys are versioned: `voucher:<id>:expiry:v1`, `voucher:<id>:final:v1`, `promise:<id>:reminder:v1`.
- The engine materializes plans for existing active vouchers, cancels on used/expired/deleted, claims due plans with `FOR UPDATE SKIP LOCKED`, retries push/cloud `[1, 5, 30]` minutes, and logs runs in `cron_runs`.
- The scheduler stays GitHub Actions; cadence moves to every 30 minutes (Neon free budget). Vercel's daily cron remains a backup. The cron route returns 200 when the lease is held.
- Consent is explicit per channel. Claim captures optional WhatsApp consent; push consent is captured in the reminder sheet on a user gesture. Opt-out cancels pending work. Inbound «إيقاف/STOP» sets `whatsapp_opt_out_at`.
- Outcomes carry `voucher_id`, `reminder_plan_id`, and an `attribution` enum; every read filters `reverted_at IS NULL`. The 48-hour return rate remains the one metric.

## Consequences

- The owner queue is now a required surface, not a nice-to-have. Today shows the next-up card and the unsent count.
- A push opt-in UI must ship with the engine; an engine without it is a fake feature.
- WhatsApp automation is **off by default**. Copy may claim automatic WhatsApp only when `whatsappCloudEnabled` is true and the WABA is approved. Until then the shop team sends from the queue.
- The Cloud setup (Meta Business, verification, number, template review, billing) is human work; the app can only prepare and queue.
- The old `queued_whatsapp` rows are legacy; the owner queue reads `whatsapp_outbox`. A one-time count/backfill is documented in the runbook.
- Delivery is best-effort. The app never claims a push was displayed or a WhatsApp was read.
- Privacy: push payloads carry a name, a time and a shop name; WhatsApp bodies carry the same. No purchase history, no location, no tracking.

## What we do not build

- No third reminder, no campaigns, no broadcasts, no SMS/OTP.
- No unofficial WhatsApp automation (number-ban risk).
- No automated WhatsApp before the Cloud flag is on.
- No location/geofence claim.

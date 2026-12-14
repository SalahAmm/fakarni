# v2.1 messaging engine — technical contract

- Related: ADR 0009; D3 `03-messaging.md`; E2 schema; E4 implementation.
- Status: implementation contract for E4.

## Tables (additive)

- `templates`: name, channel `whatsapp|push`, category `utility|marketing`, locale, body_ar/fr, variables jsonb (name/shop/gift/expiry/url), provider_name, provider_status `draft|pending|approved|rejected`, rejection_reason, created_by, timestamps. Unique provider_name+locale.
- `campaigns` extension: `type campaign|automation`, `channel push|whatsapp|both`, `audience jsonb` (filter AST + exclusions snapshot), `template_id`, `scheduled_at`, `timezone`, `created_by/approved_by`, `provider`, `cost_estimate`, `status draft|scheduled|sending|paused|completed|cancelled|failed`, counters. Keep legacy columns readable.
- `message_deliveries`: campaign_id, customer_id, channel, subscription_id nullable (push device), phone snapshot, status `queued|claimed|sent|delivered|read|failed|skipped`, provider_message_id, error, attempts, scheduled_at, sent_at, delivered_at, read_at, idempotency_key. Partial unique: `(campaign_id, customer_id, channel)` where subscription_id is null; `(campaign_id, subscription_id)` where not null. Index `(status, scheduled_at)`, `(campaign_id, status)`, `(customer_id, created_at)`.
- `automations`: name, trigger `gift_expiring|gift_used|expired|promise_due`, audience jsonb, delay_minutes, channel, template_id, enabled, quiet_hours/caps overrides, created_by, last_run_at. `automation_runs`: automation_id, campaign_id, status, totals, started/finished/error.
- `customers` marketing consent columns (E2); `settings` Cloud flags/template/price/quiet/caps/kill switch (some already).

## Campaign lifecycle

1. **Draft** — owner picks audience (AST/saved segment), template, channel, timing. Preview computes selected/excluded/sendable and cost; no rows yet.
2. **Review** — server recomputes counts; requires test-to-self for Cloud; hold-to-send; owner/manager role only.
3. **Scheduled/queued** — transaction creates campaign + one `message_deliveries` row per sendable recipient and channel (push per active subscription; WhatsApp per customer phone). Audience/exclusion snapshot stored for audit. Idempotency key `campaign:<id>:<customer>:v1` or `...:<subscription>`.
4. **Sending** — worker claims a batch with lease (`FOR UPDATE SKIP LOCKED` or update-returning), rechecks consent/quiet/caps/customer active/template approved, sends, records accepted/provider id, retries transient errors max 3 with backoff, permanent failures `failed` with reason. Never resend `sent|delivered|read`.
5. **Paused/cancelled** — stops queued rows; in-flight attempt finishes; cancel pending only. Kill switch pauses all campaigns and blocks new sends.
6. **Completed/failed** — counters; results page. Retry failed only.

## Worker

- Trigger: `/api/cron/run` (every 5 min GitHub cron) plus an owner “send now” drain route. Existing cron lock/lease is shared; campaign drain should use a short lease and not block the reminder engine; if shared lock is contended, run reminders first, campaign drain next, release.
- Batch size 40–50 per invocation (Vercel maxDuration 60 s); push can batch larger than Cloud. Continue on next cron; “send now” returns progress, not a promise of instant completion. Surface honest ETA.
- Re-check at send time: marketing consent, opt-out, customer deleted/test, quiet hours, frequency cap (one marketing/customer/14 days), campaign paused, template approved, channel gate.
- Idempotency unique index is the final guard against double sends; provider id stored before status `sent`.
- Logs/stats in `cron_runs.stats`; failures in delivery rows; system_errors only for unexpected exceptions (no PII).

## Channels

**Push:** every active `push_subscriptions` for the recipient; payload title/body/url; `web-push`; accepted means queued to push service, not displayed. Failed subscription gets 410/404 cleanup. No names on lock screen; URL pass/card or shop? Customer campaigns -> pass URL; owner notifications -> `/shop/...`.
**WhatsApp Cloud:** Graph `POST /{phone-number-id}/messages` with type=template, name/language/components; 2xx = accepted, store provider id; webhook maps sent/delivered/read/failed; signature HMAC; retry 5xx/timeouts, never retry 4xx except 429 with backoff. 24h session window: templates outbound; inbound replies create a window a human must answer; STOP/إيقاف -> marketing opt-out + suppression + cancel pending.
**Manual batch:** campaign deliveries with `status=manual_pending`; runner shows one card at a time (≤20), opens `wa.me` with prefilled message, persists index server-side, auto-lock suspended, “بعثت؟” confirm; copy fallback. This is not bulk and is labelled as such. Cloud is required for >20/true automatic.

## Gates and compliance

- Cloud requires: `whatsappCloudEnabled`, approved provider template, marketing consent for the recipient, spend cap configured, quiet/caps enabled, kill switch off.
- Marketing vs utility category enforced; one marketing message/customer/14 days; transactional reminders separate.
- Send window 09:00–19:00 Algiers; quiet 21:00–09:00; schedule auto-shifts; re-clamp at dispatch.
- Cost estimate uses editable per-message price; show “تقدير” not a bill; owner can stop.
- No guaranteed-delivery wording; “وصلو” only from webhook/owner confirmation; “مقبول” otherwise.

## Actions/routes

`createCampaignAction`, `previewAudienceAction`, `scheduleCampaignAction`, `sendCampaignNowAction`, `pauseCampaignAction`, `cancelCampaignAction`, `retryFailedAction`, `testSendAction`, `claimManualTaskAction`, `confirmManualSendAction`, `upsertTemplateAction`, `saveMessagingSettingsAction`; `GET/POST /api/whatsapp/webhook`; cron drain. All role-guarded owner/manager, audited; owner-only for Cloud/kill/spend.

## Edge cases

- 0 sendable -> refuse with bucket breakdown; 1 recipient still requires review.
- Consent revoked/deleted/paused between review and send -> skip that row, continue others; counts update.
- Template rejected/re-categorised after approval -> block send with Meta reason; settings tracker.
- Quiet/schedule conflict; owner send-now at 21:30 -> refuse or next 09:00.
- Partial failure/retry only failed; cancel pending; no resend sent; duplicate worker/lease; app restart mid-batch.
- Cloud accepted but no webhook -> “ما عندناش تأكيد”; never delivered.
- STOP/outbound reply race; number quality/ban; provider rate limit.
- Manual popup blocked/no WhatsApp -> copy fallback; lock mid-batch -> resume from server index.
- Cost/spend cap reached mid-campaign -> pause and show reason.
- Test recipient is excluded from metrics/attribution; test send never creates a campaign row.

## Tests

Fake providers; worker lease/idempotency/retry; consent/quiet/cap rejection at execution; duplicate click; webhook HMAC/status mapping/STOP; template gate; 0 recipients; partial failure/retry/cancel; manual resume; role guards; cost; audit. Load: 500-recipient campaign drains in batches without duplicate sends; p95 queue latency.

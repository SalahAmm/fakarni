# ADR 0009 — Bulk campaigns and automations with honest WhatsApp

- Status: Accepted
- Date: 2026-12-14
- Supersedes: ADR 0006 where it forbids campaigns/automation and the “no automated campaigns / no mass campaigns” rule in `AGENTS.md`.

## Context

The shop owner needs to contact many customers and stop doing routine follow-up by hand. The current app has one-at-a-time WhatsApp, a 48-hour reminder engine, unused `campaigns`/`outreach` tables, and no audience preview, consent, scheduling, quiet hours, caps, delivery status, retry/cancel or template tracking. A “send to everyone” button without consent and provider limits would be a ban risk and a lie: manual `wa.me` links cannot send bulk, and WhatsApp Cloud only sends approved templates, with per-message fees and a 24-hour reply window.

## Decision

Add a **Messages lane** beside the existing reminder engine:

- **Channels:** push, WhatsApp Cloud, and a manual batch queue. Manual is the default for reminders; Cloud is off until four gates are green: provider env, approved template, marketing consent, spend cap. Manual batch is capped at 20 and never presented as automatic bulk.
- **Campaigns:** audience snapshot, exclusions (no consent, opt-out, deleted, test, capped, already touched), AR/FR template, test-to-self, schedule/send-now, quiet hours 21:00–09:00 (send window 09:00–19:00), frequency cap one marketing message per customer per 14 days, editable per-message price/cost estimate, hold-to-send, retry failed only, cancel pending only, kill switch, audit.
- **Consent:** transactional reminder consent is not marketing consent. Add separate `marketing_whatsapp_opt_in`, `marketing_push_opt_in`, timestamp/source; STOP/إيقاف and push unsubscribe; campaign audiences require marketing consent. The claim consent row remains transactional.
- **Templates:** AR/FR library with approval status, category (utility/marketing), variables, provider name; Cloud sends only approved templates. Provider statuses are authoritative: accepted on 2xx, delivered only from webhook, never claim guaranteed delivery.
- **Automations/playbooks:** expiry reminder stays on the proven engine; post-visit care after `gift_used`/`bought`; win-back after expiry with one attempt; news requires marketing consent. Each playbook shows trigger, readiness, next run, last result, on/pause and a test. No raw rule builder in v1.
- **Queue:** a `message_deliveries` queue with lease, attempts, provider id, idempotency `campaign:<id>:<customer>:v1`; cron drain plus send-now; no duplicate sends. The 48h reminder engine keeps its own tables and behavior.
- **Owner notifications:** staff push for queue due/daily summary/campaign done; quiet 21–09; no names on the lock screen; clicks stay inside the shop app.
- **Copy:** no “one tap to 300”, no guaranteed delivery, no automatic WhatsApp before Cloud is enabled; the copy deck/tests are updated before UI.

## Consequences

- Meta business verification, phone number and template approval are external, cost-bearing prerequisites; the UI shows that latency honestly.
- The old AGENTS rule “no automated campaigns” is replaced by consent/caps/quiet/approval/Cloud-gated rules.
- Manual one-at-a-time remains as fallback; the 48h loop is not regressed.
- A new queue/worker and provider webhooks add operational surface; kill switch, caps, audit and delivery honesty are mandatory.
- Campaign attribution is an observation, not a revenue claim.

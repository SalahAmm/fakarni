# Glossary

The project's own words. No implementation detail, no spec prose.

- **Visitor** — a person who has claimed a VIP card and has not yet made their first purchase.
- **Buyer** — a customer with at least one logged purchase; repeat-care target.
- **Customer app (MyLife VIP)** — the customer-only PWA at `/{locale}`: claim, pass, gift, recover, privacy. No admin links.
- **Shop app (المحل — ماي لايف)** — the owner-only PWA at `/shop`, with its own manifest, service worker, session and language preference.
- **VIP card** — the customer's persistent digital identity: card token, QR, gift state, visit outcomes. v1 points/referral fields remain in schema but are not part of the product.
- **Card token** — the opaque 80-bit identifier in the customer's QR; it is not the phone number.
- **Claim** — the one-screen checkout: phone required, name optional, optional transactional reminder consent, then the pass.
- **Auto-recovery** — entering an existing phone and returning to the same card instead of creating a duplicate.
- **Re-issue** — creating a fresh 48h voucher for an existing customer with no active voucher, without creating a duplicate customer.
- **Visitor voucher** — the one-time 48-hour gift reserved for a new visitor; it expires, it is not a discount.
- **VIP offer** — the owner-editable bundle behind the visitor voucher (gift + care guide + reservation), never a price cut.
- **Purchase** — a logged order with a total value and optional advance; legacy v1 field, not part of v2.1.
- **Points / Referral / Birthday perk** — legacy v1 mechanics retained in schema but out of the v2.1 product.
- **Nudge** — the 3–24h reminder to an undecided visitor.
- **Expiry reminder** — push at expiry−12h and WhatsApp at expiry−6h for an active voucher.
- **Outreach** — a manual WhatsApp contact logged by staff from the queue.
- **Follow-up queue** — the prioritized list of customers needing manual contact.
- **Push subscription** — the customer device endpoint for free Web Push notifications; separate from staff push.
- **Quiet hours** — 21:00–09:00 Africa/Algiers by default; automated sends defer, campaign send window is 09:00–19:00.
- **Idempotency key** — the stable key guaranteeing one delivery/action per intended target.
- **Setup lock** — the irreversible state after the owner creates the shop; external visitors cannot reconfigure or reset.
- **Staff** — a person with a shop account: Owner, Manager or Counter. **Owner PIN** is now a per-staff 6-digit secret, scrypt-hashed.
- **Invite** — a single-use 24h code that lets a staff member set their own PIN and role.
- **Device** — a staff session tied to a revocable device row; owner can revoke one or all.
- **Recovery code** — a one-time printed owner code (hashed) plus an operator key; there is no UI PIN-reset backdoor.
- **Counter** — the role limited to Home/Scan/People outcomes and manual WhatsApp.
- **Manager** — Counter plus queue/bulk/campaigns/export/poster/new.
- **Owner** — Manager plus shop settings, team, security, Cloud/spend, data delete and kill switch.
- **Campaign** — an approved, audited send to a snapshot audience; push, WhatsApp Cloud or both; never a direct “send to all” loop.
- **Playbook / Automation** — a prebuilt rule (expiry, post-visit care, win-back, news) that creates campaigns; owner toggles, previews and tests it.
- **Template** — an AR/FR message with variables and a provider approval status, required for Cloud WhatsApp.
- **Marketing consent** — a separate opt-in for offers/news; never inferred from transactional reminder consent.
- **Message delivery** — one honest channel attempt: queued, claimed, sent/accepted, delivered (webhook), read, failed, skipped.
- **Manual batch** — a ≤20 WhatsApp handoff runner; slower and explicitly not automatic bulk.
- **Kill switch** — owner control that stops/pauses all sends and blocks new cloud sends.
- **Spend cap** — owner-set ceiling for Cloud message cost; reaching it pauses the campaign.
- **Cloud gate** — the four conditions required before Cloud: env, approved template, marketing consent, spend cap.
- **Segment** — a saved filter definition over customers (gift, outcome, consent, tags, dates…), not a static list.
- **Bulk action** — tag/export/delete/message over the filtered set, with preview/exclusions/undo.
- **Owner queue** — the follow-up screen for one-at-a-time tasks; the source of truth for manual outreach.
- **Owner Today / Home** — the command screen: next action, at-stake counters, today's arrivals.
- **Sign plate** — the deep-brand header in «نهار».
- **«نهار» (Nahar)** — the v2 design language: iOS grouped surfaces, ink/brand plate, Inter + Noto Sans Arabic, one moving number.
- **Attribution** — link from an outcome to a reminder/campaign; an observation, not a causal claim.
- **Undo** — a short window to revert an outcome/delete/tag; reverted outcomes are excluded from reads and return rate.
- **Funnel event** — a first-party `events` row (claim_view/start/submit/success/error, pass_view, install, reminder_opt_in, recover).
- **Feature flag** — server-side switch for claim V2, auto-lock, experiments and canary rollout.
- **Handoff** — handing the counter phone to the customer; one-tap “lock for customer”, auto-lock suspended while a WhatsApp task is pending.
- **Test row** — a customer/staff row marked as test; excluded from live queues, campaigns, metrics and exports.

## Out of scope (v2.1)

Payments/online checkout, POS/inventory/accounting, native apps, SMS/email, multi-tenant/SaaS, catalog, points/referrals/birthday, Wallet/geofence, AI copy, subdomain (deferred; seam reserved).

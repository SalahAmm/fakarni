# v2.1 messaging UX — Messages lane, campaigns, templates, automations

- Related: ADR 0009; D2 `02-owner-control.md`; `06-staff-auth.md`, `07-filters-segments.md`, `08-messaging-engine.md` (engine/tables); `docs/COPY.md`. Status: design contract for E2/E4; D3 owns UX, copy keys, states, metrics.
- Boundary: the 48-hour reminder engine is described, never rebuilt here. Messages is playbooks first, composer second; no raw rule builder, no “one tap to 300”. Copy lands in `docs/COPY.md` §9.10 and `lib/i18n/v2` before UI.
## Decisions
- **Messages is a top-level tab** at `/shop/messages` (Home/People/Scan/Messages/More) for owner + manager; counter never sees it (06 matrix). Owner-only: Cloud gates, spend cap, kill switch, template approval.
- **Playbooks, not campaigns, on Home.** Four plain-language plans: reminder (engine, read-only), post-visit care, win-back, news. Each card = trigger in words, readiness, next run, last result, one primary.
- **Audience = server snapshot + mandatory exclusion buckets** (07). Preview shows selected / excluded-by-bucket / sendable per channel, plus AR/FR split; zero sendable refuses.
- **Four Cloud gates are named, each with one fix action** (provider link, template approval, marketing consent, spend cap). Manager sees read-only; blocked in the Server Action, not only UI.
- **Manual batch capped at 20, labelled يدوي واحد واحد, never called bulk.** Above 20 manual disables with the reason and a Cloud pointer; no fake bulk button.
- **Marketing consent is separate from transactional.** Every campaign/automation send requires marketing opt-in; claim consent is not reused. STOP/إيقاف suppresses and cancels pending rows.
- **Hold-to-send 2 s is the final action**, count in the label; test-to-self mandatory before the first Cloud send per template+locale; owner/manager only, audited actor.
- **Schedule only 09:00–19:00 Algiers**; quiet 21:00–09:00 hard-blocks; send-now outside the window becomes schedule at the next slot; re-clamped at dispatch. **Frequency fixed at one marketing message/customer/14 days in v1**, plus loop guard: no campaign to a customer whose 48-hour voucher is still open.
- **Honest states only.** 2xx = مقبول; توصّل only from webhook; manual = بعثت after confirm; push accepted is never “delivered”; missing webhook shows ما عندناش تأكيد.
- **Cost is an estimate, labelled تقدير**, from an owner-entered per-message price; unknown stays unknown; spend cap pauses, never silently continues.
- **Kill switch owner-only**, pauses campaigns/automations, in-flight attempts finish, resume requires hold.
## IA and routes
- `/shop/messages` home: status strip (pending manual, scheduled today), kill-switch chip, one next-step card, plan cards, scheduled/running list, history + templates links.
- `/shop/messages/new?plan=<key>` — one-page composer, four sections, sticky primary, resumable draft.
- `/shop/messages/[id]` — one route, state machine: draft/ready → review; scheduled/sending/paused → live; completed/cancelled/failed → results. No dead-end URLs.
- `/shop/messages/history` (sent/scheduled/failed, filters), `/shop/messages/templates` + `[id]`, `/shop/messages/automations/[key]`.
- `/shop/settings/channels` (D2 screen, D3 contract): Cloud flags, credential status, price, spend cap, kill switch, read-only window/frequency. People bulk bar “message” opens this composer with the current AST pre-filled (07); it never sends directly.
## Messages home
- Header `messages.title`; second line `messages.home.status` with two counts or the kill-switch state.
- One primary, by rule: pending manual → كمّل المتابعة; draft → كمّل التحضير; scheduled today → شوف المجدول; else → ابدا رسالة.
- Plan card: icon, title, one-word state (واجدة/خاصها إعداد/موقوفة/بلا رضا), readiness line, last result, primary. Card body opens detail; only the primary is filled.
- Reminder card: شغال with next instant; موقوف if `reminderEnabled` off (Settings link); never editable here. News card with 0 marketing-consented sendable shows 0 + شوف علاش → consent breakdown sheet. Empty state `messages.empty` + three plans; no charts, no dashboard.
- Kill switch chip `messages.kill.on`; owner hold-confirm; others see state only. Offline: read-only snapshot, sends disabled with reason.
## Composer
- Step 1 audience: plan default, shared saved segments (07), `بدّل` opens FilterSheet; applied filter renders as readable Arabic chips, never JSON.
- Preview: selected n, sendable n, AR/FR split, per-channel availability, exclusion rows with count + one-line why. Exclusion sheet links to People filtered by the same AST minus that bucket.
- Live re-count on change (debounced server action); stale counts labelled جاري الحساب. Manual selected >20 disables the manual chip (`messages.manual.tooMany`); Cloud gates visible here too.
- Step 2 message: **Cloud** → pick approved paired template, body not editable inline (edits become a new provider draft); **manual + push** → editable AR/FR from playbook default.
- Variables are filled chips (اسم، المحل، الهدية، الوقت، الرابط) inserted by button; raw braces impossible; unresolved variables block continue.
- Live customer-bubble preview AR + FR; WhatsApp ≤320; push title ≤45/body ≤120; STOP line auto-added and not editable.
- Language routing: each recipient uses `customers.locale`, fallback AR; a missing approved locale blocks Cloud and offers استثني هذي اللغة.
- Step 3 channel: three chips (إشعار، يدوي حتى 20، واتساب رسمي) each with sendable count + disabled reason. Cloud strip = four gate rows with one action each; manager sees “خاص المالك”. Push shows subscriber count and the honest device-only line. Manual shows the cap and `messages.manual.hint`.
- Step 4 timing: segmented ابعث درك / برمج; filled button becomes برمج مع 09:00 outside the window. Picker constrained 09:00–19:00, snap line, next instant, frequency explanation, honest ETA per channel, summary line (channel, count, split, cost/unknown). Draft autosave; one unsaved sheet, no browser confirm.
## Review
- Server recomputes audience and shows the diff since draft (e.g. 34 → 32, 2 قالو توقف) with changed buckets.
- Rows: audience/exclusions; consent basis (source + date); template pair approvals per locale; test state; Cloud gate strip; cost; schedule; sender.
- Test-to-self: mandatory first Cloud send per template+locale; جاهز/ما جرّبناش/فشل with one action جرّب على رقمك; sends to `settings.whatsappE164`; excluded from counters and attribution.
- Primary is hold-to-send `messages.hold.label` with count, 2-second ring, release cancels, no `window.confirm`; disabled with the named blocker. Secondary رجوع للتعديل. Counter gets 403/no UI.
- After hold: حالة الإرسال + campaign id + شوف الحالة; no celebration, no “تم الإرسال للكل”.
## Live and results
- Header: state chip (مجدولة/جارية/موقوفة/مكمّلة/ملغاة/فشلت), progress `x/y`, honest ETA, kill chip. Counters في الدور/مقبول أو بعثت/توصّل/فشل/متخطى; clicking filters the recipient list.
- Row: name (shop-only), masked phone, locale, channel, state, provider time, human reason + machine code in overflow. No phone in push notifications.
- Actions: pause/resume (owner/manager), cancel pending (in-place confirm; `messages.cancel.hint` says sent rows stay), retry failed (disabled while sending; re-checks consent/window/cap; never resends sent/delivered/read), kill switch (owner).
- Stalled worker: no row change for 15 min while sending → `messages.stalled` + health link; never fake progress.
- Results: totals per bucket, failures grouped, opt-outs within 7 days, cost estimate, attribution `messages.result.attribution` only at n≥10 labelled ملاحظة; manual confirm = reach, not delivery.
## Templates library
- Groups rows by `provider_name` into an AR/FR pair: channel, category utility/marketing, provider status draft/pending/approved/rejected, locale completeness, last used, usage count.
- Detail: body per locale with variable chips and counts, category, provider name read-only after submit, status timeline, rejection reason, `جرّب على رقمك`, `استعمل في رسالة`.
- The app cannot submit or approve: owner/operator submits outside Meta; app records status; copy says review takes days and never implies instant approval. Editing an approved body creates a new draft and invalidates Cloud use of the old body; the send gate names it. Seeded defaults from playbooks; missing FR pair is a first-class state.
- Category rule: utility only when it references a real transaction (reminder/care); marketing for news/win-back; Meta re-categorisation blocks send with the reason.
## Automations
- `gift_expiring` and `promise_due` stay engine-owned: read-only cards, state, next run, Settings link; no duplication.
- `gift_used` post-visit: default off, fixed 1-day delay, one message, template; shows eligible count, consent count, 7-day result.
- `expired` win-back: default off, one attempt after expiry, excluded if an outcome exists; same readiness/consent/test contract.
- Detail: trigger in words, audience count, template, delay, on/pause, last runs, test, one blocked-reason line. No journeys, no “if no reply” branches; runs are campaigns `type=automation` (08), idempotent per customer, frequency-window skips recorded.
## Audience and exclusion buckets (server-computed, in this order)
1. `deleted` (deleted_at not null); 2. `test` (is_test).
3. `no_marketing_whatsapp_consent` / `no_marketing_push_consent` — opt-in false or older than marketing opt-out.
4. `opted_out` — STOP/إيقاف or channel unsubscribe.
5. `invalid_phone` — E.164 normalisation fails (WhatsApp).
6. `frequency_cap` — marketing delivery `sent|delivered|read` in the last 14 days.
7. `loop_open` — open unused voucher inside the 48-hour loop (never a third touch).
8. `already_targeted` — queued/claimed/sending row in another live campaign.
9. `no_channel` — no phone for WhatsApp, no active subscription for push.
- `selected − union(buckets) = sendable`; per-channel sendable recomputed. Preview payload: `{selected, excluded: {bucket: n}, sendable: {push, whatsapp_cloud, whatsapp_manual}, languageSplit}`.
- Counts are shown, never hidden (test rows labelled تجربة). Re-checked at dispatch: a late failure becomes `skipped` with the bucket reason and counters update.
## Cloud four gates (blocking, server-side)
- **G1 Provider**: `whatsappCloudEnabled`, token + phone number id, webhook secret configured so delivery can be honest. Fix: Settings → Channels; operator runbook.
- **G2 Template**: pair approved for every audience locale, category matches purpose, variables complete. Fix: templates detail or exclude that locale.
- **G3 Consent**: every sendable recipient has marketing consent with a source; no transactional reuse. Fix: consent sheet or narrower segment.
- **G4 Spend**: monthly cap configured and this campaign fits it. Fix: Settings → cap.
- Interlocks outside the four: kill switch off, window/quiet enabled, worker healthy, campaign not paused. Each gate = one status line + one action; manager sees status only.
## Manual batch (≤20)
- Eligible when sendable ≤20, manual enabled, marketing consent, valid phone. Rows are `message_deliveries` with `status=manual_pending` (08).
- Runner: one card, `x/y`, name + local phone, prefilled body, primary `messages.manual.open` (wa.me); return → `بعثت؟` confirms sent + actor + time; حيّد skips with a reason chip; نسخ for missing WhatsApp/popup block.
- Position server-persisted; restart/lock resumes at the same recipient; auto-lock suspended only while handoff pending (06); lease returns an abandoned row to manual_pending.
- Pause stops the runner; cancel stops remaining rows only; confirmed rows stay sent. No silent Cloud fallback; a blocked channel says why and offers resume later or a narrower list.
## Scheduling, quiet hours and caps
- Window 09:00–19:00 Algiers; quiet 21:00–09:00; stored UTC, displayed Algiers; snap to next window with visible reason.
- Send-now after 19:00/before 09:00 refused in place and becomes a schedule; no “will send at midnight”.
- Frequency 14 days fixed; daily campaign cap (default 200, Settings) and 40–50 per invocation (08); cap reached → paused with reason, resumes 09:00.
- Loop guard prevents campaigns to open vouchers; the reminder engine keeps its own two-touch cap, quiet rules and tables untouched.
- Kill switch pauses scheduled/running and blocks new sends; resume requires hold and re-check.
## Cost estimate
- Settings: `perMessagePriceDa` (owner-entered from the Meta invoice), `monthlySpendCapDa`, optional per-campaign recipient cap.
- Estimate = sendable × price (push 0) shown as `messages.review.cost` + تقدير; results keep it.
- Price unset → `messages.review.costUnknown` + one action to Settings; manual stays possible, Cloud blocked only by G4 if the cap is unset. Spend from accepted/delivered rows × price; if the cap would be exceeded → pause with reason, no silent drop.
## Consent, STOP and the 24-hour window
- Two families: transactional (claim/reminder) and marketing (new columns: value + timestamp + source). Sources: card reminder sheet row, claim optional row unchecked, staff new-visitor optional row unchecked, customer card settings row.
- STOP/إيقاف/tوقف via webhook sets opt-in false + opt-out timestamp + cancels pending marketing deliveries and automation runs; transactional work is only affected if transactional consent is withdrawn.
- Consent snapshot per delivery (at/version/source) and re-checked at dispatch; withdrawal between review and send → `opted_out`, skip that row.
- 24-hour window: outbound campaign traffic is templates only; inbound replies open a customer-service window but v1 has no reply inbox — the owner answers from WhatsApp Business and copy says so. No auto-reply, no inbound bot.
- Push marketing consent is separate from browser permission; permission alone is never consent.
## Owner notifications
- `staff_push_subscriptions` only (never customer devices): 09:00 manual-queue digest when tasks >0, campaign completed/failed, campaign blocked by a gate before its window closes, kill switch flipped.
- Quiet 21:00–09:00 (digest at 09:00); no names/phones on the lock screen, only counts and a lane word; click → `/shop/messages` or the campaign.
- Messages tab badge = pending manual + scheduled today; clears on visit, not on send.
## Delivery honesty (UI label ← source)
| Label | Shown when | Never |
|---|---|---|
| في الدور | row queued/scheduled, not attempted | counts as reach |
| مقبول | Cloud 2xx, provider id stored | not delivered |
| توصّل | webhook delivered/read | never inferred from 2xx |
| بعثت | owner confirmed a manual send | reach, not provider delivery |
| فشل | permanent provider/worker failure | no retry loop claimed |
| متخطى | exclusion bucket at dispatch | no silent disappearance |
| ما عندناش تأكيد | accepted, no webhook yet | no guessing |
| تبعث | push service accepted | never “وصل” or “شاف” |
## Copy keys (exact; full namespace added to `docs/COPY.md` §9.10 before UI)
| Key | العربية | Français |
|---|---|---|
| `messages.title` | الرسائل | Messages |
| `messages.next` | الخطوة الجاية | Prochaine étape |
| `messages.plan.reminder` | تذكير نهاية الهدية | Rappel fin de cadeau |
| `messages.plan.reminderHint` | التذكير موجود. واتساب في المتابعة. | Rappel en place. WhatsApp dans les relances. |
| `messages.plan.followup` | متابعة بعد الزيارة | Suivi après visite |
| `messages.plan.winback` | رجوع اللي ما رجعش | Visiteurs sans retour |
| `messages.plan.news` | خبر جديد | Nouveauté |
| `messages.start` | ابدا رسالة | Nouvel envoi |
| `messages.audience.sendable` | {n} يقدرو يوصلو | {n} joignables |
| `messages.audience.excluded` | {n} محيّدين | {n} exclus |
| `messages.exclusion.noConsent` | بلا رضا الخبار | Sans accord nouveautés |
| `messages.exclusion.optedOut` | قالو توقف | Ont dit stop |
| `messages.exclusion.frequency` | تعيّط ليهم مؤخراً | Contactés récemment |
| `messages.exclusion.loop` | عندهم تذكير جاري | Rappel en cours |
| `messages.manual.hint` | يدوي، واحد واحد. تبعث ونتا تأكد. | Manuel, un par un. Vous envoyez et confirmez. |
| `messages.manual.tooMany` | فوق 20، لازم واتساب رسمي. | Au-delà de 20, WhatsApp Cloud est requis. |
| `messages.gate.template` | القالب ماشي مقبول | Modèle non approuvé |
| `messages.test.title` | جرّب على رقمك | Testez sur votre numéro |
| `messages.review.cost` | التقدير {amount} دج | Estimation {amount} DA |
| `messages.review.costUnknown` | السومة ماشي معروفة | Coût non connu |
| `messages.hold.cta` | شدّ 2 ثواني | Maintenez 2 s |
| `messages.hold.label` | باش تبعث لـ {n} | Pour envoyer à {n} |
| `messages.status.queued` | في الدور | En file |
| `messages.status.accepted` | مقبول | Accepté |
| `messages.status.delivered` | توصّل | Livré |
| `messages.status.failed` | فشل | Échec |
| `messages.status.skipped` | متخطى | Ignoré |
| `messages.status.unconfirmed` | ما عندناش تأكيد | Sans confirmation |
| `messages.action.pause` | وقّف | Pause |
| `messages.action.resume` | كمّل | Reprendre |
| `messages.action.cancel` | ألغي الباقي | Annuler le reste |
| `messages.cancel.hint` | اللي تبعث يبقى. الباقي يتوقّف. | Les envois restent. Le reste s'arrête. |
| `messages.action.retryFailed` | عاود الفاشلين ({n}) | Réessayer les échecs ({n}) |
| `messages.kill.title` | وقّف كل الرسائل | Tout arrêter |
| `messages.kill.on` | الرسائل موقوفة | Envois arrêtés |
| `messages.kill.confirm` | يتوقّف كلشي الجاي. | Tout ce qui suit s'arrête. |
| `messages.result.attribution` | من {n} رجعو {m}. ملاحظة. | Sur {n}, {m} retours. Observation. |
| `consent.marketing` | رضا الخبار | Accord nouveautés |
| `consent.marketingHint` | رضا الهدية ما يكفيش. لازم رضا جديد. | L'accord cadeau ne suffit pas. Un nouvel accord est requis. |
- Remaining keys (same table pattern): `messages.home.*`, `messages.plan.*Hint`, `messages.audience.title/selected/languageSplit/recomputing`, `messages.exclusion.deleted/test/invalidPhone/noChannel/alreadyTargeted`, `messages.channel.*`, `messages.gate.provider/consent/spend/kill/managerOnly/fix.*`, `messages.step.*`, `messages.review.*`, `messages.test.pending/done/failed/required`, `messages.schedule.*`, `messages.status.sending/manualConfirmed`, `messages.action.open/confirm/copy/copied`, `messages.template.*`, `automation.*`, `templates.*`, `messages.error.*`, `messages.aria.*`, `messages.empty/offline/stalled`.
- Tests: copy parity, banned terms, claims (no automatic/gratuit/guarantee), CTA ≤28, WhatsApp ≤320, push 45/120, allowed placeholders only; deck lands before UI.
## Metrics
- Funnel (first-party only): `messages_home_view` → `plan_open` → `composer_start` → `audience_preview` → `template_pick` → `test_send` → `review_view` → `hold_start/hold_cancel` → `campaign_created` → `campaign_scheduled` → `delivery_accepted` → `delivery_delivered/failed` → `campaign_completed`; props campaign id/plan/channel/counts, no PII.
- Lane success: Home → review ≤3 taps; composer → send p50 ≤2 min for ≤200 Cloud; manual send p50 ≤25 s, p90 ≤40 s; 0 campaigns with 0 sendable; 0 gates shown as generic errors. Guardrails provable from audit: 0 unconsented, 0 quiet/out-of-window, 0 over frequency/daily cap, 0 duplicate sends, 0 “توصّل” without webhook, 0 manual rows counted as delivered, kill switch proven in staging.
- Per campaign: accepted, delivered, failed by reason, skipped by bucket, opt-outs within 7 days per 100 sends (initial review threshold 2/100, pause suggested above), template rejections, approval latency days.
- Attribution: outcomes for reached customers, n≥10, labelled ملاحظة; never revenue or causal.
- Acceptance: unit tests gates/buckets/idempotency/quiet/cap; E2E composer→review→hold→send with fake provider; no `window.confirm`/raw braces; manual resume; copy tests; zero P1/P2.
## Edge cases
- Quiet/schedule conflict at review or dispatch → shift to next slot with reason; never send late.
- Cloud accepted, webhook missing → ما عندناش تأكيد; never auto-promote to delivered.
- Template rejected/re-categorised after approval → blocked with Meta reason; accepted sends keep status.
- Consent withdrawn/deleted between review and send → skip that row, continue, update counters; STOP cancels remaining.
- Spend/daily cap reached mid-campaign → pause with reason; resume only by explicit action, no silent drop.
- Manual >20, WhatsApp missing or popup blocked → cap or copy fallback; no silent channel switch.
- Restart/lock mid-manual-batch → resume at server position; auto-lock suspended only during handoff.
- Two staff on one campaign → campaign lease + read-only running state; duplicate claims impossible.
- Worker down/cron delayed → stalled state, honest ETA, health link; send-now says في الدور, not “sent”.
- Test-to-self fails → first Cloud send blocked with provider reason; no “try anyway”.
- 0 subscribers, missing language pair, 0 sendable, deleted/test rows, invalid phone → named states, never generic errors. Inbound reply in the 24h window → no auto-reply; owner answers from WhatsApp Business; copy says so.
## Dependencies, out of scope
- Depends on E1 `/shop` routes; E2 tables from 08 (`templates`, `campaigns` extension, `message_deliveries`, `automations`, `automation_runs`, marketing consent columns); E3 roles/audit; E4 worker/channels; E5 AST/segments; D2 Settings shell + channels screen.
- Out of scope v1: inbound reply inbox/chat, auto-replies, WhatsApp flows/buttons, template submission automation, SMS, CSV import, multi-step journeys, A/B message tests, per-campaign revenue, per-recipient timezones.
- Gate: §Metrics acceptance + `08-messaging-engine.md` tests; a missing role guard or UI-only gate is a P1.

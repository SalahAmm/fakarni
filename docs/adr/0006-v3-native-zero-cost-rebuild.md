# ADR 0006 — v3 native rebuild on a $0, manual-WhatsApp-only stack

- Status: accepted (2026-12-14, owner decision at rebuild kickoff)
- Branch: `feat/v3-native-rebuild` from `restore/v1-pre-v2` (95d1b76)
- Supersedes in part: ADR 0001 (dual-channel stays, WhatsApp half becomes manual-only)

## Context

The v2.1 line (`feat/v2-1-production`) proved the loop but grew a second product around it: staff RBAC, campaigns, automations, Cloud gates, a marketing-consent lane — none of which a single-counter cash shop uses daily, and Cloud violates the owner's hard constraint: **no API cost, ever**. Copy had drifted into v1 mechanics (points/referral/birthday promotion, marketing-flavoured consent) that contradict `docs/business/`.

## Decision

1. **Full rebuild from the pre-v2 base**, keeping tech (Next 16, Drizzle/Neon, Tailwind 4, shadcn base-nova on Base UI, Motion in owner/pass islands only) and proven behaviour (claim dedupe, reminder idempotency, consent evidence, quiet hours). Proven logic is ported behaviour-first with tests, not file-copied.
2. **No WhatsApp Cloud API in v3.** Reminder WhatsApp messages are owner-queue tasks: prefilled `wa.me` deep link, owner taps send, owner confirms. States stay honest: `queued ≠ sent ≠ delivered`; the app never claims a manual message was delivered or read.
3. **No paid APIs anywhere.** Vercel Hobby + Neon Free + GitHub Actions cron + Web Push (VAPID) + self-hosted fonts/images. Zero third-party requests.
4. **Single-owner model stays** (per-user staff RBAC deferred; the shop floor is one person). Setup lock + 6-digit PIN + no reset backdoor unchanged.
5. **Design language «الجيب» (Pocket):** iOS-native grouped surfaces, sheets, spring press feedback, safe areas, AA tokens light+dark. Claim route imports no owner kit and no Motion (JS budget). Both iOS Safari and Android Chrome first-class.
6. **Copy rewrite:** Algerian-dialect Arabic leads in `lib/i18n/ar.ts`/`owner.ts`, French mirrors shape-identical. Consent copy is transactional-only. Points/referral/birthday copy is no longer promoted on customer surfaces (keys retained one release for shape parity, values rewritten to gift/expiry/promise facts).
7. **Semi-offline:** pass + owner snapshot cached; static assets immutable; writes stay disabled offline with a visible reason until the outbox wave lands (idempotency-keyed sync).

## Consequences

- Schema wave (migration 0003+) still to land: nullable customer name, `settings.gift_stock`, consent timestamps, reminder plan/delivery/outbox tables ported from the v2.1 design, simplified (no campaigns/templates/marketing tables).
- The v2.1 branch remains the reference implementation and launch fallback until v3 passes the same gates (typecheck/lint/tests/build, Lighthouse claim, axe, offline, brother-clone QA).
- If the owner later wants Cloud, that is a new ADR with a cost model — it is not a flag flip in v3.

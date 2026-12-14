# Fakarni v2.1 — production shop OS program

- Status: in implementation
- Date: 2026-12-14
- Branch: `feat/v2-1-production`
- Related: ADRs 0008 (two apps), 0009 (campaigns/automations), 0010 (staff/RBAC), 0011 (production ops); `docs/design/v2/` for the «نهار» visual language; `docs/audit/V2-QA.md` for the v2 baseline.

## What this program changes

v2 proved the loop but left the product at prototype level: one shared customer/owner shell, one PIN, one-at-a-time WhatsApp, no segments/bulk, a long Settings page, no E2E, and a fragile evidence set. v2.1 turns it into two clean products on one deployment:

- **MyLife VIP** — customer at `/{locale}`, checkout-grade one-screen claim and pass.
- **المحل — ماي لايف** — owner at `/shop`, its own PWA/session/language, staff roles, People/filters/segments/bulk, Messages/campaigns/automations, Insights, Settings.
- **Production** — CI/E2E/visual/a11y/Lighthouse, observability, backups/restore, launch/rollback.

## Non-negotiables

- Keep the 48-hour gift loop and the «نهار» language.
- No production reset; additive migrations; launch is a gate.
- WhatsApp Cloud only with approved templates, marketing consent, spend cap and kill switch; manual batch is the fallback.
- No client third-party analytics; first-party funnel only.
- The owner must be able to run the daily loop without technical knowledge.

## Workstreams

| # | Owner | Deliverable |
|---|---|---|
| D1 | Customer completion | one-screen checkout spec, funnel/A-B |
| D2 | Owner control | Home/People/Scan/Messages/More IA, onboarding |
| D3 | Messaging UX | playbooks, composer, templates, status |
| D4 | Visual system | Arabic typography, tokens, shared primitives, evidence |
| D5 | Separation/onboarding | two roots, PWA/SW/cookies, staff first-run |
| E1 | Platform | `/shop` split, manifests, SW v6, redirects |
| E2 | Data | staff/tags/segments/campaigns/messages/automations/consent |
| E3 | Auth | staff/PIN/invites/devices/RBAC/audit |
| E4 | Messaging | queue/worker, push, Cloud, manual batch, caps/kill |
| E5 | Filters | AST, saved segments, counts, bulk actions |
| E6 | Customer eng | claim/pass, reissue, funnel, install/reminder |
| E7 | Owner backend | read models/actions/insights/attribution |
| E8 | Reliability | errors, logs, uptime, backups/restore, SLOs |
| E9 | Performance | bundles, fonts, PWA, offline, indexes |
| E10 | Release | Playwright, visual, axe, Lighthouse, staging/rollback |
| Q1/Q2 | QA | matrix, edge cases, device/security/load, fix loop |

## Phases

0. Lock: ADRs, Next 16 two-root/PWA spike, tasks, evidence matrix.
1. Foundation: two roots, `/shop`, manifests/SW/cookies, staff/RBAC, flags, E2E harness.
2. Customer checkout: claim/pass, optional name, error preservation, reissue, install/reminder, funnel/A-B.
3. Owner control + People: Home, filters/segments/bulk, Settings subpages, onboarding, staff UI.
4. Messages + automations: playbooks, composer, templates, manual batch, Cloud gates, worker, statuses, kill switch.
5. Production hardening: observability, backups, security, performance, CI/staging, docs.
6. QA + fixes: E2E/visual/axe/device/load/security, zero P1/P2.
7. Launch: production migration after backup, env/Meta, poster, training, rollback.

## Acceptance (headline)

- Claim start→success **78% / +18 pts** over baseline; 100% errors keep input; p50 claim→pass ≤25s; install ≥35%; reminder opt-in ≥55%; Lighthouse ≥95.
- Scan→outcome median ≤10s/p90 ≤20s; follow-up ≤25s/≤2 taps; settings save p90 ≤30s; onboarding to first scan ≤5 min.
- Zero unconsented/quiet-hour/over-cap sends; no delivered claim before provider confirmation; manual batch ≤20; kill switch proven.
- Zero cross-app sessions/notifications; two distinct installs; old shortcuts land on the PIN wall.
- E2E/axe/Lighthouse green; backup restore drill passed; zero P1/P2; owner sign-off.

## Current baseline

34 routes, 106 unit tests, build green, Lighthouse claim 94, no Playwright E2E, one shared manifest/root/SW, one PIN, one-at-a-time WhatsApp, campaigns/outreach unused, no segments/bulk, Settings 3,126px, setup still v1 paper, evidence contradictions noted in the D4/D5 audits. The v2 QA report is `docs/audit/V2-QA.md`; this program supersedes its known deviations.

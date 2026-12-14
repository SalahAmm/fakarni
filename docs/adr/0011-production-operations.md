# ADR 0011 — Production operations: CI, observability, backups, launch

- Status: Accepted
- Date: 2026-12-14

## Context

The v2 app has unit tests and a green build but no Playwright E2E, no staging gate, no structured error capture, no restore drill, no canary/rollback procedure and a 94 Lighthouse claim score. The owner wants company-grade production behavior while the stack remains Vercel + Neon + GitHub and no third-party client scripts are allowed.

## Decision

- **CI:** GitHub Actions runs migration drift, typecheck, lint, unit tests, build, Playwright E2E, axe, visual regression and Lighthouse on every PR/main. E2E uses an isolated test DB/Neon branch with fixtures and fake WhatsApp/push providers; no real sends. Preview/staging runs the same migration chain.
- **Migrations:** additive/backward-compatible only; a production migration requires a fresh backup, a copy rehearsal, and a written rollback (Vercel instant rollback + forward-fix migration).
- **Observability:** server-side structured logs, a `system_errors` table (no PII), Vercel logs, an uptime GitHub Action that opens/pings a developer alert, optional server-only Sentry behind a flag. No client third-party analytics; funnel events stay first-party in `events`. The owner sees a simple health line, not stack traces.
- **Backups/DR:** Neon PITR plus weekly encrypted `pg_dump` artifact; restore drill documented and executed before launch; RPO/RTO targets in the runbook.
- **Security:** RBAC/audit, CSRF, IP/staff/phone rate limits, cookie scopes, webhook HMAC, CSP/HSTS, secret rotation, dependency scanning, PII minimization, export/delete.
- **Performance:** claim Lighthouse ≥95, LCP ≤2.0s, CLS ≤0.05, owner INP ≤200ms; measured in CI, not claimed.
- **Release:** feature flags, canary/shop-owner pilot, kill switch for sends, rollback, owner sign-off on the live loop before broad rollout.
- **Docs:** ADRs, runbook, owner manual AR/FR, support/incident, backup/restore, WhatsApp setup/cost, staff onboarding.

## Consequences

- CI time increases; E2E needs a seeded DB and provider fakes.
- Self-hosted error capture is less capable than a full APM; optional server Sentry is an explicit, PII-scrubbed escape hatch.
- Launch is a gate, not a push: no production data reset, no real bulk sends, no Cloud enable without owner approval.
- The old V2-QA “94 / not 95” and “no E2E” are superseded by measured gates.

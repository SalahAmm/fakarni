# v2.1 release candidate — status

- Date: 2026-12-14
- Branch: `feat/v2-1-production`
- Status: **RC built and tested; production launch is the only remaining step (requires explicit go).**

## Gates (isolated `fakarni_ci` DB; no production touch, no real sends)

| Gate | Result |
|---|---|
| `pnpm typecheck` | 0 errors |
| `pnpm lint` | 0 errors (17 warnings) |
| `pnpm test` (isolated DB) | **680/680 pass**, 34 files |
| `pnpm build` | production build green |
| Route smoke (`/api/health`, claim AR/FR, `/shop/login`, manifests) | 200; `/shop`/people/messages/onboarding 307 to login with `next` |
| Owner deep link → PIN → `/shop/messages` | works |
| `/shop/settings/security` | 200, PIN form renders |
| Isolated DB | dedicated `fakarni_ci`, migrated through `0005`, seeded |
| No production data | no writes; production DB not migrated |

## What was built

Two separate apps (`/{locale}` customer, `/shop` owner) with separate manifests/SW/cookies/sessions; staff roles/PIN/invites/devices/recovery via operator CLI; checkout-grade claim with optional name/error preservation/reissue/funnel/A-B; pass active/expired/used; owner Home/People/Messages/Insights/Settings/Team/Onboarding; advanced filter AST/saved segments/bulk; push/manual/Cloud-gated campaigns, templates, exclusions, quiet/caps/kill switch; automations runner + playbooks; messaging settings; first-party funnel; observability/health/uptime/backups runbook; copy deck AR/FR; tests.

## Known deviations (honest)

1. **Claim Lighthouse 94**, not 95: LCP ~1.1s, CLS 0, TBT 282–660ms; JS 162.6 KiB and fonts 234 KiB. React hydration floor; documented in `PERF.md`.
2. **CI needs the `E2E_DATABASE_URL` repository secret**; until set, the integration/E2E/Lighthouse jobs fail by design (never skip). CI has not been run from this session.
3. **Production migration not applied**; launch is a user-gated step (backup → `0005` → health → deploy → smoke).
4. WhatsApp Cloud remains **off** (Meta/template/cost approval); manual/push work. Marketing consent is separate.
5. Vercel `apps/web` deploy and owner/staff training are outside this RC.
6. Some P3 polish remains (owner recovery-code printing deliberately not implemented; operator CLI is the recovery path; 200% text edge cases; manager read-only settings inconsistency).

## Launch checklist (after your go)

1. Backup production (Neon PITR + dump artifact) and rehearse on a copy.
2. Apply additive migrations `0003`–`0005`; verify `/api/health` returns 200.
3. Set `SESSION_SECRET`, `CRON_SECRET`, `SETUP_KEY`, VAPID, `E2E_DATABASE_URL`, and (only when ready) WhatsApp env + approved template.
4. Deploy; smoke `/ar/claim`, `/shop/login`, one pass end-to-end; print poster from the production domain.
5. Keep Cloud/kill switch off; no bulk sends until signed off.

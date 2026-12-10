<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Fakarni engineering guide

## Product

Fakarni is a single-tenant, Arabic-first PWA for MyLifeMattress (Chéraga, Alger). It turns showroom visitors into VIP buyers, runs a 48-hour walk-in gift, keeps a digital loyalty card, and drives manual WhatsApp follow-up. $0 stack: Vercel Hobby, Neon Free, GitHub Actions, Web Push.

Customer surface is **MyLife VIP**; **Fakarni** is the platform name.

## Commands

```bash
pnpm dev
pnpm build
pnpm lint
pnpm typecheck
pnpm test
pnpm db:generate
pnpm db:migrate
pnpm db:seed       # development demo data only
```

## Rules

- Read `node_modules/next/dist/docs/` before changing framework behavior. Next 16: async `params`/`cookies`/`headers`, `revalidateTag(tag, profile)` or `updateTag(tag)` from Server Actions, no `next lint`.
- Server Components by default. Public client islands: variant picker, claim/recover forms, countdown, push opt-in, install guide, share actions, service worker registration, event beacon.
- All mutations are Server Actions with Zod validation and `requireAdmin`/setup guards. Never trust FormData.
- Public settings/catalog must never include `pin_hash`, `pin_version`, `session_version`, or other secrets.
- Use `updateTag('settings' | 'catalog')` from admin Server Actions; use `revalidateTag(tag, 'max')` only in route handlers.
- Money is integer DA. Points are integers. Times are UTC timestamps displayed in `Africa/Algiers`.
- Write Arabic copy in `lib/i18n/ar.ts` and French in `fr.ts`. Keep both shapes identical.
- Use coss primitives from `components/ui` in admin. Do not introduce Sheet; use Drawer. Do not use Sonner.
- Public pages must stay small: no animation/chart/date libraries, no third-party scripts, no barrel icon imports.
- Respect the setup lock, single-owner PIN model, and no-OTP recovery trade-off. Do not add a PIN reset backdoor.
- Anything involving customer data must be exportable and deletable by the owner.

## Performance budgets

- Lighthouse mobile ≥95.
- LCP ≤2.0s, CLS ≤0.05, INP ≤200ms on a mid-range phone/Slow 4G.
- Public first-load JS ≤100KB gzip target (130KB ceiling).
- Zero third-party requests. One self-hosted font family.
- Measure with Lighthouse against a production build; do not claim performance without numbers.

## Domain docs

- `GLOSSARY.md` — canonical product vocabulary.
- `docs/agents/` — issue tracker and domain-doc consumer rules.
- `docs/adr/` — hard-to-reverse decisions.
- `docs/COPY.md` — approved offer language and claims register.
- `docs/runbook.md` — owner operations.

## Matt Pocock skills

The full Matt Pocock engineering skill set is installed globally at `C:\Users\Fool\.agents\skills` (including `setup-matt-pocock-skills`, `grill-with-docs`, `grilling`, `domain-modeling`, `tdd`, `code-review`, `codebase-design`, `diagnosing-bugs`, `writing-for-agents`, `wizard`). DSH exposes the `mp-*` subset in the active catalog.

Use:
- `grill-with-docs` before a fuzzy change; write terms into `GLOSSARY.md` and only qualifying decisions into ADRs.
- `mp-tdd` for domain logic (phone, points, vouchers, referrals, exports, automation idempotency).
- `mp-code-review` before a deploy; review standards and spec separately.
- `mp-codebase-design` when changing module seams.
- `mp-writing-for-agents` when editing this file or a skill.
- UI: `coss`, `ui-ux-pro-max`, `mobile-native`, `impeccable`, `frontend-design`, `emil-design-eng`, `fix-layout-shift`.

Do not create a `CLAUDE.md`; this repo uses `AGENTS.md`.

## Skills output

- Issue tracker: GitHub Issues in `SalahAmm/fakarni`, canonical triage labels.
- Domain layout: single-context (`GLOSSARY.md` + `docs/adr/`).
- See `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, `docs/agents/domain.md`.

## Agent skills

### Issue tracker

GitHub Issues in `SalahAmm/fakarni` via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical five labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/`. See `docs/agents/domain.md`.


<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Fakarni engineering guide

## Product

Fakarni is a single-tenant, Arabic-first PWA for MyLifeMattress (Chéraga, Alger). It does **one loop**: a 48-hour walk-in VIP pass, the customer’s «الوعد» promise, and Owner Today (promises + follow-up + scan + outcomes). Everything else is deliberately cut.

**v3 rebuild** (`feat/v3-native-rebuild`, ADR 0006 in `docs/adr/`, context in `PRODUCT.md`): native-feel Pocket («الجيب») UI, rewritten Algerian-dialect copy, **$0 running cost — no WhatsApp Cloud API, no paid APIs ever**; WhatsApp is a manual owner tap (`wa.me` + confirm), push is free Web Push. The v2.1 line on `feat/v2-1-production` is the reference/launch fallback until v3 passes the same gates.

Customer surface is **MyLife VIP**; **Fakarni** is the platform name.

## Commands

```bash
pnpm dev
pnpm build
pnpm start
pnpm lint
pnpm typecheck
pnpm test
pnpm db:generate
pnpm db:migrate
```

## Rules

- Read `node_modules/next/dist/docs/` before changing framework behavior. Next 16: async `params`/`cookies`/`headers`, `revalidateTag(tag, profile)` or `updateTag(tag)` from Server Actions, no `next lint`.
- Server Components by default. Client islands are only: claim form pending/error state, pass tape + promise panel + card actions, install guide/sheet, scanner, Today/customer action buttons and sheets, settings/setup/login/new-visitor forms, auto-lock, service worker registration. Motion only in pass/owner islands — never on the claim route.
- All mutations are Server Actions with Zod validation and `requireAdmin`/setup guards. Never trust FormData.
- Public settings must never include `pin_hash`, `pin_version`, `session_version`, or other secrets.
- Use `updateTag('settings')` from admin Server Actions; use `revalidateTag(tag, 'max')` only in route handlers.
- Times are UTC timestamps displayed in `Africa/Algiers`. Phones are normalized E.164; display local `05…`.
- Copy: `lib/i18n/owner.ts` is the live surface copy (claim/card/promise/Today/scan…); `lib/i18n/ar.ts`+`fr.ts` carry dictionary/metadata/privacy copy. Algerian dialect leads, FR mirrors — keep shapes identical, never hard-code strings in components. Consent copy is transactional-only (reminders about the gift), never marketing. Use the `copywriting`/`product-marketing`/`offers` skills before rewriting a surface.
- UI is the Pocket system: tokens in `app/globals.css`, primitives in `lib/ui/public-styles.ts` + shadcn `base-nova` (`components/ui/*`) on Base UI, cva variants, lucide icons only. 44/56/64px targets, logical properties, safe areas, 16px inputs, shadows only sheet/toast.
- Respect the setup lock, single-owner PIN model, 6-digit new PIN, auto-lock (5 min background / 15 min idle), and no-OTP/no-reset trade-off. Never add a PIN reset backdoor.
- Customer data must be exportable (CSV in Settings) and deletable (scan customer sheet). Production data must never be reset by an agent.
- Offline: pass and owner last snapshot are cached; do not cache secrets. Offline outcomes are read-only until the outbox lands.
- No native Wallet, no background geofence, no WhatsApp API, no automated campaigns. Copy must not imply them.

## Performance budgets

- Lighthouse mobile ≥95 on claim; LCP ≤2.0s, CLS ≤0.05, INP ≤200ms on mid-range phone/Slow 4G.
- Public first-load JS is dominated by the React/Next floor (~110KB gzip); keep it near that floor and do not add client libraries.
- Zero third-party requests. Self-hosted fonts only (IBM Plex Sans Arabic 400/600 preloaded + Noto Kufi Arabic headings, not preloaded). Brand images are same-origin WebP under `public/brand/`.
- Measure against a production build; do not claim performance without numbers.

## Domain docs

- `GLOSSARY.md` — canonical product vocabulary.
- `docs/agents/` — issue tracker and domain-doc consumer rules.
- `docs/adr/` — hard-to-reverse decisions.
- `docs/COPY.md` — approved offer language and claims register.
- `docs/design/` — focused flows, direction, blueprints, copy, product intent.
- `docs/business/` — the Algerian cash-shop business case, metric, gift economics.
- `docs/runbook.md` — owner operations.

## Matt Pocock skills

The Matt Pocock skill set (40 skills incl. `setup-matt-pocock-skills`) and the design skills (`impeccable`, `apple-design`, `ui-ux-kit`, `ui-ux-pro-max`, `design` plus siblings `brand`/`design-system`/`ui-styling`) live project-locally in `.agents/skills/` — committed and canonical; project copies override global same-ID skills by precedence. The global `mp-*` copies in `C:\Users\Fool\.agents\skills` are untouched legacy fallback (DSH exposes that subset). Update Matt Pocock skills with `npx skills@latest update` (pinned upstream in `skills-lock.json`); refresh design skills by re-copying from the global folders.

Use:
- `grill-with-docs` before a fuzzy change; write terms into `GLOSSARY.md` and only qualifying decisions into ADRs.
- `tdd` for domain logic (phone, points, vouchers, referrals, exports, automation idempotency).
- `code-review` before a deploy; review standards and spec separately.
- `codebase-design` when changing module seams.
- `writing-for-agents` when editing this file or a skill.
- UI: `impeccable` (run its `context` first, screenshot-verify), `apple-design` (springs/sheets/press), `ui-ux-kit`, `ui-ux-pro-max`, `design`, `mobile-native`, `frontend-design`, `emil-design-eng`, `fix-layout-shift`. Copy: `copywriting`, `copy-editing`, `product-marketing`, `offers`.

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

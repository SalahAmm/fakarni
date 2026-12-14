<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Fakarni engineering guide

## Product

Fakarni is a single-tenant, Arabic-first PWA for MyLifeMattress (Chéraga, Alger). The loop stays the same: a 48-hour walk-in gift pass, a push at expiry−12 h, a WhatsApp task at expiry−6 h, and an owner console for the counter and outcomes. **v2.1** turns that loop into a production shop OS: two separate apps, staff roles, advanced filters/segments/bulk, honest campaigns + automations, and a checkout-grade customer claim.

Surfaces are deliberately separate:
- **MyLife VIP** — customer app at `/{locale}` (claim, pass, gift, recover, privacy), one screen, no admin links.
- **المحل — ماي لايف** — owner app at **`/shop`**, its own root layout, manifest/PWA, service worker, session cookie and language preference. The owner never sees customer claim copy; the customer never sees the console or staff/PIN screens.

`Fakarni` is the platform name. Read `docs/design/v2-1/` for the program and ADRs 0008–0011 before changing this model.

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
- Server Components by default. Client islands are only: claim-form pending/error state, pass reminder/install sheets, countdown, scanner, owner action buttons, filters/bulk bar, campaign composer, settings/setup/login/new-visitor/staff forms, theme/language toggles, service worker registration.
- All mutations are Server Actions with Zod validation and a role-aware `requireStaff(role)` (or the setup/customer guard). Never trust FormData. Every staff mutation writes an audit row with the actor.
- Public settings must never include `pin_hash`, `pin_version`, `session_version`, `staff` secrets, or other secrets.
- Use `updateTag('settings')` from admin Server Actions; use `revalidateTag(tag, 'max')` only in route handlers.
- Times are UTC timestamps displayed in `Africa/Algiers`. Phones are normalized E.164; display local `05…`. Use `<bdi dir="ltr">` for phones/times in RTL prose; never a `dir="ltr"` block inside a right-aligned sentence.
- Copy lives in `lib/i18n/v2` (`getCopy(locale)`), with shape-identical AR/FR. `docs/COPY.md` is the approved deck and `.agents/product-marketing.md` is the product context. `tests/copy.test.ts` gates parity, banned terms, claims, lengths and unconfirmed proof. Never hard-code customer or owner copy in components. Use the `copywriting`/`copy-editing` skills before a new surface. No Wallet/geofence/SMS claims, no invented proof, no “one tap to 300”, no guaranteed delivery. Automatic WhatsApp wording is allowed only when Cloud is enabled + template approved.
- UI is the «نهار» system: `app/globals.css` tokens, `components/system/*`, shadcn `base-nova` on Base UI, coss segmented/OTP, Motion only in owner/pass islands. The claim route must not import the owner kit or Motion. 44/56/64px targets, logical properties, safe areas, 16px inputs, no gradients, shadows only sheet/toast. Arabic line-height/tracking must be verified in compiled CSS.
- **Two apps, one boundary:** no `(customer)` import of owner components/admin sessions; no shop mount of customer install/provider; no cross-app redirects except the documented 307s. `/start` is customer-only; `/shop` is owner-only; old `/{locale}/admin` and `/admin` 307 to `/shop`.
- **Reminder engine (ADR 0006):** two moments per voucher — push at expiry−12 h, WhatsApp at expiry−6 h; quiet hours 21:00–09:00; owner tasks 09:00–19:00; versioned idempotency keys. Never claim a push was displayed or a WhatsApp delivered without a provider/owner confirmation.
- **Messaging (ADR 0009):** manual WhatsApp is the default fallback; Cloud is off until `whatsappCloudEnabled` + an approved template + marketing consent + spend cap. Marketing consent is separate from transactional consent. Campaigns require an audience snapshot, exclusion preview, quiet hours, a frequency cap (one marketing message/customer/14 days), a kill switch, and honest delivery states. Manual batch ≤20 and is never presented as automatic bulk. The 48h loop remains on the proven engine.
- **Staff (ADR 0010):** owner/manager/counter roles, per-user PIN, single-use invite, revocable devices, owner recovery code + operator key. Never add a UI PIN-reset backdoor. Auto-lock 5 min background/15 min idle; suspend it only while a WhatsApp handoff is pending.
- **Production (ADR 0011):** additive/backward-compatible migrations only; no production reset by an agent; a production migration needs a backup, a copy rehearsal and a rollback. Hidden secrets never in client code. No client third-party analytics; first-party funnel only. `/api/health` checks the schema.
- Customer data must be exportable and deletable; test customers/rows stay out of live queues and metrics.
- Offline: pass and owner last snapshot are cached; do not cache secrets. Offline writes are disabled with a visible reason; the pass remains read-only.

## Performance budgets

- Lighthouse mobile ≥95 on claim; LCP ≤2.0s, CLS ≤0.05, INP ≤200ms on mid-range phone/Slow 4G.
- Public first-load JS is dominated by the React/Next floor (~110KB gzip); keep it near that floor. The claim route imports no owner kit and no Motion. Owner/pass islands are measured separately; no third-party client libraries outside shadcn/coss/Motion.
- Zero third-party requests. Two self-hosted font families (Inter + Noto Sans Arabic), preloaded and subset to arabic/latin. Brand images are same-origin WebP under `public/brand/`.
- Measure against a production build; do not claim performance without numbers.

## Domain docs

- `GLOSSARY.md` — canonical product vocabulary.
- `docs/agents/` — issue tracker and domain-doc consumer rules.
- `docs/adr/` — hard-to-reverse decisions.
- `docs/design/v2/` — the «نهار» design language (still current); `docs/design/v2-1/` — the production program, app split, campaigns/automations, filters, QA gates. ADRs 0008–0011 supersede v2’s owner IA/campaign/role cuts.
- `docs/COPY.md` — the approved v2 copy deck and claims register; v2.1 additions update it before UI.
- `docs/business/` — the Algerian cash-shop business case, metric, gift economics.
- `docs/runbook.md` — owner operations, staff/roles, reminders, campaigns/Cloud, cron/Neon monitoring, backups/restore.

## Matt Pocock skills

The set is vendored in this repo at `.agents/skills/` — 40 skills, pinned by `skills-lock.json`, installed with `npx skills@latest add mattpocock/skills -p -a universal --copy`. Agents load them by bare name (`tdd`, not `mp-tdd`); a same-named global `mp-*` copy exists on this machine and is not the reference for this repo. Refresh with `npx skills@latest update -p`. Five design skills sit in the same folder but outside the lockfile (`impeccable`, `apple-design`, `break-ui`, `design`, `ui-ux-kit`); update those by copying from the global set by hand.

Use:
- `grill-with-docs` before a fuzzy change; write terms into `GLOSSARY.md` and only qualifying decisions into ADRs.
- `tdd` for domain logic (phone, points, vouchers, referrals, exports, automation idempotency).
- `code-review` before a deploy; review standards and spec separately.
- `codebase-design` when changing module seams.
- `writing-for-agents` when editing this file or a skill.
- UI: `impeccable`, `apple-design`, `break-ui`, `design`, `ui-ux-kit` (all five vendored in `.agents/skills/`); `mobile-native`, `coss`, `ui-ux-pro-max`, `frontend-design`, `emil-design-eng`, `fix-layout-shift` (global set only).
- Copy: `copywriting`, `copy-editing`, `product-marketing`, `offers` (installed globally; use before a new surface or a copy rewrite).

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

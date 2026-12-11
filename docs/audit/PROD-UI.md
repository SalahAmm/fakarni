# Route-level error states — production UI

Task: `task-10`. Author: `prod-fe`. Date: 2026-12-11. Baseline: `main` @ `594e601` plus the concurrent production-hardening tree (other tasks were editing the working tree while this one ran; see the caveat at the end).

- Incident being answered: the live owner **Today** page (`/ar/admin`) rendered the global error boundary with Next.js digest `553301725` because production Neon was missing the `outcomes` table (root cause and DB fix: [`PROD-BACKEND.md`](PROD-BACKEND.md)). The fix asked for here is UX: a backend/render failure on a route must show a friendly, actionable, branded message **inside the app shell**, not a generic error page.
- Scope changed by this task (only files in the task write scope):
  - `app/[locale]/admin/(protected)/error.tsx` (new)
  - `app/[locale]/(store)/error.tsx` (new)
  - this file
- No schema, API, copy-catalog, service-worker, or layout file was touched.

## What shipped

Both files are **Client Components** (`"use client"`, required by Next.js error boundaries) and render *inside* the parent layout of their segment, so a route failure replaces only the main content:

```
app/[locale]/layout.tsx                    ← html lang/dir, font, ServiceWorkerRegister
├─ (store)/layout.tsx                      ← AppTopBar (brand, language switch, team key)
│  ├─ (store)/loading.tsx                  ← existed on main; see "Loading" below
│  ├─ (store)/error.tsx                    ← NEW: claim / card / privacy / store errors
│  └─ (store)/page.tsx, claim/, card/, privacy/
├─ admin/(protected)/layout.tsx            ← admin header (shop, back, lock) + bottom nav
│  ├─ admin/(protected)/loading.tsx
│  ├─ admin/(protected)/error.tsx          ← NEW: Today / new / scan / settings / poster errors
│  └─ admin/(protected)/page.tsx, new/, scan/, settings/, poster/
└─ error.tsx                               ← fallback for layout-level throws (not in this scope)
```

Consequences verified by DOM capture:

- Owner Today error keeps the admin **header and bottom navigation** (Today/Scan/Settings still reachable); the shell never blanks.
- Store error keeps the **AppTopBar** (brand, locale switch, team-access key); customer navigation still works.
- Errors thrown by the group **layout** itself are not caught here (Next.js contract: an `error.js` does not wrap the `layout.js` of the same segment — `node_modules/next/dist/docs/app/api-reference/file-conventions/error.md`). They bubble to `app/[locale]/error.tsx`; see "Remaining edge cases".

### Behaviour

| | Admin boundary | Store boundary |
| --- | --- | --- |
| Trigger | render/load error in `/[locale]/admin` pages | render/load error in `/[locale]` (claim, card, privacy) |
| Title (ar) | **تعذر تحميل اليوم** | **تعذر تحميل البطاقة** |
| Title (fr) | Impossible de charger la journée | Impossible de charger la carte |
| Body | temporary connection problem, not the account; retry, then retry after a minute | same, "not your information" |
| Primary action | 56 px button, retries and refetches the route | same |
| Secondary action(s) | `بطاقة الزبون` → `/{locale}/claim`, and `لوحة المالك` → `/{locale}/admin` **except on Today itself** (avoids a same-page link) | `خذ بطاقتك` → `/{locale}/claim` |
| Language | one language per locale (`ar` default when the path is unknown); French path gets French only | same |
| Raw error data | never rendered (`error` prop is not read; no stack, no digest, no message) | same |
| Accessibility | `<section role="alert" aria-labelledby=…>`, `h1` level 1, 44 px link targets, localized button name | same |

Design system reuse (computed styles, Chrome 131, 390×844):

| Element | Value |
| --- | --- |
| page ground | `bg-chalk` = `rgb(236, 237, 232)` |
| paper card | `bg-card` = `rgb(247, 248, 244)`, `border-border` = `rgb(212, 213, 212)`, **radius 4 px** |
| paper seam | 3 px `bg-tape` strip (`rgb(20, 40, 161)`) above the card |
| title | IBM Plex Sans Arabic 20 px / 600 / 30 px, `text-foreground` `rgb(35, 40, 64)` |
| body | 13 px / 20 px, `muted-foreground` `rgb(91, 95, 111)` |
| primary button | **56 px** high, 4 px radius, `bg-tape`, `text-primary-foreground`, 15 px / 600, full width |
| link row | dashed `border-foreground/30` divider; links 44 px high, `text-tape` |

### Retry semantics (why `retry` and not only `reset`)

Next.js 16 passes **both** `reset` and `retry` to an error component (`retry` became stable in 16.3; repo runs 16.5.1). `reset()` only clears the boundary state and re-renders cached children, so after a server failure it can bring the same stale/failed tree back. `retry()` runs `router.refresh()` and then resets — it **re-fetches** the segment, which is exactly what a DB/backend blip needs. The button therefore uses:

```ts
const recover = retry ?? reset; // retry on Next >= 16.3, reset fallback elsewhere
```

The task wording asked for a retry button "using `reset`"; the fail-safe fallback keeps `reset` in the code path, and the framework-recommended `retry` is preferred where available. No automatic retry loop exists: one tap = one attempt, and the copy tells the user to wait a minute if it persists.

## Loading states

- `app/[locale]/admin/(protected)/loading.tsx` **exists** on `main` and was left untouched.
- `app/[locale]/(store)/loading.tsx` **existed on `main` when this task started** and was deleted from the working tree by concurrent production-hardening work while this task ran (still uncommitted at write time). This task's write scope did not include loading files and the tree was frozen for deploy, so it was not re-created here. **Gap:** claim/card client navigations currently lose the skeleton that protected CLS/INP. Restore the 3-row skeleton (title bar + 56 px block + 256 px block, `rounded-[4px] bg-muted`) before/with the next deploy.
- No loading file was duplicated.

## Verification

### Method

- `pnpm build` (Next.js 16.5.1, Turbopack) then `next start` on `127.0.0.1:3212` — a **production build**, not dev.
- Database: the repo's local `.env` dev database (`fakarni_dev`, reached read-only); **no production or staging row was written or reset**. Other tasks' live-production audit is [`PROD-QA.md`](PROD-QA.md).
- Admin session: a short-lived local JWT signed with the same claims/issuer/audience as `lib/auth/session.ts`, minted from the local dev `SESSION_SECRET`; the token is not committed.
- Forcing the boundary: from a DOM node inside `<main>`, walk the React fiber `return` chain to the nearest `ErrorBoundaryHandler` and call `setState({ error: { thrownValue } })`. This renders the exact same fallback branch Next uses when a Server Component throws (`getDerivedStateFromError` → error component with `error`/`reset`/`retry`). It is a simulated backend failure, not a real DB outage.
- Tooling: Playwright 1.65 + Chromium, viewports 390×844 and 320×568, `ar-DZ`/`fr-DZ`, service workers blocked. Screenshots + raw JSON were captured in the agent workspace (`%TEMP%\fakarni-prod-ui\`) and are **not committed** (outside this task's write scope).

### Results (all scenarios `PASS`)

| Scenario | Title rendered | dir/lang | Shell after error | No digest / stack / raw error | Button | Links | Retry | Overflow |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/ar/claim` | تعذر تحميل البطاقة | rtl / ar | top bar + main | yes (no `#digest`, no `at …`, no forced marker) | 56 px, r=4 px, tape | `/ar/claim` | recovers, RSC refetch, no hard reload | none at 320 and 390 |
| `/ar/claim` @320×568 | same | rtl / ar | same | same | 56 px, r=4 px | `/ar/claim` | recovers | `scrollWidth 320 = innerWidth 320` |
| `/fr/claim` | Impossible de charger la carte | ltr / fr | top bar + main | same; **0 Arabic characters** in the alert | 56 px, r=4 px | `/fr/claim` | recovers | none at 390 |
| `/ar/admin` (Today) | تعذر تحميل اليوم | rtl / ar | admin header + bottom nav (Today/Scan/Settings) | same | 56 px, r=4 px | `/ar/claim` (admin link correctly hidden on Today) | recovers, 4 `?_rsc=` refetches, no hard reload | none at 390 |
| `/ar/admin/settings` | تعذر تحميل اليوم | rtl / ar | admin header + bottom nav | same | 56 px, r=4 px | `/ar/claim`, `/ar/admin` | recovers | none at 390 |
| `/fr/admin/settings` | Impossible de charger la journée | ltr / fr | header + bottom nav | same; 0 Arabic characters | 56 px, r=4 px | `/fr/claim`, `/fr/admin` | recovers | none at 390 |

Retry proof per scenario: after the click the `role="alert"` region is gone, the real screen content is back, the document `performance.timeOrigin` is unchanged (soft refresh, no full reload), and 1–4 `?_rsc=` requests hit the server. Example accessible tree (AR store error):

```
- alert "تعذر تحميل البطاقة":
  - heading "تعذر تحميل البطاقة" [level=1]
  - paragraph: ما قدرناش نقراو بطاقتك من خدمة المتجر…
  - button "عاود المحاولة"
  - link "خذ بطاقتك": /url: /ar/claim
```

### Checks run

- `pnpm typecheck` → exit 0 (re-run on the current tree after the concurrent edits: exit 0).
- `pnpm lint` → exit 0, 0 errors (2 pre-existing `@next/next/no-img-element` warnings in untouched `claim/page.tsx` and `card/[token]/page.tsx`).
- `pnpm build` → exit 0; 30 routes generated; both new boundaries compile into the existing admin/store route chunks (no new dependency).
- Not covered: real production degradation (a genuine DB outage while serving), device testing on a physical phone, and screen-reader hardware. The DOM/aria evidence above is browser-level, not AT-verified.

## Remaining edge cases (known, some out of this task's scope)

1. **Group-layout throws bypass these boundaries.** `getPublicSettings()` in `(store)/layout.tsx` or `requireAdmin()` in `admin/(protected)/layout.tsx` throwing (e.g., DB down, missing `settings`) lands on `app/[locale]/error.tsx`, not on the new files. At write time that file has been replaced by concurrent work with a friendly, single-language full-page fallback (digest no longer shown), but it (a) replaces the whole shell and (b) retries with `reset` only, so after a backend failure it may need a manual reload/navigation to recover. Recommended follow-up: apply the same `retry ?? reset` recovery there and, for root-layout/font/metadata failures, add `app/global-error.tsx`.
2. **Offline is not an error-boundary case.** The service worker (v3) now serves the static `public/offline.html` for document navigations and the cached card for card paths; claim/card not in cache still fails at the network layer (browser/SW error page, not these boundaries). The static offline page is bilingual in one document and links to `/ar/claim` and `/fr/claim`. Tapping retry while offline simply re-renders the same fallback — the copy says to retry after a minute, but there is no online-state auto-recovery yet.
3. **Expired/used card is a normal state, not an error.** `card/[token]` renders `copy.card.expired` / `copy.card.used`; an unknown token calls `notFound()` (route-level 404, not `error.tsx`). Live QA observed the unknown-card response as HTTP 200 (soft 404) — see [`PROD-QA.md`](PROD-QA.md).
4. **404 / not-found.** `app/[locale]/not-found.tsx` was made friendly and single-language by concurrent work; the root not-found route was replaced with `app/global-not-found.tsx`. Not-found is handled by Next's `not-found` boundary, so these error components never see it.
5. **Auth redirect is not an error.** Unauthenticated `/admin` gets a 307 to `/{locale}/admin/login` from the guard; wrong PIN / rate-limit stay inside the login form. These boundaries only show on 500-class failures after the guard passes.
6. **Persistent failure UX.** If the backend stays broken, every retry returns to the same card; there is no “contact owner” action and no automatic retry. The digest is still written to server logs (Next `error.digest`) but never to the DOM, so support needs log access; the app has no client error-reporting endpoint.
7. **Copy location deviates from `AGENTS.md`.** The strings live inline in the two error files because `lib/i18n/owner.ts` was outside this task's write scope. Follow-up: move them into `getOwnerCopy` (both shapes identical) so there is one copy source.
8. **No automated regression test.** The boundary is only verified by the manual harness above. Suggested e2e: run against a throwaway DB branch (missing table / invalid DATABASE_URL), open Today and claim, assert the `role="alert"` card, title, absence of digest, and retry recovery; keep the fiber-forcing hack out of shipped code.
9. **Concurrent-tree caveat.** While this task ran, other agents modified `app/[locale]/error.tsx`, `not-found` files, `next.config.ts`, `public/sw.js`, added `public/offline.html` and deleted `app/[locale]/(store)/loading.tsx`. The descriptions above reflect the tree at final write time; only the two `error.tsx` files and this document belong to this task.

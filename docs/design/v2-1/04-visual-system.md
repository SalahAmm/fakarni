# 04 — Visual system fixes (v2.1, D4)

**Owner:** D4 visual system / native polish
**Branch:** `feat/v2-1-production` (uncommitted working tree)
**Date:** 2026-12-14 (Africa/Algiers)
**Scope:** `app/globals.css`, `components/system/**`, `components/ui/**`, this document.
**Not touched:** routes, `lib/db`, `components/owner`, `components/customer`, messaging, campaigns, `components/system/nav-bar.tsx` / `tab-bar.tsx` / `root-document.tsx` (owned by E1).

This is the safe subset of the D4 critique: the foundation fixes that every later screen inherits. No route moves, no copy changes, no screen-level redesigns.

## 1. What changed

| File | Change | Why |
|---|---|---|
| `app/globals.css` | Replaced the dead `:where([lang="ar"])` variable block with `[lang="ar"] .text-*` rules that set `--tw-leading` / `--tw-tracking` | `@theme inline` inlines line-height and letter-spacing into the utilities; overriding `--text-*--line-height` changed variables no utility read. Arabic kept Latin leading and negative tracking. |
| `app/globals.css` | Mapped `--color-primary-pressed` and `--color-primary-disabled` into `@theme inline` | The custom properties existed in `:root`/`.dark` but were never exposed as Tailwind colours, so `active:bg-primary-pressed` emitted **no CSS**. Every primary press state was dead across the customer claim and the owner console. |
| `app/globals.css` | Added `--success-foreground` (light `#0f5c38`, dark `#7ce0ac`) and mapped it | `text-success-foreground` was used in two owner surfaces but never defined, so those status texts fell back to normal ink. |
| `app/globals.css` | Added `.touch-target` utility (`min-height`/`min-inline-size: var(--tap-min)`) | One 44px floor token for chips, icon buttons and row actions in later screen work. |
| `components/system/num.tsx` (new) | `Num` (`<bdi dir="ltr">` + `.num`) and `TimeRange` (`start–end` isolated) | The AGENTS rule: phones/times use `<bdi dir="ltr">`, never a `dir="ltr"` block inside a right-aligned sentence. Screens adopt this instead of hand-rolling the broken pattern. |
| `components/system/theme-toggle.tsx` | Option buttons `h-9` (36px) → `h-11 min-w-11` (44px) | Tap-target audit. |
| `components/system/button.tsx` | `sm` 36→44, `icon-sm` 36→44 | Tap-target audit; both were below the 44px contract. |
| `components/ui/button.tsx` | `default`/`sm`/`icon`/`icon-sm`/`icon-lg` → 44px; `lg` → 48px | Same audit for the vendored kit (used by the PIN sheet, toast actions and toast close). |
| `components/ui/input.tsx` | `h-8` (32px) → `h-11` (44px) | Field target floor; keeps 16px text (no iOS zoom). |
| `components/ui/segmented-control.tsx` | All densities: `h-7.5–h-9.5` → `h-11`/`h-12`, no `sm:` shrink | A segmented control is a primary filter surface in the shop console, never a pointer-dense toolbar. |

`lib/utils.ts` already registers every custom `text-*` size with `extendTailwindMerge` (checked; unchanged). `cn("text-body", "text-foreground")` keeps both font-size and colour — requirement (5) was already satisfied in HEAD; the risk is that future custom sizes must be added to that list.

## 2. Arabic metrics — before / after

Values mirror `DESIGN.md` plus the Arabic +4–6px step. "Before" is what the compiled CSS produced via `var(--tw-leading, <Latin fallback>)`; "after" is what the same utilities now resolve to.

| Utility | Before (AR, rendered) | After (AR) |
|---|---|---|
| `.text-display` | 34/40, `-0.4px` tracking | 34/46, `letter-spacing: normal` |
| `.text-title-1` | 28/34, `-0.3px` | 28/40, normal |
| `.text-title-2` | 22/28, `-0.2px` | 22/34, normal |
| `.text-headline` | 17/22 | 17/26 |
| `.text-body` | 16/24 | 16/28 |
| `.text-callout` | 15/20 | 15/24 |
| `.text-footnote` | 13/18 | 13/22 |
| `.text-caption` | 12/16 | 12/20 |
| `.text-number` / `.text-number-lg` | 28/34, 34/40 | 28/40, 34/46 |

An explicit `leading-*` / `tracking-*` class still wins over these defaults (those utilities write the real properties, not just the slots).

## 3. Compiled-CSS evidence

Compiled from `app/globals.css` with the installed Tailwind 4.3.3 compiler (`@tailwindcss/node`), candidates include the token utilities; output written outside the repo (`%TEMP%/fakarni-compiled.css`, 18,279 B).

```text
[lang="ar"] .text-display { --tw-leading: 2.875rem; --tw-tracking: normal; }
[lang="ar"] .text-body    { --tw-leading: 1.75rem; }
.text-body                { font-size: 1rem; line-height: var(--tw-leading, 1.5rem); }
.text-display             { font-size: 2.125rem; line-height: var(--tw-leading, 2.5rem);
                            letter-spacing: var(--tw-tracking, -0.4px); font-weight: var(--tw-font-weight, 600); }
.text-success-foreground  { color: var(--success-foreground); }
.bg-primary-pressed       { background-color: var(--primary-pressed); }
--success-foreground: #0f5c38;   /* :root */
```

The override is unlayered, so it wins over the utilities layer; it only sets the two slots the compiled utilities consume, so explicit leading/tracking utilities remain usable.

Contrast of the new success text: `#0f5c38` on `#ffffff` = **8.05:1**, on `--success-soft #e6f4ec` = **7.10:1**, dark `#7ce0ac` on `--card #16181d` = **11.09:1** (target ≥4.5:1).

## 4. Tap-target audit (shared controls)

| Control | Before | After |
|---|---|---|
| Theme toggle options (settings) | 36px | 44px |
| `system/button` `sm` / `icon-sm` | 36px | 44px |
| `ui/button` default / sm / icon / icon-sm / icon-lg | 24–36px | 44px |
| `ui/button` lg (PIN sheet footer) | 36px | 48px |
| `ui/input` | 32px | 44px |
| Segmented control (all densities) | 28–38px | 44/48px |
| `ui/button` xs / icon-xs | 24px | **unchanged** — pointer-dense menu sizes only; do not use them for mobile actions |
| NavBar actions / page title actions | 44px | already compliant |
| Tab bar links | 49px | already compliant (E1 owns the file) |
| List rows | 64px | already compliant (`min-h-16`) |

Still below 44px **outside this scope** (needs screen owners): Visitors/Queue filter chips (`h-9` = 36), poster format selector (`h-10` = 40), claim/privacy footer legal links (~20px text targets), login "forgot" row (44 min-h already), `otp-field` cells (a single hidden input, not discrete targets — acceptable by design).

## 5. Bidi adoption rules (for screen work)

- Phone, clock, date fragment, count, price inside Arabic prose → `<Num>…</Num>` (`components/system/num.tsx`).
- Closed ranges (quiet hours, opening hours, expiry windows) → `<TimeRange start="21:00" end="09:00" />`. The bidi algorithm reorders a neutral dash between two LTR runs in RTL: the current `ساعات الهدوء 21:00–09:00` copy renders as `09:00–21:00`.
- Never put `dir="ltr"` on a block span inside a right-aligned row; that is how owner phones currently render at the far left under right-aligned names (`Today:270`, `queue:108`, `visitors:283` — screen files, later phase).

## 6. Verification

Run in this working tree with E1/E2 mid-move (no full `next build` per coordination; lead runs it):

- `pnpm typecheck` — **pass (exit 0) on the visual-system tree at 07:12 local**, before E1's route moves and E2's schema change landed. Re-run after those landed fails only outside this scope: `.next/types/validator.ts` still references the pre-move `app/[locale]/...` paths (stale generated Next types) and `app/.../admin/(protected)/actions.ts` has one E2 nullable-name mismatch. **Zero errors in `components/system/**`, `components/ui/**` or `app/globals.css`.**
- `pnpm lint` — **pass (exit 0)**. `components/ui` is intentionally eslint-ignored by the repo config; targeted lint on the changed `components/system` files is clean.
- Tailwind compile of `app/globals.css` — **pass**; see §3.
- Prettier: the repo baseline is not `--check` clean (untouched `components/system/list.tsx` and `sheet.tsx` also fail, mostly CRLF + the Tailwind class-order plugin), so no formatter was run; matching the baseline is safer than reformatting vendored files.
- `git diff --stat` scope: `app/globals.css`, `components/system/{button,theme-toggle}.tsx`, `components/system/num.tsx` (new), `components/ui/{button,input,segmented-control}.tsx`, this document. No route, owner, customer, messaging or db file touched.

## 7. Remaining visual issues (later phases, not fixed here)

1. **Claim checkout (D1/screen):** borderless label+value rows, sample phone placeholder reads as a value, server error clears both fields; needs 56px fields, 13px labels, preserved values, sticky CTA.
2. **Pass states:** expired and active passes share one blue ticket and QR; expired CTA hierarchy inverted; no logo/product imagery despite five `public/brand/*.webp`.
3. **Owner screens:** duplicate h1/nav titles, chromeless icon clusters (lock/gear/print/plus), nested variant pill inside the WhatsApp CTA, Today's "زوار اليوم: 1" vs "ما كانش زوار اليوم.", outcome-grid hierarchy (`شرا` neutral grey), settings mega-page with two saves and AR/FR jargon, 3,126px scroll.
4. **Setup/first run:** `app/[locale]/setup` and `components/admin/app-setup-form.tsx` still use deleted v1 tokens (`bg-chalk`, `bg-tape`, `border-stamp`, `app-shell`) and legacy copy — the step-1 save button is invisible. Belongs to E1/D5 onboarding.
5. **Dead paper files:** `components/pwa/offline-banner.tsx`, `lib/ui/public-styles.ts`, plus `lib/i18n/owner.ts` imports in setup — delete when setup moves to v2 tokens.
6. **Evidence matrix:** still missing 430, owner dark/FR, sheets/toasts, empty/error/offline/permission states; `pass-ar-390.png` duplicates `pass-active-390.png` and shows a literal `{time}`. Regenerate 1:1 from the new build before sign-off.
7. **Unused kit** (`otp-field`, `segmented-control`, `checkbox`, `switch`, `radio-group`, `field`, `dialog`, `dropdown-menu`, `popover`, `select`) — sizes corrected here, but adoption (coss segmented/OTP in PIN/settings) is screen work; keep them out of the claim bundle.

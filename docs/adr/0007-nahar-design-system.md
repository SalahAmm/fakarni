# ADR 0007 — «نهار» design system: iOS-native surfaces on shadcn base-nova + Base UI

- Status: Accepted
- Date: 2026-12-11
- Supersedes: the paper/ticket visual language in `DESIGN.md` and the "do not reintroduce the removed coss UI kit / no client libraries" rules in `AGENTS.md`.

## Context

The focused v1 deliberately used a paper language: chalk ground, ink, brass thread, 4px radii, no shadows, native HTML controls. It was distinctive but the user asked for a complete redesign that feels like a native iPhone app, using shadcn/Base UI with supporting libraries. The repo already had `@base-ui/react` installed, a `@coss` registry in `components.json`, and a deleted coss kit in git history; `components/ui` was empty.

Constraints that remain: Arabic-first RTL, one-hand counter use, 320px floor, offline pass, no third-party runtime requests, strict CSP, $0 stack, honest claims.

## Decision

Adopt **«نهار» (Nahar)**:

- **Surfaces:** system grouped background `#F3F3F1` / `#0A0B0E`, white cards `#FFFFFF` / `#16181D`, one ink sign-plate header `#1428A1` (same both themes), brand action `#1B3ACF` / `#2F55E8`, brass gift accent, status colours. No gradients. Shadows only for the sheet and toast. Radii 8/10/14/20/26/34/pill, concentric.
- **Type:** Inter (Latin/numerals, `opsz`) + Noto Sans Arabic (Arabic, variable), self-hosted via `next/font`. This is a deliberate exception to the one-family rule; the claim route loads no kit JS and the fonts are preloaded.
- **Components:** shadcn/ui `base-nova` on Base UI (`components/ui`), coss `segmented-control` and `otp-field`, Motion (`motion/react`) only in the owner shell and pass/sheet islands. No vaul, sonner, cmdk, recharts, next-themes.
- **IA:** customer is one screen plus sheets/pushed screens (no tab bar); owner has four tabs (Today, Queue, Scan, Visitors) with Settings and lock in the nav bar. A sign plate + large title replaces the old brand header.
- **Native behavior:** fixed nav, blurred docked tab bar, content-sized drawers with grabber/snap points, press fills (no scale on filled buttons), instant tab switches, safe areas, 16px inputs, `interactive-widget=resizes-content`, `black-translucent` status bar over the dark plate.
- **Dark mode:** system by default; owner can choose system/light/dark in Settings; the `.dark` class is applied by an inline boot script before paint.
- **Tokens:** `app/globals.css` is the only token source (`@theme inline` + `:root`/`.dark`). Components may not introduce a hex outside that file except proper-noun brand assets.

## Consequences

- The old paper components/tokens are removed from the customer and owner surfaces. `docs/design/v1/` and the v1 deck are history.
- The claim route must stay near the React/Next floor: no owner kit, no Motion, no client libraries on first paint. The owner and pass islands may grow, measured separately.
- Two font families replace IBM Plex/Kufi; the performance budget is amended to allow two preloaded woff2 files and still requires LCP ≤2.0s / CLS ≤0.05 on claim.
- The vendored `components/ui` kit is part of the repo; changes to it are design-system changes and go through the lead.
- Accessibility is a gate: 4.5:1 text, 44/56/64px targets, focus rings, sheet focus trap, reduced-motion and reduced-transparency fallbacks.
- Copy is a design artefact: `docs/COPY.md` + `.agents/product-marketing.md` govern strings; `lib/i18n/v2` is the implementation; `tests/copy.test.ts` enforces parity, banned terms and claims.

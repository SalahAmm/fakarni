# DESIGN — «نهار» (Nahar)

This is the v2 design system for MyLife VIP / Fakarni. It replaces the v1 paper language in `docs/design/v1/`. The canonical product loop, IA and screen copy are in `docs/design/v2/README.md` and `docs/COPY.md`. Decisions are recorded in ADR 0007.

## What the app is

One loop: a walk-in shopper scans a counter QR, claims a 48-hour gift pass with a name and phone, gets one push and one WhatsApp reminder before expiry, and the owner works a four-tab counter console to bring them back and record the outcome. The customer never installs or registers; the owner never leaves one screen to do the day's follow-up.

## Visual thesis

**System surfaces, one ink sign plate, one moving number.** The app should feel like the utility Apple would ship for the shop: grouped backgrounds, white cards, a confident brand plate, and a single deadline that matters. Nothing asks to be admired; the customer should trust it in one glance, the owner should act in two taps.

- **Ground:** grouped background `#F3F3F1` light, `#0A0B0E` dark.
- **Card:** white `#FFFFFF`, dark `#16181D`; no card shadows.
- **Ink:** `#14151A` light, `#F4F5F7` dark; secondary `#5D5F67` / `#A0A2AC`.
- **Brand action:** `#1B3ACF` light, `#2F55E8` dark; white text.
- **Sign plate:** `#1428A1` in both themes; white glyphs; `black-translucent` status bar.
- **Gift brass:** `#7E5F17` on `#F6EED9` light; `#E3C27E` on `#2A2416` dark.
- **Separator / input:** `#CFCEC7` / `#8B8D95` light; `#35373F` / `#6E7078` dark.
- **Status:** success `#16794A`, danger `#C22B24`, warning `#9A5B00` (dark variants provided in `app/globals.css`).

The only translucent surfaces are the docked tab bar and the sheet scrim. The only shadows are the sheet and the toast. No gradients, no glass cards, no texture, no fake Liquid Glass.

## Typography

- **Inter** for Latin and all numerals (variable, `opsz`, `tnum`).
- **Noto Sans Arabic** for Arabic (variable, Arabic subset, RTL line-heights +4–6px).
- One scale: display 34/40, title-1 28/34, title-2 22/28, headline 17/22, body 16/24, callout 15/20, footnote 13/18, caption 12/16, number 28/34. Arabic line-heights are overridden in `[lang="ar"]`.
- No letter-spacing on Arabic; no uppercase; no synthetic bold. Numbers are isolated LTR in a `.num` or `<bdi dir="ltr">`.
- Phone, time, countdown and QR caption never truncate; names truncate to one line in rows and two in sheets.

## Shape, space, motion

- Radii: 8 / 10 / 14 / 20 / 26 / 34 / pill. Nested corners are concentric.
- Targets: 44px control, 56px primary, 64px row. Page pad 16 (12 at 320). Max width 440.
- Press: 90ms background overlay, 140ms release; no scale on filled buttons. Rows use a wash, not a transform.
- Sheet: `bounce .14, 380ms`; drag 1:1, interruptible; scrim tracks the drag.
- Claim → pass: the one orchestrated moment (form settles, pass rises, QR fades last).
- Tab switches are instant. No route transitions. No animation on the claim route, countdown numbers, data refresh, or keyboard input.
- Reduced motion: opacity-only; no drag elastic, no reticle pulse, no ring animation. Reduced transparency: solid chrome, no blur.

## Components

The kit is vendored in `components/ui` (shadcn `base-nova` on Base UI) plus coss `segmented-control` and `otp-field`. The app-specific layer is `components/system`:

`Button` (primary/secondary/outline/ghost/destructive/plate; touch sizes), `NavBar` (sign plate, back, actions), `TabBar` (4 tabs, blurred, safe bottom), `ListGroup/ListRow` (inset group, 64px row, inset separators), `Sheet` (Drawer wrapper, grabber, 34px top), `PageTitle`, `StatStrip`, `EmptyState`, `ErrorSurface`, `QrCard`, `ThemeScript/ThemeToggle`.

Rules: one primary filled button per screen; rows are one control; destructive actions are not in the resting thumb spot; icons are lucide 24px, stroke 1.75; sheet close via scrim/drag/Escape with focus restored.

## IA

- **Customer:** one screen plus sheets and pushed screens. No tab bar. `/claim`, `/card/[token]`, `/card/[token]/gift`, `/recover`, `/privacy`, `/start`, one error/offline surface.
- **Owner:** four tabs — Today, Queue, Scan, Visitors — with Settings and lock in the nav bar. `/admin`, `/admin/queue`, `/admin/scan`, `/admin/visitors`, `/admin/settings` (+ subpages), `/admin/new`, `/admin/poster`, `/admin/login`, `/setup`.
- Settings is not a tab; the owner touches it weekly. Every tab is a selling action.

## Native-iPhone checklist

- `viewport-fit=cover`, `env(safe-area-inset-*)` on nav, tab bar, sheets and sticky CTAs; `interactive-widget=resizes-content`.
- 16px inputs (no iOS zoom); `inputmode`/`enterkeyhint` per field; keyboard-aware sticky CTA.
- `-webkit-tap-highlight-color: transparent`; `touch-action: manipulation`; `user-select: none` on controls only.
- `overscroll-behavior: none`; no pull-to-refresh; sheets contain their own scroll.
- Standalone detection hides install rows; `start_url: /start` resolves owner/customer/claim.
- Two `theme-color` descriptors (plate light/dark); `color-scheme: light dark`; no white flash (inline boot script).
- Status bar is always on the dark plate, so white glyphs are legible in both themes. Do not promise a theme-aware status bar.
- Test on a real iPhone and a 3-year-old Android at 320px; the simulator is not enough.

## Anti-patterns

Gradients, glass on cards, shadows on cards/rows, tracked all-caps Arabic, font-bold synthetic Arabic, 10px muted metadata, decorative numbering, middle-dot metadata strings, emoji icons, `window.confirm`, stacked toasts, fake urgency, discount framing, "VIP/premium/exclusive" adjectives, automatic-WhatsApp claims while the Cloud flag is off, Wallet/geofence/SMS claims, 4.9/5,000 proof that the app cannot show.

## QA gate

- 4.5:1 text / 3:1 boundaries measured, not eyeballed; focus ring visible; sheet focus trap.
- 44/56/64 targets; no horizontal scroll at 320; no clipped Arabic or French.
- One primary action per screen; one toast at a time; every write has undo or a success state.
- AR/FR parity; `tests/copy.test.ts` green; no banned terms or unconfirmed proof.
- Lighthouse mobile ≥95 on claim; LCP ≤2.0s; CLS ≤0.05; INP ≤200ms; zero third-party requests; claim route no owner kit/Motion.
- Screenshots at 320/390/430, ar/fr, light/dark, plus the offline/locked/empty/error states.

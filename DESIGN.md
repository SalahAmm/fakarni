# Design system — Warm Algerian premium

MyLife VIP is the customer surface; Fakarni is the platform. The design must feel like a trustworthy local mattress atelier, not a generic SaaS dashboard and not a dark "luxury" theme.

## Direction

- Warm cream ground, espresso text, olive primary, terracotta action, muted gold details.
- Editorial Arabic-first hierarchy: big model names, honest body copy, quiet borders.
- Flat surfaces, 1px borders, minimal shadows. No glassmorphism, no blur-heavy panels, no gradients as decoration.
- The product photos are the customer's own; when missing, a warm SVG mattress/bed/accessory illustration is used. No stock-photo fakery.

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--background` | `#FAF6F0` | page ground |
| `--foreground` | `#1D1915` | primary text |
| `--card` | `#FFFDF9` | cards and sheets |
| `--primary` | `#2F4036` | olive, key blocks, primary buttons |
| `--primary-foreground` | `#FBF7F0` | on olive |
| `--brand` | `#A9502B` | terracotta CTA (claim, share) |
| `--brand-foreground` | `#FFF9F4` | on terracotta |
| `--secondary` / `--accent` | `#EFE4D6` | sand surfaces, hover fill |
| `--muted` | `#F3ECE2` | quiet surfaces |
| `--muted-foreground` | `#665C52` | secondary text |
| `--border` | `#DFD2C2` | 1px structure |
| `--gold` | `#B9894A` | VIP/decorative only, never body text on cream |
| `--success` / `--warning` / `--destructive` | `#2E6A4A` / `#8C5A18` / `#A33A2E` | status |

Contrast: body text uses espresso on cream; terracotta is reserved for large/bold actions and white-on-brand; gold is decorative. Verify any new pair with a contrast checker.

## Typography

- Self-hosted **Alexandria** variable (Arabic + Latin) via `next/font`; `--font-sans` and `--font-heading` map to it.
- Headings: 700, tight Latin tracking, Arabic line-height 1.7.
- Body: 400/500, 16px base, 1.5–1.7 line-height.
- Numbers: tabular; prices use `formatDzd` with space grouping and `دج`/`DA`.
- Never use emoji as icons. Use Lucide at 16/20/24px.

## Layout

- Public: 1120px max width, 16px mobile gutters, 8pt spacing, cards 16–28px radius.
- Hero: editorial split; offer card is the visual anchor; primary CTA is terracotta, secondary is bordered.
- Product cards: image/illustration 4:3, model name, honest short description, size chips, price from, availability.
- Admin: coss UI, compact but 44–48px targets; horizontal nav on mobile; scanner full-width.
- Sticky actions are avoided on public product pages to keep price and variant controls visible.

## Motion

- 150–200ms color/opacity/transform only.
- No entrance animations on content, no parallax, no continuous pulsing.
- `prefers-reduced-motion` is respected globally.
- Countdown updates text once per minute; it never animates every second.

## RTL

- Root layout sets `dir="rtl"` for Arabic and `dir="ltr"` for French.
- Use logical utilities (`ms/me/ps/pe/start/end`), not left/right, except for LTR-isolated values (phone, size, price) which use `dir="ltr"`/`<bdi>`.
- Mirror directional icons; do not mirror QR codes, logos, or the mattress drawing.
- Arabic line-height and input alignment are tested at 390px.

## Accessibility

- WCAG AA contrast; visible focus rings; labels wired to inputs; error text adjacent to fields.
- 48px touch targets for primary actions; 44px minimum.
- No horizontal page scroll at 320–1440px.
- Screen-reader labels for scanner/camera and icon-only controls.
- Test with axe on home, product, claim, card, login, dashboard.

## Performance

- No third-party scripts, no animation/chart libraries, no external fonts.
- Images are compressed WebP thumb/full; explicit dimensions; lazy below the fold.
- Public first-load JS target ≤100KB gzip; measure Lighthouse on a production build.

## Anti-patterns

Purple SaaS gradients, glass cards, fake 3D, sticker icons, emoji in UI, fake urgency, fake reviews, medical cure claims, warranty promises, and stock photos that are not the shop's products.

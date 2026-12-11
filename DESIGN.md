# DESIGN — «بطاقة المحل» / The Counter Pass

This is the v1 design for the focused product. The authoritative direction is [docs/design/DIRECTION.md](docs/design/DIRECTION.md); [docs/design/BLUEPRINTS.md](docs/design/BLUEPRINTS.md) has screen layouts and [docs/design/COPY.md](docs/design/COPY.md) has the final copy.

## What the app is

Three objects from the shop’s own world plus one device surface:

1. **Ticket** — the claim screen: storefront photo, perforated edge, ruled fields, 48-hour stamp.
2. **Pass** — the VIP card: sewn-label face, blue seam, brass thread, QR in a white price-tag square, measurement-tape countdown.
3. **Ledger** — Owner Today: three counters, hairline rows, margin stripe, one return-rate line.
4. **Camera** — full-screen scanner.

No dashboard, no catalog, no marketing homepage.

## Tokens

| Token | Value | Use |
|---|---|---|
| `--background` | `#ECEDE8` | Chalk ground |
| `--foreground` | `#232840` | Night Ticking ink |
| `--card` | `#F7F8F4` | Paper |
| `--primary` | `#1428A1` | Ticking Blue |
| `--thread` | `#C0A868` | Brass thread only, never text |
| `--stamp` | `#A3202A` | 48-hour stamp/expiry only |
| `--rail` | `#856149` | 1px structural rails |

One family: **IBM Plex Sans Arabic** 400/600. No tracking, no uppercase labels, no italic, no synthetic bold. 4px radius for paper objects, 0px for controls, 12px scan key, 16px top sheet corners. No shadows. The only dark surface is the scanner.

## Banned

Warm cream + terracotta + rounded-card kits; identical card grids; tracked all-caps eyebrows; middle-dot metadata; gradient blobs/glass; fake premium/reviews/warranty/medical claims; native Wallet or geofence claims; “Buy now”/cart language.

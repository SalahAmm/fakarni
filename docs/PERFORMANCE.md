# Performance — focused v1

## Measured

Production build against the test database; Lighthouse 13 mobile, Slow 4G, Casablanca:

| Page | Performance | LCP | TBT | CLS |
|---|---:|---:|---:|---:|
| Claim `/ar/claim` | **98** | **1.4s** | **180ms** | 0 |

The claim form is a progressive-enhancement server form; it does not hydrate `useActionState`. Removing that client island cut TBT from ~500ms to 180ms. Public first-load JS is near the React/Next floor (~110KB gzip); CSS is ~10.6KB gzip; there are zero third-party requests.

## Assets

- Self-hosted IBM Plex Sans Arabic 400/600 (four woff2 files; both scripts).
- Shop photos are same-origin WebP under `public/brand/`: storefront strip 27,896B (claim LCP), plaque 11,878B, storefront 52,020B, cutaway 16,334B, showroom 64,372B. Immutable cache headers; service worker precaches the plaque and strip.
- No client-side image optimizer; the LCP image is a plain `<img>` with width/height and `fetchpriority="high"`.

## Latency

- Neon is in `us-east-1`; Vercel functions are in `cdg1`. Each uncached query costs ~75–115ms. The card query is one round trip; Today is two.
- Settings are cached with `unstable_cache`; public pages remain dynamic because of the setup lock and personalized card.
- Next step: move Neon to an EU region (or move functions) and add a static shell/PPR for claim. Do not trade the setup lock or personalized card for caching.

## Targets

- Claim LCP ≤1.5s, TBT ≤200ms, CLS 0, Lighthouse ≥95 (achieved).
- Card LCP ≤2.0s cold; one query; no duplicate document fetch; no beacon writes.
- Zero third-party requests; fonts ≤100KB critical; JS near the framework floor.

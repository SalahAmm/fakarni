# Performance audit

Measured on **2026-12-10** against a local production build (`pnpm build` + `next start`) with the demo catalog and seeded data. Lighthouse mobile preset through Playwright Chromium, headless.

| Category | Score |
| --- | --- |
| Performance | **100** |
| Accessibility | **100** |
| Best practices | **100** |
| SEO | **100** |

| Metric | Result | Budget |
| --- | --- | --- |
| LCP | 0.9 s | ≤2.0 s |
| CLS | 0 | ≤0.05 |
| TBT | 60 ms | ≤200 ms |
| Speed Index | 0.9 s | — |
| Third-party requests | 0 | 0 |

Command:

```bash
CHROME_PATH=<chromium> npx lighthouse http://localhost:3002/ar \
  --only-categories=performance,accessibility,best-practices,seo \
  --chrome-flags="--headless=new --no-sandbox" --output=json
```

## How the budgets are met

- Server Components for the storefront; small client islands only.
- Public settings/catalog cached with `unstable_cache`; admin mutations invalidate with `updateTag`.
- One self-hosted Alexandria variable font, preloaded, no external font requests.
- SVG/CSS product placeholders; owner-uploaded images are compressed to 480/1280 WebP and served immutable.
- No animation, chart, date, or icon-barrel libraries on public pages.
- Scanner and QR decoding code are lazy-loaded admin-only.
- Service worker caches static assets, offline page, and the customer card/QR after first visit.
- Vercel functions in Paris (`cdg1`) with Neon HTTP reads; no N+1 queries.
- CSP, HSTS, frame denial, and zero third-party scripts.

## Re-run on the live shop

After the owner completes setup, run Lighthouse against `https://fakarni-gray.vercel.app/ar` and the product/card pages with a real phone and network throttling. The localhost number is a floor, not a promise about Algerian mobile networks. If LCP exceeds 2.0 s on the live shop, inspect font preload, image size, and Neon cold start first.

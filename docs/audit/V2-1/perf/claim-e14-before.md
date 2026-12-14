# Perf baseline — E14 before: fonts variable (Noto var+Inter opsz), eager error boundaries — build t2WIDYZK

- Generated: 2026-12-14T08:28:18.149Z
- Server: http://127.0.0.1:4555 (build `t2WIDYZK-nUg8x2bb6GTj`)
- Git: feat/v2-1-production @ 7578df3 — 188 uncommitted path(s)
- Preset: mobile (412×823, 4× CPU, Slow 4G, cache disabled)
- Runs per route: 5
- Lighthouse: not installed — Playwright metrics used

## Medians

| Route | Status | LCP ms | CLS | TBT ms | TTFB ms | Transfer KiB | JS KiB | CSS KiB | Fonts KiB | Requests | 3P |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/ar/claim /fr/claim` | 404 | 788 | 0 | 307 | 152 | 263.7 | 155.7 | 24.6 | 71.6 | 19 | 0 |

## Budgets

| Route | Metric | Measured | Budget | Result |
| --- | --- | --- | --- | --- |
| `/ar/claim /fr/claim` | HTTP status | 404 | < 400 | FAIL |
| `/ar/claim /fr/claim` | LCP | 788 | ≤ 2000 ms | PASS |
| `/ar/claim /fr/claim` | CLS | 0 | ≤ 0.05 | PASS |
| `/ar/claim /fr/claim` | TBT (INP proxy) | 307 | ≤ 200 ms | FAIL |
| `/ar/claim /fr/claim` | Third-party origins | 0 | 0 | PASS |
| `/ar/claim /fr/claim` | JS transfer | 159450 | ≤ 130.0 KiB | FAIL |

## Largest requests (run 1)

| Route | Type | KiB | Request |
| --- | --- | --- | --- |
| `/ar/claim /fr/claim` | js | 72.4 | `/_next/static/chunks/2f2-l9--vjmxo.js` |
| `/ar/claim /fr/claim` | fonts | 71.6 | `/_next/static/media/1daea1adee2c1fa5-s.p.33gca1im1ku45.woff2` |
| `/ar/claim /fr/claim` | js | 36.2 | `/_next/static/chunks/1yuzvinvn_3ns.js` |
| `/ar/claim /fr/claim` | css | 22.3 | `/_next/static/chunks/0t0i4bneww3fn.css` |
| `/ar/claim /fr/claim` | js | 9.5 | `/_next/static/chunks/3o39blipky63t.js` |
| `/ar/claim /fr/claim` | js | 9.1 | `/_next/static/chunks/0g58-64i3m5yo.js` |

## JavaScript requests (run 1)

| Route | Script requests | JS KiB |
| --- | --- | --- |
| `/ar/claim /fr/claim` | 10 | 155.7 |

## Notes

- LCP/CLS/TBT come from PerformanceObserver in the page; TBT is the lab INP proxy (no field INP exists before launch).
- Transfer is resource-timing `transferSize` (headers + compressed body) plus the document.
- A budget FAIL on a stale or dirty build is advisory until the RC SHA is measured (docs/audit/V2-1/QA.md §0).


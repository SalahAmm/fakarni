# Perf baseline — E14 baseline: clean HEAD 80af899 build pP8zI (variable fonts + eager error boundaries)

- Generated: 2026-12-14T12:43:52.511Z
- Server: http://127.0.0.1:4555 (build `pP8zIlOG5mCYs_kljMuax`)
- Git: feat/v2-1-production @ 80af899 — 14 uncommitted path(s)
- Preset: mobile (412×823, 4× CPU, Slow 4G, cache disabled)
- Runs per route: 5
- Lighthouse: not installed — Playwright metrics used

## Medians

| Route | Status | LCP ms | CLS | TBT ms | TTFB ms | Transfer KiB | JS KiB | CSS KiB | Fonts KiB | Requests | 3P |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/ar/claim` | 200 | 1164 | 0 | 621 | 152 | 470.2 | 198.6 | 24.8 | 234.1 | 21 | 0 |
| `/fr/claim` | 200 | 1508 | 0 | 1528 | 152 | 470.9 | 198.6 | 24.8 | 234.1 | 21 | 0 |

## Budgets

| Route | Metric | Measured | Budget | Result |
| --- | --- | --- | --- | --- |
| `/ar/claim` | HTTP status | 200 | < 400 | PASS |
| `/ar/claim` | LCP | 1164 | ≤ 2000 ms | PASS |
| `/ar/claim` | CLS | 0 | ≤ 0.05 | PASS |
| `/ar/claim` | TBT (INP proxy) | 621 | ≤ 200 ms | FAIL |
| `/ar/claim` | Third-party origins | 0 | 0 | PASS |
| `/ar/claim` | JS transfer | 203395 | ≤ 130.0 KiB | FAIL |
| `/fr/claim` | HTTP status | 200 | < 400 | PASS |
| `/fr/claim` | LCP | 1508 | ≤ 2000 ms | PASS |
| `/fr/claim` | CLS | 0 | ≤ 0.05 | PASS |
| `/fr/claim` | TBT (INP proxy) | 1528 | ≤ 200 ms | FAIL |
| `/fr/claim` | Third-party origins | 0 | 0 | PASS |
| `/fr/claim` | JS transfer | 203395 | ≤ 130.0 KiB | FAIL |

## Largest requests (run 1)

| Route | Type | KiB | Request |
| --- | --- | --- | --- |
| `/ar/claim` | fonts | 162.6 | `/_next/static/media/2537dffe910bb2e4-s.p.28efgb-r-zxeb.woff2` |
| `/ar/claim` | js | 72.4 | `/_next/static/chunks/2f2-l9--vjmxo.js` |
| `/ar/claim` | fonts | 71.6 | `/_next/static/media/1daea1adee2c1fa5-s.p.33gca1im1ku45.woff2` |
| `/ar/claim` | js | 36.2 | `/_next/static/chunks/1yuzvinvn_3ns.js` |
| `/ar/claim` | js | 28.8 | `/_next/static/chunks/1l6u4-ym4z0g9.js` |
| `/ar/claim` | css | 22.4 | `/_next/static/chunks/2gftw_kqn0-pi.css` |
| `/fr/claim` | fonts | 162.6 | `/_next/static/media/2537dffe910bb2e4-s.p.28efgb-r-zxeb.woff2` |
| `/fr/claim` | js | 72.4 | `/_next/static/chunks/2f2-l9--vjmxo.js` |
| `/fr/claim` | fonts | 71.6 | `/_next/static/media/1daea1adee2c1fa5-s.p.33gca1im1ku45.woff2` |
| `/fr/claim` | js | 36.2 | `/_next/static/chunks/1yuzvinvn_3ns.js` |
| `/fr/claim` | js | 28.8 | `/_next/static/chunks/1l6u4-ym4z0g9.js` |
| `/fr/claim` | css | 22.4 | `/_next/static/chunks/2gftw_kqn0-pi.css` |

## JavaScript requests (run 1)

| Route | Script requests | JS KiB |
| --- | --- | --- |
| `/ar/claim` | 15 | 198.6 |
| `/fr/claim` | 15 | 198.6 |

## Notes

- LCP/CLS/TBT come from PerformanceObserver in the page; TBT is the lab INP proxy (no field INP exists before launch).
- Transfer is resource-timing `transferSize` (headers + compressed body) plus the document.
- A budget FAIL on a stale or dirty build is advisory until the RC SHA is measured (docs/audit/V2-1/QA.md §0).


# Perf baseline — E14 after (dev DB, arm B pinned): lazy customer error/not-found boundaries; build GxuU0G

- Generated: 2026-12-14T12:53:35.329Z
- Server: http://127.0.0.1:4555 (build `GxuU0Gvgp6wlhCoUBYfJT`)
- Git: feat/v2-1-production @ 80af899 — 93 uncommitted path(s)
- Preset: mobile (412×823, 4× CPU, Slow 4G, cache disabled)
- Runs per route: 5
- Lighthouse: not installed — Playwright metrics used

## Medians

| Route | Status | LCP ms | CLS | TBT ms | TTFB ms | Transfer KiB | JS KiB | CSS KiB | Fonts KiB | Requests | 3P |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/ar/claim` | 200 | 1292 | 0 | 883 | 152 | 435.2 | 162.6 | 24.9 | 234.1 | 18 | 0 |
| `/fr/claim` | 200 | 1220 | 0 | 716 | 152 | 434.9 | 162.6 | 24.9 | 234.1 | 18 | 0 |

## Budgets

| Route | Metric | Measured | Budget | Result |
| --- | --- | --- | --- | --- |
| `/ar/claim` | HTTP status | 200 | < 400 | PASS |
| `/ar/claim` | LCP | 1292 | ≤ 2000 ms | PASS |
| `/ar/claim` | CLS | 0 | ≤ 0.05 | PASS |
| `/ar/claim` | TBT (INP proxy) | 883 | ≤ 200 ms | FAIL |
| `/ar/claim` | Third-party origins | 0 | 0 | PASS |
| `/ar/claim` | JS transfer | 166486 | ≤ 130.0 KiB | FAIL |
| `/fr/claim` | HTTP status | 200 | < 400 | PASS |
| `/fr/claim` | LCP | 1220 | ≤ 2000 ms | PASS |
| `/fr/claim` | CLS | 0 | ≤ 0.05 | PASS |
| `/fr/claim` | TBT (INP proxy) | 716 | ≤ 200 ms | FAIL |
| `/fr/claim` | Third-party origins | 0 | 0 | PASS |
| `/fr/claim` | JS transfer | 166486 | ≤ 130.0 KiB | FAIL |

## Largest requests (run 1)

| Route | Type | KiB | Request |
| --- | --- | --- | --- |
| `/ar/claim` | fonts | 162.6 | `/_next/static/media/2537dffe910bb2e4-s.p.28efgb-r-zxeb.woff2` |
| `/ar/claim` | js | 72.4 | `/_next/static/chunks/2f2-l9--vjmxo.js` |
| `/ar/claim` | fonts | 71.6 | `/_next/static/media/1daea1adee2c1fa5-s.p.33gca1im1ku45.woff2` |
| `/ar/claim` | js | 36.1 | `/_next/static/chunks/1q4oe4b7ljvy6.js` |
| `/ar/claim` | css | 22.6 | `/_next/static/chunks/3uo24nisv8e97.css` |
| `/ar/claim` | js | 14.6 | `/_next/static/chunks/08l2x6odkpsfk.js` |
| `/fr/claim` | fonts | 162.6 | `/_next/static/media/2537dffe910bb2e4-s.p.28efgb-r-zxeb.woff2` |
| `/fr/claim` | js | 72.4 | `/_next/static/chunks/2f2-l9--vjmxo.js` |
| `/fr/claim` | fonts | 71.6 | `/_next/static/media/1daea1adee2c1fa5-s.p.33gca1im1ku45.woff2` |
| `/fr/claim` | js | 36.1 | `/_next/static/chunks/1q4oe4b7ljvy6.js` |
| `/fr/claim` | css | 22.6 | `/_next/static/chunks/3uo24nisv8e97.css` |
| `/fr/claim` | js | 14.6 | `/_next/static/chunks/08l2x6odkpsfk.js` |

## JavaScript requests (run 1)

| Route | Script requests | JS KiB |
| --- | --- | --- |
| `/ar/claim` | 12 | 162.6 |
| `/fr/claim` | 12 | 162.6 |

## Notes

- LCP/CLS/TBT come from PerformanceObserver in the page; TBT is the lab INP proxy (no field INP exists before launch).
- Transfer is resource-timing `transferSize` (headers + compressed body) plus the document.
- A budget FAIL on a stale or dirty build is advisory until the RC SHA is measured (docs/audit/V2-1/QA.md §0).


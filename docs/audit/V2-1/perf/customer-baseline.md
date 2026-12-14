# Perf baseline — v2.1 working tree — customer baseline (build 1Mbqgpe, 2026-12-14T07:53Z)

- Generated: 2026-12-14T07:54:07.112Z
- Server: http://127.0.0.1:4555 (build `1MbqgpeYaUCmK8alTNLdW`)
- Git: feat/v2-1-production @ 7578df3 — 142 uncommitted path(s)
- Preset: mobile (412×823, 4× CPU, Slow 4G, cache disabled)
- Runs per route: 5
- Lighthouse: not installed — Playwright metrics used

## Medians

| Route | Status | LCP ms | CLS | TBT ms | TTFB ms | Transfer KiB | JS KiB | CSS KiB | Fonts KiB | Requests | 3P |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/ar/claim` | 200 | 1088 | 0 | 478 | 152 | 446.9 | 176.2 | 24.1 | 234.1 | 21 | 0 |
| `/fr/claim` | 200 | 1052 | 0 | 471 | 152 | 446.7 | 176.2 | 24.1 | 234.1 | 21 | 0 |
| `/ar/recover` | 200 | 1048 | 0.0002 | 482 | 152 | 448.9 | 177.0 | 24.1 | 234.1 | 23 | 0 |
| `/ar/privacy` | 200 | 1124 | 0 | 343 | 152 | 531.8 | 255.3 | 24.1 | 234.1 | 32 | 0 |

## Budgets

| Route | Metric | Measured | Budget | Result |
| --- | --- | --- | --- | --- |
| `/ar/claim` | HTTP status | 200 | < 400 | PASS |
| `/ar/claim` | LCP | 1088 | ≤ 2000 ms | PASS |
| `/ar/claim` | CLS | 0 | ≤ 0.05 | PASS |
| `/ar/claim` | TBT (INP proxy) | 478 | ≤ 200 ms | FAIL |
| `/ar/claim` | Third-party origins | 0 | 0 | PASS |
| `/ar/claim` | JS transfer | 180412 | ≤ 130.0 KiB | FAIL |
| `/fr/claim` | HTTP status | 200 | < 400 | PASS |
| `/fr/claim` | LCP | 1052 | ≤ 2000 ms | PASS |
| `/fr/claim` | CLS | 0 | ≤ 0.05 | PASS |
| `/fr/claim` | TBT (INP proxy) | 471 | ≤ 200 ms | FAIL |
| `/fr/claim` | Third-party origins | 0 | 0 | PASS |
| `/fr/claim` | JS transfer | 180412 | ≤ 130.0 KiB | FAIL |
| `/ar/recover` | HTTP status | 200 | < 400 | PASS |
| `/ar/recover` | LCP | 1048 | ≤ 2000 ms | PASS |
| `/ar/recover` | CLS | 0.0002 | ≤ 0.05 | PASS |
| `/ar/recover` | TBT (INP proxy) | 482 | ≤ 200 ms | FAIL |
| `/ar/recover` | Third-party origins | 0 | 0 | PASS |
| `/ar/privacy` | HTTP status | 200 | < 400 | PASS |
| `/ar/privacy` | LCP | 1124 | ≤ 2000 ms | PASS |
| `/ar/privacy` | CLS | 0 | ≤ 0.05 | PASS |
| `/ar/privacy` | TBT (INP proxy) | 343 | ≤ 200 ms | FAIL |
| `/ar/privacy` | Third-party origins | 0 | 0 | PASS |

## Largest requests (run 1)

| Route | Type | KiB | Request |
| --- | --- | --- | --- |
| `/ar/claim` | fonts | 162.6 | `/_next/static/media/2537dffe910bb2e4-s.p.28efgb-r-zxeb.woff2` |
| `/ar/claim` | js | 72.4 | `/_next/static/chunks/2f2-l9--vjmxo.js` |
| `/ar/claim` | fonts | 71.6 | `/_next/static/media/1daea1adee2c1fa5-s.p.33gca1im1ku45.woff2` |
| `/ar/claim` | js | 36.2 | `/_next/static/chunks/2izcp37m6w-bk.js` |
| `/ar/claim` | css | 21.8 | `/_next/static/chunks/1dstjpku64jsk.css` |
| `/ar/claim` | js | 10.1 | `/_next/static/chunks/1y777eudtta19.js` |
| `/fr/claim` | fonts | 162.6 | `/_next/static/media/2537dffe910bb2e4-s.p.28efgb-r-zxeb.woff2` |
| `/fr/claim` | js | 72.4 | `/_next/static/chunks/2f2-l9--vjmxo.js` |
| `/fr/claim` | fonts | 71.6 | `/_next/static/media/1daea1adee2c1fa5-s.p.33gca1im1ku45.woff2` |
| `/fr/claim` | js | 36.2 | `/_next/static/chunks/2izcp37m6w-bk.js` |
| `/fr/claim` | css | 21.8 | `/_next/static/chunks/1dstjpku64jsk.css` |
| `/fr/claim` | js | 10.1 | `/_next/static/chunks/1y777eudtta19.js` |
| `/ar/recover` | fonts | 162.6 | `/_next/static/media/2537dffe910bb2e4-s.p.28efgb-r-zxeb.woff2` |
| `/ar/recover` | js | 72.4 | `/_next/static/chunks/2f2-l9--vjmxo.js` |
| `/ar/recover` | fonts | 71.6 | `/_next/static/media/1daea1adee2c1fa5-s.p.33gca1im1ku45.woff2` |
| `/ar/recover` | js | 36.2 | `/_next/static/chunks/2izcp37m6w-bk.js` |
| `/ar/recover` | css | 21.8 | `/_next/static/chunks/1dstjpku64jsk.css` |
| `/ar/recover` | js | 10.1 | `/_next/static/chunks/1y777eudtta19.js` |
| `/ar/privacy` | fonts | 162.6 | `/_next/static/media/2537dffe910bb2e4-s.p.28efgb-r-zxeb.woff2` |
| `/ar/privacy` | js | 72.4 | `/_next/static/chunks/2f2-l9--vjmxo.js` |
| `/ar/privacy` | fonts | 71.6 | `/_next/static/media/1daea1adee2c1fa5-s.p.33gca1im1ku45.woff2` |
| `/ar/privacy` | js | 36.2 | `/_next/static/chunks/2izcp37m6w-bk.js` |
| `/ar/privacy` | js | 28.6 | `/_next/static/chunks/3rmglf2waqmzf.js` |
| `/ar/privacy` | css | 21.8 | `/_next/static/chunks/1dstjpku64jsk.css` |

## JavaScript requests (run 1)

| Route | Script requests | JS KiB |
| --- | --- | --- |
| `/ar/claim` | 15 | 176.2 |
| `/fr/claim` | 15 | 176.2 |
| `/ar/recover` | 15 | 177.0 |
| `/ar/privacy` | 22 | 255.3 |

## Notes

- LCP/CLS/TBT come from PerformanceObserver in the page; TBT is the lab INP proxy (no field INP exists before launch).
- Transfer is resource-timing `transferSize` (headers + compressed body) plus the document.
- A budget FAIL on a stale or dirty build is advisory until the RC SHA is measured (docs/audit/V2-1/QA.md §0).


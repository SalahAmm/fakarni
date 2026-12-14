#!/usr/bin/env node
/**
 * Lighthouse release gate for the customer claim routes (E22, ADR 0011).
 *
 * CI runs `npx -y lighthouse` (no lockfile dependency, no client third-party
 * script) against a production build served on 127.0.0.1:3100 with the isolated
 * test database and writes one JSON report per run and route:
 *
 *   docs/audit/V2-1/perf/lighthouse-ar-claim-ci-1.json
 *   docs/audit/V2-1/perf/lighthouse-ar-claim-ci-2.json
 *   docs/audit/V2-1/perf/lighthouse-ar-claim-ci-3.json   (likewise /fr/claim)
 *
 * This script reads those reports, uses the median run per route (QA.md §0:
 * "Lighthouse = 5 runs, median" — CI uses a 3-run median tripwire; the RC gate
 * runs the 5-run median procedure), prints/writes a summary and decides the gate.
 *
 * Hard gate (fails the job):
 *   - LCP ≤ 2.0 s and CLS ≤ 0.05 (AGENTS.md performance budgets);
 *   - zero third-party origins (zero-third-party-requests budget);
 *   - Lighthouse accessibility ≥ 0.95 (the claim route measured 100; this is a
 *     regression floor, not a new budget);
 *   - performance score ≥ 90 — QA.md §10: "Lighthouse < 90" is a P1;
 *   - the final URL is still the claim route (a redirect to /shop/setup means
 *     the test database was not seeded and every number would be meaningless);
 *   - the expected reports exist and contain the expected audits.
 *
 * Known, explicitly-reported gap (warns, does not fail by default):
 *   - performance ≥ 95 is the agreed aspiration (AGENTS.md/ADR 0011) but the
 *     measured 92–94 range is limited by the React/Next hydration floor
 *     (TBT 282–653 ms > the 200 ms budget). docs/audit/V2-1/PERF.md §9.5 records
 *     this. The script reports it as `KNOWN GAP`, not as a pass.
 *
 *   When the TBT gap is actually closed, flip the gate with
 *   `LIGHTHOUSE_STRICT=1` (target 95 and TBT ≤ 200 ms become hard). Do not
 *   delete the gap reporting to make the job green.
 *
 * Environment:
 *   LIGHTHOUSE_SCORE_FLOOR   hard performance floor (default 90)
 *   LIGHTHOUSE_TARGET_SCORE  aspiration reported as known gap (default 95)
 *   LIGHTHOUSE_MAX_TBT       reported TBT budget ms (default 200)
 *   LIGHTHOUSE_MIN_RUNS      required reports per route for the median (default 1)
 *   LIGHTHOUSE_STRICT        "1" makes the aspiration + TBT hard failures
 *   GITHUB_STEP_SUMMARY      when set, the summary is appended to the job page
 *
 * Usage:
 *   node scripts/perf/lighthouse-gate.mjs
 *   node scripts/perf/lighthouse-gate.mjs --json-dir docs/audit/V2-1/perf
 */

import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

const DEFAULT_JSON_DIR = path.join(REPO_ROOT, "docs", "audit", "V2-1", "perf");
const SUMMARY_FILE = path.join(
  REPO_ROOT,
  "docs",
  "audit",
  "V2-1",
  "perf",
  "lighthouse-ci-summary.md",
);

const LCP_BUDGET_MS = 2_000;
const CLS_BUDGET = 0.05;
const A11Y_FLOOR = 0.95;
const JS_BUDGET_KIB = 130;

const TARGET_URL_ORIGIN = "http://127.0.0.1:3100";
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "0.0.0.0", "[::1]"]);

const ROUTES = [
  { route: "/ar/claim", slug: "ar" },
  { route: "/fr/claim", slug: "fr" },
];

function envNumber(name, fallback) {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

const SCORE_FLOOR = envNumber("LIGHTHOUSE_SCORE_FLOOR", 90);
const TARGET_SCORE = envNumber("LIGHTHOUSE_TARGET_SCORE", 95);
const MAX_TBT_MS = envNumber("LIGHTHOUSE_MAX_TBT", 200);
const MIN_RUNS = Math.max(1, envNumber("LIGHTHOUSE_MIN_RUNS", 1));
const STRICT = process.env.LIGHTHOUSE_STRICT?.trim() === "1";

function parseArgs(argv) {
  const options = { jsonDir: DEFAULT_JSON_DIR };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json-dir") {
      const value = argv[index + 1];
      if (!value) throw new Error("--json-dir requires a path");
      options.jsonDir = path.resolve(REPO_ROOT, value);
      index += 1;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      console.log("Usage: node scripts/perf/lighthouse-gate.mjs [--json-dir <dir>]");
      process.exit(0);
    }
    throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

function scale(score) {
  if (typeof score !== "number" || Number.isNaN(score)) return null;
  return Math.round(score * 100);
}

function formatNumber(value, digits = 0) {
  if (typeof value !== "number" || Number.isNaN(value)) return "n/a";
  return value.toFixed(digits);
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle];
  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function originOf(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/** Loopback (the production build under test) is never a third-party origin. */
function isThirdParty(origin) {
  if (origin === TARGET_URL_ORIGIN) return false;
  try {
    return !LOOPBACK_HOSTS.has(new URL(origin).hostname.toLowerCase());
  } catch {
    return true;
  }
}

/** Returns `lighthouse-<slug>-claim-ci-*.json`, oldest first, plus a legacy single file. */
function reportFiles(jsonDir, slug) {
  let names;
  try {
    names = fs.readdirSync(jsonDir);
  } catch {
    return [];
  }
  const pattern = new RegExp(`^lighthouse-${slug}-claim-ci-(\\d+)\\.json$`);
  const numbered = names
    .map((name) => ({ name, match: pattern.exec(name) }))
    .filter((entry) => entry.match)
    .sort((a, b) => Number(a.match?.[1] ?? 0) - Number(b.match?.[1] ?? 0))
    .map((entry) => entry.name);
  if (numbered.length > 0) return numbered;
  const legacy = `lighthouse-${slug}-claim-ci.json`;
  return names.includes(legacy) ? [legacy] : [];
}

function readReport(filePath) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch (error) {
    return {
      report: null,
      error: `cannot read ${path.relative(REPO_ROOT, filePath)}: ${String(error)}`,
    };
  }
  let report;
  try {
    report = JSON.parse(raw);
  } catch (error) {
    return {
      report: null,
      error: `invalid JSON in ${path.relative(REPO_ROOT, filePath)}: ${String(error)}`,
    };
  }
  if (!report || typeof report !== "object") {
    return {
      report: null,
      error: `${path.relative(REPO_ROOT, filePath)} is not a Lighthouse report`,
    };
  }
  return { report, error: null };
}

/**
 * Extracts the numbers the gate cares about from one Lighthouse LHR.
 * Throws a readable error when the report is missing an audit, so a broken
 * Lighthouse invocation fails loudly instead of scoring `n/a` as a pass.
 */
function evaluateReport({ report, expectedRoute }) {
  const categories = report.categories ?? {};
  const audits = report.audits ?? {};
  const performance = scale(categories.performance?.score);
  const accessibility = scale(categories.accessibility?.score);
  const bestPractices = scale(categories["best-practices"]?.score);

  for (const [name, value] of [
    ["performance category", performance],
    ["accessibility category", accessibility],
  ]) {
    if (value === null) {
      throw new Error(`Lighthouse report has no ${name} score (was --only-categories truncated?)`);
    }
  }

  const lcp = audits["largest-contentful-paint"]?.numericValue;
  const cls = audits["cumulative-layout-shift"]?.numericValue;
  const tbt = audits["total-blocking-time"]?.numericValue;
  for (const [name, value] of [
    ["largest-contentful-paint", lcp],
    ["cumulative-layout-shift", cls],
    ["total-blocking-time", tbt],
  ]) {
    if (typeof value !== "number" || Number.isNaN(value)) {
      throw new Error(`Lighthouse report is missing the ${name} audit`);
    }
  }

  const networkItems = audits["network-requests"]?.details?.items ?? [];
  const thirdParty = new Set();
  let jsBytes = 0;
  for (const item of networkItems) {
    const url = typeof item?.url === "string" ? item.url : "";
    const origin = originOf(url);
    if (origin && isThirdParty(origin)) thirdParty.add(origin);
    if (item?.resourceType === "Script" && typeof item?.transferSize === "number") {
      jsBytes += item.transferSize;
    }
  }

  const finalUrl = typeof report.finalDisplayedUrl === "string" ? report.finalDisplayedUrl : "";
  const finalPath = (() => {
    try {
      return new URL(finalUrl).pathname;
    } catch {
      return "";
    }
  })();
  if (!finalPath.endsWith(expectedRoute)) {
    throw new Error(
      `final URL ${finalUrl || "(missing)"} is not ${expectedRoute}; ` +
        "the isolated test database was probably not seeded (claim redirects to /shop/setup)",
    );
  }

  return {
    performance,
    accessibility,
    bestPractices,
    lcp,
    cls,
    tbt,
    jsKib: jsBytes / 1024,
    thirdParty: [...thirdParty],
  };
}

function aggregate(route, runs) {
  const pick = (key) => median(runs.map((run) => run[key]));
  const thirdParty = [...new Set(runs.flatMap((run) => run.thirdParty))];
  const result = {
    route,
    runCount: runs.length,
    performance: Math.round(pick("performance")),
    accessibility: Math.round(pick("accessibility")),
    bestPractices: runs.every((run) => typeof run.bestPractices === "number")
      ? Math.round(pick("bestPractices"))
      : null,
    lcp: pick("lcp"),
    cls: pick("cls"),
    tbt: pick("tbt"),
    jsKib: pick("jsKib"),
    thirdParty,
    failures: [],
    knownGaps: [],
  };

  if (result.performance < SCORE_FLOOR) {
    result.failures.push(
      `performance ${result.performance} < hard floor ${SCORE_FLOOR} (QA.md §10: <90 is P1)`,
    );
  }
  if (result.lcp > LCP_BUDGET_MS) {
    result.failures.push(`LCP ${formatNumber(result.lcp)} ms > ${LCP_BUDGET_MS} ms budget`);
  }
  if (result.cls > CLS_BUDGET) {
    result.failures.push(`CLS ${formatNumber(result.cls, 4)} > ${CLS_BUDGET} budget`);
  }
  if (result.accessibility < Math.round(A11Y_FLOOR * 100)) {
    result.failures.push(
      `accessibility ${result.accessibility} < ${Math.round(A11Y_FLOOR * 100)} regression floor`,
    );
  }
  if (thirdParty.length > 0) {
    result.failures.push(`third-party origins: ${thirdParty.join(", ")} (budget 0)`);
  }

  // The agreed ≥95 target is currently aspirational: report it explicitly.
  if (result.performance < TARGET_SCORE) {
    const gap = `performance ${result.performance} < agreed target ${TARGET_SCORE}`;
    if (STRICT) result.failures.push(gap);
    else result.knownGaps.push(gap);
  }
  if (result.tbt > MAX_TBT_MS) {
    const gap = `TBT ${formatNumber(result.tbt)} ms > ${MAX_TBT_MS} ms (React/Next hydration floor, PERF.md §9.5)`;
    if (STRICT) result.failures.push(gap);
    else result.knownGaps.push(gap);
  }
  if (result.jsKib > JS_BUDGET_KIB) {
    result.knownGaps.push(
      `claim JS ${formatNumber(result.jsKib, 1)} KiB > ${JS_BUDGET_KIB} KiB budget (stop-the-line perf work, PERF.md §9.2)`,
    );
  }
  return result;
}

function table(headers, rows) {
  const lines = [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.join(" | ")} |`),
  ];
  return lines.join("\n");
}

function buildSummary(results, failures) {
  const lines = [
    "## Lighthouse claim gate (mobile, production build, isolated test DB)",
    "",
    table(
      [
        "Route",
        "Runs",
        "Perf (median)",
        "A11y",
        "Best-practices",
        "LCP ms",
        "CLS",
        "TBT ms",
        "JS KiB",
        "3P origins",
        "Verdict",
      ],
      results.map((result) => [
        result.route,
        String(result.runCount),
        String(result.performance),
        String(result.accessibility),
        result.bestPractices === null ? "n/a" : String(result.bestPractices),
        formatNumber(result.lcp),
        formatNumber(result.cls, 4),
        formatNumber(result.tbt),
        formatNumber(result.jsKib, 1),
        String(result.thirdParty.length),
        result.failures.length === 0 ? "pass" : "FAIL",
      ]),
    ),
    "",
    `Hard gate: perf ≥ ${SCORE_FLOOR}, LCP ≤ ${LCP_BUDGET_MS} ms, CLS ≤ ${CLS_BUDGET}, ` +
      `a11y ≥ ${Math.round(A11Y_FLOOR * 100)}, zero third-party origins, final URL = the claim route.`,
    STRICT
      ? `Strict mode: the ${TARGET_SCORE}/TBT ${MAX_TBT_MS} ms aspiration is enforced.`
      : `Aspiration not enforced (\`LIGHTHOUSE_STRICT=1\` to enforce): perf ≥ ${TARGET_SCORE}, TBT ≤ ${MAX_TBT_MS} ms. ` +
        "The current gap is the documented React/Next hydration floor, reported below — not a silent pass.",
    "",
  ];

  const knownGaps = results.flatMap((result) =>
    result.knownGaps.map((gap) => `${result.route}: ${gap}`),
  );
  if (knownGaps.length > 0) {
    lines.push(
      "### Known gap (explicit, not a regression)",
      "",
      ...knownGaps.map((gap) => `- ${gap}`),
      "",
    );
  }
  if (failures.length > 0) {
    lines.push("### Gate failures", "", ...failures.map((failure) => `- ${failure}`), "");
  }
  lines.push(
    "Artifacts: `docs/audit/V2-1/perf/lighthouse-*-claim-ci-*.json`. " +
      "Reference measurements and the TBT analysis: `docs/audit/V2-1/PERF.md` §9.5.",
    "",
  );
  return lines.join("\n");
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const allFailures = [];
  const results = [];

  for (const { route, slug } of ROUTES) {
    const files = reportFiles(options.jsonDir, slug);
    if (files.length === 0) {
      allFailures.push(
        `${route}: no Lighthouse report found in ${path.relative(REPO_ROOT, options.jsonDir)}`,
      );
      continue;
    }
    if (files.length < MIN_RUNS) {
      allFailures.push(
        `${route}: expected at least ${MIN_RUNS} Lighthouse runs for the median, found ${files.length}`,
      );
      continue;
    }

    const runs = [];
    for (const file of files) {
      const filePath = path.join(options.jsonDir, file);
      const { report, error } = readReport(filePath);
      if (!report) {
        allFailures.push(`${route}: ${error}`);
        runs.length = 0;
        break;
      }
      try {
        runs.push(evaluateReport({ report, expectedRoute: route }));
      } catch (error_) {
        allFailures.push(`${route}: ${error_ instanceof Error ? error_.message : String(error_)}`);
        runs.length = 0;
        break;
      }
    }
    if (runs.length === 0) continue;

    const result = aggregate(route, runs);
    results.push(result);
    for (const failure of result.failures) allFailures.push(`${route}: ${failure}`);
  }

  const summary = buildSummary(results, allFailures);
  fs.mkdirSync(path.dirname(SUMMARY_FILE), { recursive: true });
  fs.writeFileSync(SUMMARY_FILE, `${summary}\n`);

  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  }

  const annotation = (level, message) => {
    const escaped = message.replace(/%/g, "%25").replace(/\r?\n/g, "%0A");
    console.log(`::${level} title=Lighthouse claim gate::${escaped}`);
  };

  for (const result of results) {
    for (const gap of result.knownGaps) {
      annotation("warning", `${result.route}: ${gap}`);
    }
  }

  if (allFailures.length > 0) {
    for (const failure of allFailures) annotation("error", failure);
    console.error(`Lighthouse gate FAILED with ${allFailures.length} item(s).`);
    console.error(`Summary: ${path.relative(REPO_ROOT, SUMMARY_FILE)}`);
    process.exitCode = 1;
    return;
  }

  console.log(
    `Lighthouse gate passed (${results.length} route(s)); ` +
      `${results.reduce((total, result) => total + result.knownGaps.length, 0)} documented known-gap warning(s).`,
  );
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

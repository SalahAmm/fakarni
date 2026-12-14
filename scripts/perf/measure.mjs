#!/usr/bin/env node
/**
 * Fakarni v2.1 performance baseline (E9).
 *
 * Measures the claim / shop-login / recovery routes the way the release budget
 * is defined (AGENTS.md §Performance budgets, ADR 0011): Chromium mobile
 * emulation, 4× CPU, Lighthouse "Slow 4G" network, cold context per run, then
 * reports the median of LCP, CLS, TBT (the lab INP proxy), TTFB, transfer and
 * per-resource-type bytes, third-party origins and the largest requests.
 *
 * Why Playwright and not Lighthouse: `lighthouse`/`@lhci/cli` are not
 * dependencies of this repo (docs/audit/V2-1/QA.md §1 records the gate as not
 * runnable yet). When Lighthouse is installed later, `--lighthouse` will drive
 * it with the same Chromium binary and write its JSON next to this report.
 *
 * Usage (production server required: `pnpm build && pnpm start`):
 *   node scripts/perf/measure.mjs \
 *     --base-url http://127.0.0.1:4555 \
 *     --routes /ar/claim,/fr/claim,/ar/recover,/shop/login \
 *     --runs 5 --label "v2.1 working tree" \
 *     --json docs/audit/V2-1/perf/claim-baseline.json \
 *     --md docs/audit/V2-1/perf/claim-baseline.md
 *
 * Flags:
 *   --base-url   server origin (default http://127.0.0.1:4555)
 *   --routes     comma-separated paths (default /ar/claim,/fr/claim)
 *   --runs       runs per route (default 5, median reported)
 *   --preset     mobile (default, 412×823, 4× CPU, Slow 4G) | desktop
 *   --settle     ms to wait after load before reading LCP/CLS (default 2500)
 *   --json/--md  write artifacts
 *   --gate       exit 1 when a budget fails (CI); report-only otherwise
 *   --lighthouse run Lighthouse too (requires the package installed)
 *   --label      label recorded in the artifact
 *
 * This script never writes to the database: it only loads GET routes.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const DEFAULT_BASE_URL = "http://127.0.0.1:4555";
const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

const BUDGETS = {
  lcp: 2000,
  cls: 0.05,
  tbt: 200,
  // Claim first-load JS budget: React/Next floor ~110 KB gzip (AGENTS.md).
  js: 130 * 1024,
  thirdPartyRequests: 0,
};

const PERF_INIT_SCRIPT = `
window.__fakarniPerf = {
  lcp: 0, cls: 0, tbt: 0, longTasks: 0, events: [], firstInput: null
};
(function () {
  try {
    new PerformanceObserver(function (list) {
      for (const entry of list.getEntries()) {
        window.__fakarniPerf.lcp = Math.max(window.__fakarniPerf.lcp, entry.startTime);
      }
    }).observe({ type: "largest-contentful-paint", buffered: true });
  } catch (error) {}
  try {
    new PerformanceObserver(function (list) {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.__fakarniPerf.cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  } catch (error) {}
  try {
    new PerformanceObserver(function (list) {
      for (const entry of list.getEntries()) {
        if (entry.duration > 50) {
          window.__fakarniPerf.tbt += entry.duration - 50;
          window.__fakarniPerf.longTasks += 1;
        }
      }
    }).observe({ type: "longtask", buffered: true });
  } catch (error) {}
  try {
    new PerformanceObserver(function (list) {
      for (const entry of list.getEntries()) {
        window.__fakarniPerf.events.push({
          name: entry.name,
          duration: entry.duration,
          processingStart: entry.processingStart,
          startTime: entry.startTime
        });
      }
    }).observe({ type: "event", buffered: true, durationThreshold: 16 });
  } catch (error) {}
  try {
    new PerformanceObserver(function (list) {
      for (const entry of list.getEntries()) {
        if (entry.name === "first-input") {
          window.__fakarniPerf.firstInput = entry.processingStart - entry.startTime;
        }
      }
    }).observe({ type: "first-input", buffered: true });
  } catch (error) {}
})();
`;

const COLLECT_SCRIPT = `(() => {
  const perf = window.__fakarniPerf || { lcp: 0, cls: 0, tbt: 0, longTasks: 0, events: [] };
  const nav = performance.getEntriesByType("navigation")[0] || {};
  const fcpEntry = performance.getEntriesByName("first-contentful-paint")[0];
  const resources = performance.getEntriesByType("resource").map(function (entry) {
    return {
      name: entry.name,
      initiatorType: entry.initiatorType,
      transferSize: entry.transferSize || 0,
      encodedBodySize: entry.encodedBodySize || 0,
      decodedBodySize: entry.decodedBodySize || 0,
      duration: Math.round(entry.duration || 0)
    };
  });
  function kindOf(url) {
    const path = new URL(url).pathname;
    if (/\\.js$/.test(path)) return "js";
    if (/\\.css$/.test(path)) return "css";
    if (/\\.(woff2?|ttf|otf)$/.test(path)) return "fonts";
    if (/\\.(png|jpe?g|webp|svg|avif|gif|ico)$/.test(path)) return "images";
    if (/\\/_next\\/static\\/media\\//.test(path)) return "other-static";
    return "other";
  }
  const byType = { js: 0, css: 0, fonts: 0, images: 0, "other-static": 0, other: 0 };
  const counts = { js: 0, css: 0, fonts: 0, images: 0, "other-static": 0, other: 0 };
  const thirdParty = new Set();
  const origin = location.origin;
  let resourceTransfer = 0;
  for (const resource of resources) {
    const kind = kindOf(resource.name);
    byType[kind] += resource.transferSize;
    counts[kind] += 1;
    resourceTransfer += resource.transferSize;
    const resourceOrigin = new URL(resource.name).origin;
    if (resourceOrigin !== origin) thirdParty.add(resourceOrigin);
  }
  const largest = resources
    .slice()
    .sort(function (a, b) { return b.transferSize - a.transferSize; })
    .slice(0, 6)
    .map(function (resource) {
      return {
        url: new URL(resource.name).pathname,
        kind: kindOf(resource.name),
        transferSize: resource.transferSize
      };
    });
  const breakdown = resources
    .map(function (resource) {
      return {
        url: new URL(resource.name).pathname,
        kind: kindOf(resource.name),
        transferSize: resource.transferSize
      };
    })
    .sort(function (a, b) { return b.transferSize - a.transferSize; });
  const eventDurations = (perf.events || []).map(function (event) { return event.duration; });
  const worstEvent = eventDurations.length ? Math.max.apply(null, eventDurations) : 0;
  return {
    lcp: Math.round(perf.lcp || 0),
    cls: Number((perf.cls || 0).toFixed(4)),
    tbt: Math.round(perf.tbt || 0),
    longTasks: perf.longTasks || 0,
    firstInput: perf.firstInput === null ? null : Math.round(perf.firstInput),
    worstInteraction: Math.round(worstEvent),
    interactionCount: eventDurations.length,
    ttfb: Math.round(nav.responseStart || 0),
    fcp: Math.round(fcpEntry ? fcpEntry.startTime : 0),
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
    load: Math.round(nav.loadEventEnd || 0),
    htmlTransfer: nav.transferSize || 0,
    transfer: resourceTransfer + (nav.transferSize || 0),
    requests: resources.length + 1,
    byType: byType,
    counts: counts,
    thirdParty: Array.from(thirdParty),
    largest: largest,
    breakdown: breakdown,
    serviceWorker: navigator.serviceWorker && navigator.serviceWorker.controller
      ? navigator.serviceWorker.controller.scriptURL
      : null,
    domNodes: document.querySelectorAll("*").length,
    scripts: document.querySelectorAll("script[src]").length
  };
})()`;

const SLOW_4G = {
  // Lighthouse mobile "Slow 4G": 1.6 Mbps down / 750 kbps up / 150 ms RTT.
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
  connectionType: "cellular4g",
};

const MOBILE = {
  viewport: { width: 412, height: 823 },
  deviceScaleFactor: 1.75,
  isMobile: true,
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
};

const DESKTOP = {
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  isMobile: false,
  hasTouch: false,
};

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[index + 1];
    if (next && !next.startsWith("--")) {
      args[key] = next;
      index += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

function readBuildId() {
  const candidates = [path.join(REPO_ROOT, ".next", "BUILD_ID")];
  for (const candidate of candidates) {
    try {
      return fs.readFileSync(candidate, "utf8").trim();
    } catch {
      continue;
    }
  }
  return null;
}

function readPackageJson() {
  try {
    return JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  } catch {
    return {};
  }
}

function git(args) {
  try {
    return execFileSync("git", args, { cwd: REPO_ROOT, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

function gitState() {
  const status = git(["status", "--porcelain"]);
  return {
    sha: git(["rev-parse", "--short", "HEAD"]),
    branch: git(["branch", "--show-current"]),
    dirtyFiles: status ? status.split(/\r?\n/).filter(Boolean).length : 0,
  };
}

function median(values) {
  const sorted = values
    .filter((value) => typeof value === "number" && Number.isFinite(value))
    .sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle];
  return (sorted[middle - 1] + sorted[middle]) / 2;
}

function medianMetrics(runs) {
  const keys = [
    "lcp",
    "cls",
    "tbt",
    "longTasks",
    "firstInput",
    "worstInteraction",
    "interactionCount",
    "ttfb",
    "domContentLoaded",
    "load",
    "transfer",
    "htmlTransfer",
    "requests",
    "domNodes",
    "scripts",
  ];
  const result = {};
  for (const key of keys) result[key] = median(runs.map((run) => run.metrics[key]));
  result.byType = {};
  for (const kind of Object.keys(runs[0]?.metrics.byType ?? {})) {
    result.byType[kind] = median(runs.map((run) => run.metrics.byType[kind]));
  }
  result.counts = {};
  for (const kind of Object.keys(runs[0]?.metrics.counts ?? {})) {
    result.counts[kind] = median(runs.map((run) => run.metrics.counts[kind]));
  }
  result.thirdParty = [...new Set(runs.flatMap((run) => run.metrics.thirdParty))];
  result.largest = runs[0]?.metrics.largest ?? [];
  result.breakdown = runs[0]?.metrics.breakdown ?? [];
  result.serviceWorker = runs[0]?.metrics.serviceWorker ?? null;
  return result;
}

function kib(bytes) {
  return `${(bytes / 1024).toFixed(1)}`;
}

function budgetChecks(route, metrics, status) {
  const checks = [
    { metric: "HTTP status", value: status, pass: status > 0 && status < 400, budget: "< 400" },
    { metric: "LCP", value: metrics.lcp, pass: metrics.lcp <= BUDGETS.lcp, budget: `≤ ${BUDGETS.lcp} ms` },
    { metric: "CLS", value: metrics.cls, pass: metrics.cls <= BUDGETS.cls, budget: `≤ ${BUDGETS.cls}` },
    { metric: "TBT (INP proxy)", value: metrics.tbt, pass: metrics.tbt <= BUDGETS.tbt, budget: `≤ ${BUDGETS.tbt} ms` },
    { metric: "Third-party origins", value: metrics.thirdParty.length, pass: metrics.thirdParty.length === 0, budget: "0" },
  ];
  if (route.includes("/claim") || route === "/ar" || route === "/fr") {
    checks.push({
      metric: "JS transfer",
      value: metrics.byType.js ?? 0,
      pass: (metrics.byType.js ?? 0) <= BUDGETS.js,
      budget: `≤ ${kib(BUDGETS.js)} KiB`,
    });
  }
  return checks;
}

function formatTable(rows, headers) {
  const lines = [];
  lines.push(`| ${headers.join(" | ")} |`);
  lines.push(`| ${headers.map(() => "---").join(" | ")} |`);
  for (const row of rows) lines.push(`| ${row.join(" | ")} |`);
  return lines.join("\n");
}

function markdownReport(report) {
  const lines = [];
  lines.push(`# Perf baseline — ${report.label}`);
  lines.push("");
  lines.push(`- Generated: ${report.generatedAt}`);
  lines.push(`- Server: ${report.baseUrl}${report.buildId ? ` (build \`${report.buildId}\`)` : ""}`);
  lines.push(
    `- Git: ${report.git.branch ?? "?"} @ ${report.git.sha ?? "?"} — ${report.git.dirtyFiles} uncommitted path(s)`,
  );
  lines.push(`- Preset: ${report.preset}${report.preset === "mobile" ? " (412×823, 4× CPU, Slow 4G, cache disabled)" : ""}`);
  lines.push(`- Runs per route: ${report.runs}`);
  lines.push(
    `- Lighthouse: ${report.lighthouse.available ? `available (${report.lighthouse.version})` : "not installed — Playwright metrics used"}`,
  );
  lines.push("");
  lines.push("## Medians");
  lines.push("");
  lines.push(
    formatTable(
      report.routes.map((route) => [
        `\`${route.route}\``,
        route.status,
        route.metrics.lcp,
        route.metrics.cls,
        route.metrics.tbt,
        route.metrics.ttfb,
        kib(route.metrics.transfer),
        kib(route.metrics.byType.js ?? 0),
        kib(route.metrics.byType.css ?? 0),
        kib(route.metrics.byType.fonts ?? 0),
        route.metrics.requests,
        route.metrics.thirdParty.length,
      ]),
      [
        "Route",
        "Status",
        "LCP ms",
        "CLS",
        "TBT ms",
        "TTFB ms",
        "Transfer KiB",
        "JS KiB",
        "CSS KiB",
        "Fonts KiB",
        "Requests",
        "3P",
      ],
    ),
  );
  lines.push("");
  lines.push("## Budgets");
  lines.push("");
  const budgetRows = [];
  for (const route of report.routes) {
    for (const check of route.budget) {
      budgetRows.push([
        `\`${route.route}\``,
        check.metric,
        String(check.value),
        check.budget,
        check.pass ? "PASS" : "FAIL",
      ]);
    }
  }
  lines.push(formatTable(budgetRows, ["Route", "Metric", "Measured", "Budget", "Result"]));
  lines.push("");
  lines.push("## Largest requests (run 1)");
  lines.push("");
  const resourceRows = [];
  for (const route of report.routes) {
    for (const resource of route.metrics.largest) {
      resourceRows.push([`\`${route.route}\``, resource.kind, kib(resource.transferSize), `\`${resource.url}\``]);
    }
  }
  lines.push(formatTable(resourceRows, ["Route", "Type", "KiB", "Request"]));
  lines.push("");
  lines.push("## JavaScript requests (run 1)");
  lines.push("");
  const scriptRows = [];
  for (const route of report.routes) {
    const scripts = (route.metrics.breakdown ?? []).filter((resource) => resource.kind === "js");
    scriptRows.push([`\`${route.route}\``, scripts.length, kib(scripts.reduce((sum, resource) => sum + resource.transferSize, 0))]);
  }
  lines.push(formatTable(scriptRows, ["Route", "Script requests", "JS KiB"]));
  lines.push("");
  lines.push("## Notes");
  lines.push("");
  lines.push(
    "- LCP/CLS/TBT come from PerformanceObserver in the page; TBT is the lab INP proxy (no field INP exists before launch).",
  );
  lines.push("- Transfer is resource-timing `transferSize` (headers + compressed body) plus the document.");
  lines.push("- A budget FAIL on a stale or dirty build is advisory until the RC SHA is measured (docs/audit/V2-1/QA.md §0).");
  lines.push("");
  return lines.join("\n");
}

async function loadLighthouse() {
  try {
    const module = await import("lighthouse");
    const lighthouse = module.default ?? module;
    const pkg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "node_modules", "lighthouse", "package.json"), "utf8"),
    );
    return { available: true, lighthouse, version: pkg.version };
  } catch {
    return { available: false, lighthouse: null, version: null };
  }
}

async function runLighthouse(lighthouse, url, report) {
  const base = `${report.baseUrl}`;
  const resultDir = path.join(REPO_ROOT, "docs", "audit", "V2-1", "perf");
  fs.mkdirSync(resultDir, { recursive: true });
  const runnerResult = await lighthouse(url, {
    output: ["json", "html"],
    logLevel: "error",
    onlyCategories: ["performance", "accessibility", "best-practices"],
    formFactor: "mobile",
    screenEmulation: { mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75, disabled: false },
    throttlingMethod: "simulate",
  });
  const safeName = url.replace(base, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "root";
  const jsonPath = path.join(resultDir, `lighthouse-${safeName}.json`);
  fs.writeFileSync(jsonPath, runnerResult.report[0]);
  fs.writeFileSync(path.join(resultDir, `lighthouse-${safeName}.html`), runnerResult.report[1]);
  return {
    url,
    performance: runnerResult.lhr.categories.performance?.score,
    accessibility: runnerResult.lhr.categories.accessibility?.score,
    bestPractices: runnerResult.lhr.categories["best-practices"]?.score,
    lcp: runnerResult.lhr.audits["largest-contentful-paint"]?.numericValue,
    cls: runnerResult.lhr.audits["cumulative-layout-shift"]?.numericValue,
    tbt: runnerResult.lhr.audits["total-blocking-time"]?.numericValue,
    jsonPath: path.relative(REPO_ROOT, jsonPath),
  };
}

async function measureRoute(browser, report, route) {
  const runs = [];
  const contextOptions = report.preset === "mobile" ? MOBILE : DESKTOP;
  for (let run = 0; run < report.runs; run += 1) {
    const context = await browser.newContext({ ...contextOptions, locale: "ar-DZ" });
    const page = await context.newPage();
    let cdp = null;
    try {
      cdp = await context.newCDPSession(page);
      if (report.preset === "mobile") {
        try {
          await cdp.send("Network.enable");
          await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
          await cdp.send("Network.emulateNetworkConditions", SLOW_4G);
          await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        } catch (error) {
          report.throttleWarnings.push(`${route}: CDP throttling unavailable (${String(error)})`);
        }
      }
    } catch (error) {
      report.throttleWarnings.push(`${route}: CDP session unavailable (${String(error)})`);
    }

    await page.addInitScript(PERF_INIT_SCRIPT);
    const startedAt = Date.now();
    let status = 0;
    let navigationError = null;
    try {
      const response = await page.goto(`${report.baseUrl}${route}`, {
        waitUntil: "load",
        timeout: 60_000,
      });
      status = response?.status() ?? 0;
    } catch (error) {
      navigationError = String(error);
    }
    if (navigationError) {
      runs.push({ run: run + 1, status: 0, navigationError, metrics: null, durationMs: Date.now() - startedAt });
      await context.close();
      continue;
    }
    await page.waitForTimeout(Number(report.settle));
    const metrics = await page.evaluate(COLLECT_SCRIPT);
    runs.push({
      run: run + 1,
      status,
      metrics,
      durationMs: Date.now() - startedAt,
    });
    await context.close();
  }

  const successful = runs.filter((run) => run.metrics);
  if (successful.length === 0) {
    return {
      route,
      status: 0,
      runs,
      metrics: null,
      budget: [{ metric: "HTTP status", value: 0, pass: false, budget: "< 400" }],
    };
  }
  const metrics = medianMetrics(successful);
  return {
    route,
    status: successful[0].status,
    runs,
    metrics,
    budget: budgetChecks(route, metrics, successful[0].status),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const baseUrl = String(args["base-url"] ?? process.env.PERF_BASE_URL ?? DEFAULT_BASE_URL).replace(
    /\/+$/,
    "",
  );
  const routes = String(args.routes ?? "/ar/claim,/fr/claim")
    .split(",")
    .map((route) => route.trim())
    .filter(Boolean);
  const runs = Number(args.runs ?? 5);
  const preset = String(args.preset ?? (args.desktop ? "desktop" : "mobile"));
  if (!["mobile", "desktop"].includes(preset)) {
    console.error(`--preset must be "mobile" or "desktop", got "${preset}"`);
    process.exit(2);
  }
  const label = String(
    args.label ?? `Fakarni v2.1 — ${preset} baseline (${new Date().toISOString()})`,
  );

  const packageJson = readPackageJson();
  const lighthouseState = await loadLighthouse();
  const report = {
    label,
    baseUrl,
    preset,
    runs,
    settle: Number(args.settle ?? 2500),
    generatedAt: new Date().toISOString(),
    buildId: readBuildId(),
    nextVersion: packageJson.dependencies?.next ?? null,
    git: gitState(),
    lighthouse: { available: lighthouseState.available, version: lighthouseState.version, results: [] },
    throttleWarnings: [],
    routes: [],
  };

  let chromium;
  try {
    ({ chromium } = await import("@playwright/test"));
  } catch (error) {
    console.error("Playwright is required for this script:", error);
    process.exit(2);
  }

  const browser = await chromium.launch({ channel: "chromium", headless: true }).catch(() =>
    chromium.launch({ headless: true }),
  );

  try {
    for (const route of routes) {
      process.stderr.write(`measuring ${route} × ${runs}…\n`);
      report.routes.push(await measureRoute(browser, report, route));
    }

    if (args.lighthouse) {
      if (!lighthouseState.available) {
        report.throttleWarnings.push(
          "Lighthouse requested but not installed; run `pnpm add -D lighthouse` then retry.",
        );
      } else {
        for (const route of [routes[0]]) {
          report.lighthouse.results.push(
            await runLighthouse(lighthouseState.lighthouse, `${baseUrl}${route}`, report),
          );
        }
      }
    }
  } finally {
    await browser.close();
  }

  const markdown = markdownReport(report);
  process.stdout.write(`${markdown}\n`);

  for (const warning of report.throttleWarnings) process.stderr.write(`warning: ${warning}\n`);

  const failures = report.routes.flatMap((route) =>
    route.budget.filter((check) => !check.pass).map((check) => `${route.route}: ${check.metric} = ${check.value} (budget ${check.budget})`),
  );
  if (failures.length > 0) {
    process.stderr.write(`\n${failures.length} budget failure(s):\n`);
    for (const failure of failures) process.stderr.write(`  - ${failure}\n`);
  }

  if (typeof args.json === "string") {
    fs.mkdirSync(path.dirname(path.resolve(REPO_ROOT, args.json)), { recursive: true });
    fs.writeFileSync(path.resolve(REPO_ROOT, args.json), `${JSON.stringify(report, null, 2)}\n`);
    process.stderr.write(`json written to ${args.json}\n`);
  }
  if (typeof args.md === "string") {
    fs.mkdirSync(path.dirname(path.resolve(REPO_ROOT, args.md)), { recursive: true });
    fs.writeFileSync(path.resolve(REPO_ROOT, args.md), `${markdown}\n`);
    process.stderr.write(`markdown written to ${args.md}\n`);
  }

  const fatal = report.routes.some((route) => route.metrics === null);
  if (fatal) process.exitCode = 1;
  else if (args.gate && failures.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

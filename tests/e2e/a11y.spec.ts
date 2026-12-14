import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { ar } from "../../lib/i18n/v2";
import { expect, test } from "./support/fixtures";

/**
 * axe accessibility smoke (ADR 0011 release gate).
 *
 * This is the real axe gate (not a placeholder): it runs on the customer claim
 * page and on the customer error surface. It is DB-gated because both routes
 * need the settings row; in DB-less mode the specs skip with the reason below.
 *
 * Gating policy for v2.1: `critical` violations fail the build. `serious` and
 * below are attached as a JSON artifact and summarised as a test annotation so
 * the D4 visual-system work can burn them down, then the gate tightens to
 * `serious` including colour contrast.
 */

const NO_DATABASE_REASON =
  "DB-less mode: axe targets need the settings row (claim/error routes 307 or 500 without it). " +
  "Set E2E_DATABASE_URL (or .env.test) to run the axe gate.";

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] as const;

type AxeAnalysis = Awaited<ReturnType<AxeBuilder["analyze"]>>;
type AxeViolation = AxeAnalysis["violations"][number];

function formatViolations(violations: readonly AxeViolation[]): string {
  if (violations.length === 0) return "no violations";
  return violations
    .map((violation) => `- [${violation.impact ?? "unknown"}] ${violation.id}: ${violation.help}`)
    .join("\n");
}

function criticalOf(violations: readonly AxeViolation[]): AxeViolation[] {
  return violations.filter((violation) => violation.impact === "critical");
}

async function runAxe(page: Page): Promise<AxeAnalysis> {
  return new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
}

async function reportViolations(name: string, results: AxeAnalysis): Promise<void> {
  const total = results.violations.length;
  const critical = criticalOf(results.violations);
  test.info().annotations.push({
    type: "axe",
    description:
      total === 0
        ? `${name}: no WCAG A/AA violations`
        : `${name}: ${total} violation(s), ${critical.length} critical`,
  });
  await test.info().attach(`${name}-axe.json`, {
    body: JSON.stringify(results.violations, null, 2),
    contentType: "application/json",
  });
}

test.describe("@a11y accessibility smoke", () => {
  test("@a11y /ar/claim has no critical axe violations", async ({ page, database }) => {
    test.skip(!database.ready, NO_DATABASE_REASON);
    await page.goto("/ar/claim");
    await expect(page.getByRole("heading", { level: 1, name: ar.claim.h1 })).toBeVisible();

    const results = await runAxe(page);
    await reportViolations("claim-ar", results);

    const critical = criticalOf(results.violations);
    expect(critical, formatViolations(critical)).toEqual([]);
  });

  test("@a11y the customer error surface has no critical axe violations", async ({
    page,
    database,
  }) => {
    test.skip(!database.ready, NO_DATABASE_REASON);
    await page.goto("/ar/card/AAAAAAAAAAAAAAAA");
    await expect(page.getByRole("heading", { level: 1, name: ar.error.notFound })).toBeVisible();

    const results = await runAxe(page);
    await reportViolations("error-surface-ar", results);

    const critical = criticalOf(results.violations);
    expect(critical, formatViolations(critical)).toEqual([]);
  });
});

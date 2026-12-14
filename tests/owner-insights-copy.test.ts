import { describe, expect, it } from "vitest";

import { getInsightsCopy, insightsAr, insightsFr } from "@/lib/i18n/v2/insights";

/**
 * Temporary gate for the unapproved Insights copy module (D2 §7).
 * Mirrors the shop copy gate: identical AR/FR keys, identical placeholder
 * sets, non-empty trimmed leaves, no exclamation marks, no automatic-WhatsApp
 * promise words and no «gratuit» / «مجاني» price claim.
 */

type Leaves = Record<string, string>;

function leaves(value: unknown, prefix = "", out: Leaves = {}): Leaves {
  if (typeof value === "string") {
    out[prefix] = value;
    return out;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`copy leaf ${prefix} is not a string`);
  }
  for (const [key, child] of Object.entries(value)) {
    leaves(child, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}

const ar = leaves(insightsAr);
const fr = leaves(insightsFr);

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g)]
    .map((match) => match[1] ?? "")
    .sort();
}

describe("temporary Insights copy", () => {
  it("has AR/FR deep-key parity", () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(fr).sort());
  });

  it("uses the same placeholder set in both locales", () => {
    const mismatches = Object.keys(ar).filter(
      (key) => placeholders(ar[key] ?? "").join(",") !== placeholders(fr[key] ?? "").join(","),
    );
    expect(mismatches).toEqual([]);
  });

  it("only uses the reviewed placeholders", () => {
    const allowed = new Set(["giftUsed", "n", "rate", "remaining", "returned", "time", "total"]);
    const problems: string[] = [];
    for (const [locale, dictionary] of [
      ["ar", ar],
      ["fr", fr],
    ] as const) {
      for (const [key, value] of Object.entries(dictionary)) {
        for (const name of placeholders(value)) {
          if (!allowed.has(name)) problems.push(`${locale}.${key}: {${name}}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("ships non-empty trimmed strings", () => {
    for (const [key, value] of [...Object.entries(ar), ...Object.entries(fr)]) {
      expect(value.length, key).toBeGreaterThan(0);
      expect(value.trim(), key).toBe(value);
    }
  });

  it("keeps the deck's voice rules", () => {
    const banned = [/!/, /\bwallet\b/i, /géolocalisation/i, /\bSMS\b/i, /gratuit/i, /مجاني/];
    for (const [key, value] of [...Object.entries(ar), ...Object.entries(fr)]) {
      for (const pattern of banned) {
        expect(pattern.test(value), `${key}: ${pattern}`).toBe(false);
      }
      expect(/automatique/i.test(value), key).toBe(false);
    }
  });

  it("resolves by locale", () => {
    expect(getInsightsCopy("ar")).toBe(insightsAr);
    expect(getInsightsCopy("fr")).toBe(insightsFr);
  });
});

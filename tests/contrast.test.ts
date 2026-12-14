import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Token contrast guard (QA-RUN-1 B2 + AA baseline).
 *
 * Reads the real `app/globals.css` tokens and asserts WCAG AA for the pairs
 * that appear as small text in the two apps. This is the regression test for
 * the dark-mode `--brand` defect QA measured at 3.35:1 (`#2f55e8` on
 * `#0a0b0e`): link text in the claim recover row and the shop-login
 * «Code oublié ?» row.
 *
 * It is a token-level check, not a replacement for axe on rendered states
 * (opacity modifiers like `text-muted-foreground/80` blend at render time and
 * are a component-level concern).
 */

const ROOT = path.resolve(__dirname, "..");
const CSS = fs.readFileSync(path.join(ROOT, "app", "globals.css"), "utf8");

type Tokens = Map<string, string>;

function selectorBlock(selector: string): string {
  const start = CSS.indexOf(`${selector} {`);
  expect(start, `${selector} block exists`).toBeGreaterThanOrEqual(0);
  const open = CSS.indexOf("{", start);
  let depth = 0;
  for (let index = open; index < CSS.length; index += 1) {
    const character = CSS[index];
    if (character === "{") depth += 1;
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) return CSS.slice(open + 1, index);
    }
  }
  throw new Error(`unbalanced ${selector} block`);
}

function tokens(selector: string): Tokens {
  const map: Tokens = new Map();
  for (const match of selectorBlock(selector).matchAll(
    /(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g,
  )) {
    const [, name, value] = match;
    if (name && value) map.set(name, value);
  }
  return map;
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const [high, low] = a > b ? [a, b] : [b, a];
  return (high + 0.05) / (low + 0.05);
}

const AA_SMALL_TEXT = 4.5;
const AA_BASE_TEXT = 7;

const themes: Array<{ name: string; selector: string }> = [
  { name: "light", selector: ":root" },
  { name: "dark", selector: ".dark" },
];

function token(tokensInTheme: Tokens, name: string, theme: string): string {
  const key = name.startsWith("--") ? name : `--${name}`;
  const value = tokensInTheme.get(key);
  expect(value, `${key} must be a hex token in ${theme}`).toBeDefined();
  return value as string;
}

function expectMinRatio(
  theme: string,
  tokensInTheme: Tokens,
  foregroundToken: string,
  backgroundToken: string,
  minimum: number,
): void {
  const foreground = token(tokensInTheme, foregroundToken, theme);
  const background = token(tokensInTheme, backgroundToken, theme);
  const ratio = contrast(foreground, background);
  expect(
    ratio,
    `${theme} --${foregroundToken} (${foreground}) on --${backgroundToken} (${background}) = ${ratio.toFixed(2)}:1, needs ${minimum}:1`,
  ).toBeGreaterThanOrEqual(minimum);
}

describe("design token contrast (WCAG AA)", () => {
  for (const theme of themes) {
    describe(theme.name, () => {
      const values = tokens(theme.selector);

      it("keeps base body text at AAA", () => {
        expectMinRatio(theme.name, values, "foreground", "background", AA_BASE_TEXT);
        // `--card-foreground` aliases `--foreground`; check the resolved pair.
        expectMinRatio(theme.name, values, "foreground", "card", AA_BASE_TEXT);
      });

      it("keeps --brand link text AA on background, card and brand-soft", () => {
        // QA-RUN-1 B2: this failed at 3.35:1 in dark before the token fix.
        expectMinRatio(theme.name, values, "brand", "background", AA_SMALL_TEXT);
        expectMinRatio(theme.name, values, "brand", "card", AA_SMALL_TEXT);
        expectMinRatio(theme.name, values, "brand", "brand-soft", AA_SMALL_TEXT);
      });

      it("keeps filled primary actions AA", () => {
        expectMinRatio(theme.name, values, "primary-foreground", "primary", AA_SMALL_TEXT);
      });

      it("keeps muted and status text AA", () => {
        expectMinRatio(theme.name, values, "muted-foreground", "background", AA_SMALL_TEXT);
        expectMinRatio(theme.name, values, "muted-foreground", "card", AA_SMALL_TEXT);
        expectMinRatio(theme.name, values, "success-foreground", "success-soft", AA_SMALL_TEXT);
        expectMinRatio(theme.name, values, "destructive", "card", AA_SMALL_TEXT);
      });

      it("keeps the soft muted step AA on every surface it replaces opacity on", () => {
        // DESIGN-QA §3.3: `text-muted-foreground/60` was 2.53:1 (placeholder)
        // and `/72` was 3.36:1 (segmented control). The opaque replacement must
        // clear AA on the page, cards and the `--muted`/`--fill` chip track.
        expectMinRatio(theme.name, values, "muted-foreground-soft", "background", AA_SMALL_TEXT);
        expectMinRatio(theme.name, values, "muted-foreground-soft", "card", AA_SMALL_TEXT);
        expectMinRatio(theme.name, values, "muted-foreground-soft", "muted", AA_SMALL_TEXT);
      });

      it("keeps non-text input outlines at the 3:1 UI floor", () => {
        // DESIGN-QA §3.3: light `--input` was 2.98:1 on the page background.
        expectMinRatio(theme.name, values, "input", "background", 3);
        expectMinRatio(theme.name, values, "input", "card", 3);
      });
    });
  }

  it("documents the dark brand ratio (QA-RUN-1 B2 evidence)", () => {
    const dark = tokens(".dark");
    const brand = token(dark, "brand", "dark");
    const background = token(dark, "background", "dark");
    const card = token(dark, "card", "dark");
    expect(contrast(brand, background)).toBeGreaterThanOrEqual(7);
    expect(contrast(brand, card)).toBeGreaterThanOrEqual(6);
  });
});

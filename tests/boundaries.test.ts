import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import nextConfig from "../next.config";

/**
 * Two-app boundary contract (ADR 0008, MP review S-P2-3 / B-P2-6).
 *
 * The customer app and the shop app share one deployment and one repository;
 * the separation is a security boundary, not a design preference. Until this
 * test existed the boundary was convention-only:
 *
 * - `app/(customer)/**` and `components/customer/**` must not import the owner
 *   component kit, the staff/shop auth seam, owner actions/queries or owner copy;
 * - `app/(shop)/**`, `components/owner/**` and `components/admin/**` must not
 *   import customer components, customer claim actions or the customer install
 *   provider (ADR 0008: "no shop mount of the customer install provider");
 * - the claim route must import neither the owner kit nor Motion (AGENTS.md);
 * - cross-app redirects are exactly the documented map (D5 §7 + the
 *   unconfigured-instance forward to `/shop/setup`), never anything else.
 *
 * Redirects from route code are checked as source literals (a `redirect()` in a
 * Server Component is a full document navigation across apps). Plain links are
 * not part of this contract: a known customer -> `/shop` link on the privacy
 * page is tracked separately (docs/audit/V2-1/PERF.md §6.6).
 */

const ROOT = path.resolve(__dirname, "..");

const CUSTOMER_DIRS = ["app/(customer)", "components/customer"] as const;
const SHOP_DIRS = ["app/(shop)", "components/owner", "components/admin"] as const;

/** Modules the customer app must never pull in (owner kit / shop sessions / owner data). */
const CUSTOMER_FORBIDDEN_MODULES: ReadonlyArray<readonly [prefix: string, why: string]> = [
  ["@/components/owner", "owner component kit"],
  ["@/components/admin", "admin/setup component kit"],
  ["@/components/system/tab-bar", "owner tab bar"],
  ["@/lib/auth/guard", "staff guard (requireStaff / getShopContext)"],
  ["@/lib/auth/staff", "staff identity data layer"],
  ["@/lib/auth/roles", "staff role matrix"],
  ["@/lib/auth/devices", "staff device helpers"],
  ["@/lib/auth/invites", "staff invite helpers"],
  ["@/lib/auth/legacy", "legacy owner cutover helpers"],
  ["@/lib/auth/session-claims", "shop session claims"],
  ["@/lib/auth/session-state", "shop session state machine"],
  ["@/lib/auth/pin", "staff PIN hashing"],
  ["@/lib/auth/pin-policy", "staff PIN policy"],
  ["@/lib/auth/audit", "staff audit helpers"],
  ["@/lib/auth/next", "shop next-path sanitizer"],
  ["@/lib/shop", "shop locale/URL helpers"],
  ["@/lib/actions/auth", "shop login/session actions"],
  ["@/lib/actions/staff", "staff management actions"],
  ["@/lib/actions/staff-claim", "staff-assisted claim action"],
  ["@/lib/actions/settings", "owner settings actions"],
  ["@/lib/actions/segments", "owner People/segment actions"],
  ["@/lib/actions/campaigns", "owner messaging actions"],
  ["@/lib/actions/automations", "owner automation actions"],
  ["@/lib/actions/onboarding", "owner onboarding actions"],
  ["@/lib/actions/outcomes", "owner outcome actions"],
  ["@/lib/actions/promises", "owner promise actions"],
  ["@/lib/actions/setup", "owner setup action"],
  ["@/lib/db/queries/owner", "owner read models"],
  ["@/lib/db/queries/segments", "owner People queries"],
  ["@/lib/db/queries/messaging", "owner messaging queries"],
  ["@/lib/db/queries/metrics", "owner metrics"],
  ["@/lib/db/queries/today", "legacy owner home query"],
  ["@/lib/notifications", "owner messaging engine"],
  ["@/lib/automation", "owner automation engine"],
  ["@/lib/onboarding", "owner onboarding state"],
  ["@/lib/i18n/owner", "owner copy deck"],
];

/** Modules the shop app must never pull in (customer surfaces / install provider / sessions). */
const SHOP_FORBIDDEN_MODULES: ReadonlyArray<readonly [prefix: string, why: string]> = [
  ["@/components/customer", "customer component kit"],
  ["@/components/pwa/install-provider", "customer install provider"],
  ["@/components/pwa/install-context", "customer install context"],
  ["@/components/pwa/install-sheet", "customer install sheet"],
  ["@/lib/actions/claim", "customer claim actions"],
];

/** The claim route (JS budget / owner-kit isolation): AGENTS.md performance rules. */
const CLAIM_ROUTE_DIRS = ["app/(customer)/[locale]/(store)/claim"] as const;
const CLAIM_ROUTE_FILES = [
  "components/customer/claim-form.tsx",
  "components/customer/claim-form-legacy.tsx",
] as const;
const CLAIM_FORBIDDEN_MODULES: ReadonlyArray<readonly [prefix: string, why: string]> = [
  ["@/components/owner", "owner kit is forbidden on the claim route"],
  ["@/components/admin", "admin kit is forbidden on the claim route"],
  ["@/components/system/tab-bar", "owner shell is forbidden on the claim route"],
  ["@/lib/i18n/owner", "owner copy is forbidden on the claim route"],
  ["@/lib/shop", "shop code is forbidden on the claim route"],
  ["motion", "Motion is forbidden on the claim route (AGENTS.md)"],
];

const IMPORT_PATTERN =
  /(?:^|\n)\s*import\s+(?:[^"'\n]*?\s+from\s+)?["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|export\s+(?:[^"'\n]*?\s+from\s+)["']([^"']+)["']/g;

type RedirectRule = Readonly<{
  source: string;
  destination: string;
  permanent?: boolean;
}>;

/**
 * Documented redirect map (D5 §7 "Redirect matrix", ADR 0008 one-time cutover,
 * plus the customer compatibility URLs shipped in `next.config.ts`).
 *
 * `tests/boundaries.test.ts` fails when the workflow adds a redirect that is not
 * listed here, so a new cross-app navigation requires both a docs/ADR update and
 * a conscious test change.
 */
const DOCUMENTED_REDIRECTS: ReadonlyArray<readonly [source: string, destination: string]> = [
  // Customer root stays localized (ADR 0008 customer URLs).
  ["/", "/ar/claim"],
  ["/ar", "/ar/claim"],
  ["/fr", "/fr/claim"],
  // One-time owner URL migration (D5 §7).
  ["/admin", "/shop"],
  ["/admin/:path*", "/shop/:path*"],
  ["/:locale(ar|fr)/admin", "/shop"],
  ["/:locale(ar|fr)/admin/:path*", "/shop/:path*"],
  // Setup moved into the shop (D5 §7, only while unconfigured).
  ["/setup", "/shop/setup"],
  ["/:locale(ar|fr)/setup", "/shop/setup"],
  // Customer compatibility URLs (v1 bookmarks): always customer-only.
  ["/card", "/ar/recover"],
  ["/ar/card", "/ar/recover"],
  ["/fr/card", "/fr/recover"],
  ["/install", "/ar/claim"],
  ["/ar/install", "/ar/claim"],
  ["/fr/install", "/fr/claim"],
  ["/offline", "/ar/claim"],
  ["/ar/offline", "/ar/claim"],
  ["/fr/offline", "/fr/claim"],
];

/**
 * The only cross-app redirect call sites allowed inside `app/(customer)/**`:
 * an unconfigured instance (no settings row) forwards to the shop setup screen,
 * exactly like the documented `/setup` -> `/shop/setup` row. Customer routes
 * never render setup themselves (ADR 0008).
 */
const CUSTOMER_SHOP_REDIRECT_ALLOWLIST: ReadonlyMap<string, string> = new Map([
  ["app/(customer)/[locale]/(store)/layout.tsx", "/shop/setup"],
  ["app/(customer)/[locale]/(store)/claim/page.tsx", "/shop/setup"],
  ["app/(customer)/[locale]/start/route.ts", "/shop/setup"],
]);

/**
 * The only customer-namespaced redirect allowed inside `app/(shop)/**`: the
 * legacy setup URL (`/{locale}/setup`) that `next.config.ts` forwards back to
 * `/shop/setup` (documented D5 §7 row). No shop route may send a browser to a
 * real customer surface (claim/card/recover/privacy/start/gift).
 */
const SHOP_CUSTOMER_REDIRECT_ALLOWLIST: ReadonlyMap<string, string> = new Map([
  ["app/(shop)/shop/(protected)/actions.ts", "/${locale}/setup"],
]);

/** Shop redirect targets that would cross into a customer surface. */
const CUSTOMER_SURFACE_TARGET =
  /^\/(?:(?:ar|fr)\/)?(?:claim|card|recover|privacy|start|gift)(?:[/?#]|$)/;

/** Any customer-namespaced target: `/${locale}/…` or `/(ar|fr)/…`. */
const CUSTOMER_NAMESPACED_TARGET = /^\/(?:\$\{locale\}|(?:ar|fr))(?:\/|$)/;

function walk(relativeDir: string): string[] {
  const absolute = path.join(ROOT, relativeDir);
  const found: string[] = [];
  const visit = (current: string): void => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const child = path.join(current, entry.name);
      if (entry.isDirectory()) {
        visit(child);
        continue;
      }
      if (!/\.(?:ts|tsx)$/.test(entry.name)) continue;
      found.push(path.relative(ROOT, child).split(path.sep).join("/"));
    }
  };
  visit(absolute);
  return found.sort();
}

function source(relativePath: string): string {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

function importsOf(relativePath: string): string[] {
  const specifiers: string[] = [];
  for (const match of source(relativePath).matchAll(IMPORT_PATTERN)) {
    const specifier = match[1] ?? match[2] ?? match[3];
    if (specifier && !specifier.startsWith(".")) specifiers.push(specifier);
  }
  return specifiers;
}

function matchesPrefix(specifier: string, prefix: string): boolean {
  return specifier === prefix || specifier.startsWith(`${prefix}/`);
}

type Violation = Readonly<{ file: string; specifier: string; why: string }>;

function moduleViolations(
  files: readonly string[],
  forbidden: ReadonlyArray<readonly [string, string]>,
): Violation[] {
  const violations: Violation[] = [];
  for (const file of files) {
    for (const specifier of importsOf(file)) {
      for (const [prefix, why] of forbidden) {
        if (matchesPrefix(specifier, prefix)) {
          violations.push({ file, specifier, why });
        }
      }
    }
  }
  return violations;
}

/** Named imports from a module, e.g. `{ readShopSessionClaims, SHOP_COOKIE }`. */
function namedImportsFrom(relativePath: string, module: string): string[] {
  const pattern = new RegExp(
    `import\\s+(?:type\\s+)?\\{([^}]*)\\}\\s+from\\s+["']${module}["']`,
    "g",
  );
  const names: string[] = [];
  for (const match of source(relativePath).matchAll(pattern)) {
    for (const raw of (match[1] ?? "").split(",")) {
      const name = raw
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/)[0]
        ?.trim();
      if (name) names.push(name);
    }
  }
  return names;
}

const REDIRECT_CALL =
  /(?:\bredirect|\bpermanentRedirect|\bNextResponse\.redirect)\s*\(\s*(?:`([^`]*)`|"([^"]*)"|'([^']*)')/g;

function redirectTargetsOf(relativePath: string): string[] {
  const targets: string[] = [];
  for (const match of source(relativePath).matchAll(REDIRECT_CALL)) {
    const target = match[1] ?? match[2] ?? match[3];
    if (typeof target === "string") targets.push(target);
  }
  return targets;
}

describe("customer app cannot import owner/admin code or shop sessions", () => {
  it("has no forbidden imports in app/(customer) or components/customer", () => {
    const files = [...walk(CUSTOMER_DIRS[0]), ...walk(CUSTOMER_DIRS[1])];
    expect(files.length, "customer source files were found").toBeGreaterThan(10);
    expect(moduleViolations(files, CUSTOMER_FORBIDDEN_MODULES)).toEqual([]);
  });

  it("never imports a shop session reader, writer or cookie from lib/auth/session", () => {
    const files = [...walk(CUSTOMER_DIRS[0]), ...walk(CUSTOMER_DIRS[1])];
    const leaked: Violation[] = [];
    for (const file of files) {
      for (const name of namedImportsFrom(file, "@/lib/auth/session")) {
        if (/shop/i.test(name)) {
          leaked.push({ file, specifier: name, why: "shop session on the customer app" });
        }
      }
    }
    expect(leaked).toEqual([]);
  });

  it("claim route imports no owner kit and no Motion (AGENTS.md budget rule)", () => {
    const files = [...CLAIM_ROUTE_DIRS.flatMap((dir) => walk(dir)), ...CLAIM_ROUTE_FILES];
    expect(files.length).toBeGreaterThan(2);
    expect(moduleViolations(files, CLAIM_FORBIDDEN_MODULES)).toEqual([]);
  });
});

describe("shop app cannot import customer surfaces or mount the customer install provider", () => {
  it("has no forbidden imports in app/(shop), components/owner or components/admin", () => {
    const files = [...walk(SHOP_DIRS[0]), ...walk(SHOP_DIRS[1]), ...walk(SHOP_DIRS[2])];
    expect(files.length, "shop source files were found").toBeGreaterThan(10);
    expect(moduleViolations(files, SHOP_FORBIDDEN_MODULES)).toEqual([]);
  });

  it("never imports a customer session reader, writer or cookie from lib/auth/session", () => {
    const files = [...walk(SHOP_DIRS[0]), ...walk(SHOP_DIRS[1]), ...walk(SHOP_DIRS[2])];
    const leaked: Violation[] = [];
    for (const file of files) {
      for (const name of namedImportsFrom(file, "@/lib/auth/session")) {
        if (/customer/i.test(name)) {
          leaked.push({ file, specifier: name, why: "customer session on the shop app" });
        }
      }
    }
    expect(leaked).toEqual([]);
  });

  it("does not mount the customer install provider in either shop layout", () => {
    for (const layout of ["app/(shop)/shop/layout.tsx", "app/(shop)/shop/(protected)/layout.tsx"]) {
      const text = source(layout);
      expect(text, `${layout} must not mount InstallProvider`).not.toMatch(
        /InstallProvider|InstallContext|install-provider|install-context/,
      );
      // The shop app owns its own service worker scope, never the customer one.
      expect(text).not.toMatch(/scope=["']\/["']/);
    }
  });
});

describe("cross-app redirects stay inside the documented map", () => {
  it("next.config.ts only ships documented, temporary (307) redirects", async () => {
    expect(nextConfig.redirects, "next.config.ts must declare redirects()").toBeTypeOf("function");
    const rules = ((await nextConfig.redirects!()) ?? []) as RedirectRule[];
    expect(rules.length).toBeGreaterThanOrEqual(10);

    const documented = new Set(DOCUMENTED_REDIRECTS.map(([from, to]) => `${from} -> ${to}`));
    const undocumented: string[] = [];
    for (const rule of rules) {
      const key = `${rule.source} -> ${rule.destination}`;
      if (!documented.has(key)) undocumented.push(key);
      expect(rule.permanent, `${key} must be a temporary 307, not permanent`).toBe(false);
      // No reverse rule: /shop is the owner app and never redirects to the customer app.
      expect(rule.source.startsWith("/shop"), `${key} redirects away from /shop`).toBe(false);
      if (/^(?:\/admin|\/:locale\(ar\|fr\)\/admin)/.test(rule.source)) {
        expect(rule.destination.startsWith("/shop"), `${key} must land in /shop`).toBe(true);
      }
      if (/setup/.test(rule.source)) {
        expect(rule.destination, `${key} must land on the shop setup screen`).toBe("/shop/setup");
      }
      // /start and customer surfaces never resolve to the owner app.
      if (/\/(?:start|claim|card|recover|privacy|gift)\b/.test(rule.source)) {
        expect(rule.destination.startsWith("/shop"), `${key} crosses into /shop`).toBe(false);
      }
    }
    expect(undocumented).toEqual([]);

    // The documented families must exist, so a refactor cannot silently drop one.
    const sources = rules.map((rule) => rule.source);
    for (const required of [
      "/admin",
      "/:locale(ar|fr)/admin",
      "/:locale(ar|fr)/admin/:path*",
      "/setup",
      "/:locale(ar|fr)/setup",
      "/card",
      "/install",
      "/offline",
    ]) {
      expect(sources, `documented redirect ${required} is missing`).toContain(required);
    }

    // Documented rows that are still unimplemented are a known gap, not a green claim.
    // `/admin/:path*` is B-P3-2 (bare `/admin/login` 404s); it is tracked here so a
    // future fix must delete the gap entry instead of silently widening the map.
    const implemented = new Set(rules.map((rule) => `${rule.source} -> ${rule.destination}`));
    const missing = DOCUMENTED_REDIRECTS.map(([from, to]) => `${from} -> ${to}`).filter(
      (key) => !implemented.has(key),
    );
    expect(
      missing,
      "documented D5 §7 rows without an implementation (tracked, not silent)",
    ).toEqual(["/admin/:path* -> /shop/:path*"]);
  });

  it("customer route code redirects to /shop only through the unconfigured setup gate", () => {
    const actual = new Map<string, string[]>();
    const unexpected: string[] = [];
    for (const file of walk("app/(customer)")) {
      for (const target of redirectTargetsOf(file)) {
        if (/^https?:\/\//.test(target)) {
          unexpected.push(`${file}: off-origin redirect ${target}`);
          continue;
        }
        if (!/^\/(?:shop|admin)(?:\/|$)/.test(target)) continue;
        actual.set(file, [...(actual.get(file) ?? []), target]);
        if (target !== "/shop/setup") {
          unexpected.push(`${file}: ${target}`);
        }
      }
    }
    expect(unexpected).toEqual([]);

    const actualEntries = [...actual.entries()]
      .map(([file, targets]) => [file, targets[0] ?? ""] as const)
      .sort(([a], [b]) => a.localeCompare(b));
    const allowedEntries = [...CUSTOMER_SHOP_REDIRECT_ALLOWLIST.entries()].sort(([a], [b]) =>
      a.localeCompare(b),
    );
    expect(actualEntries).toEqual(allowedEntries);
  });

  it("shop route code never redirects to a customer surface", () => {
    const unexpected: string[] = [];
    const actual = new Map<string, string[]>();
    for (const file of walk("app/(shop)")) {
      for (const target of redirectTargetsOf(file)) {
        if (/^https?:\/\//.test(target)) {
          unexpected.push(`${file}: off-origin redirect ${target}`);
          continue;
        }
        // Only customer-namespaced targets (`/${locale}/…` or `/(ar|fr)/…`) matter.
        if (!CUSTOMER_NAMESPACED_TARGET.test(target)) continue;
        actual.set(file, [...(actual.get(file) ?? []), target]);
        if (target !== "/${locale}/setup") {
          unexpected.push(`${file}: ${target}`);
        }
      }
    }
    expect(unexpected).toEqual([]);

    const actualEntries = [...actual.entries()]
      .map(([file, targets]) => [file, targets[0] ?? ""] as const)
      .sort(([a], [b]) => a.localeCompare(b));
    const allowedEntries = [...SHOP_CUSTOMER_REDIRECT_ALLOWLIST.entries()].sort(([a], [b]) =>
      a.localeCompare(b),
    );
    expect(actualEntries).toEqual(allowedEntries);

    // A direct customer-surface destination is never a "documented detour".
    for (const target of [...actual.values()].flat()) {
      expect(CUSTOMER_SURFACE_TARGET.test(target), `${target} is a customer surface`).toBe(false);
    }
  });
});

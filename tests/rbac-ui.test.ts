import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

// The People/Visitors data layer is `server-only`; this suite reads the pure
// capability matrix plus source-level visibility invariants. No database.
vi.mock("server-only", () => ({}));

import { peopleGates, visitorGates } from "@/components/owner/role-gates";
import { can, roleAtLeast, staffRoles } from "@/lib/auth/roles";
import { bulkPolicyForRole } from "@/lib/db/queries/segments";

const ROOT = path.resolve(__dirname, "..");

function read(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

/** Extracts each `export async function` block (same shape as rbac-actions). */
function blocksOf(source: string): Map<string, string> {
  const blocks = new Map<string, string>();
  const matches = [...source.matchAll(/export async function (\w+)/g)];
  for (let index = 0; index < matches.length; index += 1) {
    const current = matches[index];
    if (!current) continue;
    const start = current.index ?? 0;
    const end = matches[index + 1]?.index ?? source.length;
    const name = current[1];
    if (!name) continue;
    blocks.set(name, source.slice(start, end));
  }
  return blocks;
}

/** The `before` slice just above a needle, for "this control is gated" checks. */
function before(source: string, needle: string, window = 260): string {
  const at = source.indexOf(needle);
  expect(at, `missing "${needle}"`).toBeGreaterThanOrEqual(0);
  return source.slice(Math.max(0, at - window), at);
}

/* -------------------------------------------------------------------------- */
/* E27 — pure UI gates match the ADR 0010 matrix and the server policy        */
/* -------------------------------------------------------------------------- */

describe("People role gates (ADR 0010 / D2 §4)", () => {
  it("counter gets no filter builder, no selection mode and no bulk action", () => {
    expect(peopleGates("counter")).toEqual({
      filter: false,
      select: false,
      tag: false,
      export: false,
      remove: false,
      message: false,
      segments: false,
    });
  });

  it("manager gets filter/tag/export/message but not the owner-only bulk delete", () => {
    expect(peopleGates("manager")).toEqual({
      filter: true,
      select: true,
      tag: true,
      export: true,
      remove: false,
      message: true,
      segments: true,
    });
  });

  it("owner gets every People action", () => {
    expect(peopleGates("owner")).toEqual({
      filter: true,
      select: true,
      tag: true,
      export: true,
      remove: true,
      message: true,
      segments: true,
    });
  });

  it("matches the server bulk policy for every role", () => {
    for (const role of staffRoles) {
      const gates = peopleGates(role);
      const policy = bulkPolicyForRole(role);
      expect(gates.filter, `${role} filters`).toBe(policy.filters);
      expect(gates.tag, `${role} tag`).toBe(policy.tag);
      expect(gates.export, `${role} export`).toBe(policy.export);
      expect(gates.remove, `${role} delete`).toBe(policy.delete);
      expect(gates.message, `${role} message`).toBe(policy.message);
      expect(gates.segments, `${role} segments`).toBe(policy.segments);
      // Selection exists only where at least one bulk action exists.
      expect(gates.select, `${role} selection`).toBe(
        policy.tag || policy.export || policy.delete || policy.message,
      );
    }
  });
});

describe("Visitors role gates (ADR 0010 / D2 §1)", () => {
  it("counter sees the list but no New CTA, export or delete", () => {
    expect(visitorGates("counter")).toEqual({ create: false, export: false, delete: false });
  });

  it("manager adds New + export, delete stays owner-only", () => {
    expect(visitorGates("manager")).toEqual({ create: true, export: true, delete: false });
  });

  it("owner gets everything", () => {
    expect(visitorGates("owner")).toEqual({ create: true, export: true, delete: true });
  });

  it("matches the capability matrix and the /shop/new manager+ guard", () => {
    for (const role of staffRoles) {
      const gates = visitorGates(role);
      expect(gates.export, `${role} export`).toBe(can(role, "visitors.export"));
      expect(gates.delete, `${role} delete`).toBe(can(role, "data.delete"));
      expect(gates.create, `${role} create`).toBe(roleAtLeast(role, "manager"));
    }
  });
});

/* -------------------------------------------------------------------------- */
/* E27 — the islands only render controls the server will accept              */
/* -------------------------------------------------------------------------- */

describe("People island visibility", () => {
  const shell = read("components/owner/people/people-shell.tsx");
  const page = read("app/(shop)/shop/(protected)/people/page.tsx");
  const labels = read("app/(shop)/shop/(protected)/people/labels.ts");

  it("takes the server-computed gates and derives selection from them", () => {
    expect(page).toContain("peopleGates(role)");
    expect(page).toContain("gates={gates}");
    expect(shell).toContain("gates: PeopleGates");
    expect(shell).toContain("const selecting = gates.select && (selectAll || selected.size > 0);");
    expect(shell).toContain("selectable={gates.select}");
    expect(shell).toContain("if (!selectable) return;");
  });

  it("gates every bulk action button (counter: none, manager: no delete)", () => {
    for (const [gate, label] of [
      ["message", "label={labels.bulk.message}"],
      ["tag", "label={labels.bulk.tag}"],
      ["export", "label={labels.bulk.export}"],
      ["remove", "label={labels.bulk.delete}"],
    ] as const) {
      expect(before(shell, label), `${label} behind gates.${gate}`).toContain(`gates.${gate} ? (`);
    }
  });

  it("does not mount the filter/tag/delete/audience sheets without capability", () => {
    for (const [gate, needle] of [
      ["filter", "<FilterSheet"],
      ["tag", "labels.bulk.tagTitle"],
      ["remove", "labels.bulk.deleteTitle"],
      ["message", "labels.audience.title"],
    ] as const) {
      expect(before(shell, needle, 320), `${needle} behind gates.${gate}`).toContain(
        `gates.${gate} ? (`,
      );
    }
  });

  it("shows the read-only cue for a role that cannot filter", () => {
    expect(shell).toContain("labels.readOnlyCue");
    expect(labels).toContain("readOnlyCue: copy.flags.readOnly");
  });

  it("never fetches saved segments or tags for a counter read", () => {
    expect(page).toContain("canReadSegments ? listSavedSegments(actor)");
    expect(page).toContain("canReadSegments ? listTags()");
    expect(page).toContain('roleAtLeast(role, "manager")');
  });
});

describe("Visitors page visibility", () => {
  const visitors = read("app/(shop)/shop/(protected)/visitors/page.tsx");
  const sheet = read("components/owner/visitor-sheet.tsx");

  it("derives its controls from visitorGates (manager New/export, owner delete)", () => {
    expect(visitors).toContain("visitorGates(role)");
    expect(visitors).toContain("const canExport = gates.export;");
    expect(visitors).toContain("const canDelete = gates.delete;");
    expect(visitors).toContain("const canCreate = gates.create;");
    expect(visitors).toContain("canDelete={canDelete}");
  });

  it("hides every /shop/new link (toolbar + empty state) for a counter", () => {
    const needle = "href={`/shop/new`}";
    let at = visitors.indexOf(needle);
    let count = 0;
    while (at >= 0) {
      count += 1;
      expect(before(visitors, needle, 220), `New CTA #${count} must be canCreate-gated`).toContain(
        "canCreate ? (",
      );
      at = visitors.indexOf(needle, at + 1);
    }
    // Toolbar «+» and the unfiltered empty-state CTA — both manager+.
    expect(count).toBe(2);
  });

  it("gates the CSV export anchor at manager+", () => {
    expect(before(visitors, 'href="/shop/export/contacts"', 260)).toContain("{canExport ? (");
  });

  it("fails closed in the visitor sheet: no delete unless the owner prop allows it", () => {
    expect(sheet).toContain("canDelete = false");
    expect(sheet).toContain("confirmDelete && canDelete");
    expect(sheet).toContain("if (!canDelete) return;");
    // The manager+ CSV export lives on the list page, not in the sheet.
    expect(sheet).not.toContain("/shop/export/contacts");
  });
});

/* -------------------------------------------------------------------------- */
/* E27 — remaining role-gated menu rows stay unreachable                     */
/* -------------------------------------------------------------------------- */

describe("More / Settings / Team rows", () => {
  it("More only links owner-only and manager+ rows for the roles that hold them", () => {
    const more = read("app/(shop)/shop/(protected)/more/page.tsx");
    expect(more).toContain('requireStaffPage("counter")');
    expect(more).not.toMatch(/requireAdmin/);
    expect(more).toContain('href={isOwner ? "/shop/settings" : undefined}');
    expect(more).toContain('href={isOwner ? "/shop/team" : undefined}');
    expect(more).toContain('href={isManager ? "/shop/insights" : undefined}');
    expect(more).toContain('href={isManager ? "/shop/poster" : undefined}');
    expect(more).toContain('href={isManager ? "/shop/new" : undefined}');
    expect(more).toContain("copy.flags.ownerOnly");
    expect(more).toContain("copy.flags.managerOnly");
    // The CSV row is rendered only for manager+ (never a dead row for counter).
    expect(more).toMatch(/\{isManager \? \(\s*<Row[\s\S]{0,240}?copy\.shop\.more\.export/);
  });

  it("Settings hub and Team are owner-guarded at the page level", () => {
    expect(read("app/(shop)/shop/(protected)/settings/page.tsx")).toContain(
      'requireStaffPage("owner")',
    );
    expect(read("app/(shop)/shop/(protected)/team/page.tsx")).toContain(
      'requireStaffPage("owner")',
    );
  });
});

/* -------------------------------------------------------------------------- */
/* E27 — bulk export shares the audited CSV route's rate-limit budget         */
/* -------------------------------------------------------------------------- */

describe("bulkExportAction rate limit (server)", () => {
  const actions = blocksOf(read("lib/actions/segments.ts")).get("bulkExportAction");

  it("is manager+ guarded and rate limited before the export runs", () => {
    expect(actions, "bulkExportAction must exist").toBeTruthy();
    if (!actions) return;
    expect(actions).toContain("requireSegmentsActor()");
    expect(actions).toContain("checkRateLimit({");
    // Same bucket/limit as `/api/export/contacts` (10/h per staff+IP, 15 min).
    expect(actions).toContain('action: "contacts-export"');
    expect(actions).toContain("clientIpFromHeaders(");
    expect(actions).toContain("actor.staffId");
    expect(actions).toContain("limit: 10");
    expect(actions).toContain("windowSeconds: 60 * 60");
    expect(actions).toContain("blockSeconds: 15 * 60");
    expect(actions).toContain("if (!rate.allowed)");

    const rateAt = actions.indexOf("checkRateLimit(");
    const exportAt = actions.indexOf("runBulkExport(");
    expect(rateAt).toBeGreaterThanOrEqual(0);
    expect(exportAt).toBeGreaterThan(rateAt);
  });
});

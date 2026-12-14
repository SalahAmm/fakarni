import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { assertIntegrationDatabaseAvailable } from "./support/integration-db";

// Server modules used by the actions are `server-only`; this suite drives the
// real guard/action code against the isolated test database exactly like
// `tests/staff-db.test.ts`. Cookie/header access is an in-memory jar so a live
// staff token is exercised end-to-end without a browser.
vi.mock("server-only", () => ({}));

const hoisted = vi.hoisted(() => {
  const jar = new Map<string, string>();
  return {
    jar,
    cookies: async () => ({
      get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) as string } : undefined),
      set: (nameOrOptions: unknown, value?: string) => {
        if (typeof nameOrOptions === "string") {
          jar.set(nameOrOptions, String(value ?? ""));
          return;
        }
        if (
          nameOrOptions &&
          typeof nameOrOptions === "object" &&
          "name" in nameOrOptions &&
          "value" in nameOrOptions
        ) {
          const cookie = nameOrOptions as { name: string; value: string };
          jar.set(cookie.name, cookie.value);
        }
      },
      delete: (nameOrOptions: unknown) => {
        if (typeof nameOrOptions === "string") {
          jar.delete(nameOrOptions);
          return;
        }
        if (nameOrOptions && typeof nameOrOptions === "object" && "name" in nameOrOptions) {
          jar.delete((nameOrOptions as { name: string }).name);
        }
      },
    }),
    headers: async () => new Headers({ "user-agent": "Mozilla/5.0 (Linux; Android 14) Mobile" }),
  };
});

vi.mock("next/headers", () => ({ cookies: hoisted.cookies, headers: hoisted.headers }));
vi.mock("next/cache", () => ({
  refresh: vi.fn(),
  updateTag: vi.fn(),
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
  // `unstable_cache` wraps a loader; the test needs the loader itself, uncached.
  unstable_cache: vi.fn((loader: (...args: unknown[]) => unknown) => loader),
  unstable_noStore: vi.fn(),
  noStore: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  permanentRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

import { Client } from "pg";
import { inArray } from "drizzle-orm";

import {
  deleteVisitorAction,
  lookupCustomerAction,
  updateVisitorNoteAction,
} from "@/app/(shop)/shop/(protected)/actions";
import { GET as exportContactsRoute } from "@/app/api/export/contacts/route";
import {
  createCampaignAction,
  saveMessagingSettingsAction,
  setTemplateStatusAction,
} from "@/lib/actions/campaigns";
import { markOutcomeAction } from "@/lib/actions/outcomes";
import { markPromiseOutcomeAction, cancelPromiseAction } from "@/lib/actions/promises";
import { claimWhatsappTaskAction, retryReminderAction } from "@/lib/actions/reminders";
import { saveShopSettingsAction } from "@/lib/actions/settings";
import { ForbiddenError, requireStaff } from "@/lib/auth/guard";
import {
  CAPABILITY_MIN_ROLE,
  capabilitiesOf,
  can,
  normalizeRequiredRole,
  roleAtLeast,
  staffRoles,
  type StaffCapability,
  type StaffRole,
} from "@/lib/auth/roles";
import { createShopSession } from "@/lib/auth/session";
import { closeWriteDb, getWriteDb } from "@/lib/db/write";
import {
  auditLog,
  customers,
  outcomes,
  promises,
  staff,
  staffDevices,
  vouchers,
} from "@/lib/db/schema";

// The DB suite drives the real guard (several Neon round-trips per action, a
// shared test database), so the default 5 s per-test budget is too tight.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

/* -------------------------------------------------------------------------- */
/* 1. Pure role matrix (ADR 0010 / docs/design/v2-1/06-staff-auth.md)          */
/* -------------------------------------------------------------------------- */

const COUNTER_CAPABILITIES: StaffCapability[] = [
  "today.read",
  "scan.use",
  "visitors.read",
  "visitors.create",
  "outcomes.write",
  "promises.write",
  "queue.contact",
];

const MANAGER_ONLY_CAPABILITIES: StaffCapability[] = [
  "filters.use",
  "segments.manage",
  "bulk.send",
  "campaigns.manage",
  "automations.manage",
  "templates.manage",
  "poster.print",
  "visitors.export",
  "insights.read",
];

const OWNER_ONLY_CAPABILITIES: StaffCapability[] = [
  "settings.shop",
  "settings.messaging",
  "team.manage",
  "devices.manage",
  "staff.resetPin",
  "data.delete",
  "data.export",
  "cloud.manage",
  "killSwitch.toggle",
];

const ROLE_CAPABILITIES: Record<StaffRole, StaffCapability[]> = {
  counter: COUNTER_CAPABILITIES,
  manager: [...COUNTER_CAPABILITIES, ...MANAGER_ONLY_CAPABILITIES],
  owner: [...COUNTER_CAPABILITIES, ...MANAGER_ONLY_CAPABILITIES, ...OWNER_ONLY_CAPABILITIES],
};

const MIN_ROLE: Record<StaffCapability, StaffRole> = {
  "today.read": "counter",
  "scan.use": "counter",
  "visitors.read": "counter",
  "visitors.create": "counter",
  "outcomes.write": "counter",
  "promises.write": "counter",
  "queue.contact": "counter",
  "filters.use": "manager",
  "segments.manage": "manager",
  "bulk.send": "manager",
  "campaigns.manage": "manager",
  "automations.manage": "manager",
  "templates.manage": "manager",
  "poster.print": "manager",
  "visitors.export": "manager",
  "insights.read": "manager",
  "settings.shop": "owner",
  "settings.messaging": "owner",
  "team.manage": "owner",
  "devices.manage": "owner",
  "staff.resetPin": "owner",
  "data.delete": "owner",
  "data.export": "owner",
  "cloud.manage": "owner",
  "killSwitch.toggle": "owner",
};

describe("RBAC matrix (counter < manager < owner)", () => {
  it("gives each role exactly the capabilities the ADR grants it", () => {
    for (const role of staffRoles) {
      expect(capabilitiesOf(role).sort(), role).toEqual([...ROLE_CAPABILITIES[role]].sort());
    }
    expect(ROLE_CAPABILITIES.owner).toHaveLength(25);
  });

  it("maps every capability to its documented minimum role", () => {
    expect(CAPABILITY_MIN_ROLE).toEqual(MIN_ROLE);
    const caps = Object.keys(MIN_ROLE) as StaffCapability[];
    expect(new Set(caps)).toEqual(new Set(Object.keys(CAPABILITY_MIN_ROLE)));
    expect(new Set(caps)).toEqual(new Set(ROLE_CAPABILITIES.owner));
  });

  it("inherits upward and never escalates: no lower rank holds a higher capability", () => {
    for (const capability of Object.keys(MIN_ROLE) as StaffCapability[]) {
      const minimum = MIN_ROLE[capability];
      for (const role of staffRoles) {
        expect(can(role, capability), `${role} → ${capability}`).toBe(roleAtLeast(role, minimum));
      }
    }
    expect(can("counter", "campaigns.manage")).toBe(false);
    expect(can("counter", "data.delete")).toBe(false);
    expect(can("manager", "data.delete")).toBe(false);
    expect(can("manager", "settings.shop")).toBe(false);
    expect(can("manager", "cloud.manage")).toBe(false);
    expect(can("manager", "killSwitch.toggle")).toBe(false);
    expect(can("manager", "campaigns.manage")).toBe(true);
    expect(can("owner", "killSwitch.toggle")).toBe(true);
  });

  it("normalizes requireStaff(role | roles[]) to the lowest rank (fail closed on empty)", () => {
    expect(normalizeRequiredRole("owner")).toBe("owner");
    expect(normalizeRequiredRole(["owner", "manager"])).toBe("manager");
    expect(normalizeRequiredRole(["manager", "counter"])).toBe("counter");
    expect(normalizeRequiredRole(["owner", "owner"])).toBe("owner");
    expect(normalizeRequiredRole([])).toBe("owner");
    expect(normalizeRequiredRole(["manager", "bogus" as StaffRole])).toBe("manager");
  });
});

/* -------------------------------------------------------------------------- */
/* 2. Server Action guard audit (source-level security invariants)            */
/* -------------------------------------------------------------------------- */

const ROOT = path.resolve(__dirname, "..");

function read(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

function blocksOf(source: string): Map<string, string> {
  const blocks = new Map<string, string>();
  const matches = [...source.matchAll(/export async function (\w+)/g)];
  for (let index = 0; index < matches.length; index += 1) {
    const current = matches[index];
    const next = matches[index + 1];
    if (!current) continue;
    const start = current.index ?? 0;
    const end = next?.index ?? source.length;
    const name = current[1];
    if (!name) continue;
    blocks.set(name, source.slice(start, end));
  }
  return blocks;
}

type GuardRefusal = "typed" | "throw" | "read-only";

type GuardSpec =
  | { kind: "role"; role: StaffRole; guard: string; refusal?: GuardRefusal }
  | { kind: "none"; delegatesTo?: string };

type ScopedFile = {
  path: string;
  guards: Record<string, GuardSpec>;
};

const SCOPED_FILES: ScopedFile[] = [
  {
    path: "lib/actions/outcomes.ts",
    guards: {
      markOutcomeAction: {
        kind: "role",
        role: "counter",
        guard: 'requireActor("counter")',
        refusal: "typed",
      },
      recordOutcomeAction: {
        kind: "role",
        role: "counter",
        guard: 'requireActor("counter")',
        refusal: "typed",
      },
      revertOutcomeAction: {
        kind: "role",
        role: "counter",
        guard: 'requireActor("counter")',
        refusal: "typed",
      },
      deleteCustomerAction: {
        kind: "role",
        role: "owner",
        guard: 'requireActor("owner")',
        refusal: "typed",
      },
      markContactedAction: { kind: "none", delegatesTo: "markOutcomeAction" },
    },
  },
  {
    path: "lib/actions/promises.ts",
    guards: {
      markPromiseOutcomeAction: {
        kind: "role",
        role: "counter",
        guard: 'requireActor("counter")',
        refusal: "typed",
      },
      cancelPromiseAction: {
        kind: "role",
        role: "counter",
        guard: 'requireStaff("counter")',
        refusal: "throw",
      },
      getPromisesForDay: {
        kind: "role",
        role: "counter",
        guard: 'requireStaff("counter")',
        refusal: "read-only",
      },
      getPromiseMetrics: {
        kind: "role",
        role: "counter",
        guard: 'requireStaff("counter")',
        refusal: "read-only",
      },
      createPromiseAction: { kind: "none" },
      getPromiseOptions: { kind: "none" },
    },
  },
  {
    path: "lib/actions/reminders.ts",
    guards: {
      claimWhatsappTaskAction: {
        kind: "role",
        role: "counter",
        guard: 'requireActor("counter")',
        refusal: "typed",
      },
      confirmWhatsappSentAction: {
        kind: "role",
        role: "counter",
        guard: 'requireActor("counter")',
        refusal: "typed",
      },
      retryReminderAction: {
        kind: "role",
        role: "manager",
        guard: 'requireActor("manager")',
        refusal: "typed",
      },
      setReminderPreferencesAction: { kind: "none" },
    },
  },
  {
    path: "lib/actions/staff-claim.ts",
    guards: {
      createPassAction: {
        kind: "role",
        role: "counter",
        guard: 'requireStaff("counter")',
        refusal: "typed",
      },
    },
  },
  {
    path: "app/(shop)/shop/(protected)/actions.ts",
    guards: {
      lookupCustomerAction: {
        kind: "role",
        role: "counter",
        guard: 'requireActor("counter")',
        refusal: "typed",
      },
      undoOutcomeAction: {
        kind: "role",
        role: "counter",
        guard: 'requireActor("counter")',
        refusal: "typed",
      },
      updateVisitorNoteAction: {
        kind: "role",
        role: "counter",
        guard: 'requireActor("counter")',
        refusal: "typed",
      },
      deleteVisitorAction: {
        kind: "role",
        role: "owner",
        guard: 'requireActor("owner")',
        refusal: "typed",
      },
      createStaffVisitorAction: {
        kind: "role",
        role: "counter",
        guard: 'requireActor("counter")',
        refusal: "typed",
      },
      lookupExistingVisitorAction: {
        kind: "role",
        role: "counter",
        guard: 'requireStaff("counter")',
        refusal: "read-only",
      },
    },
  },
  {
    path: "lib/actions/campaigns.ts",
    guards: {
      previewAudienceAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      createCampaignAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      updateCampaignAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      scheduleCampaignAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      sendCampaignNowAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      pauseCampaignAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      resumeCampaignAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      cancelCampaignAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      retryFailedAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      testSendAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      claimManualTaskAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      confirmManualSendAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      skipManualTaskAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      upsertTemplateAction: {
        kind: "role",
        role: "manager",
        guard: 'messagingActor("manager")',
        refusal: "typed",
      },
      setTemplateStatusAction: {
        kind: "role",
        role: "owner",
        guard: 'messagingActor("owner")',
        refusal: "typed",
      },
      saveMessagingSettingsAction: {
        kind: "role",
        role: "owner",
        guard: 'messagingActor("owner")',
        refusal: "typed",
      },
      setMarketingConsentAction: {
        kind: "role",
        role: "counter",
        guard: 'messagingActor("counter")',
        refusal: "typed",
      },
    },
  },
  {
    path: "lib/actions/segments.ts",
    guards: {
      previewFilterCountAction: {
        kind: "role",
        role: "manager",
        guard: "requireSegmentsActor()",
        refusal: "typed",
      },
      prepareFilterAction: {
        kind: "role",
        role: "manager",
        guard: "requireSegmentsActor()",
        refusal: "typed",
      },
      saveSegmentAction: {
        kind: "role",
        role: "manager",
        guard: "requireSegmentsActor()",
        refusal: "typed",
      },
      renameSegmentAction: {
        kind: "role",
        role: "manager",
        guard: "requireSegmentsActor()",
        refusal: "typed",
      },
      deleteSegmentAction: {
        kind: "role",
        role: "manager",
        guard: "requireSegmentsActor()",
        refusal: "typed",
      },
      bulkTagAction: {
        kind: "role",
        role: "manager",
        guard: "requireSegmentsActor()",
        refusal: "typed",
      },
      bulkDeleteAction: {
        kind: "role",
        role: "manager",
        guard: "requireSegmentsActor()",
        refusal: "typed",
      },
      undoBulkAction: {
        kind: "role",
        role: "manager",
        guard: "requireSegmentsActor()",
        refusal: "typed",
      },
      bulkExportAction: {
        kind: "role",
        role: "manager",
        guard: "requireSegmentsActor()",
        refusal: "typed",
      },
      prepareAudienceAction: {
        kind: "role",
        role: "manager",
        guard: "requireSegmentsActor()",
        refusal: "typed",
      },
    },
  },
  {
    path: "lib/actions/settings.ts",
    guards: {
      saveSettingsAction: {
        kind: "role",
        role: "owner",
        guard: "settingsActor()",
        refusal: "typed",
      },
      saveShopSettingsAction: {
        kind: "role",
        role: "owner",
        guard: "settingsActor()",
        refusal: "typed",
      },
      saveGiftSettingsAction: {
        kind: "role",
        role: "owner",
        guard: "settingsActor()",
        refusal: "typed",
      },
    },
  },
];

const RAW_WRITE_MARKERS = ["getWriteDb(", ".insert(", ".update(", ".transaction(", ".execute("];

describe("Server Action guard audit", () => {
  for (const file of SCOPED_FILES) {
    describe(file.path, () => {
      const source = read(file.path);
      const blocks = blocksOf(source);

      it("no longer uses the legacy owner-only requireAdmin guard", () => {
        expect(source).not.toMatch(/requireAdmin\s*\(/);
        expect(source).not.toMatch(/getValidAdminSettings/);
      });

      for (const [action, spec] of Object.entries(file.guards)) {
        it(`${action} is ${spec.kind === "none" ? "unguarded (card/customer flow)" : `${spec.role}-guarded`}`, () => {
          const block = blocks.get(action);
          expect(block, `${action} must be an exported async Server Action`).toBeTruthy();
          if (!block) return;

          if (spec.kind === "none") {
            if (spec.delegatesTo) {
              expect(block).toContain(`${spec.delegatesTo}(`);
            }
            expect(block).not.toMatch(
              /requireStaff\(|requireActor\(|messagingActor\(|requireSegmentsActor\(|settingsActor\(/,
            );
            return;
          }

          expect(block, `${action} must call ${spec.guard}`).toContain(spec.guard);

          // Never a silent pass: the action either returns a typed refusal
          // (`forbidden`/`denied`/`return auth`/`auth.error`) or the guard
          // throws before the body. Read-only reads only need the guard.
          if (spec.refusal === "typed") {
            expect(block, `${action} must return a typed refusal`).toMatch(
              /forbidden|denied|return auth|auth\.error/,
            );
          }
          if (spec.refusal === "throw") {
            expect(
              block,
              `${action} must let requireStaff throw (no catch that swallows it)`,
            ).not.toContain("isForbiddenError");
          }

          // The guard must run before any mutation call in the same action.
          const guardAt = block.indexOf(spec.guard);
          const writeAt = RAW_WRITE_MARKERS.map((marker) => block.indexOf(marker)).filter(
            (position) => position >= 0,
          );
          if (writeAt.length > 0) {
            expect(guardAt, `${action}: guard before first write`).toBeLessThan(
              Math.min(...writeAt),
            );
          }
        });
      }

      if (file.path === "lib/actions/segments.ts") {
        it("the segments guard requires manager via requireStaff", () => {
          expect(source).toContain('requireStaff("manager")');
        });
      }
      if (file.path === "lib/actions/settings.ts") {
        it("the settings guard requires owner via requireStaff", () => {
          expect(source).toContain('requireStaff("owner")');
        });
      }
    });
  }

  it("guards the legacy queue page (manager+) and visitors page (counter+ view)", () => {
    const queue = read("app/(shop)/shop/(protected)/queue/page.tsx");
    const visitors = read("app/(shop)/shop/(protected)/visitors/page.tsx");
    expect(queue).toContain('requireStaffPage("manager")');
    expect(visitors).toContain('requireStaffPage("counter")');
    expect(queue).not.toMatch(/requireAdmin/);
    expect(visitors).not.toMatch(/requireAdmin/);
    // The UI hides export (manager+) and delete (owner-only) for lower roles.
    expect(visitors).toContain("canExport");
    expect(visitors).toContain("canDelete");
  });

  it("guards People at counter+ with the real staff actor and New at manager+", () => {
    const people = read("app/(shop)/shop/(protected)/people/page.tsx");
    // D5 §9: People is a counter+ read. The saved-segment/read actor is the
    // session staff, never the old hardcoded owner/null; the Server Actions
    // keep their own manager guard, so the page cannot widen a capability.
    expect(people).toContain('requireStaffPage("counter")');
    expect(people).toContain("staffId: staff.id");
    expect(people).toContain('roleAtLeast(role, "manager")');
    expect(people).not.toMatch(/role: "owner"/);
    expect(people).not.toContain("staffId: null");

    const newVisitor = read("app/(shop)/shop/(protected)/new/page.tsx");
    expect(newVisitor).toContain('requireStaffPage("manager")');
    expect(newVisitor).not.toContain('requireStaffPage("counter")');
    expect(newVisitor).not.toMatch(/requireAdmin/);
  });

  it("gates the contacts CSV route at manager+ with audit and a rate limit", () => {
    const route = read("app/api/export/contacts/route.ts");
    // No legacy owner-only route guard: the route resolves the live staff
    // session itself and re-checks the capability matrix.
    expect(route).not.toContain("getValidAdminSettings");
    expect(route).not.toMatch(/requireAdmin/);
    expect(route).toContain("getShopContext()");
    expect(route).toContain('can(role, "visitors.export")');
    expect(route).toMatch(/status: 403/);
    // PII export is audited with the real actor and rate limited.
    expect(route).toContain("writeAudit");
    expect(route).toContain("actorStaffId: context.staff.id");
    expect(route).toContain("checkRateLimit");
    // Test rows must never leave in an export (D5 §9/QA).
    expect(route).toContain("c.is_test = false");
    // Deletion is not this route's job; owner-only data.delete stays elsewhere.
    expect(route).not.toMatch(/\.delete\(/);
  });

  it("serves the CSV inside the staff cookie path and links the UI there", () => {
    // `fakarni_shop` is issued with `path=/shop` (ADR 0010), so a browser never
    // sends it to `/api/...`. The download entry point must live under `/shop`.
    const shopExport = read("app/(shop)/shop/export/contacts/route.ts");
    expect(shopExport).toContain('export { GET } from "@/app/api/export/contacts/route"');

    const visitors = read("app/(shop)/shop/(protected)/visitors/page.tsx");
    const data = read("app/(shop)/shop/(protected)/settings/data/page.tsx");
    expect(visitors).toContain('href="/shop/export/contacts"');
    expect(data).toContain('href="/shop/export/contacts"');
    expect(visitors).not.toContain('href="/api/export/contacts"');
    expect(data).not.toContain('href="/api/export/contacts"');
  });

  it("writes the acting staff id on outcomes, outreach/reminder confirms and audit rows", () => {
    const outcomesSource = read("lib/actions/outcomes.ts");
    expect(outcomesSource).toMatch(/insert\(outcomes\)[\s\S]{0,400}staffId:/);
    expect(outcomesSource).toMatch(/actorStaffId/);

    const promisesSource = read("lib/actions/promises.ts");
    expect(promisesSource).toMatch(/insert\(outcomes\)[\s\S]{0,400}staffId:/);
    expect(promisesSource).toMatch(/actorStaffId/);

    const remindersSource = read("lib/actions/reminders.ts");
    expect(remindersSource).toContain("confirmedBy: auth.staffId");
    expect(remindersSource).toMatch(/actorStaffId/);

    const protectedSource = read("app/(shop)/shop/(protected)/actions.ts");
    expect(protectedSource).toMatch(/actorStaffId/);

    const campaignsSource = read("lib/actions/campaigns.ts");
    expect(campaignsSource).not.toContain("owner_shop_session");
    expect(campaignsSource).toMatch(/actorStaffId: context\.staff\.id/);
    expect(campaignsSource).toMatch(/actorStaffId/);

    const settingsSource = read("lib/actions/settings.ts");
    expect(settingsSource).toMatch(/action: "settings\.(update|shop|gift)"/);
    expect(settingsSource).toMatch(/actorStaffId/);

    const staffClaimSource = read("lib/actions/staff-claim.ts");
    expect(staffClaimSource).toMatch(/actorStaffId/);
  });
});

/* -------------------------------------------------------------------------- */
/* 3. Integration: real guard + real actions on the isolated test database     */
/* -------------------------------------------------------------------------- */

const NAME_PREFIX = "E13TEST";

function readDotEnvTest(): Record<string, string> {
  if (!existsSync(".env.test")) return {};
  const values: Record<string, string> = {};
  for (const line of readFileSync(".env.test", "utf8").split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.+)$/.exec(line.trim());
    if (match?.[1] && match[2]) values[match[1]] = match[2];
  }
  return values;
}

const fileEnv = readDotEnvTest();

function resolveTestDatabaseUrl(): string | null {
  const candidates = [
    process.env.E2E_DATABASE_URL,
    process.env.TEST_DATABASE_URL,
    fileEnv.TEST_DATABASE_URL,
    fileEnv.E2E_DATABASE_URL,
  ];
  const url = candidates.find((candidate) => candidate && candidate.length > 0);
  if (!url) return null;
  return /test|e2e|ci/i.test(url) ? url : null;
}

const databaseUrl = resolveTestDatabaseUrl();
let available = false;
if (databaseUrl) {
  const probe = new Client({ connectionString: databaseUrl, statement_timeout: 10_000 });
  try {
    await probe.connect();
    const result = await probe.query<{ schema: boolean; settings: string }>(
      `SELECT to_regclass('public.staff') IS NOT NULL
          AND to_regclass('public.staff_devices') IS NOT NULL
          AND to_regclass('public.audit_log') IS NOT NULL
          AND to_regclass('public.outcomes') IS NOT NULL
          AND to_regclass('public.customers') IS NOT NULL AS schema,
        (SELECT count(*)::text FROM settings) AS settings`,
    );
    available = result.rows[0]?.schema === true && Number(result.rows[0]?.settings ?? 0) > 0;
  } catch {
    available = false;
  } finally {
    await probe.end().catch(() => undefined);
  }
}

assertIntegrationDatabaseAvailable(
  "role enforcement through the real guard and Server Actions",
  available,
);
const suite = available ? describe : describe.skip;

suite("role enforcement through the real guard and Server Actions", () => {
  const createdStaffIds: string[] = [];
  const createdCustomerIds: string[] = [];
  let client: Client;
  // Only counter/manager fixtures: an extra `owner` row would break
  // `tests/staff-db.test.ts` (shared isolated DB asserts exactly one founding
  // owner). The owner's positive path is covered by the pure matrix above.
  let fixtures: Record<"counter" | "manager", { staffId: string; deviceId: string }>;

  beforeAll(async () => {
    if (!databaseUrl) throw new Error("test database unavailable");
    process.env.DATABASE_URL = databaseUrl;
    // The cookie jar is in-memory; this key signs the real `fakarni_shop` JWT.
    process.env.SESSION_SECRET =
      fileEnv.SESSION_SECRET ?? "E13-test-session-secret-0123456789abcdef";
    delete process.env.SHOP_SESSION_SECRET;
    client = new Client({ connectionString: databaseUrl, statement_timeout: 20_000 });
    await client.connect();

    const db = getWriteDb();
    fixtures = {} as typeof fixtures;
    for (const role of ["counter", "manager"] as const) {
      const [row] = await db
        .insert(staff)
        .values({
          name: `${NAME_PREFIX} ${role}`,
          role,
          pinHash: "e13-test-hash",
          pinSalt: "e13-test-salt",
          active: true,
        })
        .returning({
          id: staff.id,
          pinVersion: staff.pinVersion,
          sessionVersion: staff.sessionVersion,
        });
      if (!row) throw new Error("staff_not_inserted");
      createdStaffIds.push(row.id);
      const [device] = await db
        .insert(staffDevices)
        .values({ staffId: row.id, label: `${NAME_PREFIX} device` })
        .returning({ id: staffDevices.id });
      if (!device) throw new Error("device_not_inserted");
      fixtures[role] = { staffId: row.id, deviceId: device.id };
      await createShopSession(
        {
          id: row.id,
          role,
          pinVersion: row.pinVersion,
          sessionVersion: row.sessionVersion,
        },
        { deviceId: device.id, remember: false },
      );
    }
  });

  afterAll(async () => {
    const db = getWriteDb();
    if (createdCustomerIds.length > 0) {
      await db.delete(outcomes).where(inArray(outcomes.customerId, createdCustomerIds));
      await db.delete(auditLog).where(inArray(auditLog.entityId, createdCustomerIds));
      await db.delete(customers).where(inArray(customers.id, createdCustomerIds));
    }
    if (createdStaffIds.length > 0) {
      await db.delete(auditLog).where(inArray(auditLog.actorStaffId, createdStaffIds));
      await db.delete(staffDevices).where(inArray(staffDevices.staffId, createdStaffIds));
      await db.delete(staff).where(inArray(staff.id, createdStaffIds));
    }
    // Rate-limit counters created by the CSV-export route (E20).
    await client.query("DELETE FROM rate_limits WHERE key LIKE 'contacts-export:%'");
    hoisted.jar.clear();
    await closeWriteDb();
    await client.end().catch(() => undefined);
  });

  /** Sign a real `fakarni_shop` cookie for the given role. */
  async function actAs(role: "counter" | "manager"): Promise<string> {
    const fixture = fixtures[role];
    const rows = await client.query<{
      id: string;
      role: string;
      pin_version: number;
      session_version: number;
    }>("SELECT id, role, pin_version, session_version FROM staff WHERE id = $1", [fixture.staffId]);
    const row = rows.rows[0];
    if (!row) throw new Error("staff fixture missing");
    await createShopSession(
      {
        id: fixture.staffId,
        role,
        pinVersion: row.pin_version,
        sessionVersion: row.session_version,
      },
      { deviceId: fixture.deviceId, remember: false },
    );
    return fixture.staffId;
  }

  it("allows each role exactly up to its rank in the real guard", async () => {
    const counterId = await actAs("counter");
    await expect(requireStaff("manager")).rejects.toBeInstanceOf(ForbiddenError);
    const counterDenial = await requireStaff("owner").catch((error: unknown) => error);
    expect(counterDenial).toBeInstanceOf(ForbiddenError);
    expect((counterDenial as ForbiddenError).requiredRole).toBe("owner");
    expect((counterDenial as ForbiddenError).actualRole).toBe("counter");
    const counterContext = await requireStaff("counter");
    expect(counterContext.staff.id).toBe(counterId);

    // A manager inherits the counter floor and is still below owner.
    await actAs("manager");
    await expect(requireStaff("owner")).rejects.toBeInstanceOf(ForbiddenError);
    const managerContext = await requireStaff("manager");
    expect(managerContext.staff.id).toBe(fixtures.manager.staffId);
    expect(managerContext.staff.role).toBe("manager");
  });

  it("refuses owner-only actions to counter/manager with a typed 403 and writes nothing", async () => {
    const settingsBefore = await client.query<{ kill: boolean }>(
      "SELECT messaging_kill_switch AS kill FROM settings LIMIT 1",
    );

    for (const role of ["counter", "manager"] as const) {
      const actorId = await actAs(role);

      await expect(
        deleteVisitorAction({ locale: "ar", customerId: randomUUID() }),
      ).resolves.toEqual({ ok: false, error: "forbidden" });

      await expect(saveMessagingSettingsAction({ messagingKillSwitch: true })).resolves.toEqual({
        ok: false,
        error: "forbidden",
      });

      await expect(
        setTemplateStatusAction({ templateId: randomUUID(), status: "approved" }),
      ).resolves.toEqual({ ok: false, error: "forbidden" });

      await expect(saveShopSettingsAction({ error: undefined }, new FormData())).resolves.toEqual({
        error: "forbidden",
      });

      // A refused action must not leave an audit row behind: the mutation body
      // never ran (no silent pass, no partial write).
      const leak = await client.query<{ n: string }>(
        "SELECT count(*)::text AS n FROM audit_log WHERE actor_staff_id = $1",
        [actorId],
      );
      expect(Number(leak.rows[0]?.n ?? 0)).toBe(0);

      // Campaigns/queue have a manager floor; a counter never reaches them.
      if (role === "counter") {
        await expect(createCampaignAction({})).resolves.toEqual({
          ok: false,
          error: "forbidden",
        });
      }
    }

    await actAs("manager");
    // Manager passes the campaign guard (Zod rejects the empty payload) but is
    // still refused the owner-only template approval.
    await expect(createCampaignAction({})).resolves.toEqual({ ok: false, error: "invalid" });
    await expect(retryReminderAction({ locale: "ar", planId: randomUUID() })).resolves.toEqual({
      ok: false,
      error: "not_found",
    });

    const settingsAfter = await client.query<{ kill: boolean }>(
      "SELECT messaging_kill_switch AS kill FROM settings LIMIT 1",
    );
    expect(settingsAfter.rows[0]?.kill).toBe(settingsBefore.rows[0]?.kill);
  });

  it("refuses the manual-WhatsApp queue and counter writes beyond the role", async () => {
    const outboxId = randomUUID();
    await actAs("counter");
    await expect(claimWhatsappTaskAction({ locale: "ar", outboxId })).resolves.toEqual({
      ok: false,
      error: "not_found",
    });
    await expect(deleteVisitorAction({ locale: "ar", customerId: randomUUID() })).resolves.toEqual({
      ok: false,
      error: "forbidden",
    });
  });

  it("records the acting staff id on an outcome and its audit row", async () => {
    const db = getWriteDb();
    const phone = `0559${Math.floor(Math.random() * 900000 + 100000)}`;
    const [customer] = await db
      .insert(customers)
      .values({
        publicToken: `E13TEST${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`,
        phone,
        referralCode: `E13REF${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`,
        locale: "ar",
        stage: "visitor",
        consentVersion: 0,
        isTest: true,
      })
      .returning({ id: customers.id });
    if (!customer) throw new Error("customer_not_inserted");
    createdCustomerIds.push(customer.id);

    const counterId = await actAs("counter");
    const form = new FormData();
    form.set("locale", "ar");
    form.set("customerId", customer.id);
    form.set("kind", "contacted");
    form.set("note", "E13TEST manual outreach");

    const result = await markOutcomeAction(form);
    expect(result.ok).toBe(true);

    try {
      const outcomeRow = await client.query<{ staff_id: string | null; kind: string }>(
        "SELECT staff_id, kind FROM outcomes WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 1",
        [customer.id],
      );
      expect(outcomeRow.rows[0]?.kind).toBe("contacted");
      expect(outcomeRow.rows[0]?.staff_id).toBe(counterId);

      const auditRow = await client.query<{ actor_staff_id: string | null }>(
        "SELECT actor_staff_id FROM audit_log WHERE action = 'outcome.contacted' AND entity_id = $1 LIMIT 1",
        [customer.id],
      );
      expect(auditRow.rows[0]?.actor_staff_id).toBe(counterId);
    } finally {
      // Remove the fixture immediately: the isolated DB is shared with the
      // exact-count suites that run in parallel.
      await client.query("DELETE FROM outcomes WHERE customer_id = $1", [customer.id]);
      await client.query("DELETE FROM audit_log WHERE entity_id = $1", [customer.id]);
      await client.query("DELETE FROM customers WHERE id = $1", [customer.id]);
    }
  });

  it("records the acting staff id on a note audit row and allows counter reads", async () => {
    const managerId = await actAs("manager");
    await expect(
      updateVisitorNoteAction({ locale: "ar", customerId: randomUUID(), note: "E13TEST note" }),
    ).resolves.toEqual({ ok: true });

    const auditRow = await client.query<{ actor_staff_id: string | null }>(
      "SELECT actor_staff_id FROM audit_log WHERE action = 'customer.note_updated' AND actor_staff_id = $1 LIMIT 1",
      [managerId],
    );
    expect(auditRow.rows[0]?.actor_staff_id).toBe(managerId);

    await actAs("counter");
    const lookup = await lookupCustomerAction({
      locale: "ar",
      token: randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase(),
    });
    expect(lookup).toEqual({ ok: false, error: "not_found" });
  });

  it("keeps promise cancellation and outcomes at counter+, with the actor audited", async () => {
    const db = getWriteDb();
    const counterId = await actAs("counter");

    const [customer] = await db
      .insert(customers)
      .values({
        publicToken: `E13TEST${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`,
        phone: `0559${Math.floor(Math.random() * 900000 + 100000)}`,
        referralCode: `E13REF${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`,
        locale: "ar",
        stage: "visitor",
        consentVersion: 0,
        isTest: true,
      })
      .returning({ id: customers.id });
    if (!customer) throw new Error("customer_not_inserted");
    createdCustomerIds.push(customer.id);

    const [voucher] = await db
      .insert(vouchers)
      .values({
        code: `E13V${randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase()}`,
        customerId: customer.id,
        kind: "visitor",
        titleAr: "E13TEST",
        titleFr: "E13TEST",
        descriptionAr: "E13TEST",
        descriptionFr: "E13TEST",
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      })
      .returning({ id: vouchers.id });
    if (!voucher) throw new Error("voucher_not_inserted");

    const [promise] = await db
      .insert(promises)
      .values({
        customerId: customer.id,
        voucherId: voucher.id,
        slotAt: new Date(Date.now() + 60 * 60 * 1000),
        holdUntil: new Date(Date.now() + 2 * 60 * 60 * 1000),
        status: "scheduled",
        source: "staff",
      })
      .returning({ id: promises.id });
    if (!promise) throw new Error("promise_not_inserted");

    try {
      const cancelForm = new FormData();
      cancelForm.set("locale", "ar");
      cancelForm.set("promiseId", promise.id);
      // roles.ts `promises.write` = counter; D2 §1/D5 §9 list promise writes on
      // counter, so a counter cancels a still-scheduled promise for real.
      await expect(cancelPromiseAction(cancelForm)).resolves.toBeUndefined();

      const cancelled = await client.query<{ status: string }>(
        "SELECT status FROM promises WHERE id = $1",
        [promise.id],
      );
      expect(cancelled.rows[0]?.status).toBe("cancelled");

      const auditRow = await client.query<{ actor_staff_id: string | null }>(
        "SELECT actor_staff_id FROM audit_log WHERE action = 'promise.cancelled' AND entity_id = $1 LIMIT 1",
        [promise.id],
      );
      expect(auditRow.rows[0]?.actor_staff_id).toBe(counterId);
    } finally {
      await client.query("DELETE FROM promises WHERE id = $1", [promise.id]);
      await client.query("DELETE FROM vouchers WHERE id = $1", [voucher.id]);
      await client.query("DELETE FROM audit_log WHERE entity_id = $1", [promise.id]);
      await client.query("DELETE FROM customers WHERE id = $1", [customer.id]);
      const index = createdCustomerIds.indexOf(customer.id);
      if (index >= 0) createdCustomerIds.splice(index, 1);
    }

    // A missing/invalid payload passes the counter guard and stops before a write.
    const form = new FormData();
    form.set("locale", "ar");
    form.set("promiseId", randomUUID());
    form.set("outcome", "arrived");
    // A counter may record outcomes; an unknown promise is an idempotent no-op.
    await expect(markPromiseOutcomeAction(form)).resolves.toEqual({ ok: true });
    await expect(markPromiseOutcomeAction(new FormData())).resolves.toEqual({
      ok: false,
      error: "invalid",
    });
  });

  it("answers 403 for a counter CSV export and 200 + audit for a manager", async () => {
    await actAs("counter");
    const denied = await exportContactsRoute();
    expect(denied.status).toBe(403);
    const counterAudit = await client.query<{ n: string }>(
      "SELECT count(*)::text AS n FROM audit_log WHERE action = 'visitors.exported' AND actor_staff_id = $1",
      [fixtures.counter.staffId],
    );
    expect(Number(counterAudit.rows[0]?.n ?? 0)).toBe(0);

    const managerId = await actAs("manager");
    const exported = await exportContactsRoute();
    expect(exported.status).toBe(200);
    expect(exported.headers.get("content-type")).toContain("text/csv");
    const body = await exported.text();
    expect(body.replace(/^\uFEFF/, "").startsWith("name,phone,")).toBe(true);

    const audit = await client.query<{
      actor_staff_id: string | null;
      meta: { count?: number; role?: string; format?: string } | null;
    }>(
      "SELECT actor_staff_id, meta FROM audit_log WHERE action = 'visitors.exported' AND actor_staff_id = $1 LIMIT 1",
      [managerId],
    );
    expect(audit.rows[0]?.actor_staff_id).toBe(managerId);
    expect(audit.rows[0]?.meta?.role).toBe("manager");
    expect(audit.rows[0]?.meta?.format).toBe("csv");
    // No customer PII in the audit meta.
    expect(JSON.stringify(audit.rows[0]?.meta)).not.toMatch(/0559\d{6}|@/);
  });
});

import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * E21 security / recovery regression gates (task-34, mp-review P2s).
 *
 * Covers:
 * 1. the secret-leak guard — no unguarded action returns the settings row, and
 *    the public settings projection never carries `pin_hash`/session secrets;
 * 2. `/api/export/contacts` — test rows are excluded, manager+ only, audited,
 *    rate-limited, and the `/shop` cookie-path alias serves the same handler;
 * 3. logout UI — More renders a revoking logout, and `logoutAction` revokes the
 *    device, clears the session and returns to the PIN wall;
 * 4. `/shop/settings/security` — the change-PIN form renders and the recovery
 *    copy states the shipped operator path instead of a printable code;
 * 5. deep links — the PIN wall keeps a safe `next`, and the cron cadence is 5 min.
 *
 * The guard and the route handlers are driven for real; only Next request
 * plumbing (`next/headers`, `next/navigation`, `next/cache`) and the database
 * clients are mocked, so a mutation in production code fails here.
 */

vi.mock("server-only", () => ({}));

const hoisted = vi.hoisted(() => {
  const state = {
    settingsRows: [] as Array<Record<string, unknown>>,
    staffRows: [] as Array<Record<string, unknown>>,
    deviceRows: [] as Array<Record<string, unknown>>,
    shopClaims: null as null | Record<string, unknown>,
    auditCalls: [] as Array<Record<string, unknown>>,
    auditOk: true,
    setCalls: [] as Array<Record<string, unknown>>,
    updateTargets: [] as unknown[],
    executed: [] as unknown[],
    executeRows: [] as Array<Record<string, unknown>>,
    executeFiltered: false,
    rate: { allowed: true, retryAfterSeconds: 0 },
    requestHeaders: new Headers() as Headers,
    cookies: new Map<string, string>(),
    redirects: [] as string[],
  };

  function collectStrings(value: unknown, out: string[], seen: Set<unknown>): void {
    if (typeof value === "string") {
      out.push(value);
      return;
    }
    if (!value || typeof value !== "object" || seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) {
      for (const item of value) collectStrings(item, out, seen);
      return;
    }
    for (const item of Object.values(value as Record<string, unknown>)) {
      collectStrings(item, out, seen);
    }
  }

  const writeDb = {
    update: (table: unknown) => {
      state.updateTargets.push(table);
      return {
        set: (values: Record<string, unknown>) => {
          state.setCalls.push(values);
          return { where: async () => ({ rowCount: 1 }) };
        },
      };
    },
    insert: () => ({ values: async () => undefined }),
    transaction: async (fn: (tx: unknown) => unknown) => fn(writeDb),
  };

  return {
    state,
    writeDb,
    sqlText: (query: unknown): string => {
      const out: string[] = [];
      collectStrings(query, out, new Set());
      return out.join(" ");
    },
    clearShopSession: vi.fn(async () => undefined),
    clearShopSessionCookie: vi.fn(async () => undefined),
    clearShopDeviceCookie: vi.fn(async () => undefined),
    createShopSession: vi.fn(async () => undefined),
  };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      hoisted.state.cookies.has(name)
        ? { name, value: hoisted.state.cookies.get(name) as string }
        : undefined,
    set: (nameOrOptions: unknown, value?: string) => {
      if (typeof nameOrOptions === "string") {
        hoisted.state.cookies.set(nameOrOptions, String(value ?? ""));
        return;
      }
      if (nameOrOptions && typeof nameOrOptions === "object" && "name" in nameOrOptions) {
        const cookie = nameOrOptions as { name: string; value: string };
        hoisted.state.cookies.set(cookie.name, cookie.value);
      }
    },
    delete: (nameOrOptions: unknown) => {
      const name =
        typeof nameOrOptions === "string"
          ? nameOrOptions
          : nameOrOptions && typeof nameOrOptions === "object" && "name" in nameOrOptions
            ? (nameOrOptions as { name: string }).name
            : null;
      if (name) hoisted.state.cookies.delete(name);
    },
  }),
  headers: async () => hoisted.state.requestHeaders,
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    hoisted.state.redirects.push(url);
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

vi.mock("next/cache", () => ({
  unstable_cache: (loader: (...args: unknown[]) => unknown) => loader,
  updateTag: vi.fn(),
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
  unstable_noStore: vi.fn(),
  noStore: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/lib/db/read", async () => {
  const schema = await import("@/lib/db/schema");
  const rowsFor = (table: unknown): Array<Record<string, unknown>> => {
    if (table === schema.settings) return hoisted.state.settingsRows;
    if (table === schema.staff) return hoisted.state.staffRows;
    if (table === schema.staffDevices) return hoisted.state.deviceRows;
    return [];
  };
  return {
    getReadDb: () => ({
      select: () => ({
        from: (table: unknown) => {
          const rows = rowsFor(table);
          return {
            limit: async () => rows,
            where: () => ({ limit: async () => rows }),
          };
        },
      }),
      execute: async (query: unknown) => {
        hoisted.state.executed.push(query);
        const text = hoisted.sqlText(query);
        const hidesTestRows = text.includes("is_test = false");
        hoisted.state.executeFiltered = hidesTestRows;
        const rows = hidesTestRows
          ? hoisted.state.executeRows.filter((row) => row.is_test !== true)
          : hoisted.state.executeRows;
        return { rows };
      },
    }),
  };
});

vi.mock("@/lib/db/write", () => ({
  getWriteDb: () => hoisted.writeDb,
  closeWriteDb: async () => undefined,
}));

vi.mock("@/lib/auth/audit", () => ({
  auditValues: (entry: Record<string, unknown>) => entry,
  writeAudit: async (entry: Record<string, unknown>) => {
    hoisted.state.auditCalls.push(entry);
    return hoisted.state.auditOk;
  },
}));

vi.mock("@/lib/auth/session", () => ({
  readShopSessionClaims: async () => hoisted.state.shopClaims,
  readShopDeviceCookie: async () => null,
  writeShopDeviceCookie: vi.fn(async () => undefined),
  clearShopSession: hoisted.clearShopSession,
  clearShopSessionCookie: hoisted.clearShopSessionCookie,
  clearShopDeviceCookie: hoisted.clearShopDeviceCookie,
  createShopSession: hoisted.createShopSession,
}));

vi.mock("@/lib/security/rate-limit", () => ({
  checkRateLimit: async () => hoisted.state.rate,
  clientIpFromHeaders: () => "203.0.113.7",
}));

import { GET as exportContactsRoute } from "@/app/api/export/contacts/route";
import { GET as shopExportContactsRoute } from "@/app/(shop)/shop/export/contacts/route";
import { logoutAction } from "@/lib/actions/auth";
import { requireStaff } from "@/lib/auth/guard";
import { getPublicSettings } from "@/lib/db/queries/public";
import { SHOP_PATH_HEADER, safeShopNext, shopLoginHref } from "@/lib/auth/next";
import { getShopCopy } from "@/lib/i18n/v2";

const ROOT = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(ROOT, relativePath), "utf8");
}

function settingsRow(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "settings-1",
    shopNameAr: "ماي لايف ماتريس",
    shopNameFr: "MyLifeMattress",
    addressAr: "الشريعة",
    addressFr: "Chéraga",
    wilaya: "الجزائر",
    phoneE164: "+213550668793",
    whatsappE164: "+213550668793",
    mapUrl: null,
    proofRating: null,
    proofCustomers: null,
    proofConfirmed: false,
    deliveryNoteAr: null,
    deliveryNoteFr: null,
    depositNoteAr: null,
    depositNoteFr: null,
    offerTitleAr: "عرض",
    offerTitleFr: "Offre",
    offerSubtitleAr: "تفاصيل",
    offerSubtitleFr: "Détails",
    offerTermsAr: "شروط",
    offerTermsFr: "Conditions",
    offerBullets: [],
    giftNameAr: "وسادة",
    giftNameFr: "Oreiller",
    giftValueDa: null,
    voucherHours: 48,
    pointsPer100Da: 1,
    referralPoints: 10,
    birthdayOfferAr: "هدية",
    birthdayOfferFr: "Cadeau",
    birthdayVoucherDays: 7,
    quietStart: 21,
    quietEnd: 9,
    templates: {},
    pinVersion: 3,
    sessionVersion: 4,
    ...extra,
  };
}

function staffRow(
  role: "owner" | "manager" | "counter",
  id = `staff-${role}`,
): Record<string, unknown> {
  return {
    id,
    name: role,
    role,
    active: true,
    deletedAt: null,
    pinVersion: 3,
    sessionVersion: 4,
  };
}

function asStaffSession(role: "owner" | "manager" | "counter", id = `staff-${role}`) {
  hoisted.state.staffRows = [staffRow(role, id)];
  hoisted.state.deviceRows = [{ id: "device-1", staffId: id, revokedAt: null }];
  hoisted.state.shopClaims = {
    kind: "staff",
    claims: {
      staffId: id,
      role,
      pinVersion: 3,
      sessionVersion: 4,
      deviceId: "device-1",
      remember: false,
    },
  };
}

beforeEach(() => {
  hoisted.state.settingsRows = [settingsRow()];
  hoisted.state.staffRows = [];
  hoisted.state.deviceRows = [];
  hoisted.state.shopClaims = null;
  hoisted.state.auditCalls = [];
  hoisted.state.auditOk = true;
  hoisted.state.setCalls = [];
  hoisted.state.updateTargets = [];
  hoisted.state.executed = [];
  hoisted.state.executeRows = [];
  hoisted.state.executeFiltered = false;
  hoisted.state.rate = { allowed: true, retryAfterSeconds: 0 };
  hoisted.state.requestHeaders = new Headers();
  hoisted.state.cookies.clear();
  hoisted.state.redirects = [];
  hoisted.clearShopSession.mockClear();
  hoisted.clearShopSessionCookie.mockClear();
  hoisted.clearShopDeviceCookie.mockClear();
  hoisted.createShopSession.mockClear();
});

/* -------------------------------------------------------------------------- */
/* 1. Secret-leak guard                                                       */
/* -------------------------------------------------------------------------- */

describe("secret leak guard (mp-review S-P2-1 / AGENTS public-settings rule)", () => {
  it("does not export any unguarded action that returns the settings row", () => {
    const authSource = source("lib/actions/auth.ts");

    // The dead action that returned the full settings row (pin_hash included)
    // became an invokable `"use server"` endpoint; it must stay deleted.
    expect(authSource).not.toContain("getLegacyOwnerSettings");
    expect(authSource).not.toMatch(/return\s+getSettingsRow\(\)/);

    // Every remaining export is either an intentionally public entry point
    // (login/join) or the self-service session/PIN actions; the only action that
    // needs a staff context calls the guard.
    const exported = [...authSource.matchAll(/export async function (\w+)/g)]
      .map((match) => match[1])
      .sort();
    expect(exported).toEqual(
      ["changePinAction", "joinAction", "lockAdminAction", "loginAction", "logoutAction"].sort(),
    );

    const changePin = authSource.slice(authSource.indexOf("export async function changePinAction"));
    expect(changePin).toContain("await requireStaff(");
  });

  it("never projects secrets into the public settings object", async () => {
    const secrets = {
      pinHash: "scrypt$32768$8$1$c2FsdA==$c2VjcmV0aGFzaA==",
      pinSalt: "c2FsdA==",
      pinVersion: 9,
      sessionVersion: 11,
      recoveryCodeHash: "recovery-hash-should-not-leak",
      staffSecret: "do-not-leak-this",
    };
    hoisted.state.settingsRows = [settingsRow(secrets)];

    const settings = await getPublicSettings();
    expect(settings).not.toBeNull();

    const serialized = JSON.stringify(settings);
    for (const value of [
      secrets.pinHash,
      secrets.pinSalt,
      secrets.recoveryCodeHash,
      secrets.staffSecret,
    ]) {
      expect(serialized).not.toContain(value);
    }
    expect(serialized).not.toContain("pinVersion");
    expect(serialized).not.toContain("sessionVersion");
    for (const key of Object.keys(settings as Record<string, unknown>)) {
      expect(key).not.toMatch(/pin|salt|hash|session|secret/i);
    }
    // The allowed public projection still carries the shop-facing values.
    expect(settings?.shopName.ar).toBe("ماي لايف ماتريس");
    expect(settings?.voucherHours).toBe(48);
  });
});

/* -------------------------------------------------------------------------- */
/* 2. Visitor CSV export                                                      */
/* -------------------------------------------------------------------------- */

describe("/api/export/contacts (mp-review B-P2-2 + QA2 cookie-path P1)", () => {
  const csvRows = [
    {
      name: "real",
      phone: "0555000000",
      locale: "ar",
      whatsapp_opt_in: true,
      stage: "new",
      created_at: "2026-12-14T10:00:00Z",
      voucher_code: "CODE1",
      title_ar: "وسادة",
      title_fr: "Oreiller",
      expires_at: "2026-12-16T10:00:00Z",
      used_at: null,
      last_outcome: null,
      is_test: false,
    },
    {
      name: "qa-test-row",
      phone: "0555999999",
      locale: "fr",
      whatsapp_opt_in: false,
      stage: "new",
      created_at: "2026-12-14T09:00:00Z",
      voucher_code: null,
      title_ar: null,
      title_fr: null,
      expires_at: null,
      used_at: null,
      last_outcome: null,
      is_test: true,
    },
  ];

  it("answers 401 without a shop session and 403 for a counter", async () => {
    const anonymous = await exportContactsRoute();
    expect(anonymous.status).toBe(401);

    asStaffSession("counter");
    const counter = await exportContactsRoute();
    expect(counter.status).toBe(403);
    // The PII query must not run for a refused role.
    expect(hoisted.state.executed).toHaveLength(0);
  });

  it("serves manager+ a CSV that excludes is_test rows and writes an audit row", async () => {
    asStaffSession("manager", "staff-manager");
    hoisted.state.executeRows = csvRows;

    const response = await exportContactsRoute();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-disposition")).toContain("attachment");

    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf]);
    const body = new TextDecoder("utf-8").decode(bytes);
    expect(body).toContain("real");
    expect(body).toContain("0555000000");
    // The query filters test rows and the response never contains one.
    expect(hoisted.state.executeFiltered).toBe(true);
    expect(body).not.toContain("qa-test-row");
    expect(body).not.toContain("0555999999");

    expect(hoisted.state.auditCalls).toHaveLength(1);
    expect(hoisted.state.auditCalls[0]).toMatchObject({
      action: "visitors.exported",
      actorStaffId: "staff-manager",
      meta: { format: "csv", scope: "all", count: 1, role: "manager" },
    });
  });

  it("fails closed when the audit row cannot be written and rate-limits", async () => {
    asStaffSession("owner");
    hoisted.state.executeRows = csvRows.slice(0, 1);
    hoisted.state.auditOk = false;
    const unaudited = await exportContactsRoute();
    expect(unaudited.status).toBe(500);

    hoisted.state.auditOk = true;
    hoisted.state.rate = { allowed: false, retryAfterSeconds: 42 };
    const limited = await exportContactsRoute();
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("42");
  });

  it("serves the same handler from the /shop cookie-path alias", async () => {
    expect(shopExportContactsRoute).toBe(exportContactsRoute);
    expect(source("app/(shop)/shop/export/contacts/route.ts")).toContain(
      'from "@/app/api/export/contacts/route"',
    );
    // The browser entry point must stay inside the `fakarni_shop` cookie path.
    expect(source("app/(shop)/shop/(protected)/more/page.tsx")).toContain(
      'href="/shop/export/contacts"',
    );
  });
});

/* -------------------------------------------------------------------------- */
/* 3. Logout                                                                  */
/* -------------------------------------------------------------------------- */

describe("logout (mp-review B-P2-5)", () => {
  it("revokes the current device, clears the session and returns to login", async () => {
    asStaffSession("counter", "staff-counter");

    await expect(logoutAction()).rejects.toThrow("NEXT_REDIRECT:/shop/login");

    const revoke = hoisted.state.setCalls.find((values) => values.revokedAt instanceof Date);
    expect(revoke, "logout must set staff_devices.revoked_at").toBeDefined();
    expect(hoisted.state.auditCalls).toEqual([
      expect.objectContaining({ action: "staff.logout", actorStaffId: "staff-counter" }),
    ]);
    expect(hoisted.clearShopSession).toHaveBeenCalledTimes(1);
    expect(hoisted.clearShopDeviceCookie).toHaveBeenCalledTimes(1);
    expect(hoisted.state.redirects).toContain("/shop/login");
  });

  it("still clears the session when there is no staff claim", async () => {
    hoisted.state.shopClaims = null;
    await expect(logoutAction()).rejects.toThrow("NEXT_REDIRECT:/shop/login");
    expect(hoisted.state.setCalls).toHaveLength(0);
    expect(hoisted.clearShopSession).toHaveBeenCalledTimes(1);
  });

  it("renders a logout row in More for every role", () => {
    const more = source("app/(shop)/shop/(protected)/more/page.tsx");
    expect(more).toContain("logoutAction");
    expect(more).toContain("copy.shop.more.logout");
    expect(more).toContain("copy.shop.more.logoutHint");
    // Not owner-gated: the counter on the shared phone must be able to revoke.
    expect(more).not.toMatch(/isOwner \?[\s\S]{0,200}logoutAction/);
    const copy = getShopCopy("ar");
    expect(copy.shop.more.logout.trim().length).toBeGreaterThan(0);
    expect(copy.shop.more.logoutHint.trim().length).toBeGreaterThan(0);
  });
});

/* -------------------------------------------------------------------------- */
/* 4. Security page + honest recovery copy                                    */
/* -------------------------------------------------------------------------- */

describe("/shop/settings/security (QA-RUN-2 A7 + mp-review B-P2-1)", () => {
  it("renders the change-PIN form behind the owner guard", () => {
    const page = source("app/(shop)/shop/(protected)/settings/security/page.tsx");
    expect(page).toContain("<SettingsSecurityForm");
    expect(page).toContain('requireStaffPage("owner")');
    // The 500 seen in QA-RUN-2 was a stale-build artefact; these are the form
    // inputs the page must render after the fix.
    const form = source("components/owner/settings-security.tsx");
    for (const field of ["currentPin", "newPin", "confirmPin"]) {
      expect(form).toContain(`"${field}"`);
    }
    expect(form).toContain("name={name}");
    expect(form).toContain("changePinAction");
  });

  it("states the shipped operator recovery path, never a printable code", () => {
    const ar = getShopCopy("ar").settings.security;
    const fr = getShopCopy("fr").settings.security;
    expect(ar.recoveryHint).not.toMatch(/اطبع|اطبعو|اطبع الكود/i);
    expect(fr.recoveryHint).not.toMatch(/imprimez|imprimer/i);
    expect(ar.recoveryHint).toContain("الدعم");
    expect(fr.recoveryHint).toContain("support");
    expect(ar.recoveryHint).toContain("ما كانش");
    expect(fr.recoveryHint).toContain("Aucun");
    // The form hint must not contradict the recovery section.
    expect(ar.hint).toContain("الدعم");
    expect(fr.hint).toContain("support");
    // The runbook documents the shipped CLI path this copy points at.
    const runbook = source("docs/runbook.md");
    expect(runbook).toContain("pnpm staff:recover");
    expect(runbook).toContain("SHOP_RECOVERY_KEY");
  });
});

/* -------------------------------------------------------------------------- */
/* 5. Deep-link preservation + cron cadence                                   */
/* -------------------------------------------------------------------------- */

describe("deep links through the PIN wall (QA2 P2)", () => {
  it("keeps a safe shop target and rejects anything else", () => {
    expect(shopLoginHref(null)).toBe("/shop/login");
    expect(shopLoginHref("/shop")).toBe("/shop/login");
    expect(shopLoginHref("/shop/messages?tab=all")).toBe(
      `/shop/login?next=${encodeURIComponent("/shop/messages?tab=all")}`,
    );
    for (const evil of [
      "https://evil.example/shop",
      "//evil.example",
      "/ar/admin",
      "/shop/../api/export/contacts",
      "\\shop\\messages",
    ]) {
      expect(safeShopNext(evil)).toBe("/shop");
      expect(shopLoginHref(evil)).toBe("/shop/login");
    }
  });

  it("redirects an unauthenticated deep link with ?next= from the proxy header", async () => {
    hoisted.state.requestHeaders = new Headers({
      [SHOP_PATH_HEADER]: "/shop/messages?tab=all",
    });
    await expect(requireStaff()).rejects.toThrow(
      `NEXT_REDIRECT:/shop/login?next=${encodeURIComponent("/shop/messages?tab=all")}`,
    );
  });

  it("stamps /shop paths in the proxy and reads them in the guard", () => {
    const proxy = source("proxy.ts");
    expect(proxy).toContain('"/shop/:path*"');
    expect(proxy).toContain("SHOP_PATH_HEADER");
    expect(proxy).toContain("requestHeaders.set(SHOP_PATH_HEADER");
    const guard = source("lib/auth/guard.ts");
    expect(guard).toContain("requestHeaders.get(SHOP_PATH_HEADER)");
    expect(guard).toContain("shopLoginHref");
  });
});

describe("cron cadence (mp-review B-P2-3)", () => {
  it("runs every 5 minutes and the runbook matches it", () => {
    const workflow = source(".github/workflows/cron.yml");
    expect(workflow).toMatch(/cron: "\*\/5 \* \* \* \*"/);
    expect(workflow).not.toMatch(/cron: "\*\/30 \* \* \* \*"/);
    expect(workflow).toContain("/api/cron/run");

    const runbook = source("docs/runbook.md");
    expect(runbook).toContain("every 5 minutes");
    expect(runbook).toContain("Neon Free compute");
    // The documented fallback keeps the next operator honest.
    expect(runbook).toContain('cron: "*/30 * * * *"');
  });
});

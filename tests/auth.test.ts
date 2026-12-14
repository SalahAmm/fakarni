import { describe, expect, it } from "vitest";
import { SignJWT } from "jose";

import {
  ASSIGNABLE_STAFF_ROLES,
  STAFF_ROLE_RANK,
  authorizeStaffRole,
  can,
  capabilitiesOf,
  isAssignableStaffRole,
  isStaffRole,
  normalizeRequiredRole,
  roleAtLeast,
  staffRoles,
  type StaffCapability,
  type StaffRole,
} from "@/lib/auth/roles";
import {
  isLoginPinLengthAllowed,
  isSixDigitPin,
  isValidPinFormat,
  isWeakPin,
  pinSaltFromHash,
  pinWarning,
  validateNewPin,
  validateNewPinConfirmation,
} from "@/lib/auth/pin-policy";
import {
  evaluateLegacySession,
  evaluateStaffSession,
  type StaffClaimsLike,
  type StaffRowLike,
} from "@/lib/auth/session-state";
import {
  FOUNDING_OWNER_NAME,
  foundingOwnerValues,
  legacyMigrationVersions,
} from "@/lib/auth/legacy";
import {
  INVITE_TTL_MS,
  equalInviteHashes,
  generateInviteCode,
  inviteCodeHash,
  inviteExpiryFrom,
  inviteSharePath,
  inviteStatus,
  normalizeInviteCode,
} from "@/lib/auth/invites";
import { safeShopNext } from "@/lib/auth/next";
import {
  SHOP_REMEMBER_TTL_SECONDS,
  SHOP_SESSION_TTL_SECONDS,
  shopSessionMaxAge,
  readShopTokenClaims,
  signStaffSessionToken,
  verifyLegacyAdminToken,
  verifyLegacyShopToken,
  verifyStaffSessionToken,
} from "@/lib/auth/session-claims";
import { deviceKind, deviceLabel } from "@/lib/auth/devices";

const SECRET = "test-session-secret-0123456789abcdef";
const OTHER_SECRET = "another-secret-0123456789abcdefghij";

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

function staffRow(overrides: Partial<StaffRowLike> = {}): StaffRowLike {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    role: "owner",
    active: true,
    deletedAt: null,
    pinVersion: 1,
    sessionVersion: 1,
    ...overrides,
  };
}

function staffClaims(overrides: Partial<StaffClaimsLike> = {}): StaffClaimsLike {
  return {
    staffId: "11111111-1111-4111-8111-111111111111",
    role: "owner",
    pinVersion: 1,
    sessionVersion: 1,
    deviceId: "22222222-2222-4222-8222-222222222222",
    ...overrides,
  };
}

function deviceRow(overrides: Partial<{ id: string; staffId: string; revokedAt: Date | null }> = {}) {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    staffId: "11111111-1111-4111-8111-111111111111",
    revokedAt: null,
    ...overrides,
  };
}

describe("role hierarchy", () => {
  it("ranks counter < manager < owner and enforces owner >= manager >= counter", () => {
    expect(STAFF_ROLE_RANK.counter).toBeLessThan(STAFF_ROLE_RANK.manager);
    expect(STAFF_ROLE_RANK.manager).toBeLessThan(STAFF_ROLE_RANK.owner);
    expect(roleAtLeast("owner", "owner")).toBe(true);
    expect(roleAtLeast("manager", "owner")).toBe(false);
    expect(roleAtLeast("manager", "counter")).toBe(true);
    expect(roleAtLeast("counter", "manager")).toBe(false);
    expect(roleAtLeast("counter", "counter")).toBe(true);
  });

  it("allows the legacy 4–6 digit verification only for the owner", () => {
    expect(isLoginPinLengthAllowed("owner", "1234")).toBe(true);
    expect(isLoginPinLengthAllowed("owner", "123456")).toBe(true);
    expect(isLoginPinLengthAllowed("manager", "1234")).toBe(false);
    expect(isLoginPinLengthAllowed("counter", "12345")).toBe(false);
    expect(isLoginPinLengthAllowed("counter", "123456")).toBe(true);
    expect(isLoginPinLengthAllowed("owner", "12")).toBe(false);
  });

  it("validates role strings and assignable roles", () => {
    for (const role of staffRoles) expect(isStaffRole(role)).toBe(true);
    expect(isStaffRole("admin")).toBe(false);
    expect(isStaffRole(undefined)).toBe(false);
    expect(isAssignableStaffRole("manager")).toBe(true);
    expect(isAssignableStaffRole("owner")).toBe(false);
    expect([...ASSIGNABLE_STAFF_ROLES]).toEqual(["counter", "manager"]);
  });

  it("authorizes only when the actual role is at least the required one", () => {
    const roles: StaffRole[] = ["counter", "manager", "owner"];
    for (const actual of roles) {
      for (const required of roles) {
        const result = authorizeStaffRole(actual, required);
        expect(result.ok).toBe(roleAtLeast(actual, required));
        if (!result.ok) {
          expect(result.reason).toBe("forbidden");
          expect(result.actual).toBe(actual);
          expect(result.required).toBe(required);
        }
      }
    }
    // A counter can never reach an owner capability.
    expect(authorizeStaffRole("counter", "owner").ok).toBe(false);
    expect(authorizeStaffRole("manager", "owner").ok).toBe(false);
    expect(authorizeStaffRole("owner", "counter").ok).toBe(true);
  });

  it("normalizes any-of role lists to the lowest required role", () => {
    expect(normalizeRequiredRole("owner")).toBe("owner");
    expect(normalizeRequiredRole(["owner", "manager"])).toBe("manager");
    expect(normalizeRequiredRole(["owner", "counter"])).toBe("counter");
    // Fail closed on an empty/unknown list: only an owner passes.
    expect(normalizeRequiredRole([])).toBe("owner");
    expect(normalizeRequiredRole(["admin" as StaffRole])).toBe("owner");
  });

  it("encodes the ADR 0010 capability matrix for every role", () => {
    const expected: Record<StaffRole, StaffCapability[]> = {
      counter: [
        "today.read",
        "scan.use",
        "visitors.read",
        "visitors.create",
        "outcomes.write",
        "promises.write",
        "queue.contact",
      ],
      manager: [
        "today.read",
        "scan.use",
        "visitors.read",
        "visitors.create",
        "outcomes.write",
        "promises.write",
        "queue.contact",
        "filters.use",
        "segments.manage",
        "bulk.send",
        "campaigns.manage",
        "automations.manage",
        "templates.manage",
        "poster.print",
        "visitors.export",
        "insights.read",
      ],
      owner: [...capabilitiesOf("owner")],
    };
    for (const role of staffRoles) {
      expect(capabilitiesOf(role).sort()).toEqual([...expected[role]].sort());
    }
    // Owner-only surfaces are exactly the ones the deck reserves for the owner.
    for (const capability of [
      "settings.shop",
      "settings.messaging",
      "team.manage",
      "devices.manage",
      "staff.resetPin",
      "data.delete",
      "data.export",
      "cloud.manage",
      "killSwitch.toggle",
    ] as StaffCapability[]) {
      expect(can("manager", capability)).toBe(false);
      expect(can("counter", capability)).toBe(false);
      expect(can("owner", capability)).toBe(true);
    }
    // Manager gets messaging/filters/export; counter does not.
    for (const capability of [
      "filters.use",
      "bulk.send",
      "campaigns.manage",
      "visitors.export",
    ] as StaffCapability[]) {
      expect(can("counter", capability)).toBe(false);
      expect(can("manager", capability)).toBe(true);
    }
    // Every counter capability is a manager capability (inheritance).
    for (const capability of capabilitiesOf("counter")) {
      expect(can("manager", capability)).toBe(true);
      expect(can("owner", capability)).toBe(true);
    }
  });
});

describe("PIN policy", () => {
  it("verifies the legacy 4–6 digit form but only writes 6 digits", () => {
    expect(isValidPinFormat("1234")).toBe(true);
    expect(isValidPinFormat("123456")).toBe(true);
    expect(isValidPinFormat("123")).toBe(false);
    expect(isValidPinFormat("1234567")).toBe(false);
    expect(isSixDigitPin("1234")).toBe(false);
    expect(isSixDigitPin("654321")).toBe(true);
  });

  it("rejects trivial new PINs without breaking legacy verification", () => {
    expect(isWeakPin("000000")).toBe(true);
    expect(isWeakPin("111111")).toBe(true);
    expect(isWeakPin("123456")).toBe(true);
    expect(isWeakPin("1234")).toBe(false); // weak only applies to new 6-digit PINs
    expect(validateNewPin("123456")).toEqual({ ok: false, error: "pin_weak" });
    expect(validateNewPin("1234")).toEqual({ ok: false, error: "pin_format" });
    expect(validateNewPin("482913")).toEqual({ ok: true, pin: "482913" });
    expect(validateNewPinConfirmation("482913", "482913").ok).toBe(true);
    expect(validateNewPinConfirmation("482913", "482914")).toEqual({
      ok: false,
      error: "pin_mismatch",
    });
  });

  it("keeps the legacy warning helper consistent", () => {
    expect(pinWarning("1234")).toBe("pin_short");
    expect(pinWarning("000000")).toBe("pin_repeated");
    expect(pinWarning("123456")).toBe("pin_common");
    expect(pinWarning("482913")).toBeNull();
  });

  it("extracts the scrypt salt segment for staff.pin_salt", () => {
    expect(
      pinSaltFromHash("scrypt$32768$8$1$c2FsdA==$aGFzaA=="),
    ).toBe("c2FsdA==");
    expect(pinSaltFromHash("not-a-hash")).toBe("");
  });
});

describe("staff session validation (version bumps, device revoke, role change)", () => {
  it("accepts a live session", () => {
    expect(
      evaluateStaffSession({
        claims: staffClaims(),
        staff: staffRow(),
        device: deviceRow(),
      }),
    ).toEqual({ ok: true, role: "owner" });
  });

  it("invalidates on pin_version or session_version bumps", () => {
    expect(
      evaluateStaffSession({
        claims: staffClaims(),
        staff: staffRow({ pinVersion: 2 }),
        device: deviceRow(),
      }),
    ).toEqual({ ok: false, reason: "pin_version_mismatch" });
    expect(
      evaluateStaffSession({
        claims: staffClaims(),
        staff: staffRow({ sessionVersion: 2 }),
        device: deviceRow(),
      }),
    ).toEqual({ ok: false, reason: "session_version_mismatch" });
  });

  it("invalidates a revoked device", () => {
    expect(
      evaluateStaffSession({
        claims: staffClaims(),
        staff: staffRow(),
        device: deviceRow({ revokedAt: new Date() }),
      }),
    ).toEqual({ ok: false, reason: "device_revoked" });
    expect(
      evaluateStaffSession({
        claims: staffClaims(),
        staff: staffRow(),
        device: null,
      }),
    ).toEqual({ ok: false, reason: "device_missing" });
  });

  it("invalidates on deactivation, deletion or a role change", () => {
    expect(
      evaluateStaffSession({
        claims: staffClaims(),
        staff: staffRow({ active: false }),
        device: deviceRow(),
      }),
    ).toEqual({ ok: false, reason: "staff_inactive" });
    expect(
      evaluateStaffSession({
        claims: staffClaims(),
        staff: staffRow({ deletedAt: new Date() }),
        device: deviceRow(),
      }),
    ).toEqual({ ok: false, reason: "staff_deleted" });
    expect(
      evaluateStaffSession({
        claims: staffClaims(),
        staff: staffRow({ role: "counter" }),
        device: deviceRow(),
      }),
    ).toEqual({ ok: false, reason: "role_changed" });
    expect(
      evaluateStaffSession({
        claims: staffClaims({ staffId: "33333333-3333-4333-8333-333333333333" }),
        staff: staffRow(),
        device: deviceRow(),
      }),
    ).toEqual({ ok: false, reason: "staff_mismatch" });
  });

  it("never trusts the legacy cookie after migration", () => {
    expect(
      evaluateLegacySession({
        claims: { pinVersion: 1, sessionVersion: 3 },
        settings: { pinVersion: 1, sessionVersion: 3 },
        staffRowsExist: false,
      }),
    ).toEqual({ ok: true });
    expect(
      evaluateLegacySession({
        claims: { pinVersion: 1, sessionVersion: 3 },
        settings: { pinVersion: 1, sessionVersion: 3 },
        staffRowsExist: true,
      }),
    ).toEqual({ ok: false, reason: "already_migrated" });
    expect(
      evaluateLegacySession({
        claims: { pinVersion: 1, sessionVersion: 2 },
        settings: { pinVersion: 1, sessionVersion: 3 },
        staffRowsExist: false,
      }),
    ).toEqual({ ok: false, reason: "versions_mismatch" });
    expect(
      evaluateLegacySession({
        claims: { pinVersion: 1, sessionVersion: 3 },
        settings: { pinVersion: 2, sessionVersion: 3 },
        staffRowsExist: false,
      }),
    ).toEqual({ ok: false, reason: "versions_mismatch" });
  });
});

describe("legacy owner migration", () => {
  const settingsRow = {
    pinHash: "scrypt$32768$8$1$c2FsdA==$aGFzaA==",
    pinVersion: 4,
    sessionVersion: 7,
  };

  it("creates the founding Owner from settings.pin_hash and versions", () => {
    const values = foundingOwnerValues(settingsRow);
    expect(values).toMatchObject({
      name: FOUNDING_OWNER_NAME,
      role: "owner",
      pinHash: settingsRow.pinHash,
      pinSalt: "c2FsdA==",
      pinVersion: 4,
      sessionVersion: 7,
      active: true,
      locale: "ar",
    });
  });

  it("is idempotent by construction: same input, same values", () => {
    expect(foundingOwnerValues(settingsRow)).toEqual(foundingOwnerValues(settingsRow));
  });

  it("bumps the settings session version once at cutover and mirrors it on the Owner", () => {
    expect(legacyMigrationVersions(settingsRow)).toEqual({
      settingsSessionVersion: 8,
      ownerSessionVersion: 8,
    });
    expect(legacyMigrationVersions({ ...settingsRow, sessionVersion: 0 })).toEqual({
      settingsSessionVersion: 2,
      ownerSessionVersion: 2,
    });
  });

  it("refuses to migrate without a legacy PIN hash", () => {
    expect(() => foundingOwnerValues({ ...settingsRow, pinHash: "" })).toThrow(
      /pinHash/,
    );
  });
});

describe("invites (expiry and replay)", () => {
  const now = new Date("2026-12-14T10:00:00Z");

  it("is usable only inside the 24h window", () => {
    const expiresAt = inviteExpiryFrom(now);
    expect(expiresAt.getTime() - now.getTime()).toBe(INVITE_TTL_MS);
    expect(inviteStatus({ usedAt: null, expiresAt }, now)).toBe("usable");
    expect(inviteStatus({ usedAt: null, expiresAt }, new Date(expiresAt.getTime() - 1))).toBe(
      "usable",
    );
    // Exactly at expiry the invite is closed.
    expect(inviteStatus({ usedAt: null, expiresAt }, expiresAt)).toBe("expired");
    expect(inviteStatus({ usedAt: null, expiresAt }, new Date(expiresAt.getTime() + 1))).toBe(
      "expired",
    );
  });

  it("blocks replay of a used invite, even after expiry", () => {
    const expiresAt = inviteExpiryFrom(now);
    const usedAt = new Date(now.getTime() + 60_000);
    expect(inviteStatus({ usedAt, expiresAt }, now)).toBe("used");
    expect(
      inviteStatus({ usedAt, expiresAt }, new Date(expiresAt.getTime() + 60_000)),
    ).toBe("used");
  });

  it("generates and normalizes six-digit codes", () => {
    for (let index = 0; index < 50; index += 1) {
      expect(generateInviteCode()).toMatch(/^\d{6}$/);
    }
    expect(normalizeInviteCode(" 123 456 ")).toBe("123456");
    expect(normalizeInviteCode("123-456")).toBe("123456");
    expect(normalizeInviteCode("12345")).toBeNull();
    expect(normalizeInviteCode("abcdef")).toBeNull();
    expect(normalizeInviteCode(null)).toBeNull();
  });

  it("hashes deterministically, secret-bound and lookup-safe", () => {
    const code = "482913";
    const hash = inviteCodeHash(code, SECRET);
    expect(hash).toBe(inviteCodeHash(code, SECRET));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toBe(inviteCodeHash(code, OTHER_SECRET));
    expect(equalInviteHashes(hash, inviteCodeHash(code, SECRET))).toBe(true);
    expect(equalInviteHashes(hash, inviteCodeHash("482914", SECRET))).toBe(false);
    expect(() => inviteCodeHash(code, "short")).toThrow(/32/);
  });

  it("builds the shop-local share path", () => {
    expect(inviteSharePath("482913")).toBe("/shop/join?code=482913");
  });
});

describe("shop session claims", () => {
  const claims = {
    staffId: "11111111-1111-4111-8111-111111111111",
    role: "manager" as const,
    pinVersion: 3,
    sessionVersion: 5,
    deviceId: "22222222-2222-4222-8222-222222222222",
    remember: true,
  };

  it("round-trips a staff token with sub/role/pv/sv/sid", async () => {
    const token = await signStaffSessionToken(claims, SECRET, 3600);
    const verified = await verifyStaffSessionToken(token, SECRET);
    expect(verified).toEqual(claims);
    expect(await verifyStaffSessionToken(token, OTHER_SECRET)).toBeNull();
  });

  it("rejects a tampered token and a non-shop audience", async () => {
    const token = await signStaffSessionToken(claims, SECRET, 3600);
    expect(await verifyStaffSessionToken(`${token}x`, SECRET)).toBeNull();

    const adminToken = await new SignJWT({ role: "admin", pv: 1, sv: 1 })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("fakarni")
      .setAudience("fakarni-admin")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(secretKey(SECRET));
    expect(await verifyStaffSessionToken(adminToken, SECRET)).toBeNull();
    expect(await verifyLegacyShopToken(adminToken, SECRET)).toBeNull();
  });

  it("reads the legacy admin and legacy shop cookies for one release", async () => {
    const adminToken = await new SignJWT({ role: "admin", pv: 1, sv: 2 })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("fakarni")
      .setAudience("fakarni-admin")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(secretKey(SECRET));
    expect(await verifyLegacyAdminToken(adminToken, SECRET)).toEqual({
      pinVersion: 1,
      sessionVersion: 2,
      source: "admin",
    });
    expect(await verifyStaffSessionToken(adminToken, SECRET)).toBeNull();

    const legacyShopToken = await new SignJWT({ role: "owner", pv: 1, sv: 2 })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("fakarni")
      .setAudience("fakarni-shop")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(secretKey(SECRET));
    expect(await verifyLegacyShopToken(legacyShopToken, SECRET)).toEqual({
      pinVersion: 1,
      sessionVersion: 2,
      source: "shop",
    });
    expect(await readShopTokenClaims(legacyShopToken, SECRET)).toEqual({
      kind: "legacy",
      claims: { pinVersion: 1, sessionVersion: 2, source: "shop" },
    });

    const staffToken = await signStaffSessionToken(claims, SECRET, 3600);
    expect((await readShopTokenClaims(staffToken, SECRET))?.kind).toBe("staff");
  });

  it("uses 12h / 7d lifetimes", () => {
    expect(shopSessionMaxAge(false)).toBe(SHOP_SESSION_TTL_SECONDS);
    expect(shopSessionMaxAge(true)).toBe(SHOP_REMEMBER_TTL_SECONDS);
    expect(SHOP_SESSION_TTL_SECONDS).toBe(12 * 60 * 60);
    expect(SHOP_REMEMBER_TTL_SECONDS).toBe(7 * 24 * 60 * 60);
  });
});

describe("next-path sanitizer", () => {
  it("keeps only shop-local absolute paths", () => {
    expect(safeShopNext(null)).toBe("/shop");
    expect(safeShopNext(undefined)).toBe("/shop");
    expect(safeShopNext("")).toBe("/shop");
    expect(safeShopNext("/shop")).toBe("/shop");
    expect(safeShopNext("/shop/team")).toBe("/shop/team");
    expect(safeShopNext("/shop/team?filter=all")).toBe("/shop/team?filter=all");
  });

  it("rejects open redirects, cross-app paths and locale/admin leftovers", () => {
    for (const unsafe of [
      "https://evil.example/shop",
      "//evil.example/shop",
      "/shop\\team",
      "/ar/admin",
      "/fr/admin/visitors",
      "/admin",
      "/ar/claim",
      "javascript:alert(1)",
      "shop/team",
    ]) {
      expect(safeShopNext(unsafe)).toBe("/shop");
    }
  });
});

describe("device labels", () => {
  it("labels phones vs desktops with the Algiers date", () => {
    const now = new Date("2026-12-14T10:00:00Z");
    expect(deviceKind("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)")).toBe("phone");
    expect(deviceKind("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("desktop");
    expect(deviceKind(null)).toBe("phone");
    expect(deviceLabel("iPhone", "ar", now)).toBe("هاتف 2026-12-14");
    expect(deviceLabel("Windows", "fr", now)).toBe("Ordinateur 2026-12-14");
  });
});

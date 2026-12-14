import { describe, expect, it } from "vitest";

import { displayCustomerName, normalizeClaimName } from "@/lib/domain/customer-name";
import {
  clampPushInstant,
  clampShopInstant,
  decideChannel,
  hasWhatsappConsent,
  nextRetryAt,
  outboxIdempotencyKey,
  promiseReminderPlanSubjectKey,
  voucherExpirySubjectKey,
  voucherFinalSubjectKey,
  voucherReminderTimes,
  withinVoucherTouchCap,
} from "@/lib/domain/reminders";
import { isPromiseReminderDueLate } from "@/lib/domain/promises";

describe("claim name normalization (phone-first)", () => {
  it("stores null for blank or 1-char names", () => {
    expect(normalizeClaimName("")).toBeNull();
    expect(normalizeClaimName("  ")).toBeNull();
    expect(normalizeClaimName("أ")).toBeNull();
    expect(normalizeClaimName(null)).toBeNull();
  });

  it("trims and truncates long names", () => {
    expect(normalizeClaimName("  أمين  ")).toBe("أمين");
    expect(normalizeClaimName("x".repeat(100))?.length).toBe(80);
  });

  it("renders the unnamed fallback in both locales", () => {
    expect(displayCustomerName(null, "ar")).toBe("زائر");
    expect(displayCustomerName("", "fr")).toBe("Visiteur");
    expect(displayCustomerName(" أمين ", "ar")).toBe("أمين");
  });
});

describe("voucher reminder times", () => {
  const expires = new Date("2026-12-20T12:00:00.000Z");

  it("schedules T-12h push and T-6h final inside the safety margin", () => {
    const times = voucherReminderTimes({ expiresAt: expires, now: new Date("2026-12-18T00:00:00.000Z") });
    expect(times).not.toBeNull();
    expect(times!.expiryDueAt.toISOString()).toBe("2026-12-20T00:00:00.000Z");
    expect(times!.finalDueAt.toISOString()).toBe("2026-12-20T06:00:00.000Z");
    expect(times!.planExpiresAt.toISOString()).toBe("2026-12-20T11:30:00.000Z");
    expect(times!.expiryAllowedUntil.toISOString()).toBe("2026-12-20T11:00:00.000Z");
  });

  it("returns null inside the 30-minute safety margin", () => {
    expect(
      voucherReminderTimes({ expiresAt: expires, now: new Date("2026-12-20T11:45:00.000Z") }),
    ).toBeNull();
  });

  it("clamps a late materialization to now instead of the past", () => {
    const times = voucherReminderTimes({ expiresAt: expires, now: new Date("2026-12-20T08:00:00.000Z") });
    expect(times!.expiryDueAt.toISOString()).toBe("2026-12-20T08:00:00.000Z");
  });
});

describe("quiet-hours push clamp (Africa/Algiers)", () => {
  it("shifts a 22:00 Algiers instant to 09:00 next day", () => {
    // 22:00 Algiers = 21:00Z (UTC+1)
    const clamp = clampPushInstant({
      instant: new Date("2026-12-20T21:00:00.000Z"),
      quietStart: 21,
      quietEnd: 9,
      expiryAllowedUntil: new Date("2026-12-22T00:00:00.000Z"),
    });
    expect(clamp.allowed).toBe(true);
    if (clamp.allowed) expect(clamp.at.toISOString()).toBe("2026-12-21T08:00:00.000Z");
  });

  it("refuses the shift when it lands after the expiry margin", () => {
    const clamp = clampPushInstant({
      instant: new Date("2026-12-20T21:00:00.000Z"),
      quietStart: 21,
      quietEnd: 9,
      expiryAllowedUntil: new Date("2026-12-20T22:00:00.000Z"),
    });
    expect(clamp.allowed).toBe(false);
  });
});

describe("shop-hours clamp for manual WhatsApp tasks", () => {
  it("defers a 07:30 Algiers instant to 09:00 the same day", () => {
    const clamp = clampShopInstant({
      instant: new Date("2026-12-20T06:30:00.000Z"),
      now: new Date("2026-12-20T06:30:00.000Z"),
      openTime: "09:00",
      closeTime: "19:00",
      deadline: new Date("2026-12-21T00:00:00.000Z"),
    });
    expect(clamp.allowed).toBe(true);
    if (clamp.allowed) expect(clamp.at.toISOString()).toBe("2026-12-20T08:00:00.000Z");
  });

  it("refuses when the next open is past the plan deadline", () => {
    const clamp = clampShopInstant({
      instant: new Date("2026-12-20T20:00:00.000Z"),
      now: new Date("2026-12-20T20:00:00.000Z"),
      openTime: "09:00",
      closeTime: "19:00",
      deadline: new Date("2026-12-20T21:00:00.000Z"),
    });
    expect(clamp.allowed).toBe(false);
  });
});

describe("channel decision (no Cloud — manual WhatsApp only)", () => {
  it("expiry prefers push, falls back to manual WhatsApp", () => {
    expect(decideChannel("voucher_expiry", { pushOk: true, whatsappOk: true }).channel).toBe("push");
    expect(decideChannel("voucher_expiry", { pushOk: false, whatsappOk: true }).channel).toBe(
      "whatsapp_manual",
    );
    expect(decideChannel("voucher_expiry", { pushOk: false, whatsappOk: false }).channel).toBeNull();
  });

  it("final is manual WhatsApp only", () => {
    expect(decideChannel("voucher_final", { pushOk: true, whatsappOk: true }).channel).toBe(
      "whatsapp_manual",
    );
    expect(decideChannel("voucher_final", { pushOk: true, whatsappOk: false }).channel).toBeNull();
  });

  it("whatsapp consent dies on a later opt-out", () => {
    const t0 = new Date("2026-12-01T10:00:00.000Z");
    const t1 = new Date("2026-12-02T10:00:00.000Z");
    expect(hasWhatsappConsent({ whatsappOptIn: true, whatsappOptInAt: t1, whatsappOptOutAt: t0 })).toBe(true);
    expect(hasWhatsappConsent({ whatsappOptIn: true, whatsappOptInAt: t0, whatsappOptOutAt: t1 })).toBe(false);
    expect(hasWhatsappConsent({ whatsappOptIn: false, whatsappOptInAt: t1 })).toBe(false);
  });
});

describe("promise late catch-up and keys", () => {
  it("keeps a quiet-deferred reminder alive until 10 minutes before the slot", () => {
    const slot = new Date("2026-12-20T16:00:00.000Z"); // 17:00 Algiers
    expect(isPromiseReminderDueLate(slot, new Date("2026-12-20T15:00:00.000Z"), 60)).toBe(true);
    expect(isPromiseReminderDueLate(slot, new Date("2026-12-20T15:55:00.000Z"), 60)).toBe(false);
    expect(isPromiseReminderDueLate(slot, new Date("2026-12-20T14:00:00.000Z"), 60)).toBe(false);
  });

  it("subject keys are stable fences", () => {
    expect(voucherExpirySubjectKey("v1")).toBe("voucher:v1:expiry:v1");
    expect(voucherFinalSubjectKey("v1")).toBe("voucher:v1:final:v1");
    expect(promiseReminderPlanSubjectKey("p1")).toBe("promise:p1:reminder:v1");
    expect(outboxIdempotencyKey("plan1")).toBe("outbox:plan1:manual:v1");
  });

  it("retry ladder caps at the plan expiry and touches cap at 2", () => {
    const now = new Date("2026-12-20T10:00:00.000Z");
    expect(nextRetryAt(now, 1, new Date("2026-12-20T12:00:00.000Z"))?.toISOString()).toBe(
      "2026-12-20T10:01:00.000Z",
    );
    expect(nextRetryAt(now, 3, new Date("2026-12-20T10:05:00.000Z"))).toBeNull();
    expect(withinVoucherTouchCap(1)).toBe(true);
    expect(withinVoucherTouchCap(2)).toBe(false);
  });
});

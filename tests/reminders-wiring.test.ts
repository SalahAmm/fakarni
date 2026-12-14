import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

// `plans.ts` is a server module; the pure plan builders can still be exercised
// in the node test environment by neutralising the `server-only` guard.
vi.mock("server-only", () => ({}));

import {
  insertPromiseReminderPlan,
  insertVoucherReminderPlans,
  type PlanExecutor,
} from "@/lib/notifications/plans";
import { canTransitionOutbox, WHATSAPP_CLAIM_MINUTES } from "@/lib/domain/reminders";
import {
  isWhatsappStopText,
  nextConsentVersion,
  pushConsentPatch,
  whatsappConsentPatch,
} from "@/lib/domain/consent";
import { verifyWebhookToken, verifyWhatsAppSignature } from "@/lib/security/whatsapp-signature";

/**
 * Minimal in-memory `PlanExecutor`.
 *
 * The two plan builders only use `insert(table).values(...)
 * .onConflictDoNothing(...).returning(...)`; the fake captures exactly what
 * would be written so the claim→plans wiring is asserted without a database.
 */
function fakeExecutor() {
  const inserted: Array<Record<string, unknown>> = [];
  const executor = {
    insert: () => ({
      values: (values: Record<string, unknown> | Array<Record<string, unknown>>) => {
        const rows = Array.isArray(values) ? values : [values];
        inserted.push(...rows);
        const returning = async () =>
          rows.map((_, index) => ({ id: `plan-${inserted.length}-${index}` }));
        return {
          onConflictDoNothing: () => ({ returning }),
          returning,
        };
      },
    }),
    update: () => {
      throw new Error("update not expected");
    },
    select: () => {
      throw new Error("select not expected");
    },
    execute: async () => ({ rows: [] }),
  };
  return { executor: executor as unknown as PlanExecutor, inserted };
}

const shop = {
  shopNameAr: "ماي لايف ماتريس",
  shopNameFr: "MyLifeMattress",
  giftNameAr: "وسادة نوم",
  giftNameFr: "Oreiller",
};

describe("claim → reminder plans wiring", () => {
  it("creates exactly the two voucher plans with versioned subject keys", async () => {
    const { executor, inserted } = fakeExecutor();
    const now = new Date("2026-12-10T10:00:00+01:00");
    const expiresAt = new Date("2026-12-12T10:00:00+01:00");

    const count = await insertVoucherReminderPlans(executor, {
      customerId: "c1",
      voucherId: "v1",
      customerName: "أمينة",
      expiresAt,
      shop,
      leadHours: 12,
      finalHours: 6,
      now,
    });

    expect(count).toBe(2);
    expect(inserted).toHaveLength(2);
    const [expiry, final] = inserted;
    expect(expiry?.subjectKey).toBe("voucher:v1:expiry:v1");
    expect(final?.subjectKey).toBe("voucher:v1:final:v1");
    expect(expiry?.kind).toBe("voucher_expiry");
    expect(final?.kind).toBe("voucher_final");
    expect(expiry?.status).toBe("scheduled");
    expect(final?.status).toBe("scheduled");
    // T−12h / T−6h, and both die 30 minutes before the gift.
    expect((expiry?.dueAt as Date).toISOString()).toBe("2026-12-11T21:00:00.000Z");
    expect((final?.dueAt as Date).toISOString()).toBe("2026-12-12T03:00:00.000Z");
    expect((expiry?.expiresAt as Date).toISOString()).toBe("2026-12-12T08:30:00.000Z");
    // The placeholder map is a snapshot of the moment at claim time.
    expect((expiry?.vars as Record<string, string>).name).toBe("أمينة");
    expect((expiry?.vars as Record<string, string>).shopAr).toContain("ماي لايف");
  });

  it("writes nothing when the gift is inside the 30-minute safety margin", async () => {
    const { executor, inserted } = fakeExecutor();
    const count = await insertVoucherReminderPlans(executor, {
      customerId: "c1",
      voucherId: "v1",
      customerName: "أمينة",
      expiresAt: new Date("2026-12-12T10:00:00+01:00"),
      shop,
      leadHours: 12,
      finalHours: 6,
      now: new Date("2026-12-12T09:45:00+01:00"),
    });
    expect(count).toBe(0);
    expect(inserted).toHaveLength(0);
  });

  it("targets the same subject keys on every call (unique fence)", async () => {
    const { executor, inserted } = fakeExecutor();
    const input = {
      customerId: "c1",
      voucherId: "v1",
      customerName: "أمينة",
      expiresAt: new Date("2026-12-12T10:00:00+01:00"),
      shop,
      leadHours: 12,
      finalHours: 6,
      now: new Date("2026-12-10T10:00:00+01:00"),
    };
    await insertVoucherReminderPlans(executor, input);
    await insertVoucherReminderPlans(executor, input);
    // The DB unique index collapses the second batch; the keys are stable.
    expect(inserted.map((row) => row.subjectKey)).toEqual([
      "voucher:v1:expiry:v1",
      "voucher:v1:final:v1",
      "voucher:v1:expiry:v1",
      "voucher:v1:final:v1",
    ]);
  });

  it("creates the promise heads-up plan at slot − reminder minutes", async () => {
    const { executor, inserted } = fakeExecutor();
    const now = new Date("2026-12-11T10:00:00+01:00");
    const created = await insertPromiseReminderPlan(executor, {
      customerId: "c1",
      promiseId: "p1",
      voucherId: "v1",
      customerName: "أمينة",
      slotAt: new Date("2026-12-11T17:00:00+01:00"),
      shop,
      reminderMinutes: 60,
      now,
    });
    expect(created).toBe(true);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]?.subjectKey).toBe("promise:p1:reminder:v1");
    expect(inserted[0]?.kind).toBe("promise");
    expect((inserted[0]?.dueAt as Date).toISOString()).toBe("2026-12-11T15:00:00.000Z");
    expect((inserted[0]?.expiresAt as Date).toISOString()).toBe("2026-12-11T16:00:00.000Z");
  });

  it("does not schedule a promise plan for a slot already in the past", async () => {
    const { executor, inserted } = fakeExecutor();
    const created = await insertPromiseReminderPlan(executor, {
      customerId: "c1",
      promiseId: "p1",
      voucherId: "v1",
      customerName: "أمينة",
      slotAt: new Date("2026-12-11T10:00:00+01:00"),
      shop,
      reminderMinutes: 60,
      now: new Date("2026-12-11T11:00:00+01:00"),
    });
    expect(created).toBe(false);
    expect(inserted).toHaveLength(0);
  });
});

describe("manual WhatsApp claim/confirm atomicity", () => {
  it("claims only from queued (or an abandoned claim) and confirms once", () => {
    expect(WHATSAPP_CLAIM_MINUTES).toBe(10);
    expect(canTransitionOutbox("queued", "claimed")).toBe(true);
    expect(canTransitionOutbox("claimed", "sent")).toBe(true);
    expect(canTransitionOutbox("sending", "sent")).toBe(true);
    // A second phone cannot claim or confirm the same task.
    expect(canTransitionOutbox("claimed", "claimed")).toBe(false);
    expect(canTransitionOutbox("sent", "claimed")).toBe(false);
    expect(canTransitionOutbox("sent", "sent")).toBe(false);
    expect(canTransitionOutbox("cancelled", "sent")).toBe(false);
    expect(canTransitionOutbox("expired", "claimed")).toBe(false);
  });
});

describe("channel consent", () => {
  const at = new Date("2026-12-11T10:00:00+01:00");

  it("monotonic consent versions", () => {
    expect(nextConsentVersion(0)).toBe(1);
    expect(nextConsentVersion(3)).toBe(4);
    expect(nextConsentVersion(-5)).toBe(1);
  });

  it("records push opt-in evidence and withdrawal", () => {
    expect(pushConsentPatch(true, at)).toEqual({
      pushOptIn: true,
      pushOptInAt: at,
      consentSource: "card",
    });
    expect(pushConsentPatch(false, at)).toEqual({
      pushOptIn: false,
      consentSource: "card",
    });
  });

  it("clears the withdrawal instant on a fresh WhatsApp opt-in", () => {
    const patch = whatsappConsentPatch(true, at, "claim");
    expect(patch.whatsappOptIn).toBe(true);
    expect(patch.whatsappOptInAt).toBe(at);
    expect(patch.whatsappOptOutAt).toBeNull();
    expect(patch.consentAt).toBe(at);

    const optOut = whatsappConsentPatch(false, at, "webhook");
    expect(optOut.whatsappOptIn).toBe(false);
    expect(optOut.whatsappOptOutAt).toBe(at);
    expect(optOut.consentAt).toBeNull();
    expect(optOut.consentSource).toBe("webhook");
  });

  it("matches the inbound stop words without matching sentences", () => {
    expect(isWhatsappStopText("STOP")).toBe(true);
    expect(isWhatsappStopText(" stop ")).toBe(true);
    expect(isWhatsappStopText("إيقاف")).toBe(true);
    expect(isWhatsappStopText("ايقاف")).toBe(true);
    expect(isWhatsappStopText("Stop!")).toBe(true);
    expect(isWhatsappStopText("arreter")).toBe(true);
    // Quoted inside a sentence, it is not a withdrawal request.
    expect(isWhatsappStopText("stop sending me the gift?")).toBe(false);
    expect(isWhatsappStopText("بلا إيقاف")).toBe(false);
    expect(isWhatsappStopText("")).toBe(false);
  });
});

describe("WhatsApp webhook signature", () => {
  const secret = "test-app-secret";
  const rawBody = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
  const signature = `sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;

  it("accepts a valid X-Hub-Signature-256", () => {
    expect(verifyWhatsAppSignature({ rawBody, signature, appSecret: secret })).toBe(true);
  });

  it("rejects missing, malformed or wrong signatures", () => {
    expect(verifyWhatsAppSignature({ rawBody, signature: null, appSecret: secret })).toBe(false);
    expect(verifyWhatsAppSignature({ rawBody, signature: "sha256=00", appSecret: secret })).toBe(
      false,
    );
    expect(
      verifyWhatsAppSignature({
        rawBody,
        signature: signature.replace(/[0-9a-f]$/, (char) => (char === "a" ? "b" : "a")),
        appSecret: secret,
      }),
    ).toBe(false);
    expect(verifyWhatsAppSignature({ rawBody, signature, appSecret: null })).toBe(false);
    // The body must be byte-identical; only verifying parsed JSON would pass.
    expect(verifyWhatsAppSignature({ rawBody: `${rawBody} `, signature, appSecret: secret })).toBe(
      false,
    );
  });

  it("checks the GET handshake token in constant time", () => {
    expect(verifyWebhookToken("verify-token", "verify-token")).toBe(true);
    expect(verifyWebhookToken("wrong", "verify-token")).toBe(false);
    expect(verifyWebhookToken(null, "verify-token")).toBe(false);
    expect(verifyWebhookToken("verify-token", null)).toBe(false);
  });
});

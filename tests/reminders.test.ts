import { describe, expect, it } from "vitest";

import {
  backoffMinutesForAttempt,
  canQueueManualWhatsapp,
  canSendCloudWhatsapp,
  canSendPush,
  canTransitionDelivery,
  canTransitionPlan,
  clampPushInstant,
  clampShopHoursInstant,
  decideChannel,
  hasWhatsappConsent,
  isPushQuietInstant,
  isReachedDeliveryStatus,
  nextLocalInstantAt,
  nextRetryAt,
  planSubjectKeyForVoucher,
  promiseReminderPlanSubjectKey,
  shouldRetryPlan,
  voucherFinalSubjectKey,
  voucherExpirySubjectKey,
  voucherReminderTimes,
  withinDailyCap,
  withinVoucherTouchCap,
  DEFAULT_SHOP_HOURS,
  MAX_TOUCHES_PER_VOUCHER,
  type ReminderChannelGates,
} from "@/lib/domain/reminders";
import {
  buildReminderVars,
  formatClockFragment,
  hoursVars,
  renderExpiryPush,
  renderPromisePush,
  renderVoucherWhatsapp,
  renderPromiseWhatsapp,
} from "@/lib/notifications/copy";

/** Algiers is UTC+1 all year; these fixtures spell the offset out. */
const at = (iso: string): Date => new Date(iso);

const gates = (overrides: Partial<ReminderChannelGates> = {}): ReminderChannelGates => ({
  reminderEnabled: true,
  vapidConfigured: true,
  pushOptIn: true,
  hasPushSubscription: true,
  pushChannelEnabled: true,
  whatsappManualEnabled: true,
  whatsappOptIn: true,
  whatsappOptInAt: at("2026-12-10T10:00:00+01:00"),
  whatsappOptOutAt: null,
  whatsappCloudEnabled: false,
  whatsappCloudConfigured: false,
  whatsappTemplateName: null,
  ...overrides,
});

describe("voucher reminder instants", () => {
  const now = at("2026-12-10T10:00:00+01:00");
  const expiresAt = "2026-12-12T10:00:00+01:00";

  it("places the expiry push at T−lead and the final nudge at T−final", () => {
    const times = voucherReminderTimes({ expiresAt, leadHours: 12, finalHours: 6, now });
    expect(times).not.toBeNull();
    expect(times?.expiryDueAt.toISOString()).toBe("2026-12-11T21:00:00.000Z");
    expect(times?.finalDueAt.toISOString()).toBe("2026-12-12T03:00:00.000Z");
  });

  it("expires the plan at voucher expiry − 30 min and stops push at expiry − 1 h", () => {
    const times = voucherReminderTimes({ expiresAt, leadHours: 12, finalHours: 6, now });
    expect(times?.planExpiresAt.toISOString()).toBe("2026-12-12T08:30:00.000Z");
    expect(times?.expiryAllowedUntil.toISOString()).toBe("2026-12-12T08:00:00.000Z");
  });

  it("clamps a late materialisation to now instead of dropping the reminder", () => {
    const times = voucherReminderTimes({
      expiresAt,
      leadHours: 12,
      finalHours: 6,
      now: at("2026-12-12T03:00:00+01:00"),
    });
    expect(times?.expiryDueAt.toISOString()).toBe("2026-12-12T02:00:00.000Z");
    expect(times?.finalDueAt.toISOString()).toBe("2026-12-12T03:00:00.000Z");
  });

  it("returns null once the voucher is inside the 30-minute safety margin", () => {
    expect(
      voucherReminderTimes({
        expiresAt,
        leadHours: 12,
        finalHours: 6,
        now: at("2026-12-12T09:31:00+01:00"),
      }),
    ).toBeNull();
  });

  it("returns null for an invalid expiry", () => {
    expect(
      voucherReminderTimes({ expiresAt: "not-a-date", leadHours: 12, finalHours: 6, now }),
    ).toBeNull();
  });

  it("builds versioned subject keys", () => {
    expect(voucherExpirySubjectKey("v1")).toBe("voucher:v1:expiry:v1");
    expect(voucherFinalSubjectKey("v1")).toBe("voucher:v1:final:v1");
    expect(planSubjectKeyForVoucher("v1", "voucher_final")).toBe("voucher:v1:final:v1");
    expect(promiseReminderPlanSubjectKey("p1")).toBe("promise:p1:reminder:v1");
  });
});

describe("quiet hours (push)", () => {
  it("recognizes the 21:00–09:00 window", () => {
    expect(isPushQuietInstant("2026-12-10T21:00:00+01:00")).toBe(true);
    expect(isPushQuietInstant("2026-12-11T03:00:00+01:00")).toBe(true);
    expect(isPushQuietInstant("2026-12-10T20:59:00+01:00")).toBe(false);
    expect(isPushQuietInstant("2026-12-11T09:00:00+01:00")).toBe(false);
  });

  it("lets daytime instants through untouched", () => {
    const result = clampPushInstant({
      instant: "2026-12-10T12:00:00+01:00",
      now: at("2026-12-10T10:00:00+01:00"),
      expiryAllowedUntil: "2026-12-12T09:00:00+01:00",
    });
    expect(result.allowed).toBe(true);
    if (result.allowed) {
      expect(result.at.toISOString()).toBe("2026-12-10T11:00:00.000Z");
      expect(result.shifted).toBe(false);
    }
  });

  it("moves an evening push to 09:00 the next day", () => {
    const result = clampPushInstant({
      instant: "2026-12-10T22:00:00+01:00",
      now: at("2026-12-10T20:00:00+01:00"),
      expiryAllowedUntil: "2026-12-12T09:00:00+01:00",
    });
    expect(result.allowed).toBe(true);
    if (result.allowed) {
      expect(result.at.toISOString()).toBe("2026-12-11T08:00:00.000Z");
      expect(result.shifted).toBe(true);
    }
  });

  it("moves an early-morning push to 09:00 the same day", () => {
    const result = clampPushInstant({
      instant: "2026-12-11T03:00:00+01:00",
      now: at("2026-12-11T02:00:00+01:00"),
      expiryAllowedUntil: "2026-12-12T09:00:00+01:00",
    });
    expect(result.allowed).toBe(true);
    if (result.allowed) {
      expect(result.at.toISOString()).toBe("2026-12-11T08:00:00.000Z");
    }
  });

  it("refuses a shifted push that would land after expiry − 1 h", () => {
    const result = clampPushInstant({
      instant: "2026-12-12T06:30:00+01:00",
      now: at("2026-12-12T06:00:00+01:00"),
      expiryAllowedUntil: "2026-12-12T08:00:00+01:00",
    });
    expect(result.allowed).toBe(false);
  });
});

describe("shop hours (owner WhatsApp tasks)", () => {
  it("keeps a daytime task where it is", () => {
    const result = clampShopHoursInstant({
      instant: "2026-12-11T12:00:00+01:00",
      now: at("2026-12-11T11:00:00+01:00"),
      shopHours: DEFAULT_SHOP_HOURS,
      deadline: "2026-12-12T09:30:00+01:00",
    });
    expect(result.allowed).toBe(true);
    if (result.allowed) expect(result.shifted).toBe(false);
  });

  it("moves an early task to 09:00 the same day", () => {
    const result = clampShopHoursInstant({
      instant: "2026-12-11T07:30:00+01:00",
      now: at("2026-12-11T07:30:00+01:00"),
      shopHours: DEFAULT_SHOP_HOURS,
      deadline: "2026-12-12T09:30:00+01:00",
    });
    expect(result.allowed).toBe(true);
    if (result.allowed) expect(result.at.toISOString()).toBe("2026-12-11T08:00:00.000Z");
  });

  it("moves an evening task to 09:00 the next day", () => {
    const result = clampShopHoursInstant({
      instant: "2026-12-11T22:00:00+01:00",
      now: at("2026-12-11T21:00:00+01:00"),
      shopHours: DEFAULT_SHOP_HOURS,
      deadline: "2026-12-13T09:30:00+01:00",
    });
    expect(result.allowed).toBe(true);
    if (result.allowed) expect(result.at.toISOString()).toBe("2026-12-12T08:00:00.000Z");
  });

  it("skips when the next open lands past the plan expiry", () => {
    const result = clampShopHoursInstant({
      instant: "2026-12-12T22:00:00+01:00",
      now: at("2026-12-12T22:00:00+01:00"),
      shopHours: DEFAULT_SHOP_HOURS,
      deadline: "2026-12-13T08:30:00+01:00",
    });
    expect(result.allowed).toBe(false);
  });

  it("treats shop hours as 09:00–19:00 when the settings are malformed", () => {
    const result = clampShopHoursInstant({
      instant: "2026-12-11T07:00:00+01:00",
      now: at("2026-12-11T07:00:00+01:00"),
      shopHours: { openTime: "nope", closeTime: "nope" },
      deadline: "2026-12-12T09:30:00+01:00",
    });
    expect(result.allowed).toBe(true);
    if (result.allowed) expect(result.at.toISOString()).toBe("2026-12-11T08:00:00.000Z");
  });
});

describe("backoff", () => {
  it("follows the 1, 5, 30 minute ladder and holds at 30", () => {
    expect(backoffMinutesForAttempt(1)).toBe(1);
    expect(backoffMinutesForAttempt(2)).toBe(5);
    expect(backoffMinutesForAttempt(3)).toBe(30);
    expect(backoffMinutesForAttempt(9)).toBe(30);
  });

  it("clamps the retry to the plan expiry", () => {
    const now = at("2026-12-12T07:00:00+01:00");
    expect(nextRetryAt(now, 2, at("2026-12-12T08:30:00+01:00"))?.toISOString()).toBe(
      "2026-12-12T06:05:00.000Z",
    );
    expect(nextRetryAt(now, 3, at("2026-12-12T07:20:00+01:00"))).toBeNull();
  });

  it("retries only while attempts and expiry allow it", () => {
    const retryAt = at("2026-12-12T07:05:00+01:00");
    expect(
      shouldRetryPlan({
        attempts: 1,
        maxAttempts: 3,
        retryAt,
        planExpiresAt: "2026-12-12T08:30:00+01:00",
        retryable: true,
      }),
    ).toBe(true);
    expect(
      shouldRetryPlan({
        attempts: 3,
        maxAttempts: 3,
        retryAt,
        planExpiresAt: "2026-12-12T08:30:00+01:00",
        retryable: true,
      }),
    ).toBe(false);
    expect(
      shouldRetryPlan({
        attempts: 1,
        maxAttempts: 3,
        retryAt,
        planExpiresAt: "2026-12-12T08:30:00+01:00",
        retryable: false,
      }),
    ).toBe(false);
  });
});

describe("status transitions", () => {
  it("walks the plan lifecycle", () => {
    expect(canTransitionPlan("scheduled", "due")).toBe(true);
    expect(canTransitionPlan("due", "sending")).toBe(true);
    expect(canTransitionPlan("sending", "sent")).toBe(true);
    expect(canTransitionPlan("sending", "failed")).toBe(true);
    expect(canTransitionPlan("sent", "due")).toBe(false);
    expect(canTransitionPlan("cancelled", "sending")).toBe(false);
  });

  it("keeps delivery statuses honest", () => {
    expect(canTransitionDelivery("queued", "sent")).toBe(true);
    expect(canTransitionDelivery("sent", "delivered")).toBe(true);
    expect(canTransitionDelivery("delivered", "failed")).toBe(false);
    expect(canTransitionDelivery("failed", "sent")).toBe(false);
    expect(isReachedDeliveryStatus("queued")).toBe(false);
    expect(isReachedDeliveryStatus("sent")).toBe(true);
    expect(isReachedDeliveryStatus("delivered")).toBe(true);
  });
});

describe("channel gates", () => {
  it("requires push enablement, VAPID, opt-in and a subscription", () => {
    expect(canSendPush(gates())).toBe(true);
    expect(canSendPush(gates({ pushChannelEnabled: false }))).toBe(false);
    expect(canSendPush(gates({ vapidConfigured: false }))).toBe(false);
    expect(canSendPush(gates({ pushOptIn: false }))).toBe(false);
    expect(canSendPush(gates({ hasPushSubscription: false }))).toBe(false);
  });

  it("requires live WhatsApp consent for manual", () => {
    expect(canQueueManualWhatsapp(gates())).toBe(true);
    expect(canQueueManualWhatsapp(gates({ whatsappOptIn: false }))).toBe(false);
    expect(canQueueManualWhatsapp(gates({ whatsappOptInAt: null }))).toBe(false);
    expect(
      canQueueManualWhatsapp(
        gates({ whatsappOptOutAt: at("2026-12-11T10:00:00+01:00") }),
      ),
    ).toBe(false);
    expect(hasWhatsappConsent(gates({ whatsappOptOutAt: null }))).toBe(true);
    expect(
      hasWhatsappConsent(
        gates({
          whatsappOptInAt: at("2026-12-10T10:00:00+01:00"),
          whatsappOptOutAt: at("2026-12-10T11:00:00+01:00"),
        }),
      ),
    ).toBe(false);
  });

  it("requires env, owner flag and an approved template for Cloud", () => {
    expect(canSendCloudWhatsapp(gates({ whatsappCloudEnabled: true }))).toBe(false);
    expect(
      canSendCloudWhatsapp(
        gates({ whatsappCloudEnabled: true, whatsappCloudConfigured: true }),
      ),
    ).toBe(false);
    expect(
      canSendCloudWhatsapp(
        gates({
          whatsappCloudEnabled: true,
          whatsappCloudConfigured: true,
          whatsappTemplateName: "voucher_final_ar",
        }),
      ),
    ).toBe(true);
  });

  it("prefers push for the expiry moment and falls back to manual", () => {
    expect(decideChannel("voucher_expiry", gates())).toEqual({ channel: "push" });
    expect(
      decideChannel("voucher_expiry", gates({ hasPushSubscription: false })),
    ).toEqual({ channel: "whatsapp_manual" });
    expect(
      decideChannel(
        "voucher_expiry",
        gates({ hasPushSubscription: false, whatsappOptIn: false }),
      ),
    ).toEqual({ channel: null, reason: "whatsapp_not_opted_in" });
  });

  it("uses Cloud for the final moment only when enabled and not in quiet hours", () => {
    const cloud = gates({
      whatsappCloudEnabled: true,
      whatsappCloudConfigured: true,
      whatsappTemplateName: "voucher_final_ar",
    });
    expect(decideChannel("voucher_final", cloud)).toEqual({ channel: "whatsapp_cloud" });
    expect(decideChannel("voucher_final", cloud, { inPushQuietHours: true })).toEqual({
      channel: "whatsapp_manual",
    });
    expect(decideChannel("voucher_final", gates())).toEqual({ channel: "whatsapp_manual" });
  });

  it("does not invent a channel when nothing is available", () => {
    expect(
      decideChannel(
        "voucher_final",
        gates({ whatsappManualEnabled: false, whatsappOptIn: false }),
      ),
    ).toEqual({ channel: null, reason: "whatsapp_not_opted_in" });
    expect(decideChannel("promise", gates({ pushOptIn: false }))).toEqual({
      channel: "whatsapp_manual",
    });
  });
});

describe("caps", () => {
  it("counts the per-voucher touch budget", () => {
    expect(MAX_TOUCHES_PER_VOUCHER).toBe(2);
    expect(withinVoucherTouchCap(0)).toBe(true);
    expect(withinVoucherTouchCap(1)).toBe(true);
    expect(withinVoucherTouchCap(2)).toBe(false);
  });

  it("enforces the daily cap (0 disables reminders)", () => {
    expect(withinDailyCap(0, 200)).toBe(true);
    expect(withinDailyCap(199, 200)).toBe(true);
    expect(withinDailyCap(200, 200)).toBe(false);
    expect(withinDailyCap(0, 0)).toBe(false);
  });
});

describe("local instants", () => {
  it("finds the next occurrence of a wall-clock hour", () => {
    const now = at("2026-12-11T22:00:00+01:00");
    expect(nextLocalInstantAt(9, 0, now).toISOString()).toBe("2026-12-12T08:00:00.000Z");
    const morning = at("2026-12-11T07:00:00+01:00");
    expect(nextLocalInstantAt(9, 0, morning).toISOString()).toBe("2026-12-11T08:00:00.000Z");
  });
});

describe("reminder copy rendering", () => {
  const vars = buildReminderVars({
    locale: "ar",
    name: "أمينة",
    shop: "ماي لايف ماتريس",
    time: "2026-12-12T14:30:00+01:00",
    expiry: "2026-12-12T14:30:00+01:00",
    hours: 12,
    gift: "وسادة نوم",
    now: at("2026-12-11T10:00:00+01:00"),
  });

  it("pluralizes hours in the deck's Arabic forms", () => {
    expect(hoursVars("ar", 1).hours).toBe("ساعة");
    expect(hoursVars("ar", 2).hours).toBe("ساعتين");
    expect(hoursVars("ar", 3).hours).toBe("3 ساعات");
    expect(hoursVars("ar", 11).hours).toBe("11 ساعة");
    expect(hoursVars("fr", 6).hours).toBe("6 h");
  });

  it("renders the Arabic expiry push with the pluralized hour", () => {
    const push = renderExpiryPush("ar", vars);
    expect(push.title).toBe("باقي 12 ساعة على هديتك");
    expect(push.body).toContain("أمينة");
    expect(push.body).toContain("ماي لايف ماتريس");
    expect(push.body).toContain("14:30");
  });

  it("renders the French expiry push without printing h twice", () => {
    const frVars = buildReminderVars({
      locale: "fr",
      name: "Amina",
      shop: "MyLifeMattress",
      time: "2026-12-12T14:30:00+01:00",
      expiry: "2026-12-12T14:30:00+01:00",
      hours: 12,
      gift: "Oreiller",
      now: at("2026-12-11T10:00:00+01:00"),
    });
    const push = renderExpiryPush("fr", frVars);
    expect(push.title).toBe("Votre cadeau expire dans 12 h");
    expect(push.body).toContain("MyLifeMattress");
    expect(push.body).toContain("14 h 30");
  });

  it("renders promise push copy", () => {
    const push = renderPromisePush("ar", { ...vars, minutes: "60" });
    expect(push.title).toBe("وعدك بعد 60 دقيقة");
    expect(push.body).toContain("وعدك اليوم 14:30");
  });

  it("chooses today vs tomorrow WhatsApp bodies in Algiers", () => {
    const now = at("2026-12-11T10:00:00+01:00");
    const expiresToday = buildReminderVars({
      locale: "ar",
      name: "أمينة",
      shop: "ماي لايف ماتريس",
      time: "2026-12-11T18:00:00+01:00",
      expiry: "2026-12-11T18:00:00+01:00",
      hours: 8,
      gift: "وسادة نوم",
      now,
    });
    const today = renderVoucherWhatsapp("ar", expiresToday, "2026-12-11T18:00:00+01:00", now);
    expect(today).toContain("تحب تجي اليوم قبل 18:00");
    const expiresTomorrow = buildReminderVars({
      locale: "ar",
      name: "أمينة",
      shop: "ماي لايف ماتريس",
      time: "2026-12-12T18:00:00+01:00",
      expiry: "2026-12-12T18:00:00+01:00",
      hours: 32,
      gift: "وسادة نوم",
      now,
    });
    const tomorrow = renderVoucherWhatsapp(
      "ar",
      expiresTomorrow,
      "2026-12-12T18:00:00+01:00",
      now,
    );
    expect(tomorrow).toContain("تحب تجي اليوم ولا غدوة");
  });

  it("renders the promise WhatsApp body", () => {
    expect(renderPromiseWhatsapp("ar", vars)).toContain("نستناك في ماي لايف ماتريس");
  });

  it("formats the clock fragment per locale", () => {
    expect(formatClockFragment("ar", "2026-12-12T14:30:00+01:00")).toBe("14:30");
    expect(formatClockFragment("fr", "2026-12-12T14:05:00+01:00")).toBe("14 h 05");
  });
});

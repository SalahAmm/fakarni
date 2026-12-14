import { describe, expect, it } from "vitest";

import {
  CAMPAIGN_RETRY_BACKOFF_MINUTES,
  DEFAULT_CAMPAIGN_DAILY_CAP,
  MANUAL_BATCH_CAP,
  MARKETING_FREQUENCY_DAYS,
  MARKETING_STOP_SOURCE,
  MAX_SEND_ATTEMPTS,
  approvedTemplateLocales,
  campaignBackoffMinutes,
  campaignUnitCostDa,
  canClaimManualDelivery,
  canConfirmManualDelivery,
  canRetryFailedDelivery,
  canTransitionCampaign,
  canTransitionMessageDelivery,
  checkManualBatch,
  clampScheduledInstant,
  classifyRecipient,
  deliveryIdempotencyKey,
  estimateCampaignCostDa,
  evaluateMessagingGates,
  hasMarketingConsent,
  isMarketingOptedOut,
  isSendWindowInstant,
  isTemplateApproved,
  isWithinMarketingFrequencyCap,
  mapWhatsAppProviderStatus,
  marketingConsentPatch,
  nextCampaignRetryAt,
  nextMessagingSlot,
  startOfLocalDay,
  summarizeAudience,
  templateVariablesComplete,
  withinDailyCampaignCap,
  type MessagingGateInput,
  type RecipientFacts,
  type TemplateFacts,
} from "@/lib/domain/messaging";

/** Algiers is UTC+1 all year; fixtures spell the offset out. */
const at = (iso: string): Date => new Date(iso);

const NOW = at("2026-12-14T10:00:00+01:00");

function recipient(overrides: Partial<RecipientFacts> = {}): RecipientFacts {
  return {
    customerId: "c1",
    locale: "ar",
    deletedAt: null,
    isTest: false,
    phone: "+213551234567",
    hasPushSubscription: true,
    lastMarketingAt: null,
    hasOpenVoucher: false,
    alreadyTargeted: false,
    marketingWhatsappOptIn: true,
    marketingPushOptIn: true,
    marketingConsentAt: at("2026-12-01T10:00:00+01:00"),
    marketingConsentSource: "claim",
    ...overrides,
  };
}

function gateInput(overrides: Partial<MessagingGateInput> = {}): MessagingGateInput {
  return {
    channel: "whatsapp_cloud",
    killSwitch: false,
    inSendWindow: true,
    whatsappCloudEnabled: true,
    whatsappCloudConfigured: true,
    webhookConfigured: true,
    template: {
      present: true,
      approvedForLocales: ["ar", "fr"],
      audienceLocales: ["ar"],
      category: "marketing",
      requiredCategory: "marketing",
      variablesComplete: true,
    },
    consentComplete: true,
    spendCapDa: 10_000,
    projectedCostDa: 2_000,
    spentThisMonthDa: 0,
    ...overrides,
  };
}

const template = (overrides: Partial<TemplateFacts> = {}): TemplateFacts => ({
  providerStatus: "approved",
  category: "marketing",
  locale: "ar",
  providerName: "winback_ar",
  variables: ["name", "shop"],
  bodyAr: "سلام {name}",
  bodyFr: "Bonjour {name}",
  ...overrides,
});

describe("marketing consent is separate from transactional consent", () => {
  it("needs the marketing flag, an evidence instant and a source", () => {
    expect(hasMarketingConsent(recipient(), "whatsapp_cloud")).toBe(true);
    expect(hasMarketingConsent(recipient(), "whatsapp_manual")).toBe(true);
    expect(hasMarketingConsent(recipient(), "push")).toBe(true);
    expect(
      hasMarketingConsent(recipient({ marketingWhatsappOptIn: false }), "whatsapp_cloud"),
    ).toBe(false);
    expect(hasMarketingConsent(recipient({ marketingPushOptIn: false }), "push")).toBe(false);
    expect(hasMarketingConsent(recipient({ marketingConsentAt: null }), "whatsapp_cloud")).toBe(
      false,
    );
    expect(hasMarketingConsent(recipient({ marketingConsentSource: null }), "push")).toBe(false);
  });

  it("treats a STOP source as an opt-out even if a flag is stale", () => {
    const stopped = recipient({
      marketingWhatsappOptIn: true,
      marketingConsentSource: MARKETING_STOP_SOURCE,
    });
    expect(isMarketingOptedOut(stopped)).toBe(true);
    expect(hasMarketingConsent(stopped, "whatsapp_cloud")).toBe(false);
    expect(classifyRecipient(stopped, "whatsapp_cloud", NOW)).toBe("opted_out");
  });

  it("builds the STOP patch that clears both marketing channels", () => {
    const patch = marketingConsentPatch({
      channel: "both",
      optIn: false,
      at: NOW,
      source: MARKETING_STOP_SOURCE,
    });
    expect(patch.marketingWhatsappOptIn).toBe(false);
    expect(patch.marketingPushOptIn).toBe(false);
    expect(patch.marketingConsentAt).toBe(NOW);
    expect(patch.marketingConsentSource).toBe(MARKETING_STOP_SOURCE);
  });
});

describe("mandatory exclusion buckets (list exclusion)", () => {
  const channels = ["push", "whatsapp_manual", "whatsapp_cloud"] as const;

  it("keeps sendable, deleted, test, opt-out, no-consent, no-channel rows apart", () => {
    const rows: RecipientFacts[] = [
      recipient({ customerId: "ok" }),
      recipient({ customerId: "deleted", deletedAt: at("2026-12-01T00:00:00+01:00") }),
      recipient({ customerId: "test", isTest: true }),
      recipient({ customerId: "stopped", marketingConsentSource: MARKETING_STOP_SOURCE }),
      recipient({
        customerId: "no-marketing",
        marketingWhatsappOptIn: false,
        marketingPushOptIn: false,
      }),
      recipient({ customerId: "no-push", hasPushSubscription: false }),
      recipient({ customerId: "bad-phone", phone: null }),
    ];

    const summary = summarizeAudience(rows, channels, NOW);
    expect(summary.selected).toBe(7);
    // "ok" and the no-push row (which still has a usable phone) send WhatsApp;
    // "ok" and the bad-phone row (which still has a push device) send push.
    expect(summary.sendable.push).toBe(2);
    expect(summary.sendable.whatsapp_manual).toBe(2);
    expect(summary.sendable.whatsapp_cloud).toBe(2);
    expect(summary.excluded.deleted).toBe(1);
    expect(summary.excluded.test).toBe(1);
    expect(summary.excluded.opted_out).toBe(1);
    // The no-consent row buckets per channel; the deduped union keeps the
    // first channel's bucket (push is listed first).
    expect(summary.perChannel.whatsapp_cloud.excluded.no_marketing_whatsapp_consent).toBe(1);
    expect(summary.perChannel.push.excluded.no_marketing_push_consent).toBe(1);
    expect(summary.perChannel.whatsapp_cloud.excluded.invalid_phone).toBe(1);
    expect(summary.perChannel.push.excluded.no_channel).toBe(1);
    // selected − union(buckets) = sendable on at least one channel.
    const excludedUnion = Object.values(summary.excluded).reduce((sum, n) => sum + (n ?? 0), 0);
    expect(excludedUnion).toBe(6);
  });

  it("classifies a late-frequency, loop-open or already-targeted recipient", () => {
    expect(
      classifyRecipient(
        recipient({ lastMarketingAt: at("2026-12-01T10:00:00+01:00") }),
        "whatsapp_cloud",
        NOW,
      ),
    ).toBe("frequency_cap");
    expect(classifyRecipient(recipient({ hasOpenVoucher: true }), "push", NOW)).toBe("loop_open");
    expect(classifyRecipient(recipient({ alreadyTargeted: true }), "push", NOW)).toBe(
      "already_targeted",
    );
  });

  it("expires the frequency cap after exactly 14 days", () => {
    const fourteenDaysAgo = at("2026-11-30T10:00:00+01:00");
    expect(isWithinMarketingFrequencyCap(fourteenDaysAgo, NOW)).toBe(false);
    expect(isWithinMarketingFrequencyCap(at("2026-12-01T10:00:00+01:00"), NOW)).toBe(true);
    expect(isWithinMarketingFrequencyCap(null, NOW)).toBe(false);
    expect(MARKETING_FREQUENCY_DAYS).toBe(14);
  });

  it("checks the manual batch cap at 1..20", () => {
    expect(MANUAL_BATCH_CAP).toBe(20);
    expect(checkManualBatch(0)).toEqual({ allowed: false, reason: "manual_empty" });
    expect(checkManualBatch(1)).toEqual({ allowed: true, reason: null });
    expect(checkManualBatch(20)).toEqual({ allowed: true, reason: null });
    expect(checkManualBatch(21)).toEqual({ allowed: false, reason: "manual_too_many" });
  });
});

describe("09:00–19:00 send window and quiet hours", () => {
  it("only allows instants inside the window", () => {
    expect(isSendWindowInstant("2026-12-14T08:59:00+01:00")).toBe(false);
    expect(isSendWindowInstant("2026-12-14T09:00:00+01:00")).toBe(true);
    expect(isSendWindowInstant("2026-12-14T18:59:00+01:00")).toBe(true);
    expect(isSendWindowInstant("2026-12-14T19:00:00+01:00")).toBe(false);
  });

  it("snaps an evening schedule to 09:00 the next day", () => {
    const result = clampScheduledInstant(
      "2026-12-14T21:30:00+01:00",
      at("2026-12-14T20:00:00+01:00"),
    );
    expect(result.shifted).toBe(true);
    expect(result.at.toISOString()).toBe("2026-12-15T08:00:00.000Z");
  });

  it("snaps an early-morning schedule to 09:00 the same day", () => {
    const result = clampScheduledInstant(
      "2026-12-14T07:30:00+01:00",
      at("2026-12-14T07:00:00+01:00"),
    );
    expect(result.shifted).toBe(true);
    expect(result.at.toISOString()).toBe("2026-12-14T08:00:00.000Z");
  });

  it("never sends late: a nightly drain resumes at 09:00", () => {
    expect(nextMessagingSlot(at("2026-12-14T22:00:00+01:00")).toISOString()).toBe(
      "2026-12-15T08:00:00.000Z",
    );
  });

  it("resets the daily cap at the Algiers midnight", () => {
    expect(startOfLocalDay(at("2026-12-14T22:00:00+01:00")).toISOString()).toBe(
      "2026-12-13T23:00:00.000Z",
    );
  });
});

describe("daily campaign cap", () => {
  it("defaults to 200 and refuses to send past it", () => {
    expect(DEFAULT_CAMPAIGN_DAILY_CAP).toBe(200);
    expect(withinDailyCampaignCap(0)).toBe(true);
    expect(withinDailyCampaignCap(199)).toBe(true);
    expect(withinDailyCampaignCap(200)).toBe(false);
    expect(withinDailyCampaignCap(0, 0)).toBe(false);
  });
});

describe("Cloud four gates", () => {
  it("is ready when provider, template, consent and spend are green", () => {
    const result = evaluateMessagingGates(gateInput());
    expect(result.ready).toBe(true);
    expect(result.blockers).toEqual([]);
    expect(result.costKnown).toBe(true);
    expect(result.gates.map((gate) => gate.id)).toEqual([
      "provider",
      "template",
      "consent",
      "spend",
    ]);
  });

  it("names the provider gate when the Graph credentials or webhook are missing", () => {
    expect(evaluateMessagingGates(gateInput({ whatsappCloudConfigured: false })).gates[0]).toEqual({
      id: "provider",
      ok: false,
      reason: "provider_not_configured",
    });
    expect(evaluateMessagingGates(gateInput({ webhookConfigured: false })).gates[0]?.reason).toBe(
      "webhook_not_configured",
    );
  });

  it("blocks Cloud when any audience locale lacks an approved template", () => {
    const missingFr = evaluateMessagingGates(
      gateInput({
        template: {
          ...gateInput().template,
          audienceLocales: ["ar", "fr"],
          approvedForLocales: ["ar"],
        },
      }),
    );
    expect(missingFr.ready).toBe(false);
    expect(missingFr.gates.find((gate) => gate.id === "template")?.reason).toBe(
      "template_not_approved",
    );
  });

  it("blocks Cloud when a sendable recipient has no marketing consent", () => {
    const result = evaluateMessagingGates(gateInput({ consentComplete: false }));
    expect(result.ready).toBe(false);
    expect(result.gates.find((gate) => gate.id === "consent")).toEqual({
      id: "consent",
      ok: false,
      reason: "marketing_consent_missing",
    });
  });

  it("blocks Cloud when the spend cap is unset, unknown or exceeded", () => {
    expect(
      evaluateMessagingGates(gateInput({ spendCapDa: null })).gates.find((g) => g.id === "spend")
        ?.reason,
    ).toBe("spend_cap_unset");
    expect(
      evaluateMessagingGates(gateInput({ projectedCostDa: null })).gates.find(
        (g) => g.id === "spend",
      )?.reason,
    ).toBe("cost_unknown");
    expect(
      evaluateMessagingGates(
        gateInput({ spentThisMonthDa: 9_000, projectedCostDa: 2_000 }),
      ).gates.find((g) => g.id === "spend")?.reason,
    ).toBe("spend_cap_exceeded");
  });

  it("keeps kill switch and outside-window as interlocks outside the four gates", () => {
    const result = evaluateMessagingGates(gateInput({ killSwitch: true, inSendWindow: false }));
    expect(result.ready).toBe(false);
    expect(result.blockers).toEqual(["kill_switch", "outside_send_window"]);
    // The four gates themselves can still be green; the interlock is separate.
    expect(result.gates.every((gate) => gate.ok)).toBe(true);
  });

  it("does not invent Cloud gates for push or manual", () => {
    const push = evaluateMessagingGates(gateInput({ channel: "push" }));
    expect(push.gates).toEqual([]);
    expect(push.ready).toBe(true);
    expect(evaluateMessagingGates(gateInput({ channel: "push", killSwitch: true })).ready).toBe(
      false,
    );
  });
});

describe("template approval gate", () => {
  it("requires an approved status and a provider name", () => {
    expect(isTemplateApproved(template())).toBe(true);
    expect(isTemplateApproved(template({ providerStatus: "pending" }))).toBe(false);
    expect(isTemplateApproved(template({ providerName: null }))).toBe(false);
    expect(approvedTemplateLocales({ ar: template(), fr: template({ locale: "fr" }) })).toEqual([
      "ar",
      "fr",
    ]);
    expect(
      approvedTemplateLocales(
        {
          ar: template({ category: "utility" }),
          fr: template({ locale: "fr", providerStatus: "rejected" }),
        },
        "marketing",
      ),
    ).toEqual([]);
  });

  it("requires every variable to be resolved", () => {
    expect(templateVariablesComplete(["name", "shop"], { name: "أمينة", shop: "المحل" })).toBe(
      true,
    );
    expect(templateVariablesComplete(["name", "shop"], { name: "أمينة" })).toBe(false);
    expect(templateVariablesComplete(["name"], null)).toBe(false);
    expect(templateVariablesComplete([], {})).toBe(true);
  });
});

describe("campaign and delivery transitions", () => {
  it("walks the campaign lifecycle without leaving cancelled", () => {
    expect(canTransitionCampaign("draft", "scheduled")).toBe(true);
    expect(canTransitionCampaign("draft", "sending")).toBe(true);
    expect(canTransitionCampaign("scheduled", "paused")).toBe(true);
    expect(canTransitionCampaign("paused", "sending")).toBe(true);
    expect(canTransitionCampaign("sending", "completed")).toBe(true);
    expect(canTransitionCampaign("cancelled", "sending")).toBe(false);
    // "Retry failed only" may re-open a completed/failed campaign.
    expect(canTransitionCampaign("completed", "sending")).toBe(true);
  });

  it("keeps Cloud accepted separate from delivered", () => {
    expect(canTransitionMessageDelivery("queued", "sent")).toBe(true);
    expect(canTransitionMessageDelivery("sent", "delivered")).toBe(true);
    expect(canTransitionMessageDelivery("delivered", "read")).toBe(true);
    expect(canTransitionMessageDelivery("delivered", "failed")).toBe(false);
    expect(canTransitionMessageDelivery("skipped", "queued")).toBe(false);
  });

  it("claims manual tasks only from queued or an expired lease", () => {
    expect(canClaimManualDelivery("queued", null, NOW)).toBe(true);
    expect(canClaimManualDelivery("claimed", at("2026-12-14T10:05:00+01:00"), NOW)).toBe(false);
    expect(canClaimManualDelivery("claimed", at("2026-12-14T09:55:00+01:00"), NOW)).toBe(true);
    expect(canClaimManualDelivery("sent", null, NOW)).toBe(false);
    expect(canConfirmManualDelivery("claimed")).toBe(true);
    expect(canConfirmManualDelivery("skipped")).toBe(false);
    expect(canRetryFailedDelivery("failed")).toBe(true);
    expect(canRetryFailedDelivery("sent")).toBe(false);
  });
});

describe("idempotency keys", () => {
  it("is stable per campaign/customer/channel and per push device", () => {
    expect(
      deliveryIdempotencyKey({
        campaignId: "camp-1",
        customerId: "cust-1",
        channel: "whatsapp_cloud",
      }),
    ).toBe("campaign:camp-1:cust-1:whatsapp_cloud:v1");
    expect(
      deliveryIdempotencyKey({
        campaignId: "camp-1",
        customerId: "cust-1",
        channel: "push",
        subscriptionId: "sub-9",
      }),
    ).toBe("campaign:camp-1:cust-1:push:sub-9:v1");
    expect(
      deliveryIdempotencyKey({
        automationRunId: "run-1",
        customerId: "cust-1",
        channel: "whatsapp_manual",
      }),
    ).toBe("automation:run-1:cust-1:whatsapp_manual:v1");
  });
});

describe("retry ladder", () => {
  it("backs off 1, 5 then stops at 3 attempts", () => {
    expect(CAMPAIGN_RETRY_BACKOFF_MINUTES).toEqual([1, 5, 30]);
    expect(MAX_SEND_ATTEMPTS).toBe(3);
    expect(campaignBackoffMinutes(1)).toBe(1);
    expect(campaignBackoffMinutes(2)).toBe(5);
    expect(campaignBackoffMinutes(3)).toBe(30);
    expect(nextCampaignRetryAt(NOW, 1)?.toISOString()).toBe("2026-12-14T09:01:00.000Z");
    expect(nextCampaignRetryAt(NOW, 2)?.toISOString()).toBe("2026-12-14T09:05:00.000Z");
    expect(nextCampaignRetryAt(NOW, 3)).toBeNull();
  });
});

describe("cost estimate", () => {
  it("uses the campaign estimate per message and never invents a price", () => {
    expect(campaignUnitCostDa(5_000, 100)).toBe(50);
    expect(campaignUnitCostDa(0, 100)).toBeNull();
    expect(campaignUnitCostDa(5_000, 0)).toBeNull();
    expect(
      estimateCampaignCostDa({
        channel: "whatsapp_cloud",
        sendable: 40,
        costEstimate: 5_000,
        total: 100,
      }),
    ).toBe(2_000);
    expect(
      estimateCampaignCostDa({
        channel: "whatsapp_cloud",
        sendable: 40,
        costEstimate: 0,
        total: 100,
      }),
    ).toBeNull();
    expect(
      estimateCampaignCostDa({ channel: "push", sendable: 40, costEstimate: 5_000, total: 100 }),
    ).toBe(0);
  });
});

describe("WhatsApp webhook status mapping", () => {
  it("promotes accepted to delivered/read only from the webhook", () => {
    expect(mapWhatsAppProviderStatus("sent")?.status).toBe("sent");
    expect(mapWhatsAppProviderStatus("delivered")).toEqual({
      status: "delivered",
      markDelivered: true,
      markRead: false,
      markFailed: false,
    });
    expect(mapWhatsAppProviderStatus("read")?.markRead).toBe(true);
    expect(mapWhatsAppProviderStatus("failed")?.markFailed).toBe(true);
    expect(mapWhatsAppProviderStatus("weird")).toBeNull();
    expect(mapWhatsAppProviderStatus(null)).toBeNull();
  });
});

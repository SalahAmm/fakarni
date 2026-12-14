import { describe, expect, it } from "vitest";

import type { Locale } from "@/lib/domain/locales";
import {
  drainMessageQueue,
  type DeliveryContext,
  type FinishedCampaign,
  type MessageQueuePort,
  type MessagingRuntime,
} from "@/lib/notifications/messaging/worker";
import type { CampaignTemplateContent } from "@/lib/notifications/messaging/content";
import { createMockProviders } from "@/lib/notifications/providers/mock";

const at = (iso: string): Date => new Date(iso);
const NOON = at("2026-12-14T12:00:00+01:00");
const NIGHT = at("2026-12-14T22:00:00+01:00");

const template = (overrides: Partial<CampaignTemplateContent> = {}): CampaignTemplateContent => ({
  locale: "ar",
  providerName: "winback_ar",
  providerStatus: "approved",
  category: "marketing",
  bodyAr: "سلام {name}",
  bodyFr: "Bonjour {name}",
  variables: ["name"],
  ...overrides,
});

type FakeDelivery = {
  id: string;
  campaignId: string;
  customerId: string;
  channel: DeliveryContext["channel"];
  status: "queued" | "claimed" | "sent" | "delivered" | "read" | "failed" | "skipped";
  attempts: number;
  nextAttemptAt: Date | null;
  leaseUntil: Date | null;
  providerMessageId: string | null;
  error: string | null;
  sentAt: Date | null;
};

type FakeCampaign = {
  id: string;
  status: string;
  sent: number;
  failed: number;
  total: number;
  titleAr: string;
  titleFr: string;
  pauseReason: string | null;
};

function makeContext(
  overrides: Partial<DeliveryContext> & { deliveryId?: string } = {},
): DeliveryContext {
  return {
    deliveryId: overrides.deliveryId ?? "d1",
    campaignId: "camp-1",
    customerId: "cust-1",
    channel: "push",
    attempts: 1,
    subscriptionId: "sub-1",
    phone: "+213551234567",
    meta: null,
    campaign: {
      id: "camp-1",
      status: "sending",
      channel: "push",
      titleAr: "خبر",
      titleFr: "Nouvelle",
      bodyAr: "سلام {name}",
      bodyFr: "Bonjour {name}",
      url: "/ar/card/token",
      costEstimate: 0,
      total: 10,
      spendCap: null,
    },
    customer: {
      id: "cust-1",
      name: "أمينة",
      locale: "ar" as Locale,
      deletedAt: null,
      isTest: false,
      phone: "+213551234567",
      marketingWhatsappOptIn: true,
      marketingPushOptIn: true,
      marketingConsentAt: at("2026-12-01T10:00:00+01:00"),
      marketingConsentSource: "claim",
      hasPushSubscription: true,
      hasOpenVoucher: false,
      alreadyTargeted: false,
      lastMarketingAt: null,
    },
    subscription: {
      id: "sub-1",
      endpoint: "https://push.example/1",
      p256dh: "key",
      auth: "auth",
    },
    template: { ar: template(), fr: template({ locale: "fr", providerName: "winback_fr" }) },
    templateValues: null,
    ...overrides,
  };
}

function fakePort(options: {
  contexts: DeliveryContext[];
  campaign?: Partial<FakeCampaign>;
  acceptedCloudThisMonth?: number;
  sentToday?: number;
}): MessageQueuePort & {
  deliveries: Map<string, FakeDelivery>;
  campaign: FakeCampaign;
  sentCalls: number;
  failedCalls: number;
  released: string[];
  deletedSubscriptions: string[];
  touched: string[];
  pausedReasons: string[];
} {
  const campaign: FakeCampaign = {
    id: "camp-1",
    status: "sending",
    sent: 0,
    failed: 0,
    total: options.contexts.length,
    titleAr: "خبر",
    titleFr: "Nouvelle",
    pauseReason: null,
    ...options.campaign,
  };
  const contexts = new Map(options.contexts.map((context) => [context.deliveryId, context]));
  const deliveries = new Map<string, FakeDelivery>(
    options.contexts.map((context) => [
      context.deliveryId,
      {
        id: context.deliveryId,
        campaignId: context.campaignId,
        customerId: context.customerId,
        channel: context.channel,
        status: "queued",
        attempts: 0,
        nextAttemptAt: null,
        leaseUntil: null,
        providerMessageId: null,
        error: null,
        sentAt: null,
      },
    ]),
  );
  let sentToday = options.sentToday ?? 0;
  let acceptedCloud = options.acceptedCloudThisMonth ?? 0;
  const released: string[] = [];
  const deletedSubscriptions: string[] = [];
  const touched: string[] = [];
  const pausedReasons: string[] = [];

  const port: MessageQueuePort & Record<string, unknown> = {
    deliveries,
    campaign,
    sentCalls: 0,
    failedCalls: 0,
    released,
    deletedSubscriptions,
    touched,
    pausedReasons,
    async recoverExpiredLeases(now) {
      let recovered = 0;
      for (const delivery of deliveries.values()) {
        if (
          delivery.status === "claimed" &&
          delivery.leaseUntil &&
          delivery.leaseUntil.getTime() < now.getTime()
        ) {
          delivery.status = "queued";
          delivery.leaseUntil = null;
          recovered += 1;
        }
      }
      return recovered;
    },
    async claimDue(now, limit) {
      if (campaign.status !== "sending") return [];
      const claimed: DeliveryContext[] = [];
      for (const delivery of deliveries.values()) {
        if (claimed.length >= limit) break;
        const isDueQueued = delivery.status === "queued";
        const isDueRetry =
          delivery.status === "failed" &&
          delivery.nextAttemptAt !== null &&
          delivery.nextAttemptAt.getTime() <= now.getTime();
        if (!isDueQueued && !isDueRetry) continue;
        if (delivery.channel === "whatsapp_manual") continue; // real SQL excludes it
        delivery.status = "claimed";
        delivery.nextAttemptAt = null;
        delivery.attempts += 1;
        delivery.leaseUntil = new Date(now.getTime() + 5 * 60_000);
        const context = contexts.get(delivery.id);
        if (!context) continue;
        claimed.push({
          ...context,
          attempts: delivery.attempts,
          campaign: { ...context.campaign },
        });
      }
      return claimed;
    },
    async markSent(input, now) {
      const delivery = deliveries.get(input.deliveryId);
      if (!delivery || delivery.status !== "claimed") return false;
      delivery.status = "sent";
      delivery.providerMessageId = input.providerMessageId;
      delivery.leaseUntil = null;
      delivery.sentAt = now;
      sentToday += 1;
      if (input.providerMessageId) acceptedCloud += 1;
      port.sentCalls = (port.sentCalls as number) + 1;
      return true;
    },
    async markSkipped(deliveryId) {
      const delivery = deliveries.get(deliveryId);
      if (!delivery) return;
      delivery.status = "skipped";
      delivery.leaseUntil = null;
    },
    async markFailed(input) {
      const delivery = deliveries.get(input.deliveryId);
      if (!delivery) return;
      delivery.status = "failed";
      delivery.error = input.error;
      delivery.attempts = input.attempts;
      delivery.nextAttemptAt = input.retryAt;
      delivery.leaseUntil = null;
      port.failedCalls = (port.failedCalls as number) + 1;
    },
    async releaseToQueue(deliveryId) {
      const delivery = deliveries.get(deliveryId);
      if (delivery && delivery.status === "claimed") {
        delivery.status = "queued";
        delivery.leaseUntil = null;
        released.push(deliveryId);
      }
    },
    async recordSent() {
      campaign.sent += 1;
    },
    async recordFailed() {
      campaign.failed += 1;
    },
    async pauseCampaign(_campaignId, reason) {
      campaign.status = "paused";
      campaign.pauseReason = reason;
      pausedReasons.push(reason);
    },
    async pauseAllSending(reason) {
      campaign.status = "paused";
      campaign.pauseReason = reason;
      pausedReasons.push(reason);
      return 1;
    },
    async completeFinishedCampaigns(now) {
      const open = [...deliveries.values()].some(
        (delivery) =>
          delivery.status === "queued" ||
          delivery.status === "claimed" ||
          (delivery.status === "failed" && delivery.nextAttemptAt !== null),
      );
      if (campaign.status !== "sending" || open) return [];
      campaign.status = "completed";
      const finished: FinishedCampaign[] = [
        {
          campaignId: campaign.id,
          titleAr: campaign.titleAr,
          titleFr: campaign.titleFr,
          total: campaign.total,
          sent: campaign.sent,
          failed: campaign.failed,
        },
      ];
      void now;
      return finished;
    },
    async countSentToday() {
      return sentToday;
    },
    async countAcceptedCloudThisMonth() {
      return acceptedCloud;
    },
    async deletePushSubscription(subscriptionId) {
      deletedSubscriptions.push(subscriptionId);
    },
    async touchCustomer(customerId) {
      touched.push(customerId);
    },
  };
  return port as unknown as MessageQueuePort & {
    deliveries: Map<string, FakeDelivery>;
    campaign: FakeCampaign;
    sentCalls: number;
    failedCalls: number;
    released: string[];
    deletedSubscriptions: string[];
    touched: string[];
    pausedReasons: string[];
  };
}

function runtime(overrides: Partial<MessagingRuntime> = {}): MessagingRuntime {
  return {
    killSwitch: false,
    pushEnabled: true,
    pushConfigured: true,
    whatsappManualEnabled: true,
    whatsappCloudEnabled: true,
    whatsappCloudConfigured: true,
    webhookConfigured: true,
    dailyCap: 200,
    shop: {
      shopNameAr: "ماي لايف ماتريس",
      shopNameFr: "MyLifeMattress",
      giftNameAr: "وسادة",
      giftNameFr: "Oreiller",
    },
    ...overrides,
  };
}

describe("worker drain honesty and idempotency", () => {
  it("sends a queued push once and never resends it on the next tick", async () => {
    const noop = () => undefined;
    void noop;
    const context = makeContext();
    const port = fakePort({ contexts: [context] });
    const providers = createMockProviders();

    const first = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: NOON,
      notifyFinished: async () => undefined,
    });
    expect(first.blocked).toBeNull();
    expect(first.claimed).toBe(1);
    expect(first.sent).toBe(1);
    expect(providers.push.calls).toHaveLength(1);
    expect(port.deliveries.get("d1")?.status).toBe("sent");
    // Push accepted is recorded as accepted, never delivered.
    expect(port.campaign.sent).toBe(1);
    expect(port.campaign.status).toBe("completed");

    const second = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: new Date(NOON.getTime() + 5 * 60_000),
    });
    expect(second.claimed).toBe(0);
    expect(providers.push.calls).toHaveLength(1);
  });

  it("never auto-sends a manual WhatsApp task", async () => {
    const context = makeContext({
      deliveryId: "manual-1",
      channel: "whatsapp_manual",
      subscriptionId: null,
      campaign: {
        ...makeContext().campaign,
        channel: "whatsapp_manual",
      },
      customer: { ...makeContext().customer, marketingPushOptIn: false },
    });
    const port = fakePort({ contexts: [context] });
    const providers = createMockProviders();
    const stats = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: NOON,
    });
    expect(stats.claimed).toBe(0);
    expect(providers.push.calls).toHaveLength(0);
    expect(providers.whatsappCloud.calls).toHaveLength(0);
    expect(port.deliveries.get("manual-1")?.status).toBe("queued");
  });

  it("re-checks marketing consent at dispatch time", async () => {
    const context = makeContext({
      customer: {
        ...makeContext().customer,
        marketingPushOptIn: false,
      },
    });
    const port = fakePort({ contexts: [context] });
    const providers = createMockProviders();
    const stats = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: NOON,
    });
    expect(stats.skipped).toBe(1);
    expect(providers.push.calls).toHaveLength(0);
    expect(port.deliveries.get("d1")?.status).toBe("skipped");
  });

  it("re-checks the frequency cap and the 48h loop guard", async () => {
    const recent = makeContext({
      deliveryId: "freq",
      customer: {
        ...makeContext().customer,
        lastMarketingAt: at("2026-12-10T12:00:00+01:00"),
      },
    });
    const loop = makeContext({
      deliveryId: "loop",
      customer: { ...makeContext().customer, hasOpenVoucher: true },
    });
    const port = fakePort({ contexts: [recent, loop] });
    const providers = createMockProviders();
    const stats = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: NOON,
    });
    expect(stats.skipped).toBe(2);
    expect(providers.push.calls).toHaveLength(0);
  });

  it("recovers an expired lease instead of double-claiming", async () => {
    const port = fakePort({ contexts: [makeContext()] });
    const delivery = port.deliveries.get("d1");
    if (!delivery) throw new Error("fixture missing");
    delivery.status = "claimed";
    delivery.leaseUntil = at("2026-12-14T11:00:00+01:00");
    const providers = createMockProviders();
    const stats = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: NOON,
    });
    expect(stats.recovered).toBe(1);
    expect(stats.sent).toBe(1);
    expect(providers.push.calls).toHaveLength(1);
  });
});

describe("worker interlocks: window, kill switch, caps", () => {
  it("blocks outside the 09:00–19:00 window with the next slot", async () => {
    const port = fakePort({ contexts: [makeContext()] });
    const providers = createMockProviders();
    const stats = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: NIGHT,
    });
    expect(stats.blocked).toBe("outside_window");
    expect(stats.nextSlotAt).toBe("2026-12-15T08:00:00.000Z");
    expect(stats.claimed).toBe(0);
    expect(providers.push.calls).toHaveLength(0);
  });

  it("blocks everything and pauses sending campaigns on the kill switch", async () => {
    const port = fakePort({ contexts: [makeContext()] });
    const providers = createMockProviders();
    const stats = await drainMessageQueue({
      port,
      providers,
      runtime: runtime({ killSwitch: true }),
      now: NOON,
    });
    expect(stats.blocked).toBe("kill_switch");
    expect(stats.paused).toBe(1);
    expect(port.campaign.pauseReason).toBe("kill_switch");
    expect(providers.push.calls).toHaveLength(0);
  });

  it("pauses with a named reason when the daily cap is reached mid-batch", async () => {
    const first = makeContext({ deliveryId: "d1" });
    const second = makeContext({ deliveryId: "d2" });
    const port = fakePort({ contexts: [first, second] });
    const providers = createMockProviders();
    const stats = await drainMessageQueue({
      port,
      providers,
      runtime: runtime({ dailyCap: 1 }),
      now: NOON,
    });
    expect(stats.sent).toBe(1);
    expect(stats.paused).toBe(1);
    expect(port.campaign.pauseReason).toBe("daily_cap");
    expect(port.deliveries.get("d2")?.status).toBe("queued");
    expect(providers.push.calls).toHaveLength(1);
  });

  it("pauses the campaign when the spend cap would be exceeded", async () => {
    const context = makeContext({
      channel: "whatsapp_cloud",
      subscriptionId: null,
      campaign: {
        ...makeContext().campaign,
        channel: "whatsapp_cloud",
        costEstimate: 1_000,
        total: 10,
        spendCap: 150,
      },
      customer: { ...makeContext().customer, marketingPushOptIn: false },
    });
    const port = fakePort({ contexts: [context], acceptedCloudThisMonth: 1 });
    const providers = createMockProviders();
    const stats = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: NOON,
    });
    expect(stats.paused).toBe(1);
    expect(port.campaign.pauseReason).toBe("spend_cap");
    expect(providers.whatsappCloud.calls).toHaveLength(0);
    expect(port.deliveries.get("d1")?.status).toBe("queued");
  });

  it("skips Cloud when the template is no longer approved", async () => {
    const context = makeContext({
      channel: "whatsapp_cloud",
      subscriptionId: null,
      campaign: { ...makeContext().campaign, channel: "whatsapp_cloud" },
      customer: { ...makeContext().customer, marketingPushOptIn: false },
      template: {
        ar: template({ providerStatus: "rejected" }),
        fr: template({ locale: "fr", providerStatus: "approved" }),
      },
    });
    const port = fakePort({ contexts: [context] });
    const providers = createMockProviders();
    const stats = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: NOON,
    });
    expect(stats.skipped).toBe(1);
    expect(providers.whatsappCloud.calls).toHaveLength(0);
  });
});

describe("worker retry ladder", () => {
  it("retries a transient Cloud failure then records acceptance, never delivery", async () => {
    const context = makeContext({
      channel: "whatsapp_cloud",
      subscriptionId: null,
      campaign: { ...makeContext().campaign, channel: "whatsapp_cloud" },
      customer: { ...makeContext().customer, marketingPushOptIn: false },
    });
    const port = fakePort({ contexts: [context] });
    const providers = createMockProviders({
      cloud: [
        {
          accepted: false,
          retryable: true,
          providerMessageId: null,
          providerStatus: "rejected",
          httpStatus: 503,
          error: "graph_unavailable",
        },
      ],
    });

    const first = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: NOON,
    });
    expect(first.retried).toBe(1);
    expect(first.failed).toBe(0);
    const failed = port.deliveries.get("d1");
    expect(failed?.status).toBe("failed");
    expect(failed?.nextAttemptAt?.toISOString()).toBe("2026-12-14T11:01:00.000Z");
    expect(port.campaign.failed).toBe(0);

    const second = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: at("2026-12-14T12:02:00+01:00"),
    });
    expect(second.sent).toBe(1);
    const sent = port.deliveries.get("d1");
    expect(sent?.status).toBe("sent");
    expect(sent?.providerMessageId).toBe("wamid.mock-1");
    // Acceptance only: delivered is set exclusively from the webhook.
    expect(port.campaign.sent).toBe(1);
  });

  it("fails permanently after 3 attempts and counts it once", async () => {
    const context = makeContext({
      channel: "whatsapp_cloud",
      subscriptionId: null,
      campaign: { ...makeContext().campaign, channel: "whatsapp_cloud" },
      customer: { ...makeContext().customer, marketingPushOptIn: false },
    });
    const port = fakePort({ contexts: [context] });
    const providers = createMockProviders({
      cloud: [
        {
          accepted: false,
          retryable: true,
          providerMessageId: null,
          providerStatus: "error",
          httpStatus: 500,
          error: "boom",
        },
        {
          accepted: false,
          retryable: true,
          providerMessageId: null,
          providerStatus: "error",
          httpStatus: 500,
          error: "boom",
        },
        {
          accepted: false,
          retryable: true,
          providerMessageId: null,
          providerStatus: "error",
          httpStatus: 500,
          error: "boom",
        },
      ],
    });
    const first = await drainMessageQueue({ port, providers, runtime: runtime(), now: NOON });
    expect(first.retried).toBe(1);
    const second = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: at("2026-12-14T12:02:00+01:00"),
    });
    expect(second.retried).toBe(1);
    const third = await drainMessageQueue({
      port,
      providers,
      runtime: runtime(),
      now: at("2026-12-14T12:10:00+01:00"),
    });
    expect(third.failed).toBe(1);
    expect(port.deliveries.get("d1")?.status).toBe("failed");
    expect(port.deliveries.get("d1")?.nextAttemptAt).toBeNull();
    expect(port.campaign.failed).toBe(1);
  });

  it("does not retry a permanent 4xx rejection", async () => {
    const context = makeContext({
      channel: "whatsapp_cloud",
      subscriptionId: null,
      campaign: { ...makeContext().campaign, channel: "whatsapp_cloud" },
      customer: { ...makeContext().customer, marketingPushOptIn: false },
    });
    const port = fakePort({ contexts: [context] });
    const providers = createMockProviders({
      cloud: [
        {
          accepted: false,
          retryable: false,
          providerMessageId: null,
          providerStatus: "rejected",
          httpStatus: 400,
          error: "invalid_template",
        },
      ],
    });
    const stats = await drainMessageQueue({ port, providers, runtime: runtime(), now: NOON });
    expect(stats.failed).toBe(1);
    expect(port.deliveries.get("d1")?.status).toBe("failed");
    expect(port.deliveries.get("d1")?.nextAttemptAt).toBeNull();
  });
});

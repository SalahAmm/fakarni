/**
 * The Messages-lane worker (ADR 0009 §Worker).
 *
 * One `drainMessageQueue` call claims a batch of due `message_deliveries` with a
 * lease, re-checks every gate at dispatch time (consent, opt-out, deleted/test,
 * frequency, loop guard, campaign state, kill switch, send window, template
 * approval, spend/daily caps), sends through an injected provider registry and
 * writes honest terminal states. It never sends from `sent|delivered|read`, and
 * a manual WhatsApp row is never sent automatically: it stays an owner task.
 *
 * Pure of Next.js and of the database: the caller supplies a `MessageQueuePort`
 * (the Drizzle adapter lives in `queue.ts`) and the providers, so the whole
 * engine is unit-testable with an in-memory port and mock providers.
 */

import type { Locale } from "@/lib/domain/locales";
import {
  DEFAULT_CAMPAIGN_DAILY_CAP,
  MAX_SEND_ATTEMPTS,
  campaignUnitCostDa,
  classifyRecipient,
  isSendWindowInstant,
  isTemplateApproved,
  nextCampaignRetryAt,
  nextMessagingSlot,
  withinDailyCampaignCap,
  type CampaignChannelId,
  type TemplateFacts,
} from "@/lib/domain/messaging";
import {
  renderCampaignContent,
  type CampaignShopCopy,
  type CampaignTemplateContent,
} from "@/lib/notifications/messaging/content";
import type { MessagingProviders } from "@/lib/notifications/providers/types";

// ── Runtime flags ──────────────────────────────────────────────────────────

export type MessagingRuntime = {
  killSwitch: boolean;
  pushEnabled: boolean;
  pushConfigured: boolean;
  whatsappManualEnabled: boolean;
  whatsappCloudEnabled: boolean;
  whatsappCloudConfigured: boolean;
  webhookConfigured: boolean;
  dailyCap: number;
  shop: CampaignShopCopy;
};

// ── Claimed delivery context ───────────────────────────────────────────────

export type CampaignDispatchContext = {
  campaign: {
    id: string;
    status: string;
    channel: CampaignChannelId;
    titleAr: string;
    titleFr: string;
    bodyAr: string;
    bodyFr: string;
    url: string | null;
    costEstimate: number;
    total: number;
    spendCap: number | null;
  };
};

export type DeliveryContext = {
  deliveryId: string;
  campaignId: string;
  customerId: string;
  channel: CampaignChannelId;
  /** Already incremented by the claim. */
  attempts: number;
  subscriptionId: string | null;
  phone: string | null;
  meta: Record<string, unknown> | null;
  campaign: CampaignDispatchContext["campaign"];
  customer: {
    id: string;
    name: string | null;
    locale: Locale;
    deletedAt: Date | string | null;
    isTest: boolean;
    phone: string | null;
    marketingWhatsappOptIn: boolean;
    marketingPushOptIn: boolean;
    marketingConsentAt: Date | string | null;
    marketingConsentSource: string | null;
    hasPushSubscription: boolean;
    hasOpenVoucher: boolean;
    alreadyTargeted: boolean;
    lastMarketingAt: Date | string | null;
  };
  subscription: {
    id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  } | null;
  template: Partial<Record<Locale, CampaignTemplateContent | null>> | null;
  templateValues: Record<string, string> | null;
};

export type FinishedCampaign = {
  campaignId: string;
  titleAr: string;
  titleFr: string;
  total: number;
  sent: number;
  failed: number;
};

// ── Port the database fills ────────────────────────────────────────────────

export type MarkSentInput = {
  deliveryId: string;
  providerMessageId: string | null;
  providerStatus: string;
  meta?: Record<string, unknown>;
};

export type MarkFailedInput = {
  deliveryId: string;
  /** Attempts already consumed by the claim. */
  attempts: number;
  error: string;
  retryAt: Date | null;
};

export interface MessageQueuePort {
  /** Returns claimed rows that outlived their lease to `queued`; count. */
  recoverExpiredLeases(now: Date): Promise<number>;
  /** Claims up to `limit` due deliveries across push and Cloud (never manual). */
  claimDue(now: Date, limit: number): Promise<DeliveryContext[]>;
  markSent(input: MarkSentInput, now: Date): Promise<boolean>;
  markSkipped(deliveryId: string, reason: string, now: Date): Promise<void>;
  markFailed(input: MarkFailedInput, now: Date): Promise<void>;
  /** Pause/stop: return an unprocessed claim to the queue without a send. */
  releaseToQueue(deliveryId: string, now: Date): Promise<void>;
  recordSent(campaignId: string, now: Date): Promise<void>;
  recordFailed(campaignId: string, now: Date): Promise<void>;
  pauseCampaign(campaignId: string, reason: string, now: Date): Promise<void>;
  pauseAllSending(reason: string, now: Date): Promise<number>;
  completeFinishedCampaigns(now: Date): Promise<FinishedCampaign[]>;
  countSentToday(now: Date): Promise<number>;
  /** Cloud messages accepted this Algiers month (spend accumulation count). */
  countAcceptedCloudThisMonth(now: Date): Promise<number>;
  deletePushSubscription(subscriptionId: string): Promise<void>;
  touchCustomer(customerId: string, now: Date): Promise<void>;
}

// ── Drain ──────────────────────────────────────────────────────────────────

export type DrainBlockedReason = "kill_switch" | "outside_window" | "daily_cap";

export type DrainMessageQueueInput = {
  port: MessageQueuePort;
  providers: MessagingProviders;
  runtime: MessagingRuntime;
  now?: Date;
  /** Batch size; the cron passes 40, push-heavy drains may pass 50. */
  limit?: number;
  /** Called once with campaigns that completed in this tick. */
  notifyFinished?: (campaigns: FinishedCampaign[]) => Promise<void>;
};

export type DrainStats = {
  blocked: DrainBlockedReason | null;
  nextSlotAt: string | null;
  recovered: number;
  claimed: number;
  sent: number;
  failed: number;
  retried: number;
  skipped: number;
  paused: number;
  completed: number;
};

/** Default per-tick batch: 40 keeps a 60 s Vercel invocation honest. */
export const DEFAULT_DRAIN_BATCH = 40;

function emptyStats(): DrainStats {
  return {
    blocked: null,
    nextSlotAt: null,
    recovered: 0,
    claimed: 0,
    sent: 0,
    failed: 0,
    retried: 0,
    skipped: 0,
    paused: 0,
    completed: 0,
  };
}

/** Template facts as the approval gate expects them. */
function templateFacts(template: CampaignTemplateContent | null | undefined): TemplateFacts | null {
  if (!template) return null;
  return {
    providerStatus: template.providerStatus,
    category: template.category,
    locale: template.locale,
    providerName: template.providerName,
    variables: template.variables,
    bodyAr: template.bodyAr,
    bodyFr: template.bodyFr,
  };
}

function localizedTemplate(context: DeliveryContext): CampaignTemplateContent | null {
  const locale = context.customer.locale;
  return context.template?.[locale] ?? context.template?.ar ?? context.template?.fr ?? null;
}

/**
 * One delivery decision. Returns the stats delta so the caller can aggregate
 * without duplicating the honesty rules.
 */
async function dispatchDelivery(
  input: DrainMessageQueueInput,
  context: DeliveryContext,
  now: Date,
  stats: DrainStats,
  cloudAcceptedThisMonth: { count: number },
): Promise<"sent" | "failed" | "retried" | "skipped" | "paused" | "released"> {
  const { port, providers, runtime } = input;

  // The campaign may have been paused/cancelled between claim and send.
  if (context.campaign.status !== "sending") {
    await port.releaseToQueue(context.deliveryId, now);
    stats.paused += 1;
    return "released";
  }

  const facts = {
    customerId: context.customer.id,
    locale: context.customer.locale,
    deletedAt: context.customer.deletedAt,
    isTest: context.customer.isTest,
    phone: context.customer.phone,
    hasPushSubscription: context.customer.hasPushSubscription,
    lastMarketingAt: context.customer.lastMarketingAt,
    hasOpenVoucher: context.customer.hasOpenVoucher,
    alreadyTargeted: false, // this row is the live target; do not exclude itself
    marketingWhatsappOptIn: context.customer.marketingWhatsappOptIn,
    marketingPushOptIn: context.customer.marketingPushOptIn,
    marketingConsentAt: context.customer.marketingConsentAt,
    marketingConsentSource: context.customer.marketingConsentSource,
  } as const;

  const bucket = classifyRecipient(facts, context.channel, now);
  if (bucket) {
    await port.markSkipped(context.deliveryId, bucket, now);
    stats.skipped += 1;
    return "skipped";
  }

  if (context.channel === "whatsapp_manual") {
    // Manual rows are owner tasks, never auto-sent by the worker.
    await port.releaseToQueue(context.deliveryId, now);
    stats.skipped += 1;
    return "released";
  }

  if (context.channel === "push") {
    if (!runtime.pushEnabled) {
      await port.markSkipped(context.deliveryId, "push_disabled", now);
      stats.skipped += 1;
      return "skipped";
    }
    if (!runtime.pushConfigured) {
      await port.markSkipped(context.deliveryId, "push_not_configured", now);
      stats.skipped += 1;
      return "skipped";
    }
    if (!context.subscription) {
      await port.markSkipped(context.deliveryId, "no_channel", now);
      stats.skipped += 1;
      return "skipped";
    }

    const rendered = renderCampaignContent({
      campaign: {
        titleAr: context.campaign.titleAr,
        titleFr: context.campaign.titleFr,
        bodyAr: context.campaign.bodyAr,
        bodyFr: context.campaign.bodyFr,
        url: context.campaign.url,
      },
      customer: { name: context.customer.name, locale: context.customer.locale },
      shop: runtime.shop,
      template: context.template ?? undefined,
      templateValues: context.templateValues,
      url: (context.meta?.url as string | null | undefined) ?? context.campaign.url,
    });

    const result = await providers.push.send(
      {
        endpoint: context.subscription.endpoint,
        p256dh: context.subscription.p256dh,
        auth: context.subscription.auth,
      },
      {
        title: rendered.pushTitle,
        body: rendered.pushBody,
        url: rendered.url ?? "",
        tag: `fakarni-campaign-${context.campaignId.slice(0, 8)}`,
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-72.png",
      },
    );
    if (result.ok) {
      const marked = await port.markSent(
        {
          deliveryId: context.deliveryId,
          providerMessageId: null,
          providerStatus: "accepted",
          meta: { subscriptionId: context.subscription.id, transport: "push" },
        },
        now,
      );
      if (marked) {
        await port.recordSent(context.campaignId, now);
        await port.touchCustomer(context.customerId, now);
        stats.sent += 1;
      }
      return "sent";
    }
    if (result.error === "vapid_not_configured") {
      await port.markSkipped(context.deliveryId, "push_not_configured", now);
      stats.skipped += 1;
      return "skipped";
    }
    if (result.gone) {
      await port.deletePushSubscription(context.subscription.id);
      await port.markSkipped(context.deliveryId, "push_subscription_gone", now);
      stats.skipped += 1;
      return "skipped";
    }
    return finishFailure(input, context, now, stats, result.error ?? "push_failed", true);
  }

  // ── WhatsApp Cloud ────────────────────────────────────────────────────────
  if (!runtime.whatsappCloudEnabled) {
    await port.markSkipped(context.deliveryId, "cloud_disabled", now);
    stats.skipped += 1;
    return "skipped";
  }
  if (!runtime.whatsappCloudConfigured) {
    await port.markSkipped(context.deliveryId, "cloud_not_configured", now);
    stats.skipped += 1;
    return "skipped";
  }
  if (!runtime.webhookConfigured) {
    await port.markSkipped(context.deliveryId, "webhook_not_configured", now);
    stats.skipped += 1;
    return "skipped";
  }
  const template = localizedTemplate(context);
  if (!isTemplateApproved(templateFacts(template))) {
    await port.markSkipped(context.deliveryId, "template_not_approved", now);
    stats.skipped += 1;
    return "skipped";
  }
  if (!context.customer.phone) {
    await port.markSkipped(context.deliveryId, "invalid_phone", now);
    stats.skipped += 1;
    return "skipped";
  }

  // Spend cap: pause the whole campaign rather than silently continuing.
  const unitCost = campaignUnitCostDa(context.campaign.costEstimate, context.campaign.total);
  if (context.campaign.spendCap !== null && unitCost !== null) {
    const projected = (cloudAcceptedThisMonth.count + 1) * unitCost;
    if (projected > context.campaign.spendCap) {
      await port.pauseCampaign(context.campaignId, "spend_cap", now);
      await port.releaseToQueue(context.deliveryId, now);
      stats.paused += 1;
      return "paused";
    }
  }

  const rendered = renderCampaignContent({
    campaign: {
      titleAr: context.campaign.titleAr,
      titleFr: context.campaign.titleFr,
      bodyAr: context.campaign.bodyAr,
      bodyFr: context.campaign.bodyFr,
      url: context.campaign.url,
    },
    customer: { name: context.customer.name, locale: context.customer.locale },
    shop: runtime.shop,
    template: context.template ?? undefined,
    templateValues: context.templateValues,
    url: (context.meta?.url as string | null | undefined) ?? context.campaign.url,
  });
  if (!rendered.variablesComplete || !rendered.templateName) {
    await port.markSkipped(context.deliveryId, "template_variables_missing", now);
    stats.skipped += 1;
    return "skipped";
  }

  const result = await providers.whatsappCloud.send({
    phoneE164: context.customer.phone,
    templateName: rendered.templateName,
    templateLang: rendered.templateLang,
    templateParams: rendered.templateParams,
    bodyText: rendered.templateBody,
  });

  if (result.accepted && result.providerMessageId) {
    const marked = await port.markSent(
      {
        deliveryId: context.deliveryId,
        providerMessageId: result.providerMessageId,
        providerStatus: result.providerStatus,
        meta: {
          templateName: rendered.templateName,
          templateLang: rendered.templateLang,
          httpStatus: result.httpStatus ?? null,
        },
      },
      now,
    );
    if (marked) {
      cloudAcceptedThisMonth.count += 1;
      await port.recordSent(context.campaignId, now);
      await port.touchCustomer(context.customerId, now);
      stats.sent += 1;
    }
    return "sent";
  }

  if (result.accepted && !result.providerMessageId) {
    // 2xx without a provider id is not acceptance we can defend: treat as a
    // retryable failure instead of claiming it went out.
    return finishFailure(input, context, now, stats, "cloud_missing_message_id", true);
  }

  return finishFailure(
    input,
    context,
    now,
    stats,
    result.error ?? "cloud_send_failed",
    result.retryable,
  );
}

async function finishFailure(
  input: DrainMessageQueueInput,
  context: DeliveryContext,
  now: Date,
  stats: DrainStats,
  error: string,
  retryable: boolean,
): Promise<"failed" | "retried"> {
  const { port } = input;
  const retryAt = retryable ? nextCampaignRetryAt(now, context.attempts, MAX_SEND_ATTEMPTS) : null;
  await port.markFailed(
    {
      deliveryId: context.deliveryId,
      attempts: context.attempts,
      error,
      retryAt,
    },
    now,
  );
  if (retryAt) {
    stats.retried += 1;
    return "retried";
  }
  await port.recordFailed(context.campaignId, now);
  stats.failed += 1;
  return "failed";
}

/**
 * One worker tick.
 *
 * Kill switch, send window and the daily cap are global interlocks: they stop
 * the whole drain and pause sending campaigns with a named reason, never fake
 * progress. Every claimed row is decided exactly once; the idempotency unique
 * index stays the final guard against a double send.
 */
export async function drainMessageQueue(input: DrainMessageQueueInput): Promise<DrainStats> {
  const now = input.now ?? new Date();
  const stats = emptyStats();
  const { port, runtime } = input;

  if (runtime.killSwitch) {
    stats.blocked = "kill_switch";
    stats.paused += await port.pauseAllSending("kill_switch", now);
    return stats;
  }
  if (!isSendWindowInstant(now)) {
    stats.blocked = "outside_window";
    stats.nextSlotAt = nextMessagingSlot(now).toISOString();
    return stats;
  }

  const dailyCap = Number.isFinite(runtime.dailyCap)
    ? runtime.dailyCap
    : DEFAULT_CAMPAIGN_DAILY_CAP;
  let sentToday = await port.countSentToday(now);
  if (!withinDailyCampaignCap(sentToday, dailyCap)) {
    stats.blocked = "daily_cap";
    stats.paused += await port.pauseAllSending("daily_cap", now);
    stats.nextSlotAt = nextMessagingSlot(now).toISOString();
    return stats;
  }

  stats.recovered = await port.recoverExpiredLeases(now);
  const limit = Math.max(1, Math.min(input.limit ?? DEFAULT_DRAIN_BATCH, 50));
  const claimed = await port.claimDue(now, limit);
  stats.claimed = claimed.length;

  const cloudAcceptedThisMonth = {
    count: await port.countAcceptedCloudThisMonth(now),
  };

  for (let index = 0; index < claimed.length; index += 1) {
    const context = claimed[index];
    if (!context) continue;
    const outcome = await dispatchDelivery(input, context, now, stats, cloudAcceptedThisMonth);
    if (outcome === "sent") {
      sentToday += 1;
      if (!withinDailyCampaignCap(sentToday, dailyCap)) {
        stats.paused += await port.pauseAllSending("daily_cap", now);
        // The remaining claims of this batch are released, never dropped and
        // never double-sent later: the delivery is still `claimed` until now.
        for (const leftover of claimed.slice(index + 1)) {
          await port.releaseToQueue(leftover.deliveryId, now);
        }
        break;
      }
    }
  }

  const finished = await port.completeFinishedCampaigns(now);
  stats.completed = finished.length;
  if (finished.length > 0 && input.notifyFinished) {
    await input.notifyFinished(finished);
  }
  return stats;
}

/** Export for tests: the default batch contract. */
export const MAX_DRAIN_BATCH = 50;

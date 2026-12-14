import "server-only";

import { getSettingsRow } from "@/lib/db/queries/public";
import { isSendWindowInstant } from "@/lib/domain/messaging";
import { startDueCampaigns } from "@/lib/notifications/messaging/campaigns";
import { createDrizzleMessageQueue } from "@/lib/notifications/messaging/queue";
import { buildMessagingRuntime } from "@/lib/notifications/messaging/runtime";
import {
  maybeSendManualQueueDigest,
  notifyCampaignBlocked,
  notifyCampaignFinished,
} from "@/lib/notifications/messaging/staff-notify";
import {
  DEFAULT_DRAIN_BATCH,
  drainMessageQueue,
  type DrainStats,
  type MessageQueuePort,
} from "@/lib/notifications/messaging/worker";
import { createMessagingProviders } from "@/lib/notifications/providers";
import type { MessagingProviders } from "@/lib/notifications/providers/types";

/**
 * The Messages-lane tick.
 *
 * Runs inside the same `cron_lock` tick as the reminder engine (the caller
 * holds the lease) and never takes the lock itself. Order:
 * 1. announce/notify campaigns that had to stop on a blocking gate;
 * 2. start scheduled campaigns whose 09:00–19:00 instant arrived;
 * 3. drain one batch of the delivery queue (push/Cloud only);
 * 4. notify finished campaigns and the 09:00 manual digest.
 *
 * The 48h reminder engine is untouched: this lane is additive and its failures
 * never fail the reminder tick.
 */

export type MessagingLaneDeps = {
  providers?: MessagingProviders;
  port?: MessageQueuePort;
  limit?: number;
};

export type MessagingLaneResult = {
  ok: boolean;
  skipped?: "settings_missing" | "outside_window";
  stats: Record<string, number>;
  started: number;
  failedToStart: number;
  error?: string;
};

function flattenStats(stats: DrainStats): Record<string, number> {
  const record: Record<string, number> = {
    claimed: stats.claimed,
    sent: stats.sent,
    failed: stats.failed,
    retried: stats.retried,
    skipped: stats.skipped,
    paused: stats.paused,
    completed: stats.completed,
    recovered: stats.recovered,
  };
  if (stats.blocked) record[`blocked_${stats.blocked}`] = 1;
  return record;
}

/** One lane tick, called from `runAutomation` after the reminder engine. */
export async function runMessagingLane(
  now: Date = new Date(),
  deps: MessagingLaneDeps = {},
): Promise<MessagingLaneResult> {
  const settings = await getSettingsRow();
  if (!settings) {
    return { ok: true, skipped: "settings_missing", stats: {}, started: 0, failedToStart: 0 };
  }

  const stats: Record<string, number> = {};
  let started = 0;
  let failedToStart = 0;

  try {
    const runtime = buildMessagingRuntime(settings);
    const providerRegistry = deps.providers ?? createMessagingProviders();
    const port = deps.port ?? createDrizzleMessageQueue();

    const inWindow = isSendWindowInstant(now);
    if (inWindow) {
      const due = await startDueCampaigns(now);
      started = due.started;
      failedToStart = due.failed.length;
      if (due.failed.length > 0) stats.campaigns_failed_to_start = due.failed.length;
      for (const failure of due.failed) {
        await notifyCampaignBlocked({
          campaignId: failure.campaignId,
          titleAr: failure.titleAr,
          titleFr: failure.titleFr,
          reason: failure.reason,
          now,
        }).catch((error: unknown) => {
          console.error("messaging blocked notification failed", error);
        });
      }
    }

    const drained = await drainMessageQueue({
      port,
      providers: providerRegistry,
      runtime,
      now,
      limit: deps.limit ?? DEFAULT_DRAIN_BATCH,
      notifyFinished: async (finished) => {
        await notifyCampaignFinished(finished, { now }).catch((error: unknown) => {
          console.error("messaging completion notification failed", error);
        });
      },
    });
    Object.assign(stats, flattenStats(drained));

    if (drained.blocked === "outside_window") {
      return {
        ok: true,
        skipped: "outside_window",
        stats,
        started,
        failedToStart,
      };
    }

    const digest = await maybeSendManualQueueDigest({ now }).catch((error: unknown) => {
      console.error("messaging digest failed", error);
      return null;
    });
    if (digest && digest.sent > 0) stats.staff_digest_sent = digest.sent;

    return { ok: true, stats, started, failedToStart };
  } catch (error) {
    const message = error instanceof Error ? error.message : "messaging_lane_failed";
    console.error("messaging lane failed", error);
    return { ok: false, stats, started, failedToStart, error: message };
  }
}

/**
 * Owner "send now" path: plans + activates the campaign (caller does that),
 * then drains a single batch so the UI can return honest progress. It never
 * promises instant completion.
 */
export async function drainMessagingNow(
  now: Date = new Date(),
  deps: MessagingLaneDeps = {},
): Promise<DrainStats> {
  const settings = await getSettingsRow();
  if (!settings) {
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
  const runtime = buildMessagingRuntime(settings);
  const port = deps.port ?? createDrizzleMessageQueue();
  const providers = deps.providers ?? createMessagingProviders();
  return drainMessageQueue({
    port,
    providers,
    runtime,
    now,
    limit: deps.limit ?? DEFAULT_DRAIN_BATCH,
    notifyFinished: async (finished) => {
      await notifyCampaignFinished(finished, { now }).catch((error: unknown) => {
        console.error("messaging completion notification failed", error);
      });
    },
  });
}

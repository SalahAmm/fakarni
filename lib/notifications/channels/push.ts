import "server-only";

import { eq } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { notifications, pushSubscriptions } from "@/lib/db/schema";
import { getVapidConfig } from "@/lib/env";
import {
  createNotification,
  dispatchNotification,
} from "@/lib/notifications/deliver";
import {
  pushNotificationSubjectKey,
  type ChannelSendResult,
  type PushChannel,
  type PushChannelInput,
} from "@/lib/notifications/channels/types";

async function ensureNotification(input: PushChannelInput): Promise<string | null> {
  const subjectKey = pushNotificationSubjectKey(input.planSubjectKey);
  const created = await createNotification({
    customerId: input.customerId,
    kind: input.kind === "promise" ? "promise" : "expiry",
    subjectKey,
    titleAr: input.titleAr,
    titleFr: input.titleFr,
    bodyAr: input.bodyAr,
    bodyFr: input.bodyFr,
    url: input.url,
  });
  if (created) return created;

  // The plan is being dispatched again (retry or a second engine): reuse the
  // notification row so the same reminder can never be sent twice under a
  // different id.
  const rows = await getReadDb()
    .select({ id: notifications.id })
    .from(notifications)
    .where(eq(notifications.subjectKey, subjectKey))
    .limit(1);
  return rows[0]?.id ?? null;
}

/**
 * Push channel.
 *
 * Reuses the legacy `notifications` content/dedupe table and
 * `dispatchNotification` (which owns the VAPID send, subscription failure
 * counters and dead-endpoint cleanup). It never touches WhatsApp: the engine
 * decided the fallback before calling the channel.
 */
export function createPushChannel(): PushChannel {
  return {
    id: "push",
    async send(input: PushChannelInput): Promise<ChannelSendResult> {
      if (!getVapidConfig()) {
        return { status: "skipped", reason: "push_not_configured" };
      }

      const subscriptions = await getReadDb()
        .select({ id: pushSubscriptions.id })
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.customerId, input.customerId))
        .limit(1);
      if (subscriptions.length === 0) {
        return { status: "skipped", reason: "no_push_subscription" };
      }

      const notificationId = await ensureNotification(input);
      if (!notificationId) {
        return { status: "failed", retryable: true, error: "notification_not_created" };
      }

      const result = await dispatchNotification(notificationId);
      if (result === "sent") {
        return {
          status: "sent",
          notificationId,
          providerStatus: "accepted",
          providerStatusAt: new Date(),
        };
      }
      if (result === "queued") {
        // All pushes failed but the customer has WhatsApp consent: the legacy
        // dispatcher marks the notification `queued_whatsapp`. That is not a
        // delivery; the engine retries the push ladder instead.
        return {
          status: "failed",
          retryable: true,
          notificationId,
          error: "push_failed",
        };
      }
      return {
        status: "skipped",
        notificationId,
        reason: "push_skipped",
      };
    },
  };
}

/** Default instance; exported for tests and the registry. */
export const pushChannel = createPushChannel();

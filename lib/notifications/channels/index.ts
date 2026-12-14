import "server-only";

import type { Settings } from "@/lib/db/schema";
import {
  createNoopCloudWhatsappChannel,
  createNoopManualWhatsappChannel,
  createNoopPushChannel,
} from "@/lib/notifications/channels/noop";
import { createPushChannel } from "@/lib/notifications/channels/push";
import {
  createCloudWhatsappChannel,
  isWhatsAppCloudConfigured,
} from "@/lib/notifications/channels/whatsapp-cloud";
import { createManualWhatsappChannel } from "@/lib/notifications/channels/whatsapp-manual";
import type { ReminderChannelRegistry } from "@/lib/notifications/channels/types";

export type {
  ChannelSendResult,
  CloudWhatsappInput,
  ManualWhatsappInput,
  PushChannelInput,
  ReminderChannelRegistry,
} from "@/lib/notifications/channels/types";
export {
  outboxIdempotencyKey,
  pushNotificationSubjectKey,
} from "@/lib/notifications/channels/types";
export { manualWhatsappHref } from "@/lib/notifications/channels/whatsapp-manual";
export {
  getWhatsAppCloudConfig,
  getWhatsAppWebhookSecrets,
  isWhatsAppCloudConfigured,
  type WhatsAppCloudConfig,
} from "@/lib/notifications/channels/whatsapp-cloud";

/**
 * Builds the channel registry for the current settings.
 *
 * A disabled channel is a real no-op with a reason instead of `undefined`, so
 * the engine always has the same shape. The engine still re-checks the pure
 * gates per customer (consent, opt-in, subscription); this registry only owns
 * the shop-wide flags and runtime configuration.
 */
export function getChannels(settings: Settings): ReminderChannelRegistry {
  const cloudConfigured = isWhatsAppCloudConfigured();
  return {
    push: settings.pushChannelEnabled
      ? createPushChannel()
      : createNoopPushChannel("push_disabled"),
    whatsapp_manual: settings.whatsappManualEnabled
      ? createManualWhatsappChannel()
      : createNoopManualWhatsappChannel("whatsapp_disabled"),
    whatsapp_cloud:
      settings.whatsappCloudEnabled && cloudConfigured
        ? createCloudWhatsappChannel()
        : createNoopCloudWhatsappChannel(
            settings.whatsappCloudEnabled ? "cloud_not_configured" : "cloud_disabled",
          ),
  };
}

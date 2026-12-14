import "server-only";

import type { Settings } from "@/lib/db/schema";
import { DEFAULT_CAMPAIGN_DAILY_CAP } from "@/lib/domain/messaging";
import { getVapidConfig } from "@/lib/env";
import { getWhatsAppWebhookSecrets } from "@/lib/notifications/channels/whatsapp-cloud";
import { isWhatsAppCloudConfigured } from "@/lib/notifications/channels/whatsapp-cloud";
import type { MessagingRuntime } from "@/lib/notifications/messaging/worker";

/**
 * Builds the worker's runtime flags from the settings row and the environment.
 *
 * The schema has no per-message price/monthly cap/daily cap columns yet (E2
 * follow-up); the documented default daily cap 200 is used until they land.
 */
export function buildMessagingRuntime(settings: Settings): MessagingRuntime {
  return {
    killSwitch: settings.messagingKillSwitch,
    pushEnabled: settings.pushChannelEnabled,
    pushConfigured: Boolean(getVapidConfig()),
    whatsappManualEnabled: settings.whatsappManualEnabled,
    whatsappCloudEnabled: settings.whatsappCloudEnabled,
    whatsappCloudConfigured: isWhatsAppCloudConfigured(),
    webhookConfigured: Boolean(getWhatsAppWebhookSecrets().appSecret),
    dailyCap: DEFAULT_CAMPAIGN_DAILY_CAP,
    shop: {
      shopNameAr: settings.shopNameAr,
      shopNameFr: settings.shopNameFr,
      giftNameAr: settings.giftNameAr,
      giftNameFr: settings.giftNameFr,
    },
  };
}

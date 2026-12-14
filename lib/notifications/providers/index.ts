import "server-only";

import { createManualTaskProvider } from "@/lib/notifications/providers/manual";
import { createWebPushProvider } from "@/lib/notifications/providers/push";
import type { MessagingProviderRegistry } from "@/lib/notifications/providers/types";
import { createGraphWhatsAppProvider } from "@/lib/notifications/providers/whatsapp-cloud";

/**
 * Production provider registry for the Messages lane.
 *
 * Channel flags/gates are checked by the caller (campaign gates + worker), not
 * here: the registry only owns the concrete transports.
 */
export function createMessagingProviders(): MessagingProviderRegistry {
  return {
    push: createWebPushProvider(),
    whatsappCloud: createGraphWhatsAppProvider(),
    manual: createManualTaskProvider(),
  };
}

export type {
  CloudMessage,
  CloudSendResult,
  ManualTask,
  ManualTaskProvider,
  MessagingProviderRegistry,
  MessagingProviders,
  PushMessage,
  PushProvider,
  PushSendResult,
  PushTarget,
  WhatsAppCloudProvider,
} from "@/lib/notifications/providers/types";

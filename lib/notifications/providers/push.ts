import "server-only";

import { sendPush } from "@/lib/push/webpush";
import type { PushProvider, PushSendResult } from "@/lib/notifications/providers/types";

/**
 * Web Push provider.
 *
 * Delegates the real VAPID send (with its 5 s timeout and 404/410 dead-endpoint
 * classification) to `lib/push/webpush`. The worker is the only caller that
 * reads `gone` to delete a dead subscription.
 */
export function createWebPushProvider(): PushProvider {
  return {
    id: "push",
    async send(target, message): Promise<PushSendResult> {
      const result = await sendPush(target, message);
      return {
        ok: result.ok,
        gone: result.gone,
        statusCode: result.statusCode,
        error: result.error,
      };
    },
  };
}

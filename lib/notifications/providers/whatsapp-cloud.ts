import "server-only";

import {
  getWhatsAppCloudConfig,
  type WhatsAppCloudConfig,
} from "@/lib/notifications/channels/whatsapp-cloud";
import { isRetryableProviderStatus } from "@/lib/domain/messaging";
import type {
  CloudMessage,
  CloudSendResult,
  WhatsAppCloudProvider,
} from "@/lib/notifications/providers/types";

const GRAPH_VERSION = "v20.0";
const GRAPH_TIMEOUT_MS = 8_000;

export type GraphWhatsAppDeps = {
  config?: WhatsAppCloudConfig | null;
  fetchImpl?: typeof fetch;
};

type GraphResponse = {
  messages?: Array<{ id?: string }>;
  error?: { message?: string; type?: string; code?: number };
};

/**
 * WhatsApp Cloud provider (Graph API, template messages only).
 *
 * A 2xx with a provider message id means accepted (status `sent`); delivery is
 * only ever set from the signature-verified webhook. 429/5xx/timeouts are
 * retryable, other 4xx are permanent.
 */
export function createGraphWhatsAppProvider(deps: GraphWhatsAppDeps = {}): WhatsAppCloudProvider {
  return {
    id: "whatsapp_cloud",
    async send(message: CloudMessage): Promise<CloudSendResult> {
      const config = deps.config === undefined ? getWhatsAppCloudConfig() : deps.config;
      if (!config) {
        return {
          accepted: false,
          retryable: false,
          providerMessageId: null,
          providerStatus: "not_configured",
          error: "cloud_not_configured",
        };
      }
      if (!message.templateName.trim()) {
        return {
          accepted: false,
          retryable: false,
          providerMessageId: null,
          providerStatus: "rejected",
          error: "no_whatsapp_template",
        };
      }

      const body = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: message.phoneE164.replace(/\D/g, ""),
        type: "template",
        template: {
          name: message.templateName.trim(),
          language: { code: message.templateLang },
          components: [
            {
              type: "body",
              parameters: message.templateParams.map((value) => ({
                type: "text",
                text: value,
              })),
            },
          ],
        },
      };

      try {
        const response = await (deps.fetchImpl ?? fetch)(
          `https://graph.facebook.com/${GRAPH_VERSION}/${config.phoneNumberId}/messages`,
          {
            method: "POST",
            headers: {
              authorization: `Bearer ${config.token}`,
              "content-type": "application/json",
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(GRAPH_TIMEOUT_MS),
            cache: "no-store",
          },
        );
        const payload = (await response.json().catch(() => null)) as GraphResponse | null;
        const messageId = payload?.messages?.[0]?.id ?? null;

        if (response.ok && messageId) {
          return {
            accepted: true,
            retryable: false,
            providerMessageId: messageId,
            providerStatus: "accepted",
            httpStatus: response.status,
          };
        }

        const error =
          payload?.error?.message ??
          (messageId === null && response.ok
            ? "cloud_missing_message_id"
            : `cloud_send_failed_${response.status}`);
        return {
          accepted: false,
          retryable: isRetryableProviderStatus(response.status),
          providerMessageId: null,
          providerStatus: "rejected",
          httpStatus: response.status,
          error,
        };
      } catch (error) {
        const messageText = error instanceof Error ? error.message : "cloud_send_failed";
        return {
          accepted: false,
          retryable: true,
          providerMessageId: null,
          providerStatus: "error",
          error: messageText,
        };
      }
    },
  };
}

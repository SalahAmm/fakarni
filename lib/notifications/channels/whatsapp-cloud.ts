import "server-only";

import { sql } from "drizzle-orm";

import { getWriteDb } from "@/lib/db/write";
import {
  outboxIdempotencyKey,
  type ChannelSendResult,
  type CloudWhatsappChannel,
  type CloudWhatsappInput,
} from "@/lib/notifications/channels/types";

const GRAPH_VERSION = "v20.0";
const CLOUD_TIMEOUT_MS = 8_000;

export type WhatsAppCloudConfig = {
  token: string;
  phoneNumberId: string;
  appSecret: string | null;
  webhookVerifyToken: string | null;
  wabaId: string | null;
};

/**
 * WhatsApp Cloud API configuration.
 *
 * Send capability needs the token and the phone number id; the app secret is
 * only needed to verify webhook signatures and the verify token only for the
 * GET handshake. All five variables are documented in `.env.example`.
 */
export function getWhatsAppCloudConfig(): WhatsAppCloudConfig | null {
  const token = process.env.WHATSAPP_CLOUD_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) return null;
  return {
    token,
    phoneNumberId,
    appSecret: process.env.WHATSAPP_APP_SECRET?.trim() || null,
    webhookVerifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() || null,
    wabaId: process.env.WHATSAPP_WABA_ID?.trim() || null,
  };
}

/** Env-level gate: Cloud sends are impossible without a token and number id. */
export function isWhatsAppCloudConfigured(): boolean {
  return getWhatsAppCloudConfig() !== null;
}

/**
 * Webhook credentials.
 *
 * Read separately from `getWhatsAppCloudConfig` so the inbound webhook can be
 * verified and the handshake answered even before a send token/number id is
 * configured (and vice versa).
 */
export function getWhatsAppWebhookSecrets(): {
  appSecret: string | null;
  verifyToken: string | null;
} {
  return {
    appSecret: process.env.WHATSAPP_APP_SECRET?.trim() || null,
    verifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() || null,
  };
}

type GraphResponse = {
  messages?: Array<{ id?: string }>;
  error?: { message?: string; type?: string; code?: number };
};

function retryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

async function upsertCloudOutbox(
  input: CloudWhatsappInput,
): Promise<{ id: string; status: string } | null> {
  const db = getWriteDb();
  const idempotencyKey = outboxIdempotencyKey(input.planId, "cloud");
  const result = await db.execute(sql`
    INSERT INTO whatsapp_outbox (
      customer_id, plan_id, mode, status, template_name, template_lang,
      template_params, body_text, idempotency_key, consent_at, consent_version
    )
    VALUES (
      ${input.customerId}::uuid,
      ${input.planId}::uuid,
      'cloud',
      'queued',
      ${input.templateName},
      ${input.templateLang},
      ${JSON.stringify(input.templateParams)}::jsonb,
      ${input.bodyText},
      ${idempotencyKey},
      ${input.consentAt.toISOString()}::timestamptz,
      ${input.consentVersion}
    )
    ON CONFLICT (idempotency_key) DO UPDATE SET
      template_name = EXCLUDED.template_name,
      template_lang = EXCLUDED.template_lang,
      template_params = EXCLUDED.template_params,
      body_text = EXCLUDED.body_text,
      status = CASE
        WHEN whatsapp_outbox.status IN ('failed', 'expired', 'cancelled') THEN 'queued'
        ELSE whatsapp_outbox.status
      END,
      updated_at = now()
    RETURNING id, status
  `);
  const row = result.rows[0] as { id: string; status: string } | undefined;
  return row ?? null;
}

async function markCloudOutbox(
  outboxId: string,
  update: {
    status: string;
    providerMessageId?: string | null;
    providerStatus?: string | null;
    error?: string | null;
    attemptsIncrement?: boolean;
  },
): Promise<void> {
  await getWriteDb().execute(sql`
    UPDATE whatsapp_outbox
    SET status = ${update.status},
        provider_message_id = COALESCE(${update.providerMessageId ?? null}, provider_message_id),
        provider_status = ${update.providerStatus ?? null},
        provider_status_at = now(),
        last_error = ${update.error ?? null},
        attempts = attempts + ${update.attemptsIncrement ? 1 : 0},
        updated_at = now()
    WHERE id = ${outboxId}::uuid
  `);
}

/**
 * WhatsApp Cloud channel.
 *
 * A 2xx from the Graph API means "accepted", not delivered: the row is marked
 * `sent` with the provider message id and the webhook later moves it to
 * `delivered`/`read`/`failed`. Owner flag, env vars and an approved template
 * are checked by the engine gate before this adapter is called.
 */
export function createCloudWhatsappChannel(): CloudWhatsappChannel {
  return {
    id: "whatsapp_cloud",
    async send(input: CloudWhatsappInput): Promise<ChannelSendResult> {
      const config = getWhatsAppCloudConfig();
      if (!config) {
        return { status: "skipped", reason: "cloud_not_configured" };
      }
      if (!input.templateName.trim()) {
        return { status: "skipped", reason: "no_whatsapp_template" };
      }

      const outbox = await upsertCloudOutbox(input);
      if (!outbox) {
        return { status: "failed", retryable: true, error: "outbox_not_created" };
      }
      if (outbox.status === "sent" || outbox.status === "delivered" || outbox.status === "read") {
        return {
          status: "sent",
          outboxId: outbox.id,
          providerStatus: outbox.status,
          providerStatusAt: new Date(),
          meta: { mode: "cloud", alreadyHandled: true },
        };
      }

      await markCloudOutbox(outbox.id, { status: "sending", attemptsIncrement: true });

      const body = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: input.phoneE164.replace(/\D/g, ""),
        type: "template",
        template: {
          name: input.templateName.trim(),
          language: { code: input.templateLang },
          components: [
            {
              type: "body",
              parameters: input.templateParams.map((value) => ({ type: "text", text: value })),
            },
          ],
        },
      };

      try {
        const response = await fetch(
          `https://graph.facebook.com/${GRAPH_VERSION}/${config.phoneNumberId}/messages`,
          {
            method: "POST",
            headers: {
              authorization: `Bearer ${config.token}`,
              "content-type": "application/json",
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(CLOUD_TIMEOUT_MS),
            cache: "no-store",
          },
        );
        const payload = (await response.json().catch(() => null)) as GraphResponse | null;
        const messageId = payload?.messages?.[0]?.id ?? null;

        if (response.ok && messageId) {
          await markCloudOutbox(outbox.id, {
            status: "sent",
            providerMessageId: messageId,
            providerStatus: "accepted",
          });
          return {
            status: "sent",
            outboxId: outbox.id,
            providerMessageId: messageId,
            providerStatus: "accepted",
            providerStatusAt: new Date(),
            meta: { mode: "cloud" },
          };
        }

        const error = payload?.error?.message ?? `cloud_send_failed_${response.status}`;
        await markCloudOutbox(outbox.id, {
          status: "failed",
          providerStatus: "rejected",
          error,
        });
        return {
          status: "failed",
          retryable: retryableStatus(response.status),
          outboxId: outbox.id,
          error,
          meta: { mode: "cloud", httpStatus: response.status },
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : "cloud_send_failed";
        await markCloudOutbox(outbox.id, {
          status: "failed",
          providerStatus: "error",
          error: message,
        });
        return {
          status: "failed",
          retryable: true,
          outboxId: outbox.id,
          error: message,
          meta: { mode: "cloud", transport: true },
        };
      }
    },
  };
}

export const cloudWhatsappChannel = createCloudWhatsappChannel();

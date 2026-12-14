import "server-only";

import { sql } from "drizzle-orm";

import { getWriteDb } from "@/lib/db/write";
import {
  outboxIdempotencyKey,
  type ChannelSendResult,
  type ManualWhatsappChannel,
  type ManualWhatsappInput,
} from "@/lib/notifications/channels/types";
import { whatsappHref } from "@/lib/domain/whatsapp";

type OutboxRow = { id: string; status: string };

/**
 * Manual WhatsApp channel.
 *
 * It writes (or reuses) a `whatsapp_outbox` row and stops there: the owner
 * sends the message from the queue and confirms it. The row is never marked
 * sent by the engine, and the engine's delivery row stays `queued` until the
 * owner confirms. The deep link is returned in `meta` for the owner UI.
 */
export function createManualWhatsappChannel(): ManualWhatsappChannel {
  return {
    id: "whatsapp_manual",
    async send(input: ManualWhatsappInput): Promise<ChannelSendResult> {
      const db = getWriteDb();
      const idempotencyKey = outboxIdempotencyKey(input.planId, "manual");
      const result = await db.execute(sql`
        INSERT INTO whatsapp_outbox (
          customer_id, plan_id, mode, status, template_name, template_lang,
          template_params, body_text, idempotency_key, consent_at, consent_version
        )
        VALUES (
          ${input.customerId}::uuid,
          ${input.planId}::uuid,
          'manual',
          'queued',
          NULL,
          ${input.templateLang},
          NULL,
          ${input.bodyText},
          ${idempotencyKey},
          ${input.consentAt.toISOString()}::timestamptz,
          ${input.consentVersion}
        )
        ON CONFLICT (idempotency_key) DO UPDATE SET
          body_text = EXCLUDED.body_text,
          consent_at = EXCLUDED.consent_at,
          consent_version = EXCLUDED.consent_version,
          status = CASE
            WHEN whatsapp_outbox.status IN ('failed', 'expired', 'cancelled') THEN 'queued'
            ELSE whatsapp_outbox.status
          END,
          updated_at = now()
        RETURNING id, status
      `);
      const row = result.rows[0] as OutboxRow | undefined;
      if (!row) {
        return { status: "failed", retryable: true, error: "outbox_not_created" };
      }

      if (row.status === "sent" || row.status === "delivered" || row.status === "read") {
        // Confirmed earlier (for example a retried plan): do not queue it again.
        return {
          status: "sent",
          outboxId: row.id,
          providerStatus: row.status,
          providerStatusAt: new Date(),
          meta: { mode: "manual", alreadyHandled: true },
        };
      }

      return {
        status: "queued",
        outboxId: row.id,
        providerStatus: "owner_pending",
        meta: {
          mode: "manual",
          outboxStatus: row.status,
        },
      };
    },
  };
}

/** Builds the wa.me deep link for a queued manual task. */
export function manualWhatsappHref(phoneE164: string, bodyText: string): string {
  return whatsappHref(phoneE164, bodyText);
}

export const manualWhatsappChannel = createManualWhatsappChannel();

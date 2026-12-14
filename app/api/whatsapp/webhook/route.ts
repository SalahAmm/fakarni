import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import { customers, events } from "@/lib/db/schema";
import { nextConsentVersion, isWhatsappStopText, whatsappConsentPatch } from "@/lib/domain/consent";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { cancelCustomerReminderWork } from "@/lib/notifications/plans";
import { getWhatsAppWebhookSecrets } from "@/lib/notifications/channels/whatsapp-cloud";
import { verifyWebhookToken, verifyWhatsAppSignature } from "@/lib/security/whatsapp-signature";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * WhatsApp Cloud webhook (ADR 0006).
 *
 * GET is the Meta subscription handshake. POST is signature-verified against
 * the raw body with the app secret, then:
 * - provider status updates move `whatsapp_outbox` / `reminder_deliveries`
 *   provider state (acceptance is not delivery; only the webhook says delivered);
 * - inbound messages record `whatsapp_last_inbound_at`, and «إيقاف/STOP» opts the
 *   customer out and cancels pending reminder work in the same transaction.
 *
 * Always 200 for a well-formed, correctly signed request so Meta does not retry;
 * transient database failures return 500 and let Meta retry idempotently.
 */

type WebhookStatus = {
  id?: string;
  status?: string;
  timestamp?: string;
  recipient_id?: string;
  errors?: Array<{ code?: number; title?: string; message?: string }>;
};

type WebhookMessage = {
  from?: string;
  id?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  button?: { text?: string };
};

const payloadSchema = z.object({
  object: z.string().optional(),
  entry: z
    .array(
      z.object({
        id: z.string().optional(),
        changes: z
          .array(
            z.object({
              field: z.string().optional(),
              value: z
                .object({
                  messaging_product: z.string().optional(),
                  metadata: z
                    .object({
                      display_phone_number: z.string().optional(),
                      phone_number_id: z.string().optional(),
                    })
                    .optional(),
                  statuses: z.array(z.record(z.string(), z.unknown())).optional(),
                  messages: z.array(z.record(z.string(), z.unknown())).optional(),
                })
                .passthrough()
                .optional(),
            }),
          )
          .optional(),
      }),
    )
    .optional(),
});

export async function GET(request: Request) {
  const { verifyToken } = getWhatsAppWebhookSecrets();
  if (!verifyToken) {
    return Response.json({ ok: false, error: "webhook_not_configured" }, { status: 503 });
  }
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const challenge = url.searchParams.get("hub.challenge") ?? "";
  if (
    mode !== "subscribe" ||
    !verifyWebhookToken(url.searchParams.get("hub.verify_token"), verifyToken)
  ) {
    return new Response(null, { status: 403 });
  }
  return new Response(challenge, {
    status: 200,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

export async function POST(request: Request) {
  const { appSecret } = getWhatsAppWebhookSecrets();
  if (!appSecret) {
    return Response.json({ ok: false, error: "webhook_not_configured" }, { status: 503 });
  }

  const rawBody = await request.text();
  const valid = verifyWhatsAppSignature({
    rawBody,
    signature: request.headers.get("x-hub-signature-256"),
    appSecret,
  });
  if (!valid) return new Response(null, { status: 401 });

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = payloadSchema.safeParse(json);
  if (!parsed.success) return new Response(null, { status: 400 });

  try {
    for (const entry of parsed.data.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field && change.field !== "messages") continue;
        const value = change.value;
        if (!value) continue;
        if (value.statuses?.length) {
          for (const status of value.statuses) {
            await applyStatus(status as WebhookStatus);
          }
        }
        if (value.messages?.length) {
          for (const message of value.messages) {
            await applyInbound(message as WebhookMessage);
          }
        }
      }
    }
  } catch (error) {
    console.error("whatsapp webhook failed", error);
    return Response.json({ ok: false, error: "webhook_failed" }, { status: 500 });
  }

  return Response.json({ ok: true });
}

const DELIVERY_STATUS: Record<string, "sent" | "delivered" | "failed"> = {
  sent: "sent",
  delivered: "delivered",
  read: "delivered",
  failed: "failed",
};

async function applyStatus(status: WebhookStatus): Promise<void> {
  const providerMessageId = status.id?.trim();
  const providerStatus = status.status?.trim().toLowerCase();
  if (!providerMessageId || !providerStatus) return;

  const deliveryStatus = DELIVERY_STATUS[providerStatus];
  if (!deliveryStatus) return;
  const error = status.errors?.[0]?.title ?? status.errors?.[0]?.message ?? null;

  const db = getWriteDb();
  await db.execute(sql`
    UPDATE whatsapp_outbox
    SET status = CASE
          WHEN ${providerStatus} IN ('sent', 'delivered', 'read')
            AND status IN ('queued', 'claimed', 'sending', 'sent', 'delivered', 'read')
            THEN ${providerStatus}
          WHEN ${providerStatus} = 'failed' AND status NOT IN ('cancelled', 'expired')
            THEN 'failed'
          ELSE status
        END,
        provider_status = ${providerStatus},
        provider_status_at = now(),
        last_error = CASE WHEN ${error}::text IS NULL THEN last_error ELSE ${error} END,
        updated_at = now()
    WHERE provider_message_id = ${providerMessageId}
  `);

  await db.execute(sql`
    UPDATE reminder_deliveries
    SET status = CASE
          WHEN ${deliveryStatus} = 'failed' AND status NOT IN ('cancelled', 'expired') THEN 'failed'
          WHEN ${deliveryStatus} = 'sent' AND status IN ('sending', 'queued', 'sent') THEN 'sent'
          WHEN ${deliveryStatus} = 'delivered' AND status IN ('sending', 'queued', 'sent', 'delivered') THEN 'delivered'
          ELSE status
        END,
        provider_status = ${providerStatus},
        provider_status_at = now(),
        last_error = CASE WHEN ${error}::text IS NULL THEN last_error ELSE ${error} END,
        updated_at = now()
    WHERE provider_message_id = ${providerMessageId}
  `);
}

async function applyInbound(message: WebhookMessage): Promise<void> {
  const from = message.from?.trim();
  if (!from) return;
  const phone = normalizeAlgerianPhone(from);
  if (!phone) return;
  const body = message.text?.body ?? message.button?.text ?? "";
  const stop = isWhatsappStopText(body);
  const now = new Date();

  const rows = await getReadDb()
    .select({ id: customers.id, consentVersion: customers.consentVersion })
    .from(customers)
    .where(and(eq(customers.phone, phone), isNull(customers.deletedAt)))
    .limit(1);
  const customer = rows[0];
  // Unknown numbers are ignored: an inbound message never creates a customer.
  if (!customer) return;

  const db = getWriteDb();
  await db.transaction(async (tx) => {
    await tx
      .update(customers)
      .set({
        whatsappLastInboundAt: now,
        ...(stop
          ? {
              ...whatsappConsentPatch(false, now, "webhook"),
              consentVersion: nextConsentVersion(customer.consentVersion),
            }
          : {}),
        updatedAt: now,
      })
      .where(eq(customers.id, customer.id));

    if (stop) {
      await cancelCustomerReminderWork(tx, customer.id, "whatsapp_stop");
    }

    await tx.insert(events).values({
      type: "whatsapp_inbound",
      customerId: customer.id,
      meta: { optOut: stop },
    });
  });
}

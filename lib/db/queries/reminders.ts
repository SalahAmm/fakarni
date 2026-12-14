import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";

export type WaQueueRow = {
  outboxId: string;
  customerId: string;
  name: string | null;
  phone: string;
  locale: "ar" | "fr";
  body: string;
  status: "queued" | "claimed";
  createdAt: string;
};

/** Owner WhatsApp tasks waiting to be claimed/confirmed, oldest first. */
export async function getWhatsappQueue(limit = 20): Promise<WaQueueRow[]> {
  const result = await getReadDb().execute(sql`
    SELECT
      o.id AS outbox_id, o.customer_id, c.name, c.phone, c.locale,
      o.body_text, o.status, o.created_at
    FROM whatsapp_outbox o
    JOIN customers c ON c.id = o.customer_id
    WHERE o.status IN ('queued', 'claimed')
      AND c.deleted_at IS NULL
    ORDER BY o.created_at ASC
    LIMIT ${limit}
  `);
  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    outboxId: String(row.outbox_id),
    customerId: String(row.customer_id),
    name: row.name ? String(row.name) : null,
    phone: String(row.phone),
    locale: row.locale === "fr" ? "fr" : "ar",
    body: String(row.body_text),
    status: row.status === "claimed" ? "claimed" : "queued",
    createdAt: new Date(row.created_at as string).toISOString(),
  }));
}

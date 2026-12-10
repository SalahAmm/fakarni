import "server-only";

import { and, eq, isNull, sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { customers, pushSubscriptions } from "@/lib/db/schema";

export type BroadcastSegment = "all" | "visitors" | "buyers";

export async function getBroadcastRecipients(segment: BroadcastSegment) {
  const db = getReadDb();
  const filters = [
    isNull(customers.deletedAt),
    eq(customers.whatsappOptIn, true),
  ];
  if (segment !== "all") filters.push(eq(customers.stage, segment === "visitors" ? "visitor" : "buyer"));
  const rows = await db
    .select({
      subscriptionId: pushSubscriptions.id,
      customerId: customers.id,
      locale: customers.locale,
      endpoint: pushSubscriptions.endpoint,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth,
    })
    .from(pushSubscriptions)
    .innerJoin(customers, eq(customers.id, pushSubscriptions.customerId))
    .where(and(...filters));
  return rows;
}

export async function getBroadcastCounts() {
  const db = getReadDb();
  const result = await db.execute(sql`
    SELECT
      count(*)::int AS subscriptions,
      count(DISTINCT s.customer_id)::int AS customers
    FROM push_subscriptions s
    JOIN customers c ON c.id = s.customer_id
    WHERE c.deleted_at IS NULL AND c.whatsapp_opt_in = true
  `);
  return (result.rows[0] ?? { subscriptions: 0, customers: 0 }) as {
    subscriptions: number | string;
    customers: number | string;
  };
}

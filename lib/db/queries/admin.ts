import "server-only";

import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import {
  campaigns,
  cronRuns,
  customers,
  notifications,
  vouchers,
} from "@/lib/db/schema";
import { addDays, localDateKey } from "@/lib/domain/time";

export type DashboardStats = {
  customers: number;
  buyers: number;
  activeVisitors: number;
  referralOrders: number;
  pushSubscribers: number;
  noPushCustomers: number;
  orderValue: number;
  collected: number;
  lastCron: {
    startedAt: string;
    finishedAt: string | null;
    status: string;
  } | null;
  series: Array<{ day: string; claims: number; purchases: number }>;
};

export async function getDashboardStats(): Promise<DashboardStats> {
  const db = getReadDb();
  const [customerCounts, referralCount, pushCount, totals, lastCron, claimSeries, purchaseSeries, activeVoucherCount] =
    await Promise.all([
      db.execute(sql`
        SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE stage = 'buyer')::int AS buyers
        FROM customers
        WHERE deleted_at IS NULL
      `),
      db.execute(sql`
        SELECT count(*)::int AS total
        FROM purchases p
        JOIN customers c ON c.id = p.customer_id
        WHERE c.deleted_at IS NULL AND c.referred_by_id IS NOT NULL
      `),
      db.execute(sql`
        SELECT
          count(DISTINCT customer_id)::int AS push_customers,
          (SELECT count(*)::int FROM customers WHERE deleted_at IS NULL) -
            count(DISTINCT customer_id)::int AS no_push
        FROM push_subscriptions
      `),
      db.execute(sql`
        SELECT coalesce(sum(total_da),0)::int AS total, coalesce(sum(paid_da),0)::int AS paid
        FROM purchases
      `),
      db
        .select({
          startedAt: cronRuns.startedAt,
          finishedAt: cronRuns.finishedAt,
          status: cronRuns.status,
        })
        .from(cronRuns)
        .orderBy(desc(cronRuns.startedAt))
        .limit(1),
      db.execute(sql`
        SELECT to_char((created_at AT TIME ZONE 'Africa/Algiers')::date, 'YYYY-MM-DD') AS day,
               count(*)::int AS claims
        FROM customers
        WHERE deleted_at IS NULL AND created_at >= now() - interval '14 days'
        GROUP BY 1
        ORDER BY 1
      `),
      db.execute(sql`
        SELECT to_char((created_at AT TIME ZONE 'Africa/Algiers')::date, 'YYYY-MM-DD') AS day,
               count(*)::int AS purchases
        FROM purchases
        WHERE created_at >= now() - interval '14 days'
        GROUP BY 1
        ORDER BY 1
      `),
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(vouchers)
        .where(
          and(
            isNull(vouchers.usedAt),
            gt(vouchers.expiresAt, new Date()),
            eq(vouchers.kind, "visitor"),
          ),
        ),
    ]);

  const customersRow = (customerCounts.rows[0] ?? {}) as {
    total?: number | string;
    buyers?: number | string;
  };
  const totalCustomers = Number(customersRow.total ?? 0);
  const buyers = Number(customersRow.buyers ?? 0);
  const referralOrders = Number(
    (referralCount.rows[0] as { total?: number | string } | undefined)?.total ?? 0,
  );
  const pushRow = (pushCount.rows[0] ?? {}) as {
    push_customers?: number | string;
    no_push?: number | string;
  };
  const totalsRow = (totals.rows[0] ?? {}) as {
    total?: number | string;
    paid?: number | string;
  };

  const days = new Map<string, { claims: number; purchases: number }>();
  for (const row of claimSeries.rows as Array<{ day: string; claims: number | string }>) {
    days.set(row.day, { claims: Number(row.claims), purchases: 0 });
  }
  for (const row of purchaseSeries.rows as Array<{ day: string; purchases: number | string }>) {
    const current = days.get(row.day) ?? { claims: 0, purchases: 0 };
    current.purchases = Number(row.purchases);
    days.set(row.day, current);
  }
  const series: Array<{ day: string; claims: number; purchases: number }> = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const key = localDateKey(addDays(new Date(), -offset));
    series.push({ day: key, ...(days.get(key) ?? { claims: 0, purchases: 0 }) });
  }

  return {
    customers: totalCustomers,
    buyers,
    activeVisitors: Number(
      (activeVoucherCount[0] as { total?: number | string } | undefined)?.total ?? 0,
    ),
    referralOrders,
    pushSubscribers: Number(pushRow.push_customers ?? 0),
    noPushCustomers: Math.max(0, Number(pushRow.no_push ?? totalCustomers)),
    orderValue: Number(totalsRow.total ?? 0),
    collected: Number(totalsRow.paid ?? 0),
    lastCron: lastCron[0]
      ? {
          startedAt: lastCron[0].startedAt.toISOString(),
          finishedAt: lastCron[0].finishedAt?.toISOString() ?? null,
          status: lastCron[0].status,
        }
      : null,
    series,
  };
}

export async function getRecentClaims(limit = 6) {
  const db = getReadDb();
  return db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
      stage: customers.stage,
      createdAt: customers.createdAt,
    })
    .from(customers)
    .where(isNull(customers.deletedAt))
    .orderBy(desc(customers.createdAt))
    .limit(limit);
}

export async function getRecentCampaigns(limit = 5) {
  const db = getReadDb();
  return db
    .select()
    .from(campaigns)
    .orderBy(desc(campaigns.createdAt))
    .limit(limit);
}

export async function getQueuedNotificationCount(): Promise<number> {
  const db = getReadDb();
  const rows = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(notifications)
    .where(eq(notifications.status, "queued_whatsapp"));
  return Number((rows[0] as { total?: number | string } | undefined)?.total ?? 0);
}

export async function getPurchaseTotals() {
  const db = getReadDb();
  const rows = await db.execute(sql`
    SELECT coalesce(sum(total_da),0)::int AS total,
           coalesce(sum(paid_da),0)::int AS paid,
           count(*)::int AS count
    FROM purchases
  `);
  return (rows.rows[0] ?? { total: 0, paid: 0, count: 0 }) as {
    total: number | string;
    paid: number | string;
    count: number | string;
  };
}

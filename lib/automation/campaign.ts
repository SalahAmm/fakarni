import "server-only";

import { eq, sql } from "drizzle-orm";

import { getWriteDb } from "@/lib/db/write";
import { campaigns, campaignDeliveries, customers, pushSubscriptions } from "@/lib/db/schema";
import { shopUrl } from "@/lib/domain/urls";
import type { Locale } from "@/lib/domain/locales";
import { sendPush } from "@/lib/push/webpush";

export async function processCampaign(campaignId: string): Promise<number> {
  const db = getWriteDb();
  const campaignRows = await db
    .select()
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .limit(1);
  const campaign = campaignRows[0];
  if (!campaign || (campaign.status !== "sending" && campaign.status !== "draft")) {
    return 0;
  }
  if (campaign.status === "draft") {
    await db.update(campaigns).set({ status: "sending", startedAt: new Date() }).where(eq(campaigns.id, campaignId));
  }

  const claimed = await db.execute(sql`
    WITH picked AS (
      SELECT id FROM campaign_deliveries
      WHERE campaign_id = ${campaignId} AND status = 'pending'
      ORDER BY created_at ASC
      LIMIT 150
      FOR UPDATE SKIP LOCKED
    )
    UPDATE campaign_deliveries d
    SET status = 'sending'
    FROM picked
    WHERE d.id = picked.id
    RETURNING d.id, d.subscription_id
  `);

  const deliveries = claimed.rows as Array<{ id: string; subscription_id: string }>;
  let sentCount = 0;
  let failedCount = 0;

  for (const delivery of deliveries) {
    const rows = await getWriteDb()
      .select({
        subscription: pushSubscriptions,
        customer: customers,
      })
      .from(pushSubscriptions)
      .innerJoin(customers, eq(customers.id, pushSubscriptions.customerId))
      .where(eq(pushSubscriptions.id, delivery.subscription_id))
      .limit(1);
    const target = rows[0];
    if (!target) {
      await db.update(campaignDeliveries).set({ status: "failed", error: "missing_subscription" }).where(eq(campaignDeliveries.id, delivery.id));
      failedCount += 1;
      continue;
    }
    const locale: Locale = target.customer.locale === "fr" ? "fr" : "ar";
    const result = await sendPush(
      {
        endpoint: target.subscription.endpoint,
        p256dh: target.subscription.p256dh,
        auth: target.subscription.auth,
      },
      {
        title: locale === "ar" ? campaign.titleAr : campaign.titleFr,
        body: locale === "ar" ? campaign.bodyAr : campaign.bodyFr,
        url: campaign.url || shopUrl(locale),
        tag: `campaign-${campaign.id}`,
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-72.png",
      },
    );
    if (result.ok) {
      sentCount += 1;
      await db.update(campaignDeliveries).set({ status: "sent", sentAt: new Date() }).where(eq(campaignDeliveries.id, delivery.id));
    } else {
      failedCount += 1;
      await db
        .update(campaignDeliveries)
        .set({ status: "failed", error: result.error ?? "push_failed" })
        .where(eq(campaignDeliveries.id, delivery.id));
      if (result.gone) {
        await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, target.subscription.id));
      }
    }
  }

  if (sentCount > 0 || failedCount > 0) {
    await db
      .update(campaigns)
      .set({
        sent: sql`${campaigns.sent} + ${sentCount}`,
        failed: sql`${campaigns.failed} + ${failedCount}`,
      })
      .where(eq(campaigns.id, campaignId));
  }

  const pending = await db.execute(sql`
    SELECT count(*)::int AS total FROM campaign_deliveries
    WHERE campaign_id = ${campaignId} AND status IN ('pending','sending')
  `);
  const pendingCount = Number((pending.rows[0] as { total?: number | string } | undefined)?.total ?? 0);
  if (pendingCount === 0) {
    await db
      .update(campaigns)
      .set({ status: "sent", finishedAt: new Date() })
      .where(eq(campaigns.id, campaignId));
  }
  return sentCount;
}

import "server-only";

import { and, eq } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import {
  customers,
  notifications,
  pushSubscriptions,
} from "@/lib/db/schema";
import { cardUrl } from "@/lib/domain/urls";
import type { Locale } from "@/lib/domain/locales";
import { sendPush } from "@/lib/push/webpush";

export type NotificationDraft = {
  customerId: string;
  kind: string;
  subjectKey: string;
  titleAr: string;
  titleFr: string;
  bodyAr: string;
  bodyFr: string;
  url?: string | null;
};

export async function createNotification(
  draft: NotificationDraft,
): Promise<string | null> {
  const db = getWriteDb();
  const rows = await db
    .insert(notifications)
    .values({
      customerId: draft.customerId,
      kind: draft.kind,
      subjectKey: draft.subjectKey,
      channel: "push",
      status: "pending",
      titleAr: draft.titleAr,
      titleFr: draft.titleFr,
      bodyAr: draft.bodyAr,
      bodyFr: draft.bodyFr,
      url: draft.url ?? null,
    })
    .onConflictDoNothing({ target: notifications.subjectKey })
    .returning({ id: notifications.id });
  return rows[0]?.id ?? null;
}

export async function dispatchNotification(notificationId: string): Promise<"sent" | "queued" | "skipped"> {
  const db = getWriteDb();
  const rows = await db
    .select({
      notification: notifications,
      customer: customers,
    })
    .from(notifications)
    .innerJoin(customers, eq(customers.id, notifications.customerId))
    .where(eq(notifications.id, notificationId))
    .limit(1);
  const row = rows[0];
  if (!row) return "skipped";
  if (row.notification.status === "sent" || row.notification.status === "handled") {
    return "sent";
  }

  const locale: Locale = row.customer.locale === "fr" ? "fr" : "ar";
  const title = locale === "ar" ? row.notification.titleAr : row.notification.titleFr;
  const body = locale === "ar" ? row.notification.bodyAr : row.notification.bodyFr;
  const url =
    row.notification.url ?? cardUrl(locale, row.customer.publicToken);

  const subscriptions = await getReadDb()
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.customerId, row.customer.id));

  if (subscriptions.length === 0) {
    if (!row.customer.whatsappOptIn) {
      await db
        .update(notifications)
        .set({
          status: "skipped",
          lastError: "no_consent_and_no_push",
          attempts: row.notification.attempts + 1,
        })
        .where(eq(notifications.id, notificationId));
      return "skipped";
    }
    await db
      .update(notifications)
      .set({
        status: "queued_whatsapp",
        channel: "whatsapp",
        lastError: "no_push_subscription",
        attempts: row.notification.attempts + 1,
      })
      .where(eq(notifications.id, notificationId));
    return "queued";
  }

  let sent = 0;
  let lastError: string | null = null;
  for (const subscription of subscriptions) {
    const result = await sendPush(
      {
        endpoint: subscription.endpoint,
        p256dh: subscription.p256dh,
        auth: subscription.auth,
      },
      {
        title,
        body,
        url,
        tag: `fakarni-${row.notification.kind}-${row.notification.id.slice(0, 8)}`,
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-72.png",
      },
    );
    if (result.ok) {
      sent += 1;
      await db
        .update(pushSubscriptions)
        .set({ lastSuccessAt: new Date(), failureCount: 0 })
        .where(eq(pushSubscriptions.id, subscription.id));
    } else {
      lastError = result.error ?? "push_failed";
      if (result.gone) {
        await db
          .delete(pushSubscriptions)
          .where(eq(pushSubscriptions.id, subscription.id));
      } else {
        await db
          .update(pushSubscriptions)
          .set({
            lastFailureAt: new Date(),
            failureCount: subscription.failureCount + 1,
          })
          .where(eq(pushSubscriptions.id, subscription.id));
      }
    }
  }

  if (sent > 0) {
    await db
      .update(notifications)
      .set({
        status: "sent",
        channel: "push",
        sentAt: new Date(),
        attempts: row.notification.attempts + 1,
        lastError: null,
      })
      .where(eq(notifications.id, notificationId));
    return "sent";
  }

  await db
    .update(notifications)
    .set({
      status: row.customer.whatsappOptIn ? "queued_whatsapp" : "skipped",
      channel: "whatsapp",
      attempts: row.notification.attempts + 1,
      lastError: row.customer.whatsappOptIn ? lastError : "push_failed_no_consent",
    })
    .where(eq(notifications.id, notificationId));
  return row.customer.whatsappOptIn ? "queued" : "skipped";
}

export async function dispatchPendingNotifications(limit = 30): Promise<number> {
  const db = getReadDb();
  const rows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(
      and(
        eq(notifications.status, "pending"),
        eq(notifications.channel, "push"),
      ),
    )
    .limit(limit);
  for (const row of rows) {
    await dispatchNotification(row.id);
  }
  return rows.length;
}

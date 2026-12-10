import "server-only";

import { and, desc, eq, inArray, isNull } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { customers, notifications, outreach } from "@/lib/db/schema";
import type { Locale } from "@/lib/domain/locales";

export type FollowUpItem = {
  notificationId: string;
  customerId: string;
  name: string;
  phone: string;
  locale: Locale;
  kind: string;
  title: string;
  body: string;
  createdAt: string;
  lastOutreachAt: string | null;
};

const KIND_PRIORITY: Record<string, number> = {
  expiry: 1,
  nudge: 2,
  birthday: 3,
  care: 4,
  referral: 5,
};

export async function getFollowUpItems(limit = 60): Promise<FollowUpItem[]> {
  const db = getReadDb();
  const rows = await db
    .select({
      notificationId: notifications.id,
      customerId: customers.id,
      name: customers.name,
      phone: customers.phone,
      locale: customers.locale,
      kind: notifications.kind,
      titleAr: notifications.titleAr,
      titleFr: notifications.titleFr,
      bodyAr: notifications.bodyAr,
      bodyFr: notifications.bodyFr,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .innerJoin(customers, eq(customers.id, notifications.customerId))
    .where(
      and(
        inArray(notifications.status, ["queued_whatsapp", "failed"]),
        isNull(customers.deletedAt),
      ),
    )
    .orderBy(desc(notifications.createdAt))
    .limit(limit * 3);

  const byCustomer = new Map<string, FollowUpItem>();
  for (const row of rows) {
    const locale: Locale = row.locale === "fr" ? "fr" : "ar";
    const candidate: FollowUpItem = {
      notificationId: row.notificationId,
      customerId: row.customerId,
      name: row.name,
      phone: row.phone,
      locale,
      kind: row.kind,
      title: locale === "ar" ? row.titleAr : row.titleFr,
      body: locale === "ar" ? row.bodyAr : row.bodyFr,
      createdAt: row.createdAt.toISOString(),
      lastOutreachAt: null,
    };
    const existing = byCustomer.get(row.customerId);
    if (!existing) {
      byCustomer.set(row.customerId, candidate);
      continue;
    }
    const candidatePriority = KIND_PRIORITY[candidate.kind] ?? 99;
    const existingPriority = KIND_PRIORITY[existing.kind] ?? 99;
    if (candidatePriority < existingPriority) {
      byCustomer.set(row.customerId, candidate);
    }
  }

  const items = Array.from(byCustomer.values()).slice(0, limit);
  const customerIds = items.map((item) => item.customerId);
  if (customerIds.length > 0) {
    const outreachRows = await db
      .select({
        customerId: outreach.customerId,
        sentAt: outreach.sentAt,
      })
      .from(outreach)
      .where(inArray(outreach.customerId, customerIds))
      .orderBy(desc(outreach.sentAt));
    const last = new Map<string, string>();
    for (const row of outreachRows) {
      if (!last.has(row.customerId)) last.set(row.customerId, row.sentAt.toISOString());
    }
    for (const item of items) {
      item.lastOutreachAt = last.get(item.customerId) ?? null;
    }
  }

  return items;
}

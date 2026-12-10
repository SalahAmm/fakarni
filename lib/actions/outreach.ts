"use server";

import { refresh } from "next/cache";
import { eq } from "drizzle-orm";

import { requireAdmin } from "@/lib/auth/guard";
import { getWriteDb } from "@/lib/db/write";
import { notifications, outreach } from "@/lib/db/schema";
import { defaultLocale, isLocale } from "@/lib/domain/locales";

export async function logOutreachAction(formData: FormData): Promise<void> {
  const localeValue = formData.get("locale");
  const locale = typeof localeValue === "string" && isLocale(localeValue) ? localeValue : defaultLocale;
  await requireAdmin(locale);
  const customerId = formData.get("customerId");
  const notificationId = formData.get("notificationId");
  const message = formData.get("message");
  if (typeof customerId !== "string" || !customerId) return;
  const db = getWriteDb();
  await db.insert(outreach).values({
    customerId,
    notificationId: typeof notificationId === "string" && notificationId ? notificationId : null,
    kind: "whatsapp",
    message: typeof message === "string" ? message : null,
  });
  if (typeof notificationId === "string" && notificationId) {
    await db
      .update(notifications)
      .set({ status: "handled", handledAt: new Date() })
      .where(eq(notifications.id, notificationId));
  }
  refresh();
}

export async function dismissNotificationAction(formData: FormData): Promise<void> {
  const localeValue = formData.get("locale");
  const locale = typeof localeValue === "string" && isLocale(localeValue) ? localeValue : defaultLocale;
  await requireAdmin(locale);
  const notificationId = formData.get("notificationId");
  if (typeof notificationId !== "string" || !notificationId) return;
  await getWriteDb()
    .update(notifications)
    .set({ status: "skipped", handledAt: new Date() })
    .where(eq(notifications.id, notificationId));
  refresh();
}

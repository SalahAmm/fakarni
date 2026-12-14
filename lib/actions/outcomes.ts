"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import { getWriteDb } from "@/lib/db/write";
import { customers } from "@/lib/db/schema";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { outcomeSchema, recordOutcomeInTx } from "@/lib/outcomes/record";
import { cancelCustomerReminderWork } from "@/lib/notifications/plans";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function markOutcomeAction(formData: FormData): Promise<void> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  await requireAdmin(locale);

  const parsed = outcomeSchema.safeParse({
    locale,
    customerId: text(formData, "customerId"),
    kind: text(formData, "kind"),
    note: text(formData, "note"),
    idempotencyKey: text(formData, "idempotencyKey") || undefined,
  });
  if (!parsed.success) return;

  const db = getWriteDb();
  await db.transaction(async (tx) => {
    await recordOutcomeInTx(tx, parsed.data);
  });

  refresh();
}

export async function markContactedAction(formData: FormData): Promise<void> {
  return markOutcomeAction(formData);
}

export async function deleteCustomerAction(formData: FormData): Promise<void> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  await requireAdmin(locale);
  const customerId = text(formData, "customerId");
  if (!z.string().uuid().safeParse(customerId).success) return;

  await getWriteDb().transaction(async (tx) => {
    await tx
      .update(customers)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(customers.id, customerId), isNull(customers.deletedAt)));
    await cancelCustomerReminderWork(tx, customerId, "customer_deleted");
  });
  redirect(`/${locale}/admin`);
}

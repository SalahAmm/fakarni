"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import { getWriteDb } from "@/lib/db/write";
import { auditLog, customers, outcomes, vouchers } from "@/lib/db/schema";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { outcomeSchema, recordOutcomeInTx } from "@/lib/outcomes/record";
import { cancelCustomerReminderWork } from "@/lib/notifications/plans";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function markOutcomeAction(
  formData: FormData,
): Promise<{ outcomeId: string | null }> {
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
  if (!parsed.success) return { outcomeId: null };

  const db = getWriteDb();
  const outcomeId = await db.transaction(async (tx) => recordOutcomeInTx(tx, parsed.data));

  refresh();
  return { outcomeId };
}

/**
 * Compensating undo for the toast (2-minute window). Soft-reverts the outcome
 * and restores the voucher/stage changes the write made, audited. Outcomes
 * read by Today/return-rate already exclude reverted rows.
 */
export async function undoOutcomeAction(
  formData: FormData,
): Promise<{ ok: boolean }> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  await requireAdmin(locale);
  const outcomeId = text(formData, "outcomeId");
  if (!z.string().uuid().safeParse(outcomeId).success) return { ok: false };

  const db = getWriteDb();
  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(outcomes)
      .where(and(eq(outcomes.id, outcomeId), isNull(outcomes.revertedAt)))
      .orderBy(desc(outcomes.createdAt))
      .limit(1);
    const outcome = rows[0];
    if (!outcome) return false;
    if (Date.now() - outcome.createdAt.getTime() > 2 * 60_000) return false;

    const now = new Date();
    await tx
      .update(outcomes)
      .set({ revertedAt: now })
      .where(and(eq(outcomes.id, outcomeId), isNull(outcomes.revertedAt)));

    if (outcome.kind === "gift_used" || outcome.kind === "bought") {
      await tx
        .update(vouchers)
        .set({ usedAt: null, usedNote: null })
        .where(
          and(
            eq(vouchers.customerId, outcome.customerId),
            eq(vouchers.usedNote, outcome.kind),
            gte(vouchers.usedAt, new Date(outcome.createdAt.getTime() - 5_000)),
          ),
        );
    }
    if (outcome.kind === "bought") {
      const otherBuys = await tx
        .select({ id: outcomes.id })
        .from(outcomes)
        .where(
          and(
            eq(outcomes.customerId, outcome.customerId),
            eq(outcomes.kind, "bought"),
            isNull(outcomes.revertedAt),
          ),
        )
        .limit(1);
      if (!otherBuys[0]) {
        await tx
          .update(customers)
          .set({ stage: "visitor", updatedAt: now })
          .where(eq(customers.id, outcome.customerId));
      }
    }

    await tx.insert(auditLog).values({
      action: `outcome.undo.${outcome.kind}`,
      entity: "customer",
      entityId: outcome.customerId,
      meta: { outcomeId, locale },
    });
    return true;
  });

  refresh();
  return { ok: result };
}

export async function markContactedAction(formData: FormData): Promise<void> {
  await markOutcomeAction(formData);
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

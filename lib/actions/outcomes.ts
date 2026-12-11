"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import { getWriteDb } from "@/lib/db/write";
import { auditLog, customers, outcomes, vouchers } from "@/lib/db/schema";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
const outcomeSchema = z.object({
  locale: z.enum(["ar", "fr"]),
  customerId: z.string().uuid(),
  kind: z.enum(["contacted", "returned", "bought", "lost", "gift_used"]),
  note: z.string().trim().max(200).optional().default(""),
});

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
  });
  if (!parsed.success) return;

  const { customerId, kind, note } = parsed.data;
  const db = getWriteDb();

  await db.transaction(async (tx) => {
    const customerRows = await tx
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.id, customerId), isNull(customers.deletedAt)))
      .limit(1);
    if (!customerRows[0]) throw new Error("customer_not_found");

    const terminalRows = await tx
      .select({ id: outcomes.id })
      .from(outcomes)
      .where(
        and(
          eq(outcomes.customerId, customerId),
          inArray(outcomes.kind, ["returned", "bought", "lost"]),
        ),
      )
      .limit(1);
    if (terminalRows[0] && kind !== "contacted") return;

    if (kind === "gift_used") {
      const activeVoucher = await tx
        .select({ id: vouchers.id })
        .from(vouchers)
        .where(
          and(
            eq(vouchers.customerId, customerId),
            isNull(vouchers.usedAt),
            gt(vouchers.expiresAt, new Date()),
          ),
        )
        .limit(1);
      if (!activeVoucher[0]) return;
    }

    if (kind === "gift_used" || kind === "bought") {
      const now = new Date();
      const activeVoucher = await tx
        .select({ id: vouchers.id })
        .from(vouchers)
        .where(and(eq(vouchers.customerId, customerId), isNull(vouchers.usedAt)))
        .limit(1);
      if (activeVoucher[0]) {
        await tx
          .update(vouchers)
          .set({ usedAt: now, usedNote: kind })
          .where(eq(vouchers.id, activeVoucher[0].id));
      }
      if (kind === "bought") {
        await tx
          .update(customers)
          .set({ stage: "buyer", updatedAt: now })
          .where(eq(customers.id, customerId));
      }
    }

    await tx.insert(outcomes).values({
      customerId,
      kind,
      note: note || null,
    });
    await tx.insert(auditLog).values({
      action: `outcome.${kind}`,
      entity: "customer",
      entityId: customerId,
      meta: { locale },
    });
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

  await getWriteDb()
    .update(customers)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(customers.id, customerId), isNull(customers.deletedAt)));
  redirect(`/${locale}/admin`);
}

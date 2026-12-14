"use server";

import { refresh } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import { getWriteDb } from "@/lib/db/write";
import {
  auditLog,
  outreach,
  reminderDeliveries,
  reminderPlans,
  whatsappOutbox,
} from "@/lib/db/schema";
import { WHATSAPP_CLAIM_MINUTES } from "@/lib/domain/reminders";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";

const schema = z.object({
  locale: z.enum(["ar", "fr"]),
  outboxId: z.string().uuid(),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function parse(formData: FormData): { locale: Locale; outboxId: string } | null {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const parsed = schema.safeParse({ locale, outboxId: text(formData, "outboxId") });
  return parsed.success ? parsed.data : null;
}

/**
 * Claims a queued manual WhatsApp task for 10 minutes so the same message
 * cannot be worked twice. The claim itself sends nothing — the owner still
 * opens WhatsApp and confirms afterwards.
 */
export async function claimWhatsappTaskAction(formData: FormData): Promise<void> {
  const parsed = parse(formData);
  if (!parsed) return;
  await requireAdmin(parsed.locale);
  const now = new Date();
  await getWriteDb()
    .update(whatsappOutbox)
    .set({
      status: "claimed",
      claimedAt: now,
      claimExpiresAt: new Date(now.getTime() + WHATSAPP_CLAIM_MINUTES * 60_000),
      attempts: sql`${whatsappOutbox.attempts} + 1`,
      updatedAt: now,
    })
    .where(and(eq(whatsappOutbox.id, parsed.outboxId), eq(whatsappOutbox.status, "queued")));
  refresh();
}

/**
 * Owner confirms the WhatsApp actually went out. This is the ONLY path that
 * marks a manual delivery (and its plan) as sent — opening WhatsApp never
 * writes "contacted" by itself.
 */
export async function confirmWhatsappAction(formData: FormData): Promise<void> {
  const parsed = parse(formData);
  if (!parsed) return;
  const { locale, outboxId } = parsed;
  await requireAdmin(locale);
  const now = new Date();

  await getWriteDb().transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(whatsappOutbox)
      .where(eq(whatsappOutbox.id, outboxId))
      .limit(1);
    const row = rows[0];
    if (!row || row.status === "sent" || row.status === "cancelled" || row.status === "expired") {
      return;
    }

    await tx
      .update(whatsappOutbox)
      .set({ status: "sent", sentAt: now, updatedAt: now })
      .where(eq(whatsappOutbox.id, outboxId));

    if (row.deliveryId) {
      await tx
        .update(reminderDeliveries)
        .set({ status: "sent", sentAt: now, confirmedAt: now, updatedAt: now })
        .where(eq(reminderDeliveries.id, row.deliveryId));
    }
    if (row.planId) {
      await tx
        .update(reminderPlans)
        .set({ status: "sent", nextAttemptAt: null, updatedAt: now })
        .where(
          and(
            eq(reminderPlans.id, row.planId),
            inArray(reminderPlans.status, ["scheduled", "due", "sending", "failed"]),
          ),
        );
    }

    await tx.insert(outreach).values({
      customerId: row.customerId,
      kind: "whatsapp",
      message: row.bodyText,
      sentAt: now,
    });
    await tx.insert(auditLog).values({
      action: "whatsapp.confirmed",
      entity: "whatsapp_outbox",
      entityId: outboxId,
      meta: { customerId: row.customerId, planId: row.planId, locale },
    });
  });

  refresh();
}

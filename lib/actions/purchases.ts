"use server";

import { refresh } from "next/cache";
import { and, eq, gte, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import { getSettingsRow } from "@/lib/db/queries/public";
import { getWriteDb } from "@/lib/db/write";
import {
  auditLog,
  customers,
  notifications,
  pointsLedger,
  purchases,
  referrals,
  settings,
  vouchers,
} from "@/lib/db/schema";
import { createVoucherCode } from "@/lib/domain/codes";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { parseAmountDa } from "@/lib/domain/money";
import { pointsForPurchase } from "@/lib/domain/points";
import { getTemplate, renderTemplate } from "@/lib/domain/templates";
import { addDays, formatDate } from "@/lib/domain/time";
import { cardUrl } from "@/lib/domain/urls";
import { dispatchNotification } from "@/lib/notifications/deliver";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function localeFrom(formData: FormData): Locale {
  const value = text(formData, "locale");
  return isLocale(value) ? value : defaultLocale;
}

export type PurchaseState = {
  error?: string;
  success?: boolean;
  pointsEarned?: number;
  newBalance?: number;
  referralRewarded?: boolean;
  duplicate?: boolean;
};

export async function logPurchaseAction(
  _previousState: PurchaseState,
  formData: FormData,
): Promise<PurchaseState> {
  const locale = localeFrom(formData);
  await requireAdmin(locale);
  const customerId = text(formData, "customerId");
  const totalDa = parseAmountDa(text(formData, "total"));
  const paidInput = parseAmountDa(text(formData, "paid"));
  const note = text(formData, "note");
  const voucherId = text(formData, "voucherId");
  const idempotencyKey = text(formData, "idempotencyKey");
  const paidDa = paidInput ?? totalDa;

  if (!customerId || !idempotencyKey) return { error: "invalid_customer" };
  if (!totalDa) return { error: "invalid_amount" };
  if (paidDa === null || paidDa > totalDa) return { error: "paid_over_total" };

  const settingsRow = await getSettingsRow();
  if (!settingsRow) return { error: "unauthorized" };
  const points = pointsForPurchase(totalDa, settingsRow.pointsPer100Da);
  const db = getWriteDb();
  let notificationId: string | null = null;
  let referralRewarded = false;
  let newBalance = 0;

  try {
    const result = await db.transaction(async (tx) => {
      const customerRows = await tx
        .select()
        .from(customers)
        .where(and(eq(customers.id, customerId), isNull(customers.deletedAt)))
        .limit(1)
        .for("update");
      const customer = customerRows[0];
      if (!customer) throw new Error("customer_not_found");

      const existingPurchase = await tx
        .select({ id: purchases.id })
        .from(purchases)
        .where(eq(purchases.idempotencyKey, idempotencyKey))
        .limit(1);
      if (existingPurchase[0]) {
        return {
          pointsEarned: 0,
          balance: customer.points,
          duplicate: true,
          referralRewarded: false,
        };
      }

      let usedVoucherId: string | null = null;
      if (voucherId) {
        const voucherRows = await tx
          .select()
          .from(vouchers)
          .where(and(eq(vouchers.id, voucherId), eq(vouchers.customerId, customerId)))
          .limit(1)
          .for("update");
        const voucher = voucherRows[0];
        if (!voucher || voucher.usedAt || voucher.expiresAt.getTime() <= Date.now()) {
          throw new Error("voucher_unavailable");
        }
        usedVoucherId = voucher.id;
        await tx
          .update(vouchers)
          .set({ usedAt: new Date(), usedNote: note || "used_with_purchase" })
          .where(eq(vouchers.id, voucher.id));
      }

      const now = new Date();
      const purchaseRows = await tx
        .insert(purchases)
        .values({
          customerId,
          totalDa,
          paidDa,
          note: note || null,
          idempotencyKey,
        })
        .returning({ id: purchases.id });
      const purchase = purchaseRows[0];
      if (!purchase) throw new Error("purchase_failed");

      const balanceUpdate = await tx
        .update(customers)
        .set({
          points: sql`${customers.points} + ${points}`,
          stage: "buyer",
          firstPurchaseAt: customer.firstPurchaseAt ?? now,
          lastPurchaseAt: now,
          updatedAt: now,
        })
        .where(eq(customers.id, customerId))
        .returning({ points: customers.points });
      const balance = Number(balanceUpdate[0]?.points ?? customer.points + points);

      await tx.insert(pointsLedger).values({
        customerId,
        delta: points,
        reason: "purchase",
        refType: "purchase",
        refId: purchase.id,
        note: usedVoucherId ? "purchase_with_voucher" : note || null,
      });

      const pendingReferralRows = await tx
        .select()
        .from(referrals)
        .where(and(eq(referrals.referredId, customerId), eq(referrals.status, "pending")))
        .limit(1)
        .for("update");
      const pendingReferral = pendingReferralRows[0];
      if (pendingReferral) {
        const referrerRows = await tx
          .select()
          .from(customers)
          .where(eq(customers.id, pendingReferral.referrerId))
          .limit(1)
          .for("update");
        const referrer = referrerRows[0];
        if (referrer && !referrer.deletedAt) {
          const reward = pendingReferral.rewardPoints;
          await tx
            .update(referrals)
            .set({ status: "rewarded", rewardedAt: now })
            .where(eq(referrals.id, pendingReferral.id));
          await tx
            .update(customers)
            .set({ points: sql`${customers.points} + ${reward}`, updatedAt: now })
            .where(eq(customers.id, referrer.id));
          await tx.insert(pointsLedger).values({
            customerId: referrer.id,
            delta: reward,
            reason: "referral",
            refType: "referral",
            refId: pendingReferral.id,
          });
          const template = getTemplate(settingsRow.templates, "reward");
          const vars = {
            name: referrer.name,
            points: reward,
            shop: settingsRow.shopNameAr,
          };
          const notificationRows = await tx
            .insert(notifications)
            .values({
              customerId: referrer.id,
              kind: "referral",
              subjectKey: `referral:${pendingReferral.id}`,
              channel: "push",
              status: "pending",
              titleAr: template.ar,
              titleFr: template.fr,
              bodyAr: renderTemplate(template.ar, vars),
              bodyFr: renderTemplate(template.fr, { ...vars, shop: settingsRow.shopNameFr }),
              url: cardUrl(referrer.locale === "fr" ? "fr" : "ar", referrer.publicToken),
            })
            .onConflictDoNothing({ target: notifications.subjectKey })
            .returning({ id: notifications.id });
          notificationId = notificationRows[0]?.id ?? null;
          referralRewarded = true;
        }
      }

      await tx.insert(auditLog).values({
        action: "purchase.log",
        entity: "purchase",
        entityId: purchase.id,
        meta: {
          customerId,
          totalDa,
          paidDa,
          points,
          voucherUsed: Boolean(usedVoucherId),
        },
      });

      return { pointsEarned: points, balance, duplicate: false, referralRewarded };
    });

    newBalance = result.balance;
    referralRewarded = result.referralRewarded;
    if (notificationId) await dispatchNotification(notificationId);
    refresh();
    return {
      success: true,
      pointsEarned: result.pointsEarned,
      newBalance: result.balance,
      referralRewarded,
      duplicate: result.duplicate,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "voucher_unavailable") return { error: "voucher_unavailable" };
    if (message === "customer_not_found") return { error: "invalid_customer" };
    console.error("purchase failed", error);
    return { error: "purchase_failed" };
  }
}

export type PointsState = { error?: string; success?: boolean; balance?: number };

export async function redeemPointsAction(
  _previousState: PointsState,
  formData: FormData,
): Promise<PointsState> {
  const locale = localeFrom(formData);
  await requireAdmin(locale);
  const customerId = text(formData, "customerId");
  const points = Number.parseInt(text(formData, "points"), 10);
  const note = text(formData, "note");
  if (!customerId || !Number.isInteger(points) || points <= 0) {
    return { error: "invalid_amount" };
  }
  const db = getWriteDb();
  try {
    const balance = await db.transaction(async (tx) => {
      const updated = await tx
        .update(customers)
        .set({ points: sql`${customers.points} - ${points}`, updatedAt: new Date() })
        .where(and(eq(customers.id, customerId), gte(customers.points, points)))
        .returning({ points: customers.points });
      const row = updated[0];
      if (!row) throw new Error("insufficient_points");
      await tx.insert(pointsLedger).values({
        customerId,
        delta: -points,
        reason: "redeem",
        note: note || null,
      });
      await tx.insert(auditLog).values({
        action: "points.redeem",
        entity: "customer",
        entityId: customerId,
        meta: { points, note },
      });
      return Number(row.points);
    });
    refresh();
    return { success: true, balance };
  } catch (error) {
    if (error instanceof Error && error.message === "insufficient_points") {
      return { error: "insufficient_points" };
    }
    return { error: "save_failed" };
  }
}

export async function adjustPointsAction(
  _previousState: PointsState,
  formData: FormData,
): Promise<PointsState> {
  const locale = localeFrom(formData);
  await requireAdmin(locale);
  const customerId = text(formData, "customerId");
  const delta = Number.parseInt(text(formData, "delta"), 10);
  const reason = text(formData, "reason");
  if (!customerId || !Number.isInteger(delta) || delta === 0) {
    return { error: "invalid_amount" };
  }
  const db = getWriteDb();
  try {
    const balance = await db.transaction(async (tx) => {
      const updated = await tx
        .update(customers)
        .set({ points: sql`${customers.points} + ${delta}`, updatedAt: new Date() })
        .where(
          and(
            eq(customers.id, customerId),
            delta < 0 ? gte(customers.points, Math.abs(delta)) : undefined,
          ),
        )
        .returning({ points: customers.points });
      const row = updated[0];
      if (!row) throw new Error("insufficient_points");
      await tx.insert(pointsLedger).values({
        customerId,
        delta,
        reason: "adjust",
        note: reason || null,
      });
      return Number(row.points);
    });
    refresh();
    return { success: true, balance };
  } catch {
    return { error: "insufficient_points" };
  }
}

export async function grantVoucherAction(formData: FormData): Promise<void> {
  const locale = localeFrom(formData);
  await requireAdmin(locale);
  const customerId = text(formData, "customerId");
  const title = text(formData, "title");
  const days = Number.parseInt(text(formData, "days"), 10);
  if (!customerId || !title) return;
  const db = getWriteDb();
  const customerRows = await db
    .select()
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1);
  const customer = customerRows[0];
  if (!customer) return;
  const settingsRow = await getSettingsRow();
  if (!settingsRow) return;
  const now = new Date();
  await db.insert(vouchers).values({
    code: createVoucherCode(),
    customerId,
    kind: "manual",
    titleAr: title,
    titleFr: title,
    descriptionAr: settingsRow.birthdayOfferAr,
    descriptionFr: settingsRow.birthdayOfferFr,
    issuedAt: now,
    expiresAt: addDays(now, Number.isFinite(days) ? Math.min(365, Math.max(1, days)) : 14),
  });
  await db.insert(auditLog).values({
    action: "voucher.grant",
    entity: "customer",
    entityId: customerId,
    meta: { title, days },
  });
  refresh();
}

export async function rotateCardTokenAction(formData: FormData): Promise<void> {
  const locale = localeFrom(formData);
  await requireAdmin(locale);
  const customerId = text(formData, "customerId");
  if (!customerId) return;
  const { createCardToken } = await import("@/lib/domain/codes");
  const newToken = createCardToken();
  await getWriteDb()
    .update(customers)
    .set({ publicToken: newToken, updatedAt: new Date() })
    .where(eq(customers.id, customerId));
  await getWriteDb().insert(auditLog).values({
    action: "customer.rotate_token",
    entity: "customer",
    entityId: customerId,
    meta: {},
  });
  const { redirect } = await import("next/navigation");
  redirect(`/${locale}/admin/scan?token=${newToken}`);
}

export async function saveCustomerNotesAction(formData: FormData): Promise<void> {
  const locale = localeFrom(formData);
  await requireAdmin(locale);
  const customerId = text(formData, "customerId");
  const notes = text(formData, "notes");
  if (!customerId) return;
  await getWriteDb()
    .update(customers)
    .set({ notes: notes || null, updatedAt: new Date() })
    .where(eq(customers.id, customerId));
  refresh();
}

export async function deleteCustomerAction(formData: FormData): Promise<void> {
  const locale = localeFrom(formData);
  await requireAdmin(locale);
  const customerId = text(formData, "customerId");
  if (!customerId) return;
  const db = getWriteDb();
  await db.insert(auditLog).values({
    action: "customer.delete",
    entity: "customer",
    entityId: customerId,
    meta: {},
  });
  await db.delete(customers).where(eq(customers.id, customerId));
  const { redirect } = await import("next/navigation");
  redirect(`/${locale}/admin/customers`);
}

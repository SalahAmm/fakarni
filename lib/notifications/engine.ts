import "server-only";

import { eq, sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import {
  reminderDeliveries,
  reminderPlans,
  whatsappOutbox,
  type Settings,
} from "@/lib/db/schema";
import { displayCustomerName } from "@/lib/domain/customer-name";
import type { Locale } from "@/lib/domain/locales";
import {
  clampPushInstant,
  clampShopInstant,
  decideChannel,
  hasWhatsappConsent,
  nextRetryAt,
  outboxIdempotencyKey,
  withinVoucherTouchCap,
  type ReminderKind,
} from "@/lib/domain/reminders";
import { getTemplate, renderTemplate } from "@/lib/domain/templates";
import { asDate } from "@/lib/domain/time";
import { getVapidConfig } from "@/lib/env";
import { getOwnerCopy } from "@/lib/i18n/owner";
import { createNotification, dispatchNotification } from "@/lib/notifications/deliver";
import {
  insertPromiseReminderPlan,
  insertVoucherReminderPlans,
  type PlanShopContext,
} from "@/lib/notifications/plans";
import { cardUrl } from "@/lib/domain/urls";

export type ReminderEngineStats = Record<string, number>;

type ClaimedPlan = {
  planId: string;
  customerId: string;
  voucherId: string | null;
  promiseId: string | null;
  kind: ReminderKind;
  subjectKey: string;
  dueAt: Date;
  expiresAt: Date;
  attempts: number;
  vars: Record<string, string> | null;
  name: string | null;
  phone: string;
  publicToken: string;
  locale: Locale;
  pushOptIn: boolean;
  whatsappOptIn: boolean;
  whatsappOptInAt: Date | null;
  whatsappOptOutAt: Date | null;
  consentAt: Date | null;
  hasPushSubscription: boolean;
  voucherExpiresAt: Date | null;
  promiseSlotAt: Date | null;
  touchCount: number;
};

const DISPATCH_BATCH = 40;
const MATERIALIZE_LIMIT = 100;
const MAX_ATTEMPTS = 3;

function shopContext(settings: Settings): PlanShopContext {
  return {
    shopNameAr: settings.shopNameAr,
    shopNameFr: settings.shopNameFr,
    giftNameAr: settings.giftNameAr,
    giftNameFr: settings.giftNameFr,
  };
}

function bump(stats: ReminderEngineStats, key: string, by = 1) {
  stats[key] = (stats[key] ?? 0) + by;
}

async function materializePlans(settings: Settings, stats: ReminderEngineStats): Promise<void> {
  const db = getWriteDb();
  const shop = shopContext(settings);

  const voucherRows = await db.execute(sql`
    SELECT v.id AS voucher_id, v.expires_at, c.id AS customer_id, c.name, c.locale
    FROM vouchers v
    JOIN customers c ON c.id = v.customer_id
    WHERE v.used_at IS NULL
      AND v.kind = 'visitor'
      AND v.expires_at > now() + interval '30 minutes'
      AND c.deleted_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM reminder_plans p WHERE p.voucher_id = v.id)
      AND NOT EXISTS (
        SELECT 1 FROM notifications n WHERE n.subject_key = 'expiry:' || v.id
      )
    ORDER BY v.expires_at ASC
    LIMIT ${MATERIALIZE_LIMIT}
  `);
  for (const row of voucherRows.rows as Array<Record<string, unknown>>) {
    const inserted = await insertVoucherReminderPlans(db, {
      customerId: String(row.customer_id),
      voucherId: String(row.voucher_id),
      customerName: row.name ? String(row.name) : null,
      expiresAt: asDate(row.expires_at as string),
      shop,
    });
    bump(stats, "materialized_vouchers", inserted);
  }

  const promiseRows = await db.execute(sql`
    SELECT p.id AS promise_id, p.slot_at, p.voucher_id, c.id AS customer_id, c.name
    FROM promises p
    JOIN customers c ON c.id = p.customer_id
    WHERE p.status = 'scheduled'
      AND p.slot_at IS NOT NULL
      AND p.slot_at > now()
      AND p.notified_at IS NULL
      AND c.deleted_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM reminder_plans rp WHERE rp.promise_id = p.id)
    ORDER BY p.slot_at ASC
    LIMIT ${MATERIALIZE_LIMIT}
  `);
  for (const row of promiseRows.rows as Array<Record<string, unknown>>) {
    const ok = await insertPromiseReminderPlan(db, {
      customerId: String(row.customer_id),
      promiseId: String(row.promise_id),
      voucherId: row.voucher_id ? String(row.voucher_id) : null,
      customerName: row.name ? String(row.name) : null,
      slotAt: asDate(row.slot_at as string),
      shop,
      reminderMinutes: settings.promiseReminderMinutes,
    });
    if (ok) bump(stats, "materialized_promises");
  }
}

async function claimDuePlans(): Promise<ClaimedPlan[]> {
  const db = getWriteDb();
  return db.transaction(async (tx) => {
    const claimed = await tx.execute(sql`
      WITH due AS (
        SELECT id FROM reminder_plans
        WHERE status IN ('scheduled', 'due', 'failed')
          AND due_at <= now()
          AND (next_attempt_at IS NULL OR next_attempt_at <= now())
          AND expires_at > now()
          AND (status <> 'failed' OR (next_attempt_at IS NOT NULL AND attempts < ${MAX_ATTEMPTS}))
        ORDER BY due_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${DISPATCH_BATCH}
      )
      UPDATE reminder_plans p
      SET status = 'due', next_attempt_at = now() + make_interval(mins => 5), updated_at = now()
      FROM due WHERE p.id = due.id
      RETURNING p.id
    `);
    const ids = (claimed.rows as Array<{ id: string }>).map((row) => row.id);
    if (ids.length === 0) return [];
    const placeholders = sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);
    const context = await tx.execute(sql`
      SELECT
        p.id AS plan_id, p.customer_id, p.voucher_id, p.promise_id, p.kind,
        p.subject_key, p.due_at, p.expires_at, p.attempts, p.vars,
        c.name, c.phone, c.public_token, c.locale,
        c.push_opt_in, c.whatsapp_opt_in, c.whatsapp_opt_in_at,
        c.whatsapp_opt_out_at, c.consent_at,
        EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.customer_id = c.id) AS has_push_subscription,
        v.expires_at AS voucher_expires_at,
        pr.slot_at AS promise_slot_at,
        (
          SELECT count(*)::int FROM reminder_deliveries d
          JOIN reminder_plans dp ON dp.id = d.plan_id
          WHERE dp.voucher_id = p.voucher_id AND d.status IN ('sent', 'queued')
        ) AS touch_count
      FROM reminder_plans p
      JOIN customers c ON c.id = p.customer_id
      LEFT JOIN vouchers v ON v.id = p.voucher_id
      LEFT JOIN promises pr ON pr.id = p.promise_id
      WHERE p.id IN (${placeholders})
      ORDER BY p.due_at ASC
    `);
    const toDate = (v: unknown): Date | null => (v ? asDate(v as string) : null);
    return (context.rows as Array<Record<string, unknown>>).map((row) => ({
      planId: String(row.plan_id),
      customerId: String(row.customer_id),
      voucherId: row.voucher_id ? String(row.voucher_id) : null,
      promiseId: row.promise_id ? String(row.promise_id) : null,
      kind: String(row.kind) as ReminderKind,
      subjectKey: String(row.subject_key),
      dueAt: asDate(row.due_at as string),
      expiresAt: asDate(row.expires_at as string),
      attempts: Number(row.attempts ?? 0),
      vars: (row.vars as Record<string, string> | null) ?? null,
      name: row.name ? String(row.name) : null,
      phone: String(row.phone),
      publicToken: String(row.public_token),
      locale: row.locale === "fr" ? "fr" : "ar",
      pushOptIn: Boolean(row.push_opt_in),
      whatsappOptIn: Boolean(row.whatsapp_opt_in),
      whatsappOptInAt: toDate(row.whatsapp_opt_in_at),
      whatsappOptOutAt: toDate(row.whatsapp_opt_out_at),
      consentAt: toDate(row.consent_at),
      hasPushSubscription: Boolean(row.has_push_subscription),
      voucherExpiresAt: toDate(row.voucher_expires_at),
      promiseSlotAt: toDate(row.promise_slot_at),
      touchCount: Number(row.touch_count ?? 0),
    }));
  });
}

async function setPlanStatus(
  planId: string,
  patch: Partial<{
    status: string;
    nextAttemptAt: Date | null;
    attempts: number;
    cancelledReason: string | null;
  }>,
): Promise<void> {
  const db = getWriteDb();
  await db
    .update(reminderPlans)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(reminderPlans.id, planId));
}

async function upsertDelivery(
  planId: string,
  channel: "push" | "whatsapp_manual",
  patch: {
    status: string;
    notificationId?: string | null;
    sentAt?: Date | null;
    confirmedAt?: Date | null;
    lastError?: string | null;
    attemptsIncrement?: boolean;
  },
): Promise<string> {
  const db = getWriteDb();
  const now = new Date();
  const rows = await db
    .insert(reminderDeliveries)
    .values({
      planId,
      channel,
      status: patch.status,
      notificationId: patch.notificationId ?? null,
      sentAt: patch.sentAt ?? null,
      confirmedAt: patch.confirmedAt ?? null,
      lastError: patch.lastError ?? null,
      attempts: patch.attemptsIncrement ? 1 : 0,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [reminderDeliveries.planId, reminderDeliveries.channel],
      set: {
        status: patch.status,
        ...(patch.notificationId !== undefined ? { notificationId: patch.notificationId } : {}),
        ...(patch.sentAt !== undefined ? { sentAt: patch.sentAt } : {}),
        ...(patch.confirmedAt !== undefined ? { confirmedAt: patch.confirmedAt } : {}),
        ...(patch.lastError !== undefined ? { lastError: patch.lastError } : {}),
        updatedAt: now,
      },
    })
    .returning({ id: reminderDeliveries.id });
  return rows[0]?.id ?? "";
}

function localizedVars(
  plan: ClaimedPlan,
  locale: Locale,
): { name: string; shop: string; gift: string; time: string; hours: string } {
  const suffix = locale === "ar" ? "Ar" : "Fr";
  const vars = plan.vars ?? {};
  const pick = (prefix: string, fallback: string): string => vars[`${prefix}${suffix}`] ?? fallback;
  return {
    name: pick("name", displayCustomerName(plan.name, locale)),
    shop: pick("shop", ""),
    gift: pick("gift", ""),
    time: pick("time", ""),
    hours: pick("hours", ""),
  };
}

function whatsappBody(plan: ClaimedPlan): string {
  const locale = plan.locale;
  const v = localizedVars(plan, locale);
  const copy = getOwnerCopy(locale);
  if (plan.kind === "promise") {
    return renderTemplate(copy.promise.reminderBody, { name: v.name, shop: v.shop, time: v.time });
  }
  const template =
    plan.kind === "voucher_final" ? copy.reminder.waFinalBody : copy.reminder.waExpiryBody;
  return renderTemplate(template, { name: v.name, shop: v.shop, gift: v.gift, time: v.time });
}

async function queueWhatsapp(
  plan: ClaimedPlan,
  settings: Settings,
  stats: ReminderEngineStats,
): Promise<void> {
  const now = new Date();
  const clamp = clampShopInstant({
    instant: now,
    now,
    openTime: settings.openTime,
    closeTime: settings.closeTime,
    deadline: plan.expiresAt,
  });
  if (!clamp.allowed) {
    await setPlanStatus(plan.planId, { status: "skipped", cancelledReason: "no_shop_slot", nextAttemptAt: null });
    bump(stats, "skipped_no_shop_slot");
    return;
  }
  if (clamp.at.getTime() > now.getTime()) {
    await setPlanStatus(plan.planId, { status: "due", nextAttemptAt: clamp.at });
    bump(stats, "deferred_shop_hours");
    return;
  }
  const deliveryId = await upsertDelivery(plan.planId, "whatsapp_manual", {
    status: "queued",
    lastError: null,
  });
  const inserted = await getWriteDb()
    .insert(whatsappOutbox)
    .values({
      customerId: plan.customerId,
      planId: plan.planId,
      deliveryId: deliveryId || null,
      status: "queued",
      bodyText: whatsappBody(plan),
      idempotencyKey: outboxIdempotencyKey(plan.planId),
      consentAt: plan.whatsappOptInAt ?? plan.consentAt ?? now,
    })
    .onConflictDoNothing({ target: whatsappOutbox.idempotencyKey })
    .returning({ id: whatsappOutbox.id });
  await setPlanStatus(plan.planId, {
    status: "due",
    nextAttemptAt: new Date(now.getTime() + 10 * 60_000),
  });
  bump(stats, inserted.length > 0 ? "wa_queued" : "wa_waiting");
}

async function dispatchPush(
  plan: ClaimedPlan,
  settings: Settings,
  stats: ReminderEngineStats,
): Promise<"sent" | "fallback" | "failed"> {
  const now = new Date();
  const expiryTemplate = getTemplate(settings.templates, "expiry");
  const promiseAr = getOwnerCopy("ar").promise;
  const promiseFr = getOwnerCopy("fr").promise;
  const arVars = localizedVars(plan, "ar");
  const frVars = localizedVars(plan, "fr");

  const draft =
    plan.kind === "promise"
      ? {
          titleAr: promiseAr.reminderTitle,
          titleFr: promiseFr.reminderTitle,
          bodyAr: renderTemplate(promiseAr.reminderBody, arVars),
          bodyFr: renderTemplate(promiseFr.reminderBody, frVars),
        }
      : {
          titleAr: settings.offerTitleAr,
          titleFr: settings.offerTitleFr,
          bodyAr: renderTemplate(expiryTemplate.ar, { name: arVars.name, shop: arVars.shop }),
          bodyFr: renderTemplate(expiryTemplate.fr, { name: frVars.name, shop: frVars.shop }),
        };

  await upsertDelivery(plan.planId, "push", { status: "sending", attemptsIncrement: true });
  const notificationId = await createNotification({
    customerId: plan.customerId,
    kind: plan.kind === "promise" ? "promise" : "expiry",
    subjectKey: plan.subjectKey,
    ...draft,
    url: cardUrl(plan.locale, plan.publicToken),
  });
  if (!notificationId) {
    // Duplicate subject key: a previous engine run already created it.
    await upsertDelivery(plan.planId, "push", { status: "sent", sentAt: now });
    await setPlanStatus(plan.planId, { status: "sent", nextAttemptAt: null });
    bump(stats, "push_duplicate_sent");
    return "sent";
  }
  const result = await dispatchNotification(notificationId);
  if (result === "sent") {
    await upsertDelivery(plan.planId, "push", {
      status: "sent",
      notificationId,
      sentAt: now,
      lastError: null,
    });
    await setPlanStatus(plan.planId, { status: "sent", nextAttemptAt: null });
    bump(stats, "push_sent");
    return "sent";
  }
  await upsertDelivery(plan.planId, "push", {
    status: "failed",
    notificationId,
    lastError: "push_not_accepted",
  });
  bump(stats, result === "queued" ? "push_fallback_wa" : "push_skipped");
  return "fallback";
}

async function failPlan(
  plan: ClaimedPlan,
  stats: ReminderEngineStats,
  reason: string,
): Promise<void> {
  const attempts = plan.attempts + 1;
  const retryAt = nextRetryAt(new Date(), attempts, plan.expiresAt);
  if (attempts >= MAX_ATTEMPTS || !retryAt) {
    await setPlanStatus(plan.planId, { status: "failed", attempts, nextAttemptAt: null });
    bump(stats, "failed_terminal");
  } else {
    await setPlanStatus(plan.planId, { status: "failed", attempts, nextAttemptAt: retryAt });
    bump(stats, "failed_retry");
  }
  void reason;
}

export async function runReminderEngine(settings: Settings): Promise<ReminderEngineStats> {
  const stats: ReminderEngineStats = {};
  const db = getWriteDb();

  // Sweep plans whose window lapsed, and expire their queued WA tasks.
  const swept = await db.execute(sql`
    WITH swept AS (
      UPDATE reminder_plans
      SET status = 'cancelled', cancelled_reason = 'expired', updated_at = now()
      WHERE status IN ('scheduled', 'due', 'failed') AND expires_at <= now()
      RETURNING id
    )
    UPDATE whatsapp_outbox o
    SET status = 'expired', updated_at = now()
    FROM swept s
    WHERE o.plan_id = s.id AND o.status IN ('queued', 'claimed')
    RETURNING o.id
  `);
  bump(stats, "expired_plans", swept.rows.length);

  await materializePlans(settings, stats);

  const plans = await claimDuePlans();
  const vapidConfigured = Boolean(getVapidConfig());

  for (const plan of plans) {
    try {
      // WhatsApp recheck: a queued/claimed task from a previous tick owns
      // this plan until the owner confirms (confirm action finalizes it).
      const existingWa = await getReadDb()
        .select({ status: whatsappOutbox.status, claimExpiresAt: whatsappOutbox.claimExpiresAt })
        .from(whatsappOutbox)
        .where(eq(whatsappOutbox.planId, plan.planId))
        .limit(1);
      const waRow = existingWa[0];
      if (waRow?.status === "sent") {
        await setPlanStatus(plan.planId, { status: "sent", nextAttemptAt: null });
        bump(stats, "wa_finalized");
        continue;
      }
      if (waRow?.status === "claimed" || waRow?.status === "queued") {
        await setPlanStatus(plan.planId, {
          status: "due",
          nextAttemptAt:
            waRow.claimExpiresAt && waRow.claimExpiresAt.getTime() > Date.now()
              ? waRow.claimExpiresAt
              : new Date(Date.now() + 10 * 60_000),
        });
        bump(stats, "wa_waiting");
        continue;
      }

      if (plan.voucherId && !withinVoucherTouchCap(plan.touchCount)) {
        await setPlanStatus(plan.planId, { status: "skipped", cancelledReason: "touch_cap", nextAttemptAt: null });
        bump(stats, "skipped_touch_cap");
        continue;
      }

      const pushOk = vapidConfigured && plan.pushOptIn && plan.hasPushSubscription;
      const whatsappOk = hasWhatsappConsent(plan);
      const decision = decideChannel(plan.kind, { pushOk, whatsappOk });
      if (decision.channel === null) {
        await setPlanStatus(plan.planId, {
          status: "skipped",
          cancelledReason: decision.reason,
          nextAttemptAt: null,
        });
        bump(stats, `skipped_${decision.reason}`);
        continue;
      }

      if (decision.channel === "push") {
        const allowedUntil =
          plan.kind === "promise"
            ? (plan.promiseSlotAt ?? plan.expiresAt)
            : new Date((plan.voucherExpiresAt ?? plan.expiresAt).getTime() - 60 * 60_000);
        const clamp = clampPushInstant({
          instant: new Date(),
          quietStart: settings.quietStart,
          quietEnd: settings.quietEnd,
          expiryAllowedUntil: allowedUntil,
        });
        if (!clamp.allowed) {
          await queueWhatsapp(plan, settings, stats);
          continue;
        }
        if (clamp.shifted) {
          await setPlanStatus(plan.planId, { status: "due", nextAttemptAt: clamp.at });
          bump(stats, "deferred_quiet");
          continue;
        }
        const outcome = await dispatchPush(plan, settings, stats);
        if (outcome === "fallback") {
          if (whatsappOk) await queueWhatsapp(plan, settings, stats);
          else await failPlan(plan, stats, "push_failed_no_whatsapp_consent");
        }
        continue;
      }

      await queueWhatsapp(plan, settings, stats);
    } catch (error) {
      console.error("reminder plan failed", plan.planId, error);
      await failPlan(plan, stats, "engine_error").catch(() => undefined);
    }
  }

  return stats;
}

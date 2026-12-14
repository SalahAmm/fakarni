"use server";

import { refresh } from "next/cache";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { isForbiddenError, requireStaff } from "@/lib/auth/guard";
import type { StaffRole } from "@/lib/auth/roles";
import { getWriteDb } from "@/lib/db/write";
import {
  auditLog,
  customers,
  outreach,
  pushSubscriptions,
  reminderDeliveries,
  reminderPlans,
  whatsappOutbox,
} from "@/lib/db/schema";
import { nextConsentVersion, pushConsentPatch, whatsappConsentPatch } from "@/lib/domain/consent";
import { isWellFormedCardToken } from "@/lib/domain/codes";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import {
  canTransitionOutbox,
  WHATSAPP_CLAIM_MINUTES,
  type OutboxStatus,
} from "@/lib/domain/reminders";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { cancelCustomerReminderWork } from "@/lib/notifications/plans";
import { checkRateLimit } from "@/lib/security/rate-limit";

const localeSchema = z.enum(["ar", "fr"]);

function resolveLocale(value: string): Locale {
  return isLocale(value) ? value : defaultLocale;
}

type ActionAuth = { ok: true; staffId: string } | { ok: false; error: "forbidden" };

/**
 * Server-Action variant of `requireStaff` (ADR 0010): a role that is too low is
 * a typed 403 refusal — the manual WhatsApp task is never claimed/confirmed by
 * a role that may not use the queue, and the client shows «ماشي عندك صلاحية»
 * instead of a fake success. A missing session still redirects to login.
 */
async function requireActor(role: StaffRole): Promise<ActionAuth> {
  try {
    const context = await requireStaff(role);
    return { ok: true, staffId: context.staff.id };
  } catch (error) {
    if (isForbiddenError(error)) return { ok: false, error: "forbidden" };
    throw error;
  }
}

// ── Owner: claim one manual WhatsApp task ──────────────────────────────────

const claimTaskSchema = z
  .object({
    locale: localeSchema,
    outboxId: z.string().uuid().optional(),
    planId: z.string().uuid().optional(),
  })
  .refine((value) => Boolean(value.outboxId || value.planId));

export type ClaimWhatsappTaskResult =
  | {
      ok: true;
      outboxId: string;
      planId: string | null;
      customerId: string;
      name: string;
      phone: string;
      bodyText: string;
      whatsappHref: string;
      claimExpiresAt: string;
    }
  | {
      ok: false;
      error: "invalid" | "not_found" | "already_claimed" | "not_manual" | "forbidden";
    };

/**
 * Atomically claims one queued manual WhatsApp task for ten minutes.
 *
 * The single conditional `UPDATE` is the fence: only `queued` rows (or an
 * abandoned claim past `claim_expires_at`) can move to `claimed`, so two owner
 * phones tapping the same card can never both send the message. Returns the
 * prefilled deep link and body the owner sends; nothing is marked sent here.
 */
export async function claimWhatsappTaskAction(input: unknown): Promise<ClaimWhatsappTaskResult> {
  const parsed = claimTaskSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const auth = await requireActor("counter");
  if (!auth.ok) return auth;

  const match = parsed.data.outboxId
    ? sql`id = ${parsed.data.outboxId}::uuid`
    : sql`plan_id = ${parsed.data.planId}::uuid`;

  const db = getWriteDb();
  const claim = await db.execute(sql`
    UPDATE whatsapp_outbox o
    SET status = 'claimed',
        claimed_at = now(),
        claim_expires_at = now() + make_interval(mins => ${WHATSAPP_CLAIM_MINUTES}::int),
        attempts = o.attempts + 1,
        updated_at = now()
    WHERE o.id = (
      SELECT id FROM whatsapp_outbox
      WHERE mode = 'manual'
        AND ${match}
        AND EXISTS (
          SELECT 1 FROM customers c
          WHERE c.id = whatsapp_outbox.customer_id AND c.deleted_at IS NULL
        )
        AND (
          status = 'queued'
          OR (status = 'claimed' AND claim_expires_at IS NOT NULL AND claim_expires_at < now())
        )
      ORDER BY created_at ASC
      LIMIT 1
    )
    RETURNING o.id, o.plan_id, o.customer_id, o.mode, o.claim_expires_at
  `);

  const row = claim.rows[0] as
    | {
        id: string;
        plan_id: string | null;
        customer_id: string;
        mode: string;
        claim_expires_at: string | Date;
      }
    | undefined;
  if (!row) {
    // Distinguish "already taken" from "nothing matches": both are honest
    // answers for the owner UI, never a silent double send.
    const existing = await db.execute(sql`
      SELECT status, mode FROM whatsapp_outbox WHERE ${match} LIMIT 1
    `);
    const found = existing.rows[0] as { status?: string; mode?: string } | undefined;
    if (found && found.mode !== "manual") return { ok: false, error: "not_manual" };
    if (found) return { ok: false, error: "already_claimed" };
    return { ok: false, error: "not_found" };
  }

  // Read the detail from the primary connection: a replica read right after the
  // claim could miss the row and turn a successful claim into "not found".
  const body = await db.execute(sql`
    SELECT o.body_text, c.name, c.phone
    FROM whatsapp_outbox o
    JOIN customers c ON c.id = o.customer_id
    WHERE o.id = ${row.id}::uuid
    LIMIT 1
  `);
  const detail = body.rows[0] as { body_text: string; name: string; phone: string } | undefined;
  if (!detail) return { ok: false, error: "not_found" };

  // The claim is a staff mutation (it leases the task to a real person), so it
  // carries the actor even though nothing is marked "sent" yet.
  await db.insert(auditLog).values({
    action: "reminder.whatsapp_claimed",
    entity: "whatsapp_outbox",
    entityId: row.id,
    actorStaffId: auth.staffId,
    meta: { planId: row.plan_id, customerId: row.customer_id, locale: parsed.data.locale },
  });

  refresh();
  return {
    ok: true,
    outboxId: row.id,
    planId: row.plan_id,
    customerId: row.customer_id,
    name: detail.name,
    phone: detail.phone,
    bodyText: detail.body_text,
    whatsappHref: whatsappHref(detail.phone, detail.body_text),
    claimExpiresAt: new Date(row.claim_expires_at).toISOString(),
  };
}

// ── Owner: confirm they actually sent one manual WhatsApp ──────────────────

const confirmSentSchema = z.object({
  locale: localeSchema,
  outboxId: z.string().uuid(),
});

export type ConfirmWhatsappSentResult =
  | { ok: true; alreadyConfirmed: boolean }
  | { ok: false; error: "invalid" | "not_found" | "not_manual" | "forbidden" };

/**
 * Records the staff member's confirmation for a manual WhatsApp task.
 *
 * Only staff can move a manual delivery to `sent`; the engine never does. The
 * write is idempotent: confirming twice does not duplicate the outreach log, and
 * an already-confirmed task answers `alreadyConfirmed`. The acting staff id is
 * stored on the delivery (`confirmed_by`) and on the audit row (ADR 0010).
 */
export async function confirmWhatsappSentAction(
  input: unknown,
): Promise<ConfirmWhatsappSentResult> {
  const parsed = confirmSentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const locale = resolveLocale(parsed.data.locale);
  const auth = await requireActor("counter");
  if (!auth.ok) return auth;

  const db = getWriteDb();
  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(whatsappOutbox)
      .where(eq(whatsappOutbox.id, parsed.data.outboxId))
      .for("update")
      .limit(1);
    const task = rows[0];
    if (!task) return { ok: false as const, error: "not_found" as const };
    if (task.mode !== "manual") return { ok: false as const, error: "not_manual" as const };

    if (task.status === "sent" || task.status === "delivered" || task.status === "read") {
      return { ok: true as const, alreadyConfirmed: true };
    }
    if (!canTransitionOutbox(task.status as OutboxStatus, "sent")) {
      return { ok: false as const, error: "not_found" as const };
    }

    const now = new Date();
    await tx
      .update(whatsappOutbox)
      .set({
        status: "sent",
        providerStatus: "owner_confirmed",
        providerStatusAt: now,
        claimedAt: task.claimedAt ?? now,
        claimExpiresAt: null,
        updatedAt: now,
      })
      .where(eq(whatsappOutbox.id, task.id));

    if (task.planId) {
      await tx
        .update(reminderDeliveries)
        .set({
          status: "sent",
          sentAt: sql`coalesce(${reminderDeliveries.sentAt}, now())`,
          confirmedAt: now,
          // The actor who really sent it, not a generic "owner".
          confirmedBy: auth.staffId,
          leaseUntil: null,
          lastError: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(reminderDeliveries.planId, task.planId),
            eq(reminderDeliveries.channel, "whatsapp_manual"),
          ),
        );
    }

    await tx.insert(outreach).values({
      customerId: task.customerId,
      kind: "whatsapp",
      message: task.bodyText,
      sentAt: now,
    });

    await tx.insert(auditLog).values({
      action: "reminder.whatsapp_confirmed",
      entity: "whatsapp_outbox",
      entityId: task.id,
      actorStaffId: auth.staffId,
      meta: {
        planId: task.planId,
        customerId: task.customerId,
        locale,
      },
    });

    return { ok: true as const, alreadyConfirmed: false };
  });

  refresh();
  return result;
}

// ── Queue: retry a failed/skipped reminder plan ────────────────────────────

const retrySchema = z.object({
  locale: localeSchema,
  planId: z.string().uuid(),
});

export type RetryReminderResult =
  | { ok: true; status: "queued" }
  | {
      ok: false;
      error: "invalid" | "not_found" | "not_retryable" | "expired" | "forbidden";
    };

/**
 * Re-opens one failed or skipped reminder plan.
 *
 * A manual retry is a queue decision (manager+): the attempt counter is reset
 * and the plan becomes `due` for the next cron tick. A plan past its own expiry
 * (or a voucher already used/expired) is never revived: the engine would skip it.
 */
export async function retryReminderAction(input: unknown): Promise<RetryReminderResult> {
  const parsed = retrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const locale = resolveLocale(parsed.data.locale);
  const auth = await requireActor("manager");
  if (!auth.ok) return auth;

  const db = getWriteDb();
  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(reminderPlans)
      .where(eq(reminderPlans.id, parsed.data.planId))
      .for("update")
      .limit(1);
    const plan = rows[0];
    if (!plan) return { ok: false as const, error: "not_found" as const };
    if (plan.status !== "failed" && plan.status !== "skipped") {
      return { ok: false as const, error: "not_retryable" as const };
    }
    const now = new Date();
    if (plan.expiresAt.getTime() <= now.getTime()) {
      return { ok: false as const, error: "expired" as const };
    }
    if (plan.voucherId) {
      const voucher = await tx.execute(sql`
        SELECT used_at, expires_at FROM vouchers WHERE id = ${plan.voucherId}::uuid LIMIT 1
      `);
      const row = voucher.rows[0] as { used_at: string | null; expires_at: string } | undefined;
      if (!row || row.used_at || new Date(row.expires_at).getTime() <= now.getTime()) {
        return { ok: false as const, error: "expired" as const };
      }
    }
    if (plan.promiseId) {
      const promise = await tx.execute(sql`
        SELECT status FROM promises WHERE id = ${plan.promiseId}::uuid LIMIT 1
      `);
      const row = promise.rows[0] as { status?: string } | undefined;
      if (!row || row.status !== "scheduled") {
        return { ok: false as const, error: "expired" as const };
      }
    }

    await tx
      .update(reminderPlans)
      .set({
        status: "due",
        attempts: 0,
        nextAttemptAt: null,
        cancelledReason: null,
        updatedAt: now,
      })
      .where(eq(reminderPlans.id, plan.id));

    await tx.execute(sql`
      UPDATE reminder_deliveries
      SET status = 'queued', lease_until = NULL, next_attempt_at = NULL, last_error = NULL, updated_at = now()
      WHERE plan_id = ${plan.id}::uuid AND status IN ('failed', 'skipped')
    `);

    await tx.execute(sql`
      UPDATE whatsapp_outbox
      SET status = 'queued', claimed_at = NULL, claim_expires_at = NULL, last_error = NULL, updated_at = now()
      WHERE plan_id = ${plan.id}::uuid AND status IN ('failed', 'cancelled', 'expired')
    `);

    await tx.insert(auditLog).values({
      action: "reminder.retry",
      entity: "reminder_plan",
      entityId: plan.id,
      actorStaffId: auth.staffId,
      meta: { customerId: plan.customerId, kind: plan.kind, locale },
    });

    return { ok: true as const, status: "queued" as const };
  });

  if (result.ok) refresh();
  return result;
}

// ── Customer: reminder preferences from the card ───────────────────────────

const preferencesSchema = z
  .object({
    locale: localeSchema,
    token: z
      .string()
      .trim()
      .regex(/^[A-Z0-9]{16}$/),
    push: z.boolean().optional(),
    whatsapp: z.boolean().optional(),
  })
  .refine((value) => value.push !== undefined || value.whatsapp !== undefined);

export type ReminderPreferencesResult =
  | { ok: true; pushOptIn: boolean; whatsappOptIn: boolean }
  | { ok: false; error: "invalid" | "not_found" | "rate_limited" | "failed" };

/**
 * Card-token reminder preferences (push / WhatsApp opt-in and opt-out).
 *
 * The card token is the capability, the same one the pass already uses. Every
 * change bumps `consent_version`, records `consent_source = 'card'` and, on a
 * WhatsApp opt-out, cancels all pending reminder work before the next cron tick
 * can send anything.
 */
export async function setReminderPreferencesAction(
  input: unknown,
): Promise<ReminderPreferencesResult> {
  const parsed = preferencesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { token, push, whatsapp } = parsed.data;
  if (!isWellFormedCardToken(token)) return { ok: false, error: "invalid" };

  const rate = await checkRateLimit({
    action: "reminder-preferences",
    identity: token,
    limit: 20,
    windowSeconds: 60 * 60,
    blockSeconds: 15 * 60,
  });
  if (!rate.allowed) return { ok: false, error: "rate_limited" };

  const db = getWriteDb();
  let result: ReminderPreferencesResult;
  try {
    result = await db.transaction(async (tx) => {
      const rows = await tx
        .select({
          id: customers.id,
          pushOptIn: customers.pushOptIn,
          whatsappOptIn: customers.whatsappOptIn,
          consentVersion: customers.consentVersion,
        })
        .from(customers)
        .where(and(eq(customers.publicToken, token), isNull(customers.deletedAt)))
        .for("update")
        .limit(1);
      const customer = rows[0];
      if (!customer) return { ok: false as const, error: "not_found" as const };

      const now = new Date();
      const nextPushOptIn = push ?? customer.pushOptIn;
      const nextWhatsappOptIn = whatsapp ?? customer.whatsappOptIn;
      const changed =
        nextPushOptIn !== customer.pushOptIn || nextWhatsappOptIn !== customer.whatsappOptIn;
      if (!changed) {
        return {
          ok: true as const,
          pushOptIn: customer.pushOptIn,
          whatsappOptIn: customer.whatsappOptIn,
        };
      }

      await tx
        .update(customers)
        .set({
          ...(push !== undefined ? pushConsentPatch(push, now, "card") : {}),
          ...(whatsapp !== undefined ? whatsappConsentPatch(whatsapp, now, "card") : {}),
          consentVersion: nextConsentVersion(customer.consentVersion),
          updatedAt: now,
        })
        .where(eq(customers.id, customer.id));

      if (push === false) {
        await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.customerId, customer.id));
      }

      if (whatsapp === false) {
        // Withdrawal stops every pending owner WhatsApp task immediately. The
        // plans themselves are kept while push is still allowed (the engine
        // re-decides the channel per dispatch); when no channel is left, the
        // whole open queue is cancelled.
        await tx.execute(sql`
          UPDATE whatsapp_outbox
          SET status = 'cancelled', updated_at = now()
          WHERE customer_id = ${customer.id}::uuid AND status IN ('queued', 'claimed')
        `);
        if (!nextPushOptIn) {
          await cancelCustomerReminderWork(tx, customer.id, "customer_opt_out");
        }
      }

      await tx.insert(auditLog).values({
        action: "reminder.preferences",
        entity: "customer",
        entityId: customer.id,
        meta: {
          push: nextPushOptIn,
          whatsapp: nextWhatsappOptIn,
          source: "card",
          locale: resolveLocale(parsed.data.locale),
        },
      });

      return {
        ok: true as const,
        pushOptIn: nextPushOptIn,
        whatsappOptIn: nextWhatsappOptIn,
      };
    });
  } catch (error) {
    console.error("reminder preferences failed", error);
    return { ok: false, error: "failed" };
  }

  if (result.ok) refresh();
  return result;
}

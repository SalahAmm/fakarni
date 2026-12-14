"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { isForbiddenError, requireStaff } from "@/lib/auth/guard";
import type { StaffRole } from "@/lib/auth/roles";
import { getWriteDb } from "@/lib/db/write";
import { auditLog, customers, outcomes, vouchers } from "@/lib/db/schema";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { cancelVoucherReminderPlans, findOutcomeVoucher } from "@/lib/notifications/plans";

/** Terminal outcomes close the follow-up line for one voucher cycle. */
const TERMINAL_OUTCOMES = ["returned", "bought", "lost"] as const;

/** Reminder channels → the `outcomes.attribution` vocabulary. */
const CHANNEL_ATTRIBUTION: Record<string, string> = {
  push: "reminder_push",
  whatsapp_manual: "reminder_whatsapp_manual",
  whatsapp_cloud: "reminder_whatsapp_cloud",
};

const outcomeSchema = z.object({
  locale: z.enum(["ar", "fr"]),
  customerId: z.string().uuid(),
  kind: z.enum(["contacted", "returned", "bought", "lost", "gift_used"]),
  note: z.string().trim().max(200).optional().default(""),
  /** Optional duplicate-tap fence (owner UI may send one per tap). */
  idempotencyKey: z.string().trim().max(120).optional(),
  /** Optional explicit cycle; defaults to the active/latest voucher. */
  voucherId: z.string().uuid().optional(),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function isTerminal(kind: string): boolean {
  return (TERMINAL_OUTCOMES as readonly string[]).includes(kind);
}

type ActionAuth =
  | { ok: true; staffId: string }
  | { ok: false; error: "forbidden" };

/**
 * Server-Action variant of `requireStaff`: a role that is too low becomes a
 * typed 403 refusal returned to the caller — the mutation never runs, and the
 * client sees «ماشي عندك صلاحية» instead of an unhandled error or a fake
 * success. A missing session still redirects to the PIN wall (ADR 0010).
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

export type MarkOutcomeResult =
  | { ok: true; outcomeId: string | null; duplicate: boolean }
  | {
      ok: false;
      error: "invalid" | "customer_not_found" | "no_active_voucher" | "forbidden";
    };

/**
 * Records one owner outcome against the current voucher cycle.
 *
 * The write carries the cycle identity (`voucher_id`), the reminder that
 * reached the customer (`reminder_plan_id` + `attribution`) and an optional
 * idempotency key. A terminal outcome (returned / bought / lost) cancels every
 * open reminder plan and pending owner WhatsApp task for that voucher inside the
 * same transaction, so nothing fires after the customer already acted.
 *
 * `gift_used` stays non-terminal: it may coexist with a later `bought`, which is
 * how the 48-hour return rate sees the same visit.
 */
export async function markOutcomeAction(formData: FormData): Promise<MarkOutcomeResult> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const auth = await requireActor("counter");
  if (!auth.ok) return auth;

  const parsed = outcomeSchema.safeParse({
    locale,
    customerId: text(formData, "customerId"),
    kind: text(formData, "kind"),
    note: text(formData, "note"),
    idempotencyKey: text(formData, "idempotencyKey") || undefined,
    voucherId: text(formData, "voucherId") || undefined,
  });
  if (!parsed.success) return { ok: false, error: "invalid" };

  const result = await recordOutcome(parsed.data, auth.staffId);
  if (result.ok) refresh();
  return result;
}

/**
 * Object-shaped variant for owner islands that already hold the values (and for
 * the future Queue component). Same guards and semantics as the form action.
 */
export async function recordOutcomeAction(input: unknown): Promise<MarkOutcomeResult> {
  const parsed = outcomeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const auth = await requireActor("counter");
  if (!auth.ok) return auth;
  const result = await recordOutcome(parsed.data, auth.staffId);
  if (result.ok) refresh();
  return result;
}

async function recordOutcome(
  data: z.infer<typeof outcomeSchema>,
  actorStaffId: string,
): Promise<MarkOutcomeResult> {
  const { customerId, kind, note, idempotencyKey } = data;
  const db = getWriteDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const customerRows = await tx
      .select({ id: customers.id, stage: customers.stage })
      .from(customers)
      .where(and(eq(customers.id, customerId), isNull(customers.deletedAt)))
      .limit(1);
    const customer = customerRows[0];
    if (!customer) return { ok: false as const, error: "customer_not_found" as const };

    // Idempotency: a replayed tap with the same key is a no-op.
    if (idempotencyKey) {
      const replay = await tx
        .select({ id: outcomes.id })
        .from(outcomes)
        .where(eq(outcomes.idempotencyKey, idempotencyKey))
        .limit(1);
      if (replay[0]) {
        return { ok: true as const, outcomeId: replay[0].id, duplicate: true };
      }
    }

    // The cycle identity: the explicit voucher, else the active gift, else the
    // latest one the customer ever had.
    let voucher: { id: string; usedAt: Date | null; expiresAt: Date } | null = null;
    if (data.voucherId) {
      const rows = await tx
        .select({ id: vouchers.id, usedAt: vouchers.usedAt, expiresAt: vouchers.expiresAt })
        .from(vouchers)
        .where(and(eq(vouchers.id, data.voucherId), eq(vouchers.customerId, customerId)))
        .limit(1);
      voucher = rows[0] ?? null;
    } else {
      voucher = await findOutcomeVoucher(tx, customerId, now);
    }

    // One terminal outcome per voucher cycle (the DB enforces it too). A
    // different terminal tap is ignored rather than silently rewriting history.
    if (voucher && isTerminal(kind)) {
      const existing = await tx
        .select({ id: outcomes.id, kind: outcomes.kind })
        .from(outcomes)
        .where(
          and(
            eq(outcomes.voucherId, voucher.id),
            inArray(outcomes.kind, TERMINAL_OUTCOMES),
            isNull(outcomes.revertedAt),
          ),
        )
        .limit(1);
      if (existing[0]) {
        return {
          ok: true as const,
          outcomeId: existing[0].id,
          duplicate: true,
        };
      }
    }

    if (kind === "gift_used" && !voucher) {
      return { ok: false as const, error: "no_active_voucher" as const };
    }
    if (kind === "gift_used" && voucher && (voucher.usedAt || voucher.expiresAt <= now)) {
      return { ok: false as const, error: "no_active_voucher" as const };
    }

    // Attribution: the latest reminder that actually reached the customer, else
    // a promise on this gift, else the owner's own outreach.
    let reminderPlanId: string | null = null;
    let attribution = "none";
    if (voucher) {
      const reached = await tx.execute(sql`
        SELECT p.id AS plan_id, d.channel AS channel
        FROM reminder_deliveries d
        JOIN reminder_plans p ON p.id = d.plan_id
        WHERE p.voucher_id = ${voucher.id}::uuid
          AND p.status = 'sent'
          AND d.status IN ('sent', 'delivered')
        ORDER BY coalesce(d.confirmed_at, d.sent_at, d.updated_at) DESC
        LIMIT 1
      `);
      const row = reached.rows[0] as { plan_id?: string; channel?: string } | undefined;
      if (row?.plan_id) {
        reminderPlanId = row.plan_id;
        attribution = CHANNEL_ATTRIBUTION[row.channel ?? ""] ?? "none";
      } else {
        const promised = await tx.execute(sql`
          SELECT 1 FROM promises
          WHERE voucher_id = ${voucher.id}::uuid AND status IN ('scheduled', 'arrived')
          LIMIT 1
        `);
        if (promised.rows.length > 0) {
          attribution = "promise";
        } else if (kind === "contacted") {
          attribution = "owner_outreach";
        }
      }
    } else if (kind === "contacted") {
      attribution = "owner_outreach";
    }

    // Voucher mutation for the two "customer acted" taps.
    if (voucher && (kind === "gift_used" || kind === "bought")) {
      if (!voucher.usedAt) {
        await tx
          .update(vouchers)
          .set({ usedAt: now, usedNote: kind })
          .where(eq(vouchers.id, voucher.id));
      }
      if (kind === "bought") {
        await tx
          .update(customers)
          .set({ stage: "buyer", updatedAt: now })
          .where(eq(customers.id, customerId));
      }
    }

    const inserted = await tx
      .insert(outcomes)
      .values({
        customerId,
        kind,
        note: note || null,
        voucherId: voucher?.id ?? null,
        reminderPlanId,
        attribution,
        idempotencyKey: idempotencyKey || null,
        // ADR 0010: the outcome carries the acting staff id, so Today's counters
        // and Insights can attribute every result to a real person.
        staffId: actorStaffId,
      })
      .returning({ id: outcomes.id });
    const outcome = inserted[0];
    if (!outcome) return { ok: false as const, error: "customer_not_found" as const };

    // Nothing more fires after the gift is used or the cycle is closed.
    if (voucher && (isTerminal(kind) || kind === "gift_used")) {
      await cancelVoucherReminderPlans(
        tx,
        voucher.id,
        isTerminal(kind) ? `outcome_${kind}` : "voucher_used",
      );
    }

    await tx.insert(auditLog).values({
      action: `outcome.${kind}`,
      entity: "customer",
      entityId: customerId,
      actorStaffId,
      meta: {
        locale: data.locale,
        outcomeId: outcome.id,
        voucherId: voucher?.id ?? null,
        reminderPlanId,
        attribution,
        idempotencyKey: idempotencyKey || null,
      },
    });

    return { ok: true as const, outcomeId: outcome.id, duplicate: false };
  });
}

// ── Undo / revert ──────────────────────────────────────────────────────────

const revertSchema = z
  .object({
    locale: z.enum(["ar", "fr"]),
    outcomeId: z.string().uuid().optional(),
    customerId: z.string().uuid().optional(),
    kind: z.enum(["contacted", "returned", "bought", "lost", "gift_used"]).optional(),
  })
  .refine((value) => Boolean(value.outcomeId) || Boolean(value.customerId && value.kind));

export type RevertOutcomeResult =
  | { ok: true; outcomeId: string }
  | { ok: false; error: "invalid" | "not_found" | "forbidden" };

/**
 * Soft-reverts one outcome (`reverted_at`) and restores what it changed.
 *
 * Every read filters `reverted_at IS NULL`, so the revert removes the outcome
 * from Today, the return rate and the visitor last-outcome line without deleting
 * audit history. The voucher's `used_at` and the customer `stage` are restored
 * only when no other live outcome still justifies them.
 */
export async function revertOutcomeAction(input: unknown): Promise<RevertOutcomeResult> {
  const parsed = revertSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const locale: Locale = isLocale(parsed.data.locale) ? parsed.data.locale : defaultLocale;
  const auth = await requireActor("counter");
  if (!auth.ok) return auth;

  const db = getWriteDb();
  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(outcomes)
      .where(
        parsed.data.outcomeId
          ? and(eq(outcomes.id, parsed.data.outcomeId), isNull(outcomes.revertedAt))
          : and(
              eq(outcomes.customerId, parsed.data.customerId!),
              eq(outcomes.kind, parsed.data.kind!),
              isNull(outcomes.revertedAt),
            ),
      )
      .orderBy(desc(outcomes.createdAt))
      .limit(1);
    const outcome = rows[0];
    if (!outcome) return { ok: false as const, error: "not_found" as const };

    const now = new Date();
    const reverted = await tx
      .update(outcomes)
      .set({ revertedAt: now })
      .where(and(eq(outcomes.id, outcome.id), isNull(outcomes.revertedAt)))
      .returning({ id: outcomes.id });
    if (!reverted[0]) return { ok: false as const, error: "not_found" as const };

    if (outcome.voucherId && (outcome.kind === "gift_used" || outcome.kind === "bought")) {
      const sibling = await tx
        .select({ id: outcomes.id })
        .from(outcomes)
        .where(
          and(
            eq(outcomes.voucherId, outcome.voucherId),
            inArray(outcomes.kind, ["gift_used", "bought"]),
            isNull(outcomes.revertedAt),
          ),
        )
        .limit(1);
      if (!sibling[0]) {
        await tx
          .update(vouchers)
          .set({ usedAt: null, usedNote: null })
          .where(eq(vouchers.id, outcome.voucherId));
      }
    }

    if (outcome.kind === "bought") {
      const otherPurchases = await tx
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
      if (!otherPurchases[0]) {
        await tx
          .update(customers)
          .set({ stage: "visitor", updatedAt: now })
          .where(eq(customers.id, outcome.customerId));
      }
    }

    await tx.insert(auditLog).values({
      action: `outcome.revert.${outcome.kind}`,
      entity: "customer",
      entityId: outcome.customerId,
      actorStaffId: auth.staffId,
      meta: { outcomeId: outcome.id, voucherId: outcome.voucherId, locale },
    });

    return { ok: true as const, outcomeId: outcome.id };
  });

  if (result.ok) refresh();
  return result;
}

export async function markContactedAction(formData: FormData): Promise<MarkOutcomeResult> {
  return markOutcomeAction(formData);
}

export type DeleteCustomerResult =
  | { ok: true }
  | { ok: false; error: "invalid" | "forbidden" };

/**
 * Soft delete is a data-delete capability: owner only (ADR 0010 matrix). A
 * counter/manager gets a typed refusal instead of a silent no-op.
 */
export async function deleteCustomerAction(formData: FormData): Promise<DeleteCustomerResult> {
  const auth = await requireActor("owner");
  if (!auth.ok) return auth;
  const customerId = text(formData, "customerId");
  if (!z.string().uuid().safeParse(customerId).success) return { ok: false, error: "invalid" };

  await getWriteDb().transaction(async (tx) => {
    await tx
      .update(customers)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(customers.id, customerId), isNull(customers.deletedAt)));
    await tx.insert(auditLog).values({
      action: "customer.deleted",
      entity: "customer",
      entityId: customerId,
      actorStaffId: auth.staffId,
      meta: { source: "outcomes" },
    });
  });
  redirect("/shop");
}

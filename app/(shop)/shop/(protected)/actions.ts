"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import { z } from "zod";

import { isForbiddenError, requireStaff } from "@/lib/auth/guard";
import type { StaffRole } from "@/lib/auth/roles";
import { getReadDb } from "@/lib/db/read";
import { getSettingsRow } from "@/lib/db/queries/public";
import { getWriteDb } from "@/lib/db/write";
import { auditLog, customers, events, outcomes, vouchers } from "@/lib/db/schema";
import {
  createCardToken,
  createReferralCode,
  createVoucherCode,
  isWellFormedCardToken,
} from "@/lib/domain/codes";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { addHours } from "@/lib/domain/time";

const localeSchema = z.enum(["ar", "fr"]);

export type OwnerGift = {
  code: string;
  title: string;
  expiresAt: string;
  usedAt: string | null;
};

export type OwnerPromise = {
  status: "scheduled" | "arrived" | "no_show" | "cancelled" | "expired";
  slotAt: string | null;
  holdUntil: string;
};

export type OwnerOutcome = { kind: string; at: string };

export type OwnerCustomer = {
  id: string;
  publicToken: string;
  name: string;
  phone: string;
  locale: "ar" | "fr";
  stage: "visitor" | "buyer";
  whatsappOptIn: boolean;
  createdAt: string;
  note: string | null;
  gift: OwnerGift | null;
  promise: OwnerPromise | null;
  outcomes: OwnerOutcome[];
};

function iso(value: unknown): string | null {
  return value ? new Date(value as string).toISOString() : null;
}

type ActionAuth = { ok: true; staffId: string } | { ok: false; error: "forbidden" };

/**
 * Server-Action variant of `requireStaff` (ADR 0010): an insufficient role is a
 * typed 403 refusal — no customer read/mutation is served, and the client gets
 * a clear error instead of an unhandled one. A missing session redirects to the
 * PIN wall.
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

/** One read for every owner surface that shows a customer card. */
async function readOwnerCustomer(
  customerId: string,
  locale: Locale,
): Promise<OwnerCustomer | null> {
  const db = getReadDb();
  const rows = await db
    .select()
    .from(customers)
    .where(and(eq(customers.id, customerId), isNull(customers.deletedAt)))
    .limit(1);
  const customer = rows[0];
  if (!customer) return null;

  const [giftResult, promiseResult, outcomeResult] = await Promise.all([
    db.execute(sql`
      SELECT code, title_ar, title_fr, expires_at, used_at
      FROM vouchers
      WHERE customer_id = ${customerId}
      ORDER BY issued_at DESC
      LIMIT 1
    `),
    db.execute(sql`
      SELECT status, slot_at, hold_until
      FROM promises
      WHERE customer_id = ${customerId} AND status IN ('scheduled', 'arrived')
      ORDER BY created_at DESC
      LIMIT 1
    `),
    db.execute(sql`
      SELECT kind, created_at
      FROM outcomes
      WHERE customer_id = ${customerId} AND reverted_at IS NULL
      ORDER BY created_at DESC
      LIMIT 8
    `),
  ]);

  const giftRow = giftResult.rows[0] as Record<string, unknown> | undefined;
  const promiseRow = promiseResult.rows[0] as Record<string, unknown> | undefined;

  return {
    id: customer.id,
    publicToken: customer.publicToken,
    // v2.1 makes the customer name optional (phone-only claim, D1); the owner
    // read models render the empty value until E7 ships the optional-name UI.
    name: customer.name ?? "",
    phone: customer.phone,
    locale: customer.locale === "fr" ? "fr" : "ar",
    stage: customer.stage === "buyer" ? "buyer" : "visitor",
    whatsappOptIn: customer.whatsappOptIn,
    createdAt: customer.createdAt.toISOString(),
    note: customer.notes,
    gift: giftRow
      ? {
          code: String(giftRow.code),
          title: locale === "ar" ? String(giftRow.title_ar) : String(giftRow.title_fr),
          expiresAt: new Date(giftRow.expires_at as string).toISOString(),
          usedAt: iso(giftRow.used_at),
        }
      : null,
    promise: promiseRow
      ? {
          status: promiseRow.status as OwnerPromise["status"],
          slotAt: iso(promiseRow.slot_at),
          holdUntil: new Date(promiseRow.hold_until as string).toISOString(),
        }
      : null,
    outcomes: (outcomeResult.rows as Array<Record<string, unknown>>).map((outcome) => ({
      kind: String(outcome.kind),
      at: new Date(outcome.created_at as string).toISOString(),
    })),
  };
}

async function resolveCustomerId(input: {
  token?: string;
  phone?: string;
}): Promise<string | null> {
  if (input.token) {
    if (!isWellFormedCardToken(input.token)) return null;
    const rows = await getReadDb()
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.publicToken, input.token), isNull(customers.deletedAt)))
      .limit(1);
    return rows[0]?.id ?? null;
  }
  if (input.phone) {
    const phone = normalizeAlgerianPhone(input.phone);
    if (!phone) return null;
    const rows = await getReadDb()
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.phone, phone), isNull(customers.deletedAt)))
      .limit(1);
    return rows[0]?.id ?? null;
  }
  return null;
}

const lookupSchema = z.object({
  locale: localeSchema,
  token: z.string().trim().max(64).optional(),
  phone: z.string().trim().max(32).optional(),
});

export type LookupState =
  | { ok: true; customer: OwnerCustomer }
  | { ok: false; error: "not_found" | "invalid_phone" | "invalid" | "forbidden" };

/** Scan and manual-search lookup. Counter+ (People/Scan view), read-only. */
export async function lookupCustomerAction(input: unknown): Promise<LookupState> {
  const parsed = lookupSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const locale: Locale = isLocale(parsed.data.locale) ? parsed.data.locale : defaultLocale;
  const auth = await requireActor("counter");
  if (!auth.ok) return auth;

  if (parsed.data.phone && !normalizeAlgerianPhone(parsed.data.phone)) {
    return { ok: false, error: "invalid_phone" };
  }
  const customerId = await resolveCustomerId(parsed.data);
  if (!customerId) return { ok: false, error: "not_found" };
  const customer = await readOwnerCustomer(customerId, locale);
  return customer ? { ok: true, customer } : { ok: false, error: "not_found" };
}

const undoOutcomeSchema = z.object({
  locale: localeSchema,
  customerId: z.string().uuid(),
  kind: z.enum(["contacted", "returned", "bought", "lost", "gift_used"]),
});

/**
 * Compensating undo for the 4-second toast.
 *
 * The outcome row is soft-reverted (`reverted_at`) and the voucher/stage changes
 * the write made are restored when the write is still recent. Writes older than
 * two minutes are never silently undone. Counter+ (outcome write) and audited
 * with the acting staff id.
 */
export async function undoOutcomeAction(input: unknown): Promise<{
  ok: boolean;
  error?: "forbidden";
}> {
  const parsed = undoOutcomeSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const locale: Locale = isLocale(parsed.data.locale) ? parsed.data.locale : defaultLocale;
  const auth = await requireActor("counter");
  if (!auth.ok) return { ok: false, error: auth.error };
  const { customerId, kind } = parsed.data;
  const db = getWriteDb();

  const rows = await db
    .select()
    .from(outcomes)
    .where(
      and(
        eq(outcomes.customerId, customerId),
        eq(outcomes.kind, kind),
        isNull(outcomes.revertedAt),
      ),
    )
    .orderBy(desc(outcomes.createdAt))
    .limit(1);
  const outcome = rows[0];
  if (!outcome) return { ok: false };
  if (Date.now() - outcome.createdAt.getTime() > 2 * 60_000) return { ok: false };

  await db.transaction(async (tx) => {
    await tx
      .update(outcomes)
      .set({ revertedAt: new Date() })
      .where(and(eq(outcomes.id, outcome.id), isNull(outcomes.revertedAt)));

    if (kind === "gift_used" || kind === "bought") {
      await tx
        .update(vouchers)
        .set({ usedAt: null, usedNote: null })
        .where(
          and(
            eq(vouchers.customerId, customerId),
            eq(vouchers.usedNote, kind),
            gte(vouchers.usedAt, new Date(outcome.createdAt.getTime() - 5_000)),
          ),
        );
    }
    if (kind === "bought") {
      const otherBuys = await tx
        .select({ id: outcomes.id })
        .from(outcomes)
        .where(
          and(
            eq(outcomes.customerId, customerId),
            eq(outcomes.kind, "bought"),
            isNull(outcomes.revertedAt),
          ),
        )
        .limit(1);
      if (!otherBuys[0]) {
        await tx
          .update(customers)
          .set({ stage: "visitor", updatedAt: new Date() })
          .where(eq(customers.id, customerId));
      }
    }

    await tx.insert(auditLog).values({
      action: `outcome.undo.${kind}`,
      entity: "customer",
      entityId: customerId,
      actorStaffId: auth.staffId,
      meta: { outcomeId: outcome.id, locale },
    });
  });

  refresh();
  return { ok: true };
}

const noteSchema = z.object({
  locale: localeSchema,
  customerId: z.string().uuid(),
  note: z.string().trim().max(300),
});

export async function updateVisitorNoteAction(input: unknown): Promise<{
  ok: boolean;
  error?: "forbidden";
}> {
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const auth = await requireActor("counter");
  if (!auth.ok) return { ok: false, error: auth.error };

  const now = new Date();
  await getWriteDb().transaction(async (tx) => {
    await tx
      .update(customers)
      .set({ notes: parsed.data.note || null, updatedAt: now })
      .where(and(eq(customers.id, parsed.data.customerId), isNull(customers.deletedAt)));
    await tx.insert(auditLog).values({
      action: "customer.note_updated",
      entity: "customer",
      entityId: parsed.data.customerId,
      actorStaffId: auth.staffId,
      meta: { locale: parsed.data.locale },
    });
  });
  refresh();
  return { ok: true };
}

const deleteSchema = z.object({
  locale: localeSchema,
  customerId: z.string().uuid(),
});

/**
 * Soft delete from the visitor sheet — a data-delete capability, so owner-only
 * (ADR 0010). No hard delete, no data export change. Counter/manager get a
 * typed 403 refusal; the row is never silently missed.
 */
export async function deleteVisitorAction(input: unknown): Promise<{
  ok: boolean;
  error?: "forbidden";
}> {
  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const locale: Locale = isLocale(parsed.data.locale) ? parsed.data.locale : defaultLocale;
  const auth = await requireActor("owner");
  if (!auth.ok) return { ok: false, error: auth.error };

  const db = getWriteDb();
  await db.transaction(async (tx) => {
    await tx
      .update(customers)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(customers.id, parsed.data.customerId), isNull(customers.deletedAt)));
    await tx.insert(auditLog).values({
      action: "customer.deleted",
      entity: "customer",
      entityId: parsed.data.customerId,
      actorStaffId: auth.staffId,
      meta: { locale, source: "owner" },
    });
  });
  refresh();
  return { ok: true };
}

export type StaffClaimState = { error?: string };

const staffClaimSchema = z.object({
  locale: localeSchema,
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(6).max(30),
  consent: z.boolean(),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Staff-assisted claim: phone first, optional WhatsApp consent, and the truth
 * about an existing card (the same phone returns the same card, never a second
 * gift). Redirects to Scan with the token so the counter can record an outcome.
 */
export async function createStaffVisitorAction(
  _previousState: StaffClaimState,
  formData: FormData,
): Promise<StaffClaimState> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  // Counter+ (add visitor): a lower/absent role is a typed 403 refusal, never an
  // unhandled error or a fake "claim_failed".
  const auth = await requireActor("counter");
  if (!auth.ok) return { error: auth.error };

  const parsed = staffClaimSchema.safeParse({
    locale,
    name: text(formData, "name"),
    phone: text(formData, "phone"),
    consent: formData.get("consent") === "on",
  });
  if (!parsed.success) return { error: "invalid_claim" };

  const phone = normalizeAlgerianPhone(parsed.data.phone);
  if (!phone) return { error: "invalid_phone" };

  const settings = await getSettingsRow();
  if (!settings) redirect(`/${locale}/setup`);

  const db = getWriteDb();
  let token: string | null = null;

  try {
    token = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select({ id: customers.id, publicToken: customers.publicToken })
        .from(customers)
        .where(eq(customers.phone, phone))
        .limit(1);
      const existing = existingRows[0];
      if (existing) {
        await tx
          .update(customers)
          .set({
            deletedAt: null,
            whatsappOptIn: parsed.data.consent,
            consentAt: parsed.data.consent ? new Date() : null,
            whatsappOptInAt: parsed.data.consent ? new Date() : null,
            updatedAt: new Date(),
          })
          .where(eq(customers.id, existing.id));
        await tx.insert(auditLog).values({
          action: "customer.staff_claim",
          entity: "customer",
          entityId: existing.id,
          actorStaffId: auth.staffId,
          meta: { locale, source: "counter", existing: true },
        });
        return existing.publicToken;
      }

      const publicToken = createCardToken();
      const now = new Date();
      const insertedRows = await tx
        .insert(customers)
        .values({
          publicToken,
          name: parsed.data.name,
          phone,
          locale,
          referralCode: createReferralCode(),
          stage: "visitor",
          whatsappOptIn: parsed.data.consent,
          consentAt: parsed.data.consent ? now : null,
          whatsappOptInAt: parsed.data.consent ? now : null,
          consentSource: "counter",
          consentVersion: 1,
        })
        .returning({ id: customers.id, publicToken: customers.publicToken });
      const inserted = insertedRows[0];
      if (!inserted) throw new Error("customer_not_created");

      await tx.insert(vouchers).values({
        code: createVoucherCode(),
        customerId: inserted.id,
        kind: "visitor",
        titleAr: settings.offerTitleAr,
        titleFr: settings.offerTitleFr,
        descriptionAr: `${settings.giftNameAr} — ${settings.offerTermsAr}`,
        descriptionFr: `${settings.giftNameFr} — ${settings.offerTermsFr}`,
        issuedAt: now,
        expiresAt: addHours(now, settings.voucherHours),
      });
      await tx.insert(events).values({
        type: "claim",
        customerId: inserted.id,
        meta: { locale, source: "counter" },
      });
      await tx.insert(auditLog).values({
        action: "customer.staff_claim",
        entity: "customer",
        entityId: inserted.id,
        actorStaffId: auth.staffId,
        meta: { locale, source: "counter", existing: false },
      });
      return inserted.publicToken;
    });
  } catch (error) {
    console.error("staff claim failed", error);
    return { error: "claim_failed" };
  }

  if (!token) return { error: "claim_failed" };
  refresh();
  redirect(`/shop/scan?token=${encodeURIComponent(token)}`);
}

/** Existing-card truth for the new-visitor form, read-only. Counter+. */
export async function lookupExistingVisitorAction(input: unknown): Promise<OwnerCustomer | null> {
  const parsed = z
    .object({ locale: localeSchema, phone: z.string().trim().max(32) })
    .safeParse(input);
  if (!parsed.success) return null;
  const locale: Locale = isLocale(parsed.data.locale) ? parsed.data.locale : defaultLocale;
  await requireStaff("counter");
  const customerId = await resolveCustomerId({ phone: parsed.data.phone });
  return customerId ? readOwnerCustomer(customerId, locale) : null;
}

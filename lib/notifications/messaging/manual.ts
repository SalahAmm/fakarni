import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import { getSettingsRow } from "@/lib/db/queries/public";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import {
  MANUAL_TASK_LEASE_MINUTES,
  isSendWindowInstant,
  nextSendWindowInstant,
  type MessageDeliveryStatus,
} from "@/lib/domain/messaging";

export type ManualTask = {
  deliveryId: string;
  campaignId: string;
  customerId: string;
  name: string;
  phone: string;
  phoneLocal: string;
  bodyText: string;
  whatsappHref: string;
  claimExpiresAt: Date;
  /** How many owner tasks are still open in this campaign (including this one). */
  remaining: number;
  position: number;
  total: number;
};

export type ManualTaskFailure = {
  ok: false;
  error:
    | "manual_disabled"
    | "kill_switch"
    | "outside_window"
    | "nothing_pending"
    | "not_found"
    | "not_manual"
    | "invalid_state"
    | "already_confirmed";
  nextSlotAt?: string;
};

export type ClaimManualResult = { ok: true; task: ManualTask } | ManualTaskFailure;
export type ConfirmManualResult = { ok: true; alreadyConfirmed: boolean } | ManualTaskFailure;

type Row = Record<string, unknown>;

function str(value: unknown): string {
  return String(value);
}

/**
 * Claims one queued manual WhatsApp task for the owner.
 *
 * The conditional `UPDATE` is the fence: only `queued` rows or a claimed row
 * whose lease expired can move to `claimed`, so two owner phones can never be
 * handed the same customer. Nothing is sent here and nothing is marked sent.
 */
export async function claimManualTask(options: {
  now?: Date;
  deliveryId?: string | null;
  campaignId?: string | null;
}): Promise<ClaimManualResult> {
  const now = options.now ?? new Date();
  const settings = await getSettingsRow();
  if (!settings) return { ok: false, error: "not_found" };
  if (settings.messagingKillSwitch) return { ok: false, error: "kill_switch" };
  if (!settings.whatsappManualEnabled) return { ok: false, error: "manual_disabled" };
  if (!isSendWindowInstant(now)) {
    return {
      ok: false,
      error: "outside_window",
      nextSlotAt: nextSendWindowInstant(now).toISOString(),
    };
  }

  const target = options.deliveryId
    ? sql`d.id = ${options.deliveryId}::uuid`
    : options.campaignId
      ? sql`d.campaign_id = ${options.campaignId}::uuid`
      : sql`TRUE`;

  const db = getWriteDb();
  const claim = await db.execute(sql`
    UPDATE message_deliveries d
    SET status = 'claimed',
        claimed_at = ${now.toISOString()}::timestamptz,
        lease_until = ${now.toISOString()}::timestamptz
          + make_interval(mins => ${MANUAL_TASK_LEASE_MINUTES}::int),
        attempts = d.attempts + 1,
        updated_at = now()
    WHERE d.id = (
      SELECT oldest.id
      FROM message_deliveries oldest
      JOIN campaigns c ON c.id = oldest.campaign_id
      JOIN customers cu ON cu.id = oldest.customer_id
      WHERE oldest.channel = 'whatsapp_manual'
        AND oldest.status = 'queued'
        AND c.status = 'sending'
        AND oldest.scheduled_at <= ${now.toISOString()}::timestamptz
        AND cu.deleted_at IS NULL
        AND ${target}
      ORDER BY oldest.scheduled_at ASC, oldest.created_at ASC
      FOR UPDATE OF oldest SKIP LOCKED
      LIMIT 1
    )
    RETURNING d.id, d.campaign_id, d.customer_id, d.lease_until
  `);
  const claimed = (claim.rows as Row[])[0];
  if (!claimed) return { ok: false, error: "nothing_pending" };

  const detail = await db.execute(sql`
    SELECT d.meta, d.phone AS delivery_phone, cu.name, cu.phone AS customer_phone,
           cu.id AS customer_id
    FROM message_deliveries d
    JOIN customers cu ON cu.id = d.customer_id
    WHERE d.id = ${str(claimed.id)}::uuid
    LIMIT 1
  `);
  const row = (detail.rows as Row[])[0];
  if (!row) return { ok: false, error: "not_found" };
  const meta = (row.meta as Record<string, unknown> | null) ?? {};
  const rawPhone = row.customer_phone ? str(row.customer_phone) : null;
  const phone = rawPhone ? normalizeAlgerianPhone(rawPhone) : null;
  if (!phone) return { ok: false, error: "not_found" };

  const counts = await db.execute(sql`
    SELECT
      count(*) FILTER (WHERE status IN ('queued','claimed'))::int AS remaining,
      count(*)::int AS total
    FROM message_deliveries
    WHERE campaign_id = ${str(claimed.campaign_id)}::uuid
      AND channel = 'whatsapp_manual'
  `);
  const countRow = (counts.rows as Row[])[0] ?? {};
  const bodyText = typeof meta.bodyText === "string" ? meta.bodyText : "";
  const whatsappHref = typeof meta.href === "string" ? meta.href : "";

  return {
    ok: true,
    task: {
      deliveryId: str(claimed.id),
      campaignId: str(claimed.campaign_id),
      customerId: str(row.customer_id ?? claimed.customer_id),
      name: row.name ? str(row.name) : "",
      phone,
      phoneLocal: phone,
      bodyText,
      whatsappHref,
      claimExpiresAt: new Date(str(claimed.lease_until)),
      remaining: Number(countRow.remaining ?? 0),
      position: Math.max(1, Number(countRow.total ?? 0) - Number(countRow.remaining ?? 0) + 1),
      total: Number(countRow.total ?? 0),
    },
  };
}

/**
 * Records the owner's confirmation ("بعثت؟") for one manual task.
 *
 * Only the owner can move a manual delivery to `sent`; the engine never does.
 * Confirming twice is idempotent and never duplicates the campaign counter.
 */
export async function confirmManualSend(options: {
  deliveryId: string;
  actorStaffId?: string | null;
  actorLabel?: string | null;
  now?: Date;
}): Promise<ConfirmManualResult> {
  const now = options.now ?? new Date();
  const db = getWriteDb();
  return db.transaction(async (tx) => {
    const rows = await tx.execute(sql`
      SELECT id, campaign_id, customer_id, channel, status, meta
      FROM message_deliveries
      WHERE id = ${options.deliveryId}::uuid
      FOR UPDATE
    `);
    const row = (rows.rows as Row[])[0];
    if (!row) return { ok: false as const, error: "not_found" as const };
    if (row.channel !== "whatsapp_manual") {
      return { ok: false as const, error: "not_manual" as const };
    }
    const status = str(row.status) as MessageDeliveryStatus;
    if (status === "sent" || status === "delivered" || status === "read") {
      return { ok: true as const, alreadyConfirmed: true };
    }
    if (status !== "queued" && status !== "claimed") {
      return { ok: false as const, error: "invalid_state" as const };
    }

    await tx.execute(sql`
      UPDATE message_deliveries
      SET status = 'sent',
          sent_at = coalesce(sent_at, ${now.toISOString()}::timestamptz),
          lease_until = NULL,
          claimed_at = coalesce(claimed_at, ${now.toISOString()}::timestamptz),
          provider_status = 'owner_confirmed',
          provider_status_at = ${now.toISOString()}::timestamptz,
          error = NULL,
          meta = coalesce(meta, '{}'::jsonb) || ${JSON.stringify({
            confirmedBy: options.actorStaffId ?? options.actorLabel ?? "owner",
            confirmedAt: now.toISOString(),
          })}::jsonb,
          updated_at = now()
      WHERE id = ${options.deliveryId}::uuid
    `);
    await tx.execute(sql`
      UPDATE campaigns SET sent = sent + 1 WHERE id = ${str(row.campaign_id)}::uuid
    `);
    await tx.execute(sql`
      UPDATE customers SET last_contacted_at = ${now.toISOString()}::timestamptz
      WHERE id = ${str(row.customer_id)}::uuid
    `);
    return { ok: true as const, alreadyConfirmed: false };
  });
}

/** "حيّد": skips one manual task with an honest reason; confirmed rows stay. */
export async function skipManualTask(options: {
  deliveryId: string;
  reason?: string;
  now?: Date;
}): Promise<{ ok: boolean; error?: ManualTaskFailure["error"] }> {
  const result = await getWriteDb().execute(sql`
    UPDATE message_deliveries
    SET status = 'skipped',
        error = ${options.reason ?? "owner_skipped"},
        lease_until = NULL,
        updated_at = now()
    WHERE id = ${options.deliveryId}::uuid
      AND channel = 'whatsapp_manual'
      AND status IN ('queued', 'claimed')
    RETURNING id
  `);
  return result.rows.length > 0 ? { ok: true } : { ok: false, error: "invalid_state" };
}

/** Owner-visible unpacked manual task for the runner card. */
export async function getManualTaskHref(deliveryId: string): Promise<string | null> {
  const result = await getReadDb().execute(sql`
    SELECT meta FROM message_deliveries
    WHERE id = ${deliveryId}::uuid AND channel = 'whatsapp_manual'
  `);
  const row = (result.rows as Row[])[0];
  const meta = (row?.meta as Record<string, unknown> | null) ?? null;
  return typeof meta?.href === "string" ? meta.href : null;
}

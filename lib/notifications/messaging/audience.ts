import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import type { Locale } from "@/lib/domain/locales";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import {
  MAX_CAMPAIGN_RECIPIENTS,
  classifyRecipient,
  summarizeAudience,
  type AudienceSummary,
  type CampaignChannelId,
  type RecipientFacts,
} from "@/lib/domain/messaging";

export type AudienceSegment = "all" | "visitors" | "buyers";

/** What the composer/People bulk bar hands the server (never a raw SQL list). */
export type AudienceInput = {
  segment: AudienceSegment;
  /** Explicit customer ids (People selection / bulk bar). */
  customerIds?: string[] | null;
  /** Saved segment id; resolved server-side. */
  savedSegmentId?: string | null;
};

export type AudienceCandidate = RecipientFacts & {
  name: string | null;
  publicToken: string;
  /** Active push devices (one delivery row per device at plan time). */
  subscriptionIds: string[];
};

export type AudienceResolution = AudienceSummary & {
  candidates: AudienceCandidate[];
  /** True when the selection exceeded the snapshot cap (honest preview). */
  truncated: boolean;
};

export type ResolveAudienceOptions = {
  now?: Date;
  /** Rows of this campaign are never counted as `already_targeted`. */
  excludeCampaignId?: string | null;
  channels?: readonly CampaignChannelId[];
};

export class AudienceError extends Error {
  constructor(
    public readonly code: "audience_not_found" | "audience_filter_unsupported" | "audience_empty",
  ) {
    super(code);
    this.name = "AudienceError";
  }
}

export type CampaignAudienceSnapshot = {
  version: 1;
  kind: "segment" | "customers" | "saved_segment";
  segment: AudienceSegment;
  customerIds: string[] | null;
  savedSegmentId: string | null;
  snapshot: {
    selected: number;
    excluded: AudienceSummary["excluded"];
    sendable: AudienceSummary["sendable"];
    languageSplit: AudienceSummary["languageSplit"];
  };
  snapshotAt: string;
};

type CandidateRow = Record<string, unknown>;

function stringOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function isoOrNull(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value as string);
  return Number.isFinite(date.getTime()) ? date : null;
}

/**
 * Resolves the saved segment filter.
 *
 * E5 owns the filter AST compiler (`buildCustomerQuery`); until it lands this
 * resolver only accepts the shape it can serve honestly (explicit customer ids
 * or a plain segment) and refuses anything else instead of guessing.
 */
async function resolveSavedSegment(
  savedSegmentId: string,
): Promise<{ segment: AudienceSegment; customerIds: string[] | null }> {
  const result = await getReadDb().execute(sql`
    SELECT id, filter FROM saved_segments WHERE id = ${savedSegmentId}::uuid LIMIT 1
  `);
  const row = result.rows[0] as { id?: string; filter?: unknown } | undefined;
  if (!row) throw new AudienceError("audience_not_found");
  const filter = (row.filter ?? {}) as Record<string, unknown>;
  const segment =
    filter.segment === "visitors" || filter.segment === "buyers" ? filter.segment : "all";
  const ids = Array.isArray(filter.customerIds)
    ? filter.customerIds.filter((value): value is string => typeof value === "string")
    : null;
  if (ids && ids.length > 0) return { segment, customerIds: ids };
  const keys = Object.keys(filter).filter((key) => key !== "segment" && key !== "v");
  if (keys.length > 0) throw new AudienceError("audience_filter_unsupported");
  return { segment, customerIds: null };
}

/**
 * Server-side audience snapshot with the mandatory exclusion buckets.
 *
 * Deleted and test rows are deliberately selected so the preview can count
 * them; `classifyRecipient` then buckets them. The full candidate row set is
 * returned for the planner, never trusted from the client.
 */
export async function resolveAudience(
  input: AudienceInput,
  options: ResolveAudienceOptions = {},
): Promise<AudienceResolution> {
  const now = options.now ?? new Date();
  const channels = options.channels ?? (["push", "whatsapp_manual", "whatsapp_cloud"] as const);

  let segment: AudienceSegment = input.segment;
  let customerIds: string[] | null =
    input.customerIds && input.customerIds.length > 0 ? input.customerIds : null;

  if (input.savedSegmentId) {
    const saved = await resolveSavedSegment(input.savedSegmentId);
    segment = saved.segment;
    customerIds = saved.customerIds ?? customerIds;
  }

  const stageFilter =
    segment === "all"
      ? sql`TRUE`
      : segment === "visitors"
        ? sql`c.stage = 'visitor'`
        : sql`c.stage = 'buyer'`;

  const idsFilter = customerIds
    ? sql`c.id IN (${sql.join(
        customerIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})`
    : sql`TRUE`;

  const excludeCampaign = options.excludeCampaignId ?? null;
  const limit = MAX_CAMPAIGN_RECIPIENTS + 1;

  const result = await getReadDb().execute(sql`
    SELECT
      c.id,
      c.public_token,
      c.name,
      c.locale,
      c.phone,
      c.deleted_at,
      c.is_test,
      c.marketing_whatsapp_opt_in,
      c.marketing_push_opt_in,
      c.marketing_consent_at,
      c.marketing_consent_source,
      EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.customer_id = c.id) AS has_push_subscription,
      COALESCE(
        ARRAY(SELECT ps.id::text FROM push_subscriptions ps WHERE ps.customer_id = c.id),
        ARRAY[]::text[]
      ) AS push_subscription_ids,
      (
        SELECT max(d.sent_at)
        FROM message_deliveries d
        WHERE d.customer_id = c.id
          AND d.sent_at IS NOT NULL
          AND d.status IN ('sent', 'delivered', 'read')
      ) AS last_marketing_at,
      EXISTS (
        SELECT 1 FROM vouchers v
        WHERE v.customer_id = c.id
          AND v.used_at IS NULL
          AND v.expires_at > ${now.toISOString()}::timestamptz
      ) AS has_open_voucher,
      EXISTS (
        SELECT 1 FROM message_deliveries d2
        WHERE d2.customer_id = c.id
          AND d2.status IN ('queued', 'claimed')
          AND (${excludeCampaign}::uuid IS NULL OR d2.campaign_id IS DISTINCT FROM ${excludeCampaign}::uuid)
      ) AS already_targeted
    FROM customers c
    WHERE ${stageFilter}
      AND ${idsFilter}
    ORDER BY c.created_at DESC
    LIMIT ${limit}::int
  `);

  const rows = result.rows as CandidateRow[];
  const truncated = rows.length > MAX_CAMPAIGN_RECIPIENTS;
  const candidates: AudienceCandidate[] = rows.slice(0, MAX_CAMPAIGN_RECIPIENTS).map((row) => {
    const rawPhone = stringOrNull(row.phone);
    const subscriptionIds = Array.isArray(row.push_subscription_ids)
      ? (row.push_subscription_ids as unknown[]).map((id) => String(id))
      : [];
    return {
      customerId: String(row.id),
      publicToken: String(row.public_token),
      name: stringOrNull(row.name),
      locale: row.locale === "fr" ? ("fr" as Locale) : ("ar" as Locale),
      phone: rawPhone ? normalizeAlgerianPhone(rawPhone) : null,
      subscriptionIds,
      deletedAt: isoOrNull(row.deleted_at),
      isTest: Boolean(row.is_test),
      hasPushSubscription: subscriptionIds.length > 0,
      lastMarketingAt: isoOrNull(row.last_marketing_at),
      hasOpenVoucher: Boolean(row.has_open_voucher),
      alreadyTargeted: Boolean(row.already_targeted),
      marketingWhatsappOptIn: Boolean(row.marketing_whatsapp_opt_in),
      marketingPushOptIn: Boolean(row.marketing_push_opt_in),
      marketingConsentAt: isoOrNull(row.marketing_consent_at),
      marketingConsentSource: stringOrNull(row.marketing_consent_source),
    };
  });

  return {
    ...summarizeAudience(candidates, channels, now),
    candidates,
    truncated,
  };
}

/** The frozen audience stored on `campaigns.audience` for audit. */
export function buildAudienceSnapshot(input: {
  audience: AudienceInput;
  resolution: AudienceResolution;
  now: Date;
}): CampaignAudienceSnapshot {
  return {
    version: 1,
    kind: input.audience.savedSegmentId
      ? "saved_segment"
      : input.audience.customerIds && input.audience.customerIds.length > 0
        ? "customers"
        : "segment",
    segment: input.audience.segment,
    customerIds: input.audience.customerIds ?? null,
    savedSegmentId: input.audience.savedSegmentId ?? null,
    snapshot: {
      selected: input.resolution.selected,
      excluded: input.resolution.excluded,
      sendable: input.resolution.sendable,
      languageSplit: input.resolution.languageSplit,
    },
    snapshotAt: input.now.toISOString(),
  };
}

/** Candidates that are sendable on a given channel (planner input). */
export function sendableCandidates(
  resolution: AudienceResolution,
  channel: CampaignChannelId,
  now: Date,
): AudienceCandidate[] {
  return resolution.candidates.filter((candidate) => !classifyRecipient(candidate, channel, now));
}

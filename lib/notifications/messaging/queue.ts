import "server-only";

import { sql } from "drizzle-orm";

import { getWriteDb } from "@/lib/db/write";
import type { Locale } from "@/lib/domain/locales";
import type { CampaignChannelId } from "@/lib/domain/messaging";
import type { CampaignTemplateContent } from "@/lib/notifications/messaging/content";
import type {
  DeliveryContext,
  FinishedCampaign,
  MarkFailedInput,
  MarkSentInput,
  MessageQueuePort,
} from "@/lib/notifications/messaging/worker";

type Row = Record<string, unknown>;

function str(value: unknown): string {
  return String(value);
}

function strOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function dateOrNull(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value as string);
  return Number.isFinite(date.getTime()) ? date : null;
}

function isoOrNull(value: unknown): Date | string | null {
  return dateOrNull(value);
}

function localeOf(value: unknown): Locale {
  return value === "fr" ? "fr" : "ar";
}

function templateContent(row: Row | undefined): CampaignTemplateContent | null {
  if (!row) return null;
  return {
    locale: localeOf(row.locale),
    providerName: strOrNull(row.provider_name),
    providerStatus: str(row.provider_status),
    category: row.category === "utility" ? "utility" : "marketing",
    bodyAr: str(row.body_ar ?? ""),
    bodyFr: str(row.body_fr ?? ""),
    variables: Array.isArray(row.variables) ? (row.variables as unknown[]).map(String) : [],
  };
}

/**
 * Drizzle/Postgres adapter for the Messages-lane worker port.
 *
 * Claims use `FOR UPDATE SKIP LOCKED` plus a short lease so two overlapping
 * cron ticks never take the same delivery; `message_deliveries.idempotency_key`
 * remains the final fence against a duplicate send.
 */
export function createDrizzleMessageQueue(): MessageQueuePort {
  const db = () => getWriteDb();

  async function loadContexts(ids: string[]): Promise<DeliveryContext[]> {
    if (ids.length === 0) return [];
    const idList = sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`, `,
    );

    const result = await db().execute(sql`
      SELECT
        d.id AS delivery_id, d.campaign_id, d.customer_id, d.channel,
        d.attempts, d.subscription_id, d.phone, d.meta,
        c.status AS campaign_status, c.channel AS campaign_channel,
        c.title_ar, c.title_fr, c.body_ar, c.body_fr, c.url,
        c.cost_estimate, c.total, c.spend_cap,
        cu.name, cu.locale, cu.deleted_at, cu.is_test, cu.phone AS customer_phone,
        cu.marketing_whatsapp_opt_in, cu.marketing_push_opt_in,
        cu.marketing_consent_at, cu.marketing_consent_source,
        cu.id AS customer_id_check,
        ps.id AS sub_id, ps.endpoint, ps.p256dh, ps.auth,
        t.id AS template_id, t.locale AS template_locale, t.provider_status,
        t.provider_name, t.category, t.body_ar AS template_body_ar,
        t.body_fr AS template_body_fr, t.variables AS template_variables,
        EXISTS (SELECT 1 FROM push_subscriptions p2 WHERE p2.customer_id = cu.id)
          AS has_push_subscription,
        EXISTS (
          SELECT 1 FROM vouchers v
          WHERE v.customer_id = cu.id AND v.used_at IS NULL AND v.expires_at > now()
        ) AS has_open_voucher,
        (
          SELECT max(d2.sent_at) FROM message_deliveries d2
          WHERE d2.customer_id = cu.id
            AND d2.sent_at IS NOT NULL
            AND d2.status IN ('sent','delivered','read')
            AND d2.campaign_id IS DISTINCT FROM d.campaign_id
        ) AS last_marketing_at
      FROM message_deliveries d
      JOIN campaigns c ON c.id = d.campaign_id
      JOIN customers cu ON cu.id = d.customer_id
      LEFT JOIN push_subscriptions ps ON ps.id = d.subscription_id
      LEFT JOIN templates t ON t.id = c.template_id
      WHERE d.id IN (${idList})
    `);

    const rows = result.rows as Row[];
    const campaignIds = [...new Set(rows.map((row) => str(row.campaign_id)))];

    // The AR/FR pair for each campaign template is grouped by channel + name,
    // because `templates` is unique per (channel, name, locale).
    const pairRows =
      campaignIds.length === 0
        ? []
        : ((
            await db().execute(sql`
              SELECT c.id AS campaign_id, t.locale, t.provider_name, t.provider_status,
                     t.category, t.body_ar, t.body_fr, t.variables, t.name, t.channel
              FROM campaigns c
              JOIN templates base ON base.id = c.template_id
              JOIN templates t ON t.name = base.name AND t.channel = base.channel
              WHERE c.id IN (${sql.join(
                campaignIds.map((id) => sql`${id}::uuid`),
                sql`, `,
              )})
            `)
          ).rows as Row[]);

    const pairByCampaign = new Map<
      string,
      Partial<Record<Locale, CampaignTemplateContent | null>>
    >();
    for (const row of pairRows) {
      const campaignId = str(row.campaign_id);
      const pair = pairByCampaign.get(campaignId) ?? {};
      pair[localeOf(row.locale)] = templateContent(row);
      pairByCampaign.set(campaignId, pair);
    }

    return rows.map((row) => {
      const campaignId = str(row.campaign_id);
      const template: Partial<Record<Locale, CampaignTemplateContent | null>> | null =
        row.template_id
          ? (pairByCampaign.get(campaignId) ?? {
              [localeOf(row.template_locale)]: templateContent({
                locale: row.template_locale,
                provider_name: row.provider_name,
                provider_status: row.provider_status,
                category: row.category,
                body_ar: row.template_body_ar,
                body_fr: row.template_body_fr,
                variables: row.template_variables,
              }),
            })
          : null;

      return {
        deliveryId: str(row.delivery_id),
        campaignId,
        customerId: str(row.customer_id),
        channel: str(row.channel) as CampaignChannelId,
        attempts: Number(row.attempts ?? 0),
        subscriptionId: strOrNull(row.subscription_id),
        phone: strOrNull(row.phone),
        meta: (row.meta as Record<string, unknown> | null) ?? null,
        campaign: {
          id: campaignId,
          status: str(row.campaign_status),
          channel: str(row.campaign_channel) as CampaignChannelId,
          titleAr: str(row.title_ar ?? ""),
          titleFr: str(row.title_fr ?? ""),
          bodyAr: str(row.body_ar ?? ""),
          bodyFr: str(row.body_fr ?? ""),
          url: strOrNull(row.url),
          costEstimate: Number(row.cost_estimate ?? 0),
          total: Number(row.total ?? 0),
          spendCap:
            row.spend_cap === null || row.spend_cap === undefined ? null : Number(row.spend_cap),
        },
        customer: {
          id: str(row.customer_id_check ?? row.customer_id),
          name: strOrNull(row.name),
          locale: localeOf(row.locale),
          deletedAt: isoOrNull(row.deleted_at),
          isTest: Boolean(row.is_test),
          phone: row.customer_phone ? str(row.customer_phone) : null,
          marketingWhatsappOptIn: Boolean(row.marketing_whatsapp_opt_in),
          marketingPushOptIn: Boolean(row.marketing_push_opt_in),
          marketingConsentAt: isoOrNull(row.marketing_consent_at),
          marketingConsentSource: strOrNull(row.marketing_consent_source),
          hasPushSubscription: Boolean(row.has_push_subscription),
          hasOpenVoucher: Boolean(row.has_open_voucher),
          alreadyTargeted: false,
          lastMarketingAt: isoOrNull(row.last_marketing_at),
        },
        subscription: row.sub_id
          ? {
              id: str(row.sub_id),
              endpoint: str(row.endpoint),
              p256dh: str(row.p256dh),
              auth: str(row.auth),
            }
          : null,
        template,
        templateValues:
          ((row.meta as Record<string, unknown> | null)?.templateValues as Record<
            string,
            string
          > | null) ?? null,
      } satisfies DeliveryContext;
    });
  }

  return {
    async recoverExpiredLeases(now) {
      const result = await db().execute(sql`
        UPDATE message_deliveries
        SET status = 'queued',
            claimed_at = NULL,
            lease_until = NULL,
            updated_at = now(),
            error = coalesce(error, 'lease_expired')
        WHERE status = 'claimed'
          AND lease_until IS NOT NULL
          AND lease_until < ${now.toISOString()}::timestamptz
        RETURNING id
      `);
      return result.rows.length;
    },

    async claimDue(now, limit) {
      const claim = await db().execute(sql`
        WITH due AS (
          SELECT d.id
          FROM message_deliveries d
          JOIN campaigns c ON c.id = d.campaign_id
          WHERE d.channel IN ('push', 'whatsapp_cloud')
            AND c.status = 'sending'
            AND (
              d.status = 'queued'
              OR (
                d.status = 'failed'
                AND d.next_attempt_at IS NOT NULL
                AND d.next_attempt_at <= ${now.toISOString()}::timestamptz
              )
            )
            AND d.scheduled_at <= ${now.toISOString()}::timestamptz
            AND (d.next_attempt_at IS NULL OR d.next_attempt_at <= ${now.toISOString()}::timestamptz)
          ORDER BY d.scheduled_at ASC
          FOR UPDATE OF d SKIP LOCKED
          LIMIT ${limit}::int
        )
        UPDATE message_deliveries d
        SET status = 'claimed',
            claimed_at = ${now.toISOString()}::timestamptz,
            lease_until = ${now.toISOString()}::timestamptz + make_interval(mins => 5),
            attempts = d.attempts + 1,
            updated_at = now()
        FROM due
        WHERE d.id = due.id
        RETURNING d.id
      `);
      const ids = (claim.rows as Row[]).map((row) => str(row.id));
      return loadContexts(ids);
    },

    async markSent(input: MarkSentInput, now) {
      const result = await db().execute(sql`
        UPDATE message_deliveries
        SET status = 'sent',
            provider_message_id = ${input.providerMessageId},
            provider_status = ${input.providerStatus},
            provider_status_at = ${now.toISOString()}::timestamptz,
            sent_at = coalesce(sent_at, ${now.toISOString()}::timestamptz),
            lease_until = NULL,
            error = NULL,
            meta = coalesce(meta, '{}'::jsonb) || ${JSON.stringify(input.meta ?? {})}::jsonb,
            updated_at = now()
        WHERE id = ${input.deliveryId}::uuid AND status = 'claimed'
        RETURNING id
      `);
      return result.rows.length > 0;
    },

    async markSkipped(deliveryId, reason) {
      await db().execute(sql`
        UPDATE message_deliveries
        SET status = 'skipped',
            error = ${reason},
            lease_until = NULL,
            updated_at = now()
        WHERE id = ${deliveryId}::uuid AND status IN ('queued', 'claimed')
      `);
    },

    async markFailed(input: MarkFailedInput) {
      await db().execute(sql`
        UPDATE message_deliveries
        SET status = 'failed',
            attempts = ${input.attempts},
            error = ${input.error},
            next_attempt_at = ${input.retryAt ? input.retryAt.toISOString() : null}::timestamptz,
            lease_until = NULL,
            updated_at = now()
        WHERE id = ${input.deliveryId}::uuid AND status = 'claimed'
      `);
    },

    async releaseToQueue(deliveryId) {
      await db().execute(sql`
        UPDATE message_deliveries
        SET status = 'queued',
            claimed_at = NULL,
            lease_until = NULL,
            updated_at = now()
        WHERE id = ${deliveryId}::uuid AND status = 'claimed'
      `);
    },

    async recordSent(campaignId) {
      await db().execute(sql`
        UPDATE campaigns SET sent = sent + 1 WHERE id = ${campaignId}::uuid
      `);
    },

    async recordFailed(campaignId) {
      await db().execute(sql`
        UPDATE campaigns SET failed = failed + 1 WHERE id = ${campaignId}::uuid
      `);
    },

    async pauseCampaign(campaignId, reason) {
      await db().execute(sql`
        UPDATE campaigns
        SET status = 'paused',
            audience = coalesce(audience, '{}'::jsonb)
              || jsonb_build_object('pauseReason', ${reason}::text, 'pausedAt', now())
        WHERE id = ${campaignId}::uuid AND status = 'sending'
      `);
    },

    async pauseAllSending(reason) {
      const result = await db().execute(sql`
        UPDATE campaigns
        SET status = 'paused',
            audience = coalesce(audience, '{}'::jsonb)
              || jsonb_build_object('pauseReason', ${reason}::text, 'pausedAt', now())
        WHERE status = 'sending'
        RETURNING id
      `);
      return result.rows.length;
    },

    async completeFinishedCampaigns(now) {
      const result = await db().execute(sql`
        UPDATE campaigns c
        SET status = 'completed',
            finished_at = ${now.toISOString()}::timestamptz,
            sent = (
              SELECT count(*) FROM message_deliveries d
              WHERE d.campaign_id = c.id AND d.status IN ('sent','delivered','read')
            ),
            failed = (
              SELECT count(*) FROM message_deliveries d
              WHERE d.campaign_id = c.id AND d.status = 'failed' AND d.next_attempt_at IS NULL
            )
        WHERE c.status = 'sending'
          AND NOT EXISTS (
            SELECT 1 FROM message_deliveries d
            WHERE d.campaign_id = c.id
              AND (
                d.status IN ('queued','claimed')
                OR (d.status = 'failed' AND d.next_attempt_at IS NOT NULL)
              )
          )
        RETURNING c.id, c.title_ar, c.title_fr, c.total, c.sent, c.failed
      `);
      return (result.rows as Row[]).map(
        (row) =>
          ({
            campaignId: str(row.id),
            titleAr: str(row.title_ar ?? ""),
            titleFr: str(row.title_fr ?? ""),
            total: Number(row.total ?? 0),
            sent: Number(row.sent ?? 0),
            failed: Number(row.failed ?? 0),
          }) satisfies FinishedCampaign,
      );
    },

    async countSentToday(now) {
      const result = await db().execute(sql`
        SELECT count(*)::int AS total
        FROM message_deliveries
        WHERE status IN ('sent','delivered','read')
          AND sent_at >= (
            date_trunc('day', ${now.toISOString()}::timestamptz AT TIME ZONE 'Africa/Algiers')
            AT TIME ZONE 'Africa/Algiers'
          )
      `);
      return Number((result.rows[0] as Row | undefined)?.total ?? 0);
    },

    async countAcceptedCloudThisMonth(now) {
      const result = await db().execute(sql`
        SELECT count(*)::int AS total
        FROM message_deliveries
        WHERE channel = 'whatsapp_cloud'
          AND status IN ('sent','delivered','read')
          AND sent_at >= (
            date_trunc('month', ${now.toISOString()}::timestamptz AT TIME ZONE 'Africa/Algiers')
            AT TIME ZONE 'Africa/Algiers'
          )
      `);
      return Number((result.rows[0] as Row | undefined)?.total ?? 0);
    },

    async deletePushSubscription(subscriptionId) {
      await db().execute(sql`
        DELETE FROM push_subscriptions WHERE id = ${subscriptionId}::uuid
      `);
    },

    async touchCustomer(customerId, now) {
      await db().execute(sql`
        UPDATE customers SET last_contacted_at = ${now.toISOString()}::timestamptz
        WHERE id = ${customerId}::uuid
      `);
    },
  };
}

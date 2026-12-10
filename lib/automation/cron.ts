import "server-only";

import { sql } from "drizzle-orm";

import { createNotification, dispatchNotification } from "@/lib/notifications/deliver";
import { getWriteDb } from "@/lib/db/write";
import { getSettingsRow } from "@/lib/db/queries/public";
import { campaigns } from "@/lib/db/schema";
import { createVoucherCode } from "@/lib/domain/codes";
import { getTemplate, renderTemplate } from "@/lib/domain/templates";
import { cardUrl } from "@/lib/domain/urls";
import type { Locale } from "@/lib/domain/locales";
import { formatDate, isLeapYear, isQuietHour, localParts } from "@/lib/domain/time";
import { processCampaign } from "@/lib/automation/campaign";

type CronStats = Record<string, number>;

async function acquireLock(): Promise<boolean> {
  const db = getWriteDb();
  const result = await db.execute(sql`
    INSERT INTO cron_lock (id, locked_until, updated_at)
    VALUES (1, now() + interval '4 minutes', now())
    ON CONFLICT (id) DO UPDATE
      SET locked_until = now() + interval '4 minutes', updated_at = now()
      WHERE cron_lock.locked_until < now()
    RETURNING id
  `);
  return result.rows.length > 0;
}

async function releaseLock(): Promise<void> {
  await getWriteDb().execute(sql`UPDATE cron_lock SET locked_until = now() WHERE id = 1`);
}

async function createRun(): Promise<string | null> {
  const db = getWriteDb();
  const rows = await db.execute(sql`
    INSERT INTO cron_runs (status, stats) VALUES ('running', '{}'::jsonb) RETURNING id
  `);
  return (rows.rows[0] as { id?: string } | undefined)?.id ?? null;
}

async function finishRun(id: string | null, stats: CronStats, error?: string): Promise<void> {
  if (!id) return;
  await getWriteDb().execute(sql`
    UPDATE cron_runs
    SET finished_at = now(),
        status = ${error ? "failed" : "ok"},
        stats = ${JSON.stringify(stats)}::jsonb,
        error = ${error ?? null}
    WHERE id = ${id}
  `);
}

function shops(settings: Awaited<ReturnType<typeof getSettingsRow>>) {
  if (!settings) return { ar: "MyLifeMattress", fr: "MyLifeMattress" };
  return { ar: settings.shopNameAr, fr: settings.shopNameFr };
}

export async function runAutomation(): Promise<{
  ok: boolean;
  locked?: boolean;
  stats?: CronStats;
  error?: string;
}> {
  if (!(await acquireLock())) {
    return { ok: false, locked: true };
  }
  const runId = await createRun();
  const stats: CronStats = {
    nudges: 0,
    expiries: 0,
    care: 0,
    birthdays: 0,
    campaigns: 0,
  };

  try {
    const settings = await getSettingsRow();
    if (!settings) {
      await finishRun(runId, stats);
      return { ok: true, stats };
    }
    if (isQuietHour(new Date(), settings.quietStart, settings.quietEnd)) {
      stats.quiet = 1;
      await finishRun(runId, stats);
      return { ok: true, stats };
    }

    const shop = shops(settings);
    const db = getWriteDb();
    const now = new Date();
    const parts = localParts(now);
    const year = parts.year;

    const nudgeRows = await db.execute(sql`
      SELECT v.id AS voucher_id, v.expires_at, v.source_product_id,
             c.id AS customer_id, c.public_token, c.name, c.locale,
             p.name_ar AS product_ar, p.name_fr AS product_fr
      FROM vouchers v
      JOIN customers c ON c.id = v.customer_id
      LEFT JOIN products p ON p.id = v.source_product_id
      WHERE v.kind = 'visitor' AND v.used_at IS NULL AND v.expires_at > now()
        AND v.issued_at <= now() - interval '3 hours'
        AND v.issued_at >= now() - interval '24 hours'
        AND c.stage = 'visitor' AND c.deleted_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM notifications n WHERE n.subject_key = 'nudge:' || v.id
        )
      ORDER BY v.issued_at ASC
      LIMIT 40
    `);
    for (const row of nudgeRows.rows as Array<Record<string, string | Date>>) {
      const locale: Locale = row.locale === "fr" ? "fr" : "ar";
      const customerId = String(row.customer_id);
      const token = String(row.public_token);
      const template = getTemplate(settings.templates, "nudge");
      const product = locale === "ar" ? row.product_ar : row.product_fr;
      const vars = {
        name: String(row.name),
        shop: locale === "ar" ? shop.ar : shop.fr,
        product: product ? String(product) : locale === "ar" ? "المرتبة" : "le matelas",
        expiry: formatDate(row.expires_at as Date, locale),
        points: settings.referralPoints,
        code: "",
        days: settings.birthdayVoucherDays,
      };
      const id = await createNotification({
        customerId,
        kind: "nudge",
        subjectKey: `nudge:${row.voucher_id}`,
        titleAr: template.ar,
        titleFr: template.fr,
        bodyAr: renderTemplate(template.ar, vars),
        bodyFr: renderTemplate(template.fr, { ...vars, shop: shop.fr }),
        url: cardUrl(locale, token),
      });
      if (id) {
        await dispatchNotification(id);
        stats.nudges = (stats.nudges ?? 0) + 1;
      }
    }

    const expiryRows = await db.execute(sql`
      SELECT v.id AS voucher_id, v.expires_at,
             c.id AS customer_id, c.public_token, c.name, c.locale
      FROM vouchers v
      JOIN customers c ON c.id = v.customer_id
      WHERE v.used_at IS NULL AND v.expires_at > now()
        AND v.expires_at <= now() + interval '24 hours'
        AND c.deleted_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM notifications n WHERE n.subject_key = 'expiry:' || v.id
        )
      ORDER BY v.expires_at ASC
      LIMIT 40
    `);
    for (const row of expiryRows.rows as Array<Record<string, string | Date>>) {
      const locale: Locale = row.locale === "fr" ? "fr" : "ar";
      const template = getTemplate(settings.templates, "expiry");
      const vars = { name: String(row.name), shop: locale === "ar" ? shop.ar : shop.fr };
      const id = await createNotification({
        customerId: String(row.customer_id),
        kind: "expiry",
        subjectKey: `expiry:${row.voucher_id}`,
        titleAr: template.ar,
        titleFr: template.fr,
        bodyAr: renderTemplate(template.ar, vars),
        bodyFr: renderTemplate(template.fr, { ...vars, shop: shop.fr }),
        url: cardUrl(locale, String(row.public_token)),
      });
      if (id) {
        await dispatchNotification(id);
        stats.expiries = (stats.expiries ?? 0) + 1;
      }
    }

    const careRows = await db.execute(sql`
      SELECT p.id AS purchase_id, c.id AS customer_id, c.public_token, c.name, c.locale
      FROM purchases p
      JOIN customers c ON c.id = p.customer_id
      JOIN (
        SELECT customer_id, max(created_at) AS last_at
        FROM purchases
        GROUP BY customer_id
      ) latest ON latest.customer_id = p.customer_id AND latest.last_at = p.created_at
      WHERE p.created_at <= now() - interval '180 days'
        AND c.stage = 'buyer' AND c.deleted_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.subject_key = 'care:' || p.id)
      ORDER BY p.created_at ASC
      LIMIT 20
    `);
    for (const row of careRows.rows as Array<Record<string, string | Date>>) {
      const locale: Locale = row.locale === "fr" ? "fr" : "ar";
      const template = getTemplate(settings.templates, "care");
      const vars = { name: String(row.name), shop: locale === "ar" ? shop.ar : shop.fr };
      const id = await createNotification({
        customerId: String(row.customer_id),
        kind: "care",
        subjectKey: `care:${row.purchase_id}`,
        titleAr: template.ar,
        titleFr: template.fr,
        bodyAr: renderTemplate(template.ar, vars),
        bodyFr: renderTemplate(template.fr, { ...vars, shop: shop.fr }),
        url: cardUrl(locale, String(row.public_token)),
      });
      if (id) {
        await dispatchNotification(id);
        stats.care = (stats.care ?? 0) + 1;
      }
    }

    const birthdayRows = await db.execute(sql`
      SELECT c.id AS customer_id, c.public_token, c.name, c.locale, c.birth_month, c.birth_day
      FROM customers c
      WHERE c.deleted_at IS NULL
        AND (
          (c.birth_month = ${parts.month} AND c.birth_day = ${parts.day})
          OR (
            ${parts.month} = 3 AND ${parts.day} = 1
            AND c.birth_month = 2 AND c.birth_day = 29
            AND ${!isLeapYear(year)}
          )
        )
        AND NOT EXISTS (
          SELECT 1 FROM notifications n WHERE n.subject_key = 'birthday:' || c.id || ${":" + String(year)}
        )
      LIMIT 30
    `);
    for (const row of birthdayRows.rows as Array<Record<string, string | number>>) {
      const locale: Locale = row.locale === "fr" ? "fr" : "ar";
      const customerId = String(row.customer_id);
      const template = getTemplate(settings.templates, "birthday");
      const expiryDate = new Date(now.getTime() + settings.birthdayVoucherDays * 86_400_000);
      const vars = {
        name: String(row.name),
        shop: locale === "ar" ? shop.ar : shop.fr,
        days: settings.birthdayVoucherDays,
      };
      const id = await createNotification({
        customerId,
        kind: "birthday",
        subjectKey: `birthday:${customerId}:${year}`,
        titleAr: template.ar,
        titleFr: template.fr,
        bodyAr: renderTemplate(template.ar, vars),
        bodyFr: renderTemplate(template.fr, { ...vars, shop: shop.fr }),
        url: cardUrl(locale, String(row.public_token)),
      });
      if (id) {
        await db.execute(sql`
          INSERT INTO vouchers (code, customer_id, kind, title_ar, title_fr, description_ar, description_fr, issued_at, expires_at)
          VALUES (${createVoucherCode()}, ${customerId}, 'birthday',
            ${settings.birthdayOfferAr}, ${settings.birthdayOfferFr},
            ${settings.birthdayOfferAr}, ${settings.birthdayOfferFr},
            now(), ${expiryDate})
        `);
        await dispatchNotification(id);
        stats.birthdays = (stats.birthdays ?? 0) + 1;
      }
    }

    const sendingCampaigns = await getWriteDb()
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(sql`${campaigns.status} = 'sending'`)
      .limit(3);
    for (const campaign of sendingCampaigns) {
      await processCampaign(campaign.id);
      stats.campaigns = (stats.campaigns ?? 0) + 1;
    }

    await db.execute(sql`DELETE FROM rate_limits WHERE window_start < now() - interval '2 days'`);
    await db.execute(sql`DELETE FROM events WHERE created_at < now() - interval '180 days'`);

    await finishRun(runId, stats);
    return { ok: true, stats };
  } catch (error) {
    const message = error instanceof Error ? error.message : "cron_failed";
    console.error("cron failed", error);
    await finishRun(runId, stats, message);
    return { ok: false, error: message, stats };
  } finally {
    await releaseLock();
  }
}

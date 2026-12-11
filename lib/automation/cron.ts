import "server-only";

import { sql } from "drizzle-orm";

import { createNotification, dispatchNotification, dispatchPendingNotifications } from "@/lib/notifications/deliver";
import { getWriteDb } from "@/lib/db/write";
import { getSettingsRow } from "@/lib/db/queries/public";
import { getTemplate, renderTemplate } from "@/lib/domain/templates";
import { cardUrl } from "@/lib/domain/urls";
import type { Locale } from "@/lib/domain/locales";
import { isQuietHour } from "@/lib/domain/time";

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
  const result = await getWriteDb().execute(sql`
    INSERT INTO cron_runs (status, stats) VALUES ('running', '{}'::jsonb) RETURNING id
  `);
  return (result.rows[0] as { id?: string } | undefined)?.id ?? null;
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

export async function runAutomation(): Promise<{
  ok: boolean;
  locked?: boolean;
  stats?: CronStats;
  error?: string;
}> {
  if (!(await acquireLock())) return { ok: false, locked: true };
  const runId = await createRun();
  const stats: CronStats = { expiries: 0 };

  try {
    const settings = await getSettingsRow();
    if (!settings) {
      await finishRun(runId, stats);
      return { ok: true, stats };
    }

    const quiet = isQuietHour(new Date(), settings.quietStart, settings.quietEnd);
    if (!quiet) {
      stats.pending_dispatched = await dispatchPendingNotifications(20);
    }

    const db = getWriteDb();
    const rows = await db.execute(sql`
      SELECT v.id AS voucher_id, v.expires_at,
             c.id AS customer_id, c.public_token, c.name, c.locale
      FROM vouchers v
      JOIN customers c ON c.id = v.customer_id
      WHERE v.used_at IS NULL
        AND v.expires_at > now()
        AND v.expires_at <= now() + interval '24 hours'
        AND c.deleted_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM notifications n WHERE n.subject_key = 'expiry:' || v.id
        )
      ORDER BY v.expires_at ASC
      LIMIT 50
    `);

    for (const row of rows.rows as Array<Record<string, string | Date>>) {
      const locale: Locale = row.locale === "fr" ? "fr" : "ar";
      const template = getTemplate(settings.templates, "expiry");
      const shop = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;
      const vars = { name: String(row.name), shop };
      const id = await createNotification({
        customerId: String(row.customer_id),
        kind: "expiry",
        subjectKey: `expiry:${row.voucher_id}`,
        titleAr: settings.offerTitleAr,
        titleFr: settings.offerTitleFr,
        bodyAr: renderTemplate(template.ar, vars),
        bodyFr: renderTemplate(template.fr, vars),
        url: cardUrl(locale, String(row.public_token)),
      });
      if (id) {
        if (!quiet) {
          await dispatchNotification(id);
          stats.expiries = (stats.expiries ?? 0) + 1;
        } else {
          stats.queued = (stats.queued ?? 0) + 1;
        }
      }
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

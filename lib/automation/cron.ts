import "server-only";

import { sql } from "drizzle-orm";

import { dispatchPendingNotifications } from "@/lib/notifications/deliver";
import { runReminderEngine } from "@/lib/notifications/engine";
import { getWriteDb } from "@/lib/db/write";
import { getSettingsRow } from "@/lib/db/queries/public";
import { PROMISE_EXPIRY_GRACE_MINUTES } from "@/lib/domain/promises";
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
  const db = getWriteDb();
  await db.execute(sql`
    UPDATE cron_lock
    SET locked_until = now(), updated_at = now()
    WHERE id = 1
  `);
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
    WHERE id = ${id}::uuid
  `);
}

/**
 * One scheduler tick (v3, ADR 0006):
 * 1. drain legacy pending push notifications (non-quiet),
 * 2. expire lapsed promises (housekeeping),
 * 3. glimpse the reminder engine: materialize plans, claim due, dispatch
 *    push / queue manual WhatsApp tasks (quiet + shop hours clamp inside),
 * 4. GC rate_limits/events.
 * The engine replaces the old single-window legacy expiry + promise blocks.
 */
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

    const expiredPromises = await db.execute(sql`
      UPDATE promises
      SET status = 'expired'
      WHERE status = 'scheduled'
        AND hold_until <= now() - make_interval(mins => ${PROMISE_EXPIRY_GRACE_MINUTES}::int)
      RETURNING id
    `);
    stats.promises_expired = expiredPromises.rows.length;

    const reminderStats = await runReminderEngine(settings);
    for (const [key, value] of Object.entries(reminderStats)) {
      stats[`reminder_${key}`] = value;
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

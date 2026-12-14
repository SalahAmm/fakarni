import "server-only";

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";

import {
  createNotification,
  dispatchNotification,
  dispatchPendingNotifications,
} from "@/lib/notifications/deliver";
import { getWriteDb } from "@/lib/db/write";
import { getSettingsRow } from "@/lib/db/queries/public";
import { getDuePromiseReminders } from "@/lib/db/queries/promises";
import { getTemplate, renderTemplate } from "@/lib/domain/templates";
import {
  isPromiseFeatureEnabled,
  isPromiseReminderDue,
  promiseReminderSubjectKey,
  PROMISE_EXPIRY_GRACE_MINUTES,
  PROMISE_REMINDER_WINDOW_MINUTES,
} from "@/lib/domain/promises";
import { cardUrl } from "@/lib/domain/urls";
import type { Locale } from "@/lib/domain/locales";
import { formatTime, isQuietHour } from "@/lib/domain/time";
import { getOwnerCopy } from "@/lib/i18n/owner";
import { acquireCronLock, releaseCronLock, runReminders } from "@/lib/notifications/reminders";
import { runDueAutomations } from "@/lib/notifications/messaging/automations";
import { runMessagingLane } from "@/lib/notifications/messaging/cron";

type CronStats = Record<string, number>;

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

/**
 * One scheduler tick.
 *
 * The whole tick runs under the single `cron_lock` lease (owner UUID), then the
 * v2 reminder engine runs with `lockHeld: true` so it does not try to take the
 * same lease again. `locked` is a normal outcome (another worker is running):
 * the HTTP route answers 200, not 500.
 */
export async function runAutomation(): Promise<{
  ok: boolean;
  locked?: boolean;
  stats?: CronStats;
  error?: string;
}> {
  const owner = randomUUID();
  if (!(await acquireCronLock(owner))) return { ok: true, locked: true };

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

    // ── Legacy v1 expiry push (fallback only) ─────────────────────────────
    // The v2 reminder engine owns the two voucher moments. The legacy 24-hour
    // push would duplicate the engine's T−12h push (and would ignore push
    // consent), so it only runs when the operator hard-disables reminders.
    if (!settings.reminderEnabled) {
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
    }

    // ── «الوعد» (the Promise) ───────────────────────────────────────────────
    // 1. Housekeeping: a promise whose hold lapsed is expired, with a grace
    //    window so the owner can still record the outcome after closing time.
    //    (The v2 engine also sweeps this; the statement is idempotent.)
    const expiredPromises = await db.execute(sql`
      UPDATE promises
      SET status = 'expired'
      WHERE status = 'scheduled'
        AND hold_until <= now() - make_interval(mins => ${PROMISE_EXPIRY_GRACE_MINUTES}::int)
      RETURNING id
    `);
    stats.promises_expired = expiredPromises.rows.length;

    // 2. Legacy promise reminder push. Kept as fallback only: when the v2
    //    reminder engine is on, it schedules the promise plan itself (with
    //    push consent, quiet hours and retries).
    if (!settings.reminderEnabled && isPromiseFeatureEnabled(settings)) {
      const now = new Date();
      const reminderMinutes = settings.promiseReminderMinutes;
      const candidates = await getDuePromiseReminders({
        from: new Date(
          now.getTime() + (reminderMinutes - PROMISE_REMINDER_WINDOW_MINUTES) * 60_000,
        ),
        to: new Date(now.getTime() + (reminderMinutes + PROMISE_REMINDER_WINDOW_MINUTES) * 60_000),
      });

      if (candidates.length > 0) {
        const arCopy = getOwnerCopy("ar").promise;
        const frCopy = getOwnerCopy("fr").promise;
        for (const candidate of candidates) {
          if (quiet) {
            stats.promise_reminders_quiet = (stats.promise_reminders_quiet ?? 0) + 1;
            continue;
          }
          if (!candidate.hasPushSubscription) {
            stats.promise_reminders_no_push = (stats.promise_reminders_no_push ?? 0) + 1;
            continue;
          }

          const slotAt = new Date(candidate.slotAt);
          if (!isPromiseReminderDue(slotAt, now, reminderMinutes)) continue;

          const locale: Locale = candidate.locale;
          const timeAr = formatTime(slotAt, "ar", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          });
          const timeFr = formatTime(slotAt, "fr", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          });
          const notificationId = await createNotification({
            customerId: candidate.customerId,
            kind: "promise",
            subjectKey: promiseReminderSubjectKey(candidate.id),
            titleAr: arCopy.reminderTitle,
            titleFr: frCopy.reminderTitle,
            bodyAr: renderTemplate(arCopy.reminderBody, {
              name: candidate.name,
              shop: settings.shopNameAr,
              time: timeAr,
            }),
            bodyFr: renderTemplate(frCopy.reminderBody, {
              name: candidate.name,
              shop: settings.shopNameFr,
              time: timeFr,
            }),
            url: cardUrl(locale, candidate.publicToken),
          });

          if (notificationId) {
            await dispatchNotification(notificationId);
            stats.promise_reminders = (stats.promise_reminders ?? 0) + 1;
          }
          // One reminder per promise: never retried, never duplicated.
          await db.execute(sql`
            UPDATE promises
            SET notified_at = now()
            WHERE id = ${candidate.id} AND notified_at IS NULL
          `);
        }
      }
    }

    await db.execute(sql`DELETE FROM rate_limits WHERE window_start < now() - interval '2 days'`);
    await db.execute(sql`DELETE FROM events WHERE created_at < now() - interval '180 days'`);

    // ── v2 reminder engine (ADR 0006) ───────────────────────────────────────
    // Same tick, same lease: materialise, sweep, claim due plans and dispatch.
    // Stats are flattened into the one run row so the runbook has a single
    // record per tick.
    const reminders = await runReminders(new Date(), { lockHeld: true });
    for (const [key, value] of Object.entries(reminders.stats)) {
      stats[`reminder_${key}`] = value;
    }
    if (!reminders.ok) {
      stats.reminder_failed = 1;
      const message = reminders.error ?? "reminders_failed";
      console.error("reminder engine failed", message);
      await finishRun(runId, stats, message);
      return { ok: false, error: message, stats };
    }

    // ── v2.1 Messages lane (ADR 0009) ───────────────────────────────────────
    // Additive and isolated: the reminder engine above keeps its own tables,
    // behavior and stats. The lane plans scheduled campaigns and drains one
    // batch of message_deliveries; its failure never fails the reminder tick.
    const messaging = await runMessagingLane(new Date());
    for (const [key, value] of Object.entries(messaging.stats)) {
      stats[`messaging_${key}`] = value;
    }
    if (messaging.started > 0) stats.messaging_started = messaging.started;
    if (messaging.failedToStart > 0) {
      stats.messaging_failed_to_start = messaging.failedToStart;
    }
    if (messaging.skipped) stats[`messaging_${messaging.skipped}`] = 1;
    if (!messaging.ok) {
      stats.messaging_failed = 1;
      console.error("messaging lane failed", messaging.error);
    }

    // ── v2.1 automations lane (ADR 0009) ───────────────────────────────────
    // Last, under the same lease: evaluate the open playbooks and plan one
    // automation run/campaign through the campaign primitives. Dispatch stays
    // with the Messages worker (next tick), so this lane never sends. Failures
    // are counted per rule and retried on the next evaluation, never failing the
    // reminder tick.
    const automations = await runDueAutomations(new Date());
    for (const [key, value] of Object.entries(automations)) {
      if (typeof value === "number") stats[`automations_${key}`] = value;
    }
    if (!automations.ok) {
      stats.automations_failed = 1;
      console.error("automations lane failed");
    }

    await finishRun(runId, stats);
    return { ok: true, stats };
  } catch (error) {
    const message = error instanceof Error ? error.message : "cron_failed";
    console.error("cron failed", error);
    await finishRun(runId, stats, message);
    return { ok: false, error: message, stats };
  } finally {
    await releaseCronLock(owner);
  }
}

import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";

/**
 * Read-only overviews for the Settings subpages.
 *
 * No secrets leave this module: template provider states, cron outcome counts
 * and error counts only. Writes stay in `lib/actions/settings.ts`.
 */

export type MessagingOverview = {
  templatesTotal: number;
  templatesApproved: number;
  templatesPending: number;
};

export async function getMessagingOverview(): Promise<MessagingOverview> {
  const result = await getReadDb().execute(sql`
    SELECT
      count(*)::int AS total,
      count(*) FILTER (WHERE provider_status = 'approved')::int AS approved,
      count(*) FILTER (WHERE provider_status = 'pending')::int AS pending
    FROM templates
  `);
  const row = (result.rows[0] ?? {}) as Record<string, unknown>;
  const total = Number(row.total ?? 0);
  const approved = Number(row.approved ?? 0);
  const pending = Number(row.pending ?? 0);
  return {
    templatesTotal: Number.isFinite(total) ? total : 0,
    templatesApproved: Number.isFinite(approved) ? approved : 0,
    templatesPending: Number.isFinite(pending) ? pending : 0,
  };
}

export type OwnerOpsOverview = {
  lastCronAt: string | null;
  lastCronOk: boolean | null;
  errors24h: number;
};

/**
 * Small honest health line for About: the last automated run and unfixed error
 * rows in the last day. Nothing is claimed when no run exists yet.
 */
export async function getOwnerOpsOverview(options: { now?: Date } = {}): Promise<OwnerOpsOverview> {
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const result = await getReadDb().execute(sql`
    SELECT
      (SELECT finished_at FROM cron_runs WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1) AS last_cron_at,
      (SELECT status FROM cron_runs WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1) AS last_cron_status,
      (
        SELECT count(*)::int FROM system_errors
        WHERE created_at >= ${nowIso}::timestamptz - interval '24 hours'
      ) AS errors_24h
  `);
  const row = (result.rows[0] ?? {}) as Record<string, unknown>;
  const lastCronAt = row.last_cron_at ? new Date(row.last_cron_at as string).toISOString() : null;
  const status = row.last_cron_status ? String(row.last_cron_status) : null;
  return {
    lastCronAt,
    lastCronOk: status === null ? null : status === "success",
    errors24h: Number.isFinite(Number(row.errors_24h)) ? Number(row.errors_24h) : 0,
  };
}

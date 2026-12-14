import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import {
  listTemplates,
  type TemplateRecord,
} from "@/lib/notifications/messaging/templates";
import { loadMessagingSettings } from "@/lib/notifications/messaging/campaigns";

import type {
  TemplateGroupView,
  TemplateRowView,
} from "./messaging-settings-model";

/**
 * Read model for the Messaging Settings screen.
 *
 * Everything is computed server-side from the tables the engine writes: the
 * template library and its recorded provider states, how many Cloud templates
 * are approved, whether a successful test-to-self exists per template+locale
 * (the same `audit_log` rows E4's first-send gate reads), the marketing-consent
 * population, the active customer push devices, and the recent audit trail.
 *
 * No secret leaves this module: only booleans for the env-level configuration.
 */

export type MessagingSettingsSnapshotView = {
  killSwitch: boolean;
  pushEnabled: boolean;
  manualEnabled: boolean;
  cloudEnabled: boolean;
  pushConfigured: boolean;
  cloudConfigured: boolean;
  webhookConfigured: boolean;
};

export type MessagingAuditEntry = {
  id: string;
  action: string;
  createdAt: string;
  actorName: string | null;
};

export type MessagingSettingsPageData = {
  snapshot: MessagingSettingsSnapshotView;
  groups: TemplateGroupView[];
  counts: { approved: number; pending: number; cloudApproved: number };
  pushDevices: number;
  marketingConsented: number;
  recentAudit: MessagingAuditEntry[];
};

function toRowView(record: TemplateRecord, testedLocales: ReadonlySet<string>): TemplateRowView {
  return {
    id: record.id,
    name: record.name,
    channel: record.channel,
    category: record.category,
    locale: record.locale,
    bodyAr: record.bodyAr,
    bodyFr: record.bodyFr,
    variables: [...record.variables],
    providerName: record.providerName,
    providerStatus: record.providerStatus,
    rejectionReason: record.rejectionReason,
    updatedAt: record.updatedAt.toISOString(),
    tested: testedLocales.has(record.locale),
  };
}

/**
 * Successful test-to-self rows, keyed by template id then locale.
 *
 * This mirrors E4's `hasSuccessfulTemplateTest` source of truth; the screen only
 * displays it, it never writes readiness without a real provider 2xx.
 */
async function loadTestCoverage(): Promise<Map<string, Set<string>>> {
  const result = await getReadDb().execute(sql`
    SELECT meta->>'templateId' AS template_id, meta->>'locale' AS locale
    FROM audit_log
    WHERE action = 'campaign.test'
      AND meta->>'ok' = 'true'
      AND meta->>'templateId' IS NOT NULL
  `);
  const coverage = new Map<string, Set<string>>();
  for (const row of result.rows as Array<Record<string, unknown>>) {
    const templateId = row.template_id ? String(row.template_id) : "";
    const locale = row.locale ? String(row.locale) : "";
    if (!templateId || !locale) continue;
    const locales = coverage.get(templateId) ?? new Set<string>();
    locales.add(locale);
    coverage.set(templateId, locales);
  }
  return coverage;
}

async function countCustomersWithMarketingWhatsappConsent(): Promise<number> {
  const result = await getReadDb().execute(sql`
    SELECT count(*)::int AS total
    FROM customers
    WHERE deleted_at IS NULL
      AND is_test = false
      AND marketing_whatsapp_opt_in = true
      AND marketing_consent_at IS NOT NULL
      AND coalesce(marketing_consent_source, '') <> 'webhook_stop'
  `);
  const row = result.rows[0] as Record<string, unknown> | undefined;
  return Number(row?.total ?? 0);
}

async function countActivePushDevices(): Promise<number> {
  const result = await getReadDb().execute(sql`
    SELECT count(*)::int AS total
    FROM push_subscriptions ps
    JOIN customers c ON c.id = ps.customer_id
    WHERE c.deleted_at IS NULL AND c.is_test = false
  `);
  const row = result.rows[0] as Record<string, unknown> | undefined;
  return Number(row?.total ?? 0);
}

/** Recent messaging-setting / template / test changes with the real actor. */
async function loadRecentAudit(): Promise<MessagingAuditEntry[]> {
  const result = await getReadDb().execute(sql`
    SELECT a.id, a.action, a.created_at, s.name AS actor_name
    FROM audit_log a
    LEFT JOIN staff s ON s.id = a.actor_staff_id
    WHERE a.action IN (
      'messaging.settings', 'template.upsert', 'template.status', 'campaign.test',
      'campaign.create', 'campaign.update', 'campaign.schedule', 'campaign.send_now',
      'campaign.pause', 'campaign.resume', 'campaign.cancel'
    )
    ORDER BY a.created_at DESC
    LIMIT 8
  `);
  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    action: String(row.action),
    createdAt: new Date(row.created_at as string).toISOString(),
    actorName: row.actor_name ? String(row.actor_name) : null,
  }));
}

export async function loadMessagingSettingsPageData(): Promise<MessagingSettingsPageData> {
  const [snapshot, groups, coverage, pushDevices, marketingConsented, recentAudit] =
    await Promise.all([
      loadMessagingSettings(),
      listTemplates(),
      loadTestCoverage(),
      countActivePushDevices(),
      countCustomersWithMarketingWhatsappConsent(),
      loadRecentAudit(),
    ]);

  const serializedGroups: TemplateGroupView[] = groups.map((group) => ({
    key: `${group.channel}:${group.name}`,
    name: group.name,
    channel: group.channel,
    category: group.category,
    providerName: group.providerName,
    providerStatus: group.providerStatus as TemplateGroupView["providerStatus"],
    rows: {
      ...(group.rows.ar
        ? { ar: toRowView(group.rows.ar, coverage.get(group.rows.ar.id) ?? new Set()) }
        : {}),
      ...(group.rows.fr
        ? { fr: toRowView(group.rows.fr, coverage.get(group.rows.fr.id) ?? new Set()) }
        : {}),
    },
  }));

  let approved = 0;
  let pending = 0;
  let cloudApproved = 0;
  for (const group of groups) {
    for (const locale of ["ar", "fr"] as const) {
      const row = group.rows[locale];
      if (!row) continue;
      if (row.providerStatus === "approved") approved += 1;
      if (row.providerStatus === "pending") pending += 1;
      if (row.channel === "whatsapp_cloud" && row.providerStatus === "approved" && row.providerName) {
        cloudApproved += 1;
      }
    }
  }

  return {
    snapshot: {
      killSwitch: snapshot?.killSwitch ?? false,
      pushEnabled: snapshot?.pushEnabled ?? false,
      manualEnabled: snapshot?.whatsappManualEnabled ?? false,
      cloudEnabled: snapshot?.whatsappCloudEnabled ?? false,
      pushConfigured: snapshot?.pushConfigured ?? false,
      cloudConfigured: snapshot?.whatsappCloudConfigured ?? false,
      webhookConfigured: snapshot?.webhookConfigured ?? false,
    },
    groups: serializedGroups,
    counts: { approved, pending, cloudApproved },
    pushDevices,
    marketingConsented,
    recentAudit,
  };
}

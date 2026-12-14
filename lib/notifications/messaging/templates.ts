import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import type { Locale } from "@/lib/domain/locales";
import type { CampaignChannelId, TemplateFacts, TemplatePairFacts } from "@/lib/domain/messaging";
import type { CampaignTemplateContent } from "@/lib/notifications/messaging/content";

export type TemplateRecord = {
  id: string;
  name: string;
  channel: CampaignChannelId;
  category: "utility" | "marketing";
  locale: Locale;
  bodyAr: string;
  bodyFr: string;
  variables: string[];
  providerName: string | null;
  providerStatus: "draft" | "pending" | "approved" | "rejected" | "disabled";
  rejectionReason: string | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type TemplateGroup = {
  name: string;
  channel: CampaignChannelId;
  category: "utility" | "marketing";
  /** One row per provider-facing locale (AR/FR pair). */
  rows: Partial<Record<Locale, TemplateRecord>>;
  providerStatus: string;
  providerName: string | null;
};

type Row = Record<string, unknown>;

function str(value: unknown): string {
  return String(value);
}

function strOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function localeOf(value: unknown): Locale {
  return value === "fr" ? "fr" : "ar";
}

function channelOf(value: unknown): CampaignChannelId {
  return value === "whatsapp_manual" || value === "whatsapp_cloud" ? value : "push";
}

function toRecord(row: Row): TemplateRecord {
  return {
    id: str(row.id),
    name: str(row.name),
    channel: channelOf(row.channel),
    category: row.category === "utility" ? "utility" : "marketing",
    locale: localeOf(row.locale),
    bodyAr: str(row.body_ar ?? ""),
    bodyFr: str(row.body_fr ?? ""),
    variables: Array.isArray(row.variables) ? (row.variables as unknown[]).map(String) : [],
    providerName: strOrNull(row.provider_name),
    providerStatus: (row.provider_status ?? "draft") as TemplateRecord["providerStatus"],
    rejectionReason: strOrNull(row.rejection_reason),
    createdById: strOrNull(row.created_by_id),
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
  };
}

/** Template facts for the pure Cloud approval gate. */
export function templateFactsOf(record: TemplateRecord): TemplateFacts {
  return {
    providerStatus: record.providerStatus,
    category: record.category,
    locale: record.locale,
    providerName: record.providerName,
    variables: record.variables,
    bodyAr: record.bodyAr,
    bodyFr: record.bodyFr,
  };
}

/** Content shape the renderer/worker consumes. */
export function templateContentOf(record: TemplateRecord): CampaignTemplateContent {
  return {
    locale: record.locale,
    providerName: record.providerName,
    providerStatus: record.providerStatus,
    category: record.category,
    bodyAr: record.bodyAr,
    bodyFr: record.bodyFr,
    variables: record.variables,
  };
}

/** Groups rows into the AR/FR pair the library and the gates show. */
export function groupTemplates(records: TemplateRecord[]): TemplateGroup[] {
  const groups = new Map<string, TemplateGroup>();
  for (const record of records) {
    const key = `${record.channel}:${record.name}`;
    const group = groups.get(key) ?? {
      name: record.name,
      channel: record.channel,
      category: record.category,
      rows: {},
      providerStatus: record.providerStatus,
      providerName: record.providerName,
    };
    group.rows[record.locale] = record;
    groups.set(key, group);
  }
  return [...groups.values()];
}

export async function listTemplates(): Promise<TemplateGroup[]> {
  const result = await getReadDb().execute(sql`
    SELECT id, name, channel, category, locale, body_ar, body_fr, variables,
           provider_name, provider_status, rejection_reason, created_by_id,
           created_at, updated_at
    FROM templates
    ORDER BY channel ASC, name ASC, locale ASC
  `);
  return groupTemplates((result.rows as Row[]).map(toRecord));
}

export async function getTemplateRecord(id: string): Promise<TemplateRecord | null> {
  const result = await getReadDb().execute(sql`
    SELECT id, name, channel, category, locale, body_ar, body_fr, variables,
           provider_name, provider_status, rejection_reason, created_by_id,
           created_at, updated_at
    FROM templates WHERE id = ${id}::uuid LIMIT 1
  `);
  const row = (result.rows as Row[])[0];
  return row ? toRecord(row) : null;
}

/**
 * Loads the selected template and its AR/FR sibling pair.
 *
 * Rows with the same (channel, name) are the same Meta template in different
 * languages; Cloud approval and delivery must be checked per recipient locale.
 */
export async function loadTemplatePair(templateId: string): Promise<{
  primary: TemplateRecord | null;
  pair: TemplatePairFacts;
  contentPair: Partial<Record<Locale, CampaignTemplateContent | null>>;
}> {
  const primary = await getTemplateRecord(templateId);
  if (!primary) return { primary: null, pair: {}, contentPair: {} };
  const result = await getReadDb().execute(sql`
    SELECT id, name, channel, category, locale, body_ar, body_fr, variables,
           provider_name, provider_status, rejection_reason, created_by_id,
           created_at, updated_at
    FROM templates
    WHERE channel = ${primary.channel} AND name = ${primary.name}
  `);
  const pair: TemplatePairFacts = {};
  const contentPair: Partial<Record<Locale, CampaignTemplateContent | null>> = {};
  for (const row of (result.rows as Row[]).map(toRecord)) {
    pair[row.locale] = templateFactsOf(row);
    contentPair[row.locale] = templateContentOf(row);
  }
  return { primary, pair, contentPair };
}

export class TemplateError extends Error {
  constructor(
    public readonly code:
      "template_not_found" | "template_invalid_status" | "template_duplicate_locale",
  ) {
    super(code);
    this.name = "TemplateError";
  }
}

export type UpsertTemplateInput = {
  name: string;
  channel: CampaignChannelId;
  category: "utility" | "marketing";
  locale: Locale;
  bodyAr: string;
  bodyFr: string;
  variables: string[];
  providerName: string | null;
  createdById: string | null;
};

/**
 * Creates or updates one locale row.
 *
 * Editing the body of an approved template moves it back to `draft`: the old
 * approved body is no longer what Meta reviewed, so Cloud sends must stop until
 * the provider approves the new one. The provider name is read-only once set.
 */
export async function upsertTemplate(input: UpsertTemplateInput): Promise<TemplateRecord> {
  const result = await getWriteDb().execute(sql`
    INSERT INTO templates (
      name, channel, category, locale, body_ar, body_fr, variables,
      provider_name, provider_status, created_by_id
    )
    VALUES (
      ${input.name}, ${input.channel}, ${input.category}, ${input.locale},
      ${input.bodyAr}, ${input.bodyFr}, ${JSON.stringify(input.variables)}::jsonb,
      ${input.providerName}, 'draft', ${input.createdById}
    )
    ON CONFLICT (channel, name, locale) DO UPDATE SET
      category = EXCLUDED.category,
      body_ar = EXCLUDED.body_ar,
      body_fr = EXCLUDED.body_fr,
      variables = EXCLUDED.variables,
      provider_name = coalesce(templates.provider_name, EXCLUDED.provider_name),
      provider_status = CASE
        WHEN templates.body_ar IS DISTINCT FROM EXCLUDED.body_ar
          OR templates.body_fr IS DISTINCT FROM EXCLUDED.body_fr
        THEN 'draft'
        ELSE templates.provider_status
      END,
      rejection_reason = CASE
        WHEN templates.body_ar IS DISTINCT FROM EXCLUDED.body_ar
          OR templates.body_fr IS DISTINCT FROM EXCLUDED.body_fr
        THEN NULL
        ELSE templates.rejection_reason
      END,
      updated_at = now()
    RETURNING id, name, channel, category, locale, body_ar, body_fr, variables,
              provider_name, provider_status, rejection_reason, created_by_id,
              created_at, updated_at
  `);
  const row = (result.rows as Row[])[0];
  if (!row) throw new TemplateError("template_not_found");
  return toRecord(row);
}

export type TemplateStatusTransition =
  | { status: "pending"; rejectionReason?: null }
  | { status: "approved"; rejectionReason?: null }
  | { status: "rejected"; rejectionReason: string }
  | { status: "disabled"; rejectionReason?: null };

const LEGAL_TEMPLATE_TRANSITIONS: Record<string, readonly string[]> = {
  draft: ["pending", "disabled"],
  pending: ["approved", "rejected", "disabled"],
  approved: ["disabled"],
  rejected: ["pending", "disabled"],
  disabled: ["pending", "disabled"],
};

/** The app records Meta's decision; it never submits or approves by itself. */
export async function setTemplateProviderStatus(input: {
  templateId: string;
  transition: TemplateStatusTransition;
}): Promise<TemplateRecord> {
  return getWriteDb().transaction(async (tx) => {
    const current = await tx.execute(sql`
      SELECT provider_status FROM templates WHERE id = ${input.templateId}::uuid FOR UPDATE
    `);
    const row = (current.rows as Row[])[0];
    if (!row) throw new TemplateError("template_not_found");
    const from = str(row.provider_status);
    const allowed = LEGAL_TEMPLATE_TRANSITIONS[from] ?? [];
    if (!allowed.includes(input.transition.status)) {
      throw new TemplateError("template_invalid_status");
    }
    const updated = await tx.execute(sql`
      UPDATE templates
      SET provider_status = ${input.transition.status},
          rejection_reason = ${input.transition.rejectionReason ?? null},
          updated_at = now()
      WHERE id = ${input.templateId}::uuid
      RETURNING id, name, channel, category, locale, body_ar, body_fr, variables,
                provider_name, provider_status, rejection_reason, created_by_id,
                created_at, updated_at
    `);
    const updatedRow = (updated.rows as Row[])[0];
    if (!updatedRow) throw new TemplateError("template_not_found");
    return toRecord(updatedRow);
  });
}

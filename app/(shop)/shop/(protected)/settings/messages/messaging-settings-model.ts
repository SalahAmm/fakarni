/**
 * Pure view-model helpers for the Messaging Settings screen (D2 §7, D3).
 *
 * Kept free of React, database and copy so the contractual rules can be unit
 * tested and so the Server Component and the client islands share one definition
 * of the Cloud gates, the template editor's field limits and the provider-status
 * transitions. The authoritative gate/validation still runs in E4's actions and
 * in `lib/domain/messaging.ts`; this module only mirrors them for the UI.
 */

import type { CampaignChannelId } from "@/lib/domain/messaging";

export type TemplateProviderStatus =
  | "draft"
  | "pending"
  | "approved"
  | "rejected"
  | "disabled";

/** Statuses E4's `setTemplateStatusAction` accepts (the app records Meta's word). */
export type RecordableTemplateStatus = Exclude<TemplateProviderStatus, "draft">;

/** A template row as the library shows it; dates are ISO strings for Flight. */
export type TemplateRowView = {
  id: string;
  name: string;
  channel: CampaignChannelId;
  category: "utility" | "marketing";
  locale: "ar" | "fr";
  bodyAr: string;
  bodyFr: string;
  variables: string[];
  providerName: string | null;
  providerStatus: TemplateProviderStatus;
  rejectionReason: string | null;
  updatedAt: string;
  /** A successful test-to-self was recorded for this row's template + locale. */
  tested: boolean;
};

/** The AR/FR pair Meta sees; a missing row is a first-class state. */
export type TemplateGroupView = {
  key: string;
  name: string;
  channel: CampaignChannelId;
  category: "utility" | "marketing";
  providerName: string | null;
  providerStatus: TemplateProviderStatus;
  rows: { ar?: TemplateRowView; fr?: TemplateRowView };
};

/**
 * Provider-facing template names are lowercase ASCII with underscores (Meta's
 * rule and E4's Zod `^[a-z0-9_]+$`). The owner types the name Meta gave them;
 * the local key is the same name slugified.
 */
export function slugifyTemplateName(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
}

export type TemplateVariablesParse =
  | { variables: string[]; error: null }
  | { variables: string[]; error: "too_many" | "too_long" };

/**
 * Parses the comma/space separated variables field. Mirrors E4's limits
 * (≤20 values, each ≤32 characters) so the form can explain the problem before
 * the Server Action rejects it.
 */
export function parseTemplateVariables(input: string): TemplateVariablesParse {
  const variables = [
    ...new Set(
      input
        .split(/[\s,،]+/)
        .map((value) => value.trim().replace(/^\{+|\}+$/g, ""))
        .filter((value) => value.length > 0),
    ),
  ];
  if (variables.length > 20) return { variables: variables.slice(0, 20), error: "too_many" };
  if (variables.some((value) => value.length > 32)) return { variables, error: "too_long" };
  return { variables, error: null };
}

/**
 * Transitions the screen offers for recording Meta's decision.
 *
 * Mirrors `LEGAL_TEMPLATE_TRANSITIONS` in
 * `lib/notifications/messaging/templates.ts`; `draft` is only ever produced by
 * editing a body, never by recording a provider status.
 */
const LEGAL_TEMPLATE_TRANSITIONS: Record<TemplateProviderStatus, readonly RecordableTemplateStatus[]> =
  {
    draft: ["pending", "disabled"],
    pending: ["approved", "rejected", "disabled"],
    approved: ["disabled"],
    rejected: ["pending", "disabled"],
    disabled: ["pending", "disabled"],
  };

export function legalTemplateStatusTargets(
  current: TemplateProviderStatus,
): RecordableTemplateStatus[] {
  return [...LEGAL_TEMPLATE_TRANSITIONS[current]];
}

/**
 * Pair-level status for the library header.
 *
 * Meta approves each language row separately, so a pair can be half approved.
 * The header must not claim "approved" while a locale is still in review:
 * approved only when every present row is approved; a rejected row wins over
 * pending; a missing row (undefined) is ignored here (it gets its own
 * first-class "missing locale" state).
 */
export function aggregateTemplateStatus(
  rows: Array<TemplateProviderStatus | undefined>,
): TemplateProviderStatus {
  const present = rows.filter((status): status is TemplateProviderStatus => Boolean(status));
  if (present.length === 0) return "draft";
  if (present.every((status) => status === "approved")) return "approved";
  if (present.some((status) => status === "rejected")) return "rejected";
  if (present.some((status) => status === "pending")) return "pending";
  if (present.some((status) => status === "disabled")) return "disabled";
  return "draft";
}

export type CloudGateState = {
  /** G1: owner flag + Graph credentials + webhook secret for honest status. */
  provider: boolean;
  /** G2: at least one AR/FR row approved with a provider name. */
  template: boolean;
  /** G3: at least one customer currently holds marketing WhatsApp consent. */
  consent: boolean;
  /** G4: a spend cap exists (no settings column yet — reported, never faked). */
  spend: boolean;
};

export type CloudGateInput = {
  whatsappCloudEnabled: boolean;
  whatsappCloudConfigured: boolean;
  webhookConfigured: boolean;
  approvedTemplates: number;
  marketingConsented: number;
  spendCapConfigured: boolean;
};

/**
 * Readiness summary for the four blocking Cloud gates.
 *
 * The real gate is evaluated per campaign in E4 with the audience's locales and
 * monetary projection; this summary only tells the owner which precondition is
 * missing on this screen.
 */
export function cloudGateState(input: CloudGateInput): CloudGateState {
  return {
    provider:
      input.whatsappCloudEnabled && input.whatsappCloudConfigured && input.webhookConfigured,
    template: input.approvedTemplates > 0,
    consent: input.marketingConsented > 0,
    spend: input.spendCapConfigured,
  };
}

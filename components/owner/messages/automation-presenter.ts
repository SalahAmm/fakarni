import type { ShopCopy } from "@/lib/i18n/v2";

/**
 * Pure label mapping for the Messages playbook/automation cards (D3 §Automations).
 *
 * Kept free of React and `server-only` so the server page, the client island and
 * the unit tests share exactly one mapping. Every string comes from the approved
 * `messages` deck (`lib/i18n/v2/messages.ts`); a reason the deck has no word for
 * falls back to the review error, never to a raw machine code.
 */

export type AutomationTone = "ready" | "muted" | "blocked";

/** `automations.state` / the read-only reminder state → one owner word. */
export function automationStateLabel(copy: ShopCopy, state: string): string {
  switch (state) {
    case "active":
      return copy.automation.state.on;
    case "paused":
      return copy.automation.state.off;
    case "engine":
      return copy.messages.plan.state.engine;
    default:
      // `missing`: the playbook row is created on first enable.
      return copy.messages.plan.state.needsSetup;
  }
}

/**
 * Badge tone: a blocked active playbook is not «شغالة» in green. Paused and
 * not-yet-configured are muted; the blocked reason itself is rendered in red.
 */
export function automationTone(
  state: string,
  blockedReason: string | null | undefined,
): AutomationTone {
  if (
    blockedReason &&
    blockedReason !== "paused" &&
    blockedReason !== "not_configured"
  ) {
    return "blocked";
  }
  return state === "active" ? "ready" : "muted";
}

/**
 * The single named blocker `automationChannelBlockedReason`/`previewAutomation`
 * hands the UI → the deck's one-line word for it.
 */
export function automationReasonLabel(
  copy: ShopCopy,
  reason: string | null | undefined,
): string | null {
  if (!reason) return null;
  switch (reason) {
    case "kill_switch":
      return copy.messages.gate.kill;
    case "whatsapp_disabled":
    case "push_disabled":
    case "push_not_configured":
      return copy.messages.channel.unavailable;
    case "manual_too_many":
      return copy.messages.manual.tooMany;
    case "test_required":
      return copy.messages.test.required;
    case "zero_sendable":
      return copy.messages.audience.zero;
    case "not_configured":
      return copy.messages.plan.state.needsSetup;
    case "paused":
      return copy.messages.plan.state.paused;
    case "manual_only":
      return copy.messages.channel.manual;
    case "settings_missing":
      return copy.messages.cloudOffHint;
    case "consent_scope_unsupported":
    case "marketing_consent_missing":
      return copy.messages.gate.consent;
    case "provider_disabled":
    case "provider_not_configured":
    case "webhook_not_configured":
      return copy.messages.gate.provider;
    case "template_missing":
    case "template_not_approved":
    case "template_variables_missing":
    case "template_category_mismatch":
      return copy.messages.gate.template;
    case "spend_cap_unset":
    case "spend_cap_exceeded":
    case "cost_unknown":
      return copy.messages.gate.spend;
    default:
      // Unknown machine codes never reach the owner; the caller picks the
      // action's own error line instead of inventing a reason.
      return null;
  }
}

/** The last run's honest word (never «توصّل», never a raw status code). */
export function automationRunLabel(
  copy: ShopCopy,
  run: { status: string } | null | undefined,
): string | null {
  if (!run) return null;
  const result =
    run.status === "completed"
      ? copy.messages.state.completed
      : run.status === "failed"
        ? copy.messages.state.failed
        : run.status === "cancelled"
          ? copy.messages.state.cancelled
          : run.status === "skipped"
            ? copy.messages.status.skipped
            : copy.messages.state.sending;
  return copy.automation.lastResult.replace("{result}", result);
}

export function automationChannelLabel(copy: ShopCopy, channel: string): string {
  if (channel === "push") return copy.messages.channel.push;
  if (channel === "whatsapp_cloud") return copy.messages.channel.cloud;
  return copy.messages.channel.manual;
}

/** The channel-specific count template («يوصلو: {n}» / «أجهزة: {n}»). */
export function automationSendableTemplate(copy: ShopCopy, channel: string): string {
  if (channel === "push") return copy.messages.channel.pushCount;
  if (channel === "whatsapp_cloud") return copy.messages.channel.cloudCount;
  return copy.messages.channel.manualCount;
}

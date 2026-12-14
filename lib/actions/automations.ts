"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { writeAudit } from "@/lib/auth/audit";
import { isForbiddenError, requireStaff } from "@/lib/auth/guard";
import { AUTOMATION_PLAYBOOK_KEYS } from "@/lib/notifications/messaging/automations";
import {
  getAutomationRecord,
  getReminderAutomationState,
  previewAutomation,
  setAutomationEnabled,
  testAutomationSend,
  type AutomationPreview,
} from "@/lib/notifications/messaging/automations";

/**
 * Automations Server Actions (ADR 0009, D3 §Automations).
 *
 * `automations.manage` is a manager capability (ADR 0010 matrix): owner and
 * manager may enable/pause and preview; the counter never reaches this module.
 * Every mutation validates with Zod, re-checks everything server-side and writes
 * an audit row with the actor. The 48h reminder card is read-only and has no
 * action here. No real provider send is performed by these actions except the
 * explicit owner test-to-self, which goes through the campaign renderer.
 */

const playbookSchema = z.object({
  key: z.enum(AUTOMATION_PLAYBOOK_KEYS),
});

const enabledSchema = playbookSchema.extend({ enabled: z.boolean() });

const testSchema = playbookSchema.extend({ locale: z.enum(["ar", "fr"]).optional() });

export type SerializedAutomationPreviewRun = Omit<
  AutomationPreview["recentRuns"][number],
  "startedAt" | "finishedAt"
> & {
  startedAt: string;
  finishedAt: string | null;
};

export type SerializedAutomationPreview = Omit<
  AutomationPreview,
  "nextRunAt" | "lastRunAt" | "recentRuns"
> & {
  nextRunAt: string | null;
  lastRunAt: string | null;
  recentRuns: SerializedAutomationPreviewRun[];
};

function serializePreview(preview: AutomationPreview): SerializedAutomationPreview {
  return {
    ...preview,
    nextRunAt: preview.nextRunAt ? preview.nextRunAt.toISOString() : null,
    lastRunAt: preview.lastRunAt ? preview.lastRunAt.toISOString() : null,
    recentRuns: preview.recentRuns.map((run) => ({
      ...run,
      startedAt: run.startedAt.toISOString(),
      finishedAt: run.finishedAt ? run.finishedAt.toISOString() : null,
    })),
  };
}

/** Owner/manager guard: a counter gets a typed 403 and never a fake success. */
async function automationActor(): Promise<
  { ok: true; staffId: string } | { ok: false; error: "forbidden" }
> {
  try {
    const context = await requireStaff("manager");
    return { ok: true, staffId: context.staff.id };
  } catch (error) {
    if (isForbiddenError(error)) return { ok: false, error: "forbidden" };
    throw error;
  }
}

// ── Read models ───────────────────────────────────────────────────────────

export type ReminderAutomationStateResult = {
  enabled: boolean;
  scheduled: number;
  nextRunAt: string | null;
  lastRunAt: string | null;
};

export type AutomationsOverviewResult =
  | {
      ok: true;
      reminder: ReminderAutomationStateResult;
      playbooks: SerializedAutomationPreview[];
    }
  | { ok: false; error: string };

/**
 * The Messages-home playbook payload: reminder read-only state plus one card per
 * runnable playbook (state, next/last run, readiness, last result).
 */
export async function getAutomationsOverviewAction(): Promise<AutomationsOverviewResult> {
  const actor = await automationActor();
  if (!actor.ok) return actor;
  try {
    const reminder = await getReminderAutomationState();
    const playbooks: SerializedAutomationPreview[] = [];
    for (const key of AUTOMATION_PLAYBOOK_KEYS) {
      if (key === "reminder") continue;
      const preview = await previewAutomation(key);
      if (preview) playbooks.push(serializePreview(preview));
    }
    return {
      ok: true,
      reminder: {
        enabled: reminder.enabled,
        scheduled: reminder.scheduled,
        nextRunAt: reminder.nextRunAt ? reminder.nextRunAt.toISOString() : null,
        lastRunAt: reminder.lastRunAt ? reminder.lastRunAt.toISOString() : null,
      },
      playbooks,
    };
  } catch (error) {
    console.error("automations overview failed", error);
    return { ok: false, error: "failed" };
  }
}

export type AutomationPreviewResult =
  | { ok: true; preview: SerializedAutomationPreview }
  | { ok: false; error: string };

/** Recomputes eligible/sendable/exclusions/gates server-side; writes nothing. */
export async function previewAutomationAction(input: unknown): Promise<AutomationPreviewResult> {
  const actor = await automationActor();
  if (!actor.ok) return actor;
  const parsed = playbookSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const preview = await previewAutomation(parsed.data.key);
    if (!preview) return { ok: false, error: "not_found" };
    return { ok: true, preview: serializePreview(preview) };
  } catch (error) {
    console.error("automation preview failed", error);
    return { ok: false, error: "failed" };
  }
}

// ── Enable / pause ────────────────────────────────────────────────────────

export type AutomationStateActionResult =
  | { ok: true; preview: SerializedAutomationPreview; created: boolean }
  | { ok: false; error: string };

/**
 * Turns a playbook on/off. Enabling schedules the first evaluation inside the
 * 09:00–19:00 window; the audit row (with the actor) is written by the runner
 * use-case so the mutation and its history stay together.
 */
export async function setAutomationEnabledAction(
  input: unknown,
): Promise<AutomationStateActionResult> {
  const actor = await automationActor();
  if (!actor.ok) return actor;
  const parsed = enabledSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const result = await setAutomationEnabled(parsed.data.key, parsed.data.enabled, {
      actorStaffId: actor.staffId,
    });
    if (!result.ok) return { ok: false, error: result.error };
    const preview = await previewAutomation(parsed.data.key);
    if (!preview) return { ok: false, error: "not_found" };
    refresh();
    return { ok: true, preview: serializePreview(preview), created: result.created };
  } catch (error) {
    console.error("automation enable failed", error);
    return { ok: false, error: "failed" };
  }
}

// ── Test-to-self ──────────────────────────────────────────────────────────

export type AutomationTestActionResult =
  | {
      ok: true;
      providerMessageId: string;
      providerStatus: string;
      locale: "ar" | "fr";
      whatsappHref?: string;
    }
  | { ok: false; error: string };

/**
 * Sends the playbook content to the shop's own number through the campaign
 * renderer/provider primitives. It never creates a campaign/delivery/run row.
 *
 * On a successful Cloud test we also record the shared `campaign.test` audit
 * key: `previewCampaign` gates the first Cloud send of a template+locale on that
 * key, and an automation must not be blocked from a test the owner just did.
 */
export async function testAutomationAction(input: unknown): Promise<AutomationTestActionResult> {
  const actor = await automationActor();
  if (!actor.ok) return actor;
  const parsed = testSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const result = await testAutomationSend(parsed.data.key, {
      locale: parsed.data.locale,
    });
    await writeAudit({
      action: "automation.test",
      entity: "automation",
      entityId: parsed.data.key,
      actorStaffId: actor.staffId,
      meta: {
        ok: result.ok,
        locale: result.ok ? result.locale : (parsed.data.locale ?? null),
        providerMessageId: result.ok ? result.providerMessageId : null,
        error: result.ok ? null : result.error,
      },
    });
    if (result.ok) {
      const automation = await getAutomationRecord(parsed.data.key);
      if (automation?.templateId) {
        await writeAudit({
          action: "campaign.test",
          entity: "template",
          entityId: automation.templateId,
          actorStaffId: actor.staffId,
          meta: {
            templateId: automation.templateId,
            locale: result.locale,
            ok: true,
            source: "automation",
            automationKey: parsed.data.key,
          },
        });
      }
    }
    refresh();
    if (!result.ok) return { ok: false, error: result.error };
    return {
      ok: true,
      providerMessageId: result.providerMessageId,
      providerStatus: result.providerStatus,
      locale: result.locale,
      whatsappHref: result.whatsappHref,
    };
  } catch (error) {
    console.error("automation test failed", error);
    return { ok: false, error: "failed" };
  }
}

"use server";

import { refresh, updateTag } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { isForbiddenError, requireStaff, type ShopContext } from "@/lib/auth/guard";
import { isStaffRole, type StaffRole } from "@/lib/auth/roles";
import { getWriteDb } from "@/lib/db/write";
import { auditLog, customers } from "@/lib/db/schema";
import { nextConsentVersion } from "@/lib/domain/consent";
import { marketingConsentPatch } from "@/lib/domain/messaging";
import {
  cancelCampaign,
  createCampaignDraft,
  getCampaignRecord,
  pauseCampaign,
  previewCampaign,
  retryFailedCampaign,
  resumeCampaign,
  scheduleCampaign,
  sendCampaignNow,
  testSendCampaign,
  updateCampaignDraft,
  type CampaignDraftInput,
  type CampaignPreview,
  type CampaignRecord,
} from "@/lib/notifications/messaging/campaigns";
import { drainMessagingNow } from "@/lib/notifications/messaging/cron";
import {
  claimManualTask,
  confirmManualSend,
  skipManualTask,
  type ManualTask,
} from "@/lib/notifications/messaging/manual";
import {
  setTemplateProviderStatus,
  upsertTemplate,
  type TemplateRecord,
} from "@/lib/notifications/messaging/templates";
import { notifyKillSwitchFlip } from "@/lib/notifications/messaging/staff-notify";
import { patchMessagingSettings } from "@/lib/notifications/messaging/campaigns";

/**
 * Messages-lane Server Actions (ADR 0009 + ADR 0010).
 *
 * Auth: every action is role-guarded server-side — manager+ for the Messages
 * lane (audience, drafts, schedule/send, test-to-self, manual batch, templates)
 * and owner-only for template approval, Cloud/kill/spend messaging settings.
 * Counter must never reach these. Every mutation validates with Zod, writes an
 * audit row with the real acting staff id and re-checks the Cloud gates/caps
 * server-side — the UI is never the gate.
 */

// ── Shared plumbing ────────────────────────────────────────────────────────

type ActionResult<T> = ({ ok: true } & T) | { ok: false; error: string; reason?: string };

function serializeCampaign(campaign: CampaignRecord) {
  return {
    ...campaign,
    createdAt: campaign.createdAt.toISOString(),
    startedAt: campaign.startedAt ? campaign.startedAt.toISOString() : null,
    finishedAt: campaign.finishedAt ? campaign.finishedAt.toISOString() : null,
    scheduledAt: campaign.scheduledAt ? campaign.scheduledAt.toISOString() : null,
    approvedAt: campaign.approvedAt ? campaign.approvedAt.toISOString() : null,
  };
}

type SerializedCampaign = ReturnType<typeof serializeCampaign>;

function serializeTemplate(template: TemplateRecord) {
  return {
    ...template,
    createdAt: template.createdAt.toISOString(),
    updatedAt: template.updatedAt.toISOString(),
  };
}

type AuditActor = {
  actorStaffId: string;
  actorLabel: string;
  role: StaffRole;
};

/** The acting staff row behind the current shop session. */
function actorFrom(context: ShopContext): AuditActor {
  const role: StaffRole = isStaffRole(context.staff.role) ? context.staff.role : "counter";
  return {
    actorStaffId: context.staff.id,
    actorLabel: context.staff.name,
    role,
  };
}

/**
 * Server-Action variant of `requireStaff` (ADR 0010): returns the acting staff,
 * or `null` when the role is too low so the action can answer a typed 403
 * refusal without running any mutation. A missing session still redirects to the
 * PIN wall inside `requireStaff`.
 */
async function messagingActor(role: StaffRole): Promise<AuditActor | null> {
  try {
    return actorFrom(await requireStaff(role));
  } catch (error) {
    if (isForbiddenError(error)) return null;
    throw error;
  }
}

async function audit(input: {
  actor: AuditActor;
  action: string;
  entity: string;
  entityId: string | null;
  meta?: Record<string, unknown>;
}): Promise<void> {
  try {
    await getWriteDb()
      .insert(auditLog)
      .values({
        action: input.action,
        entity: input.entity,
        entityId: input.entityId,
        actorStaffId: input.actor.actorStaffId,
        meta: { ...input.meta, actor: input.actor.actorLabel },
      });
  } catch (error) {
    // An audit failure must be visible in logs but never block the action
    // response the owner already performed; the row is retried by ops.
    console.error("messaging audit failed", error);
  }
}

function failure(error: unknown): { ok: false; error: string } {
  console.error("messaging action failed", error);
  return { ok: false, error: "failed" };
}

// ── Input schemas ──────────────────────────────────────────────────────────

const localeSchema = z.enum(["ar", "fr"]);
const channelSchema = z.enum(["push", "whatsapp_manual", "whatsapp_cloud"]);

const audienceSchema = z.object({
  segment: z.enum(["all", "visitors", "buyers"]),
  customerIds: z.array(z.string().uuid()).max(500).nullable().optional(),
  savedSegmentId: z.string().uuid().nullable().optional(),
  templateValues: z.record(z.string(), z.string()).nullable().optional(),
});

const campaignDraftSchema = z.object({
  titleAr: z.string().trim().min(1).max(80),
  titleFr: z.string().trim().min(1).max(80),
  bodyAr: z.string().trim().max(1000),
  bodyFr: z.string().trim().max(1000),
  url: z.string().trim().max(500).nullable().optional(),
  channel: channelSchema,
  templateId: z.string().uuid().nullable().optional(),
  audience: audienceSchema,
  costEstimate: z.coerce.number().int().min(0).max(10_000_000).default(0),
  spendCap: z.coerce.number().int().min(0).max(10_000_000).nullable().optional(),
});

const previewSchema = z.object({
  channel: channelSchema,
  audience: audienceSchema,
  templateId: z.string().uuid().nullable().optional(),
  costEstimate: z.coerce.number().int().min(0).max(10_000_000).default(0),
  spendCap: z.coerce.number().int().min(0).max(10_000_000).nullable().optional(),
  category: z.enum(["utility", "marketing"]).optional(),
});

const templateSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  name: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9_]+$/),
  channel: channelSchema,
  category: z.enum(["utility", "marketing"]),
  locale: localeSchema,
  bodyAr: z.string().trim().max(1024),
  bodyFr: z.string().trim().max(1024),
  variables: z.array(z.string().trim().min(1).max(32)).max(20).default([]),
  providerName: z.string().trim().min(1).max(128).nullable().optional(),
});

const campaignIdSchema = z.object({ campaignId: z.string().uuid() });

function toDraftInput(
  data: z.infer<typeof campaignDraftSchema>,
  createdById: string | null,
): CampaignDraftInput {
  return {
    titleAr: data.titleAr,
    titleFr: data.titleFr,
    bodyAr: data.bodyAr,
    bodyFr: data.bodyFr,
    url: data.url?.trim() ? data.url.trim() : null,
    channel: data.channel,
    templateId: data.templateId ?? null,
    audience: {
      segment: data.audience.segment,
      customerIds: data.audience.customerIds ?? null,
      savedSegmentId: data.audience.savedSegmentId ?? null,
      templateValues: data.audience.templateValues ?? null,
    },
    costEstimate: data.costEstimate,
    spendCap: data.spendCap ?? null,
    createdById,
  };
}

// ── Audience preview ───────────────────────────────────────────────────────

export type PreviewAudienceResult =
  { ok: true; preview: CampaignPreview } | { ok: false; error: string };

/** Recomputes selected/excluded/sendable/gates server-side; no rows written. */
export async function previewAudienceAction(input: unknown): Promise<PreviewAudienceResult> {
  if (!(await messagingActor("manager"))) return { ok: false, error: "forbidden" };
  const parsed = previewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const preview = await previewCampaign({
      channel: parsed.data.channel,
      audience: {
        segment: parsed.data.audience.segment,
        customerIds: parsed.data.audience.customerIds ?? null,
        savedSegmentId: parsed.data.audience.savedSegmentId ?? null,
        templateValues: parsed.data.audience.templateValues ?? null,
      },
      templateId: parsed.data.templateId ?? null,
      category: parsed.data.category ?? "marketing",
      costEstimate: parsed.data.costEstimate,
      spendCap: parsed.data.spendCap ?? null,
    });
    if (!preview) return { ok: false, error: "settings_missing" };
    return { ok: true, preview };
  } catch (error) {
    if (isAudienceError(error)) return { ok: false, error: error.message };
    return failure(error);
  }
}

function isAudienceError(error: unknown): error is Error {
  return error instanceof Error && error.name === "AudienceError";
}

// ── Campaign draft / schedule / send ──────────────────────────────────────

export type CampaignActionResult = ActionResult<{ campaign: SerializedCampaign }>;

export async function createCampaignAction(input: unknown): Promise<CampaignActionResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = campaignDraftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  // Spend cap is an owner-only control (ADR 0009); a manager may prepare the
  // campaign but cannot raise/own the money guard.
  if (parsed.data.spendCap != null && actor.role !== "owner") {
    return { ok: false, error: "forbidden" };
  }
  try {
    const result = await createCampaignDraft(toDraftInput(parsed.data, actor.actorStaffId));
    if (!result.ok) return { ok: false, error: result.error, reason: result.reason };
    await audit({
      actor,
      action: "campaign.create",
      entity: "campaign",
      entityId: result.campaign.id,
      meta: { channel: result.campaign.channel, segment: result.campaign.segment },
    });
    refresh();
    return { ok: true, campaign: serializeCampaign(result.campaign) };
  } catch (error) {
    return failure(error);
  }
}

export async function updateCampaignAction(
  campaignId: unknown,
  input: unknown,
): Promise<CampaignActionResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const id = z.string().uuid().safeParse(campaignId);
  const parsed = campaignDraftSchema.safeParse(input);
  if (!id.success || !parsed.success) return { ok: false, error: "invalid" };
  if (parsed.data.spendCap != null && actor.role !== "owner") {
    return { ok: false, error: "forbidden" };
  }
  try {
    const result = await updateCampaignDraft(
      id.data,
      toDraftInput(parsed.data, actor.actorStaffId),
    );
    if (!result.ok) return { ok: false, error: result.error, reason: result.reason };
    await audit({
      actor,
      action: "campaign.update",
      entity: "campaign",
      entityId: result.campaign.id,
      meta: { channel: result.campaign.channel },
    });
    refresh();
    return { ok: true, campaign: serializeCampaign(result.campaign) };
  } catch (error) {
    return failure(error);
  }
}

export type ScheduleCampaignResult = ActionResult<{
  campaign: SerializedCampaign;
  scheduledAt: string;
  shifted: boolean;
}>;

export async function scheduleCampaignAction(input: unknown): Promise<ScheduleCampaignResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = campaignIdSchema.extend({ scheduledAt: z.coerce.date() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const result = await scheduleCampaign(parsed.data.campaignId, parsed.data.scheduledAt);
    if (!result.ok) return { ok: false, error: result.error, reason: result.reason };
    await audit({
      actor,
      action: "campaign.schedule",
      entity: "campaign",
      entityId: result.campaign.id,
      meta: { scheduledAt: result.scheduledAt.toISOString(), shifted: result.shifted },
    });
    refresh();
    return {
      ok: true,
      campaign: serializeCampaign(result.campaign),
      scheduledAt: result.scheduledAt.toISOString(),
      shifted: result.shifted,
    };
  } catch (error) {
    return failure(error);
  }
}

export type SendCampaignNowResult = ActionResult<{
  started: boolean;
  scheduledAt?: string;
  drained?: Record<string, number | string | null>;
}> & {
  gates?: { ready: boolean; blockers: string[]; reasons: string[] };
  preview?: CampaignPreview;
};

export async function sendCampaignNowAction(input: unknown): Promise<SendCampaignNowResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = campaignIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const result = await sendCampaignNow(parsed.data.campaignId, {
      actorStaffId: actor.actorStaffId,
    });
    if (!result.ok) {
      return {
        ok: false,
        error: result.error,
        reason: result.reason,
        gates: result.gates
          ? {
              ready: result.gates.ready,
              blockers: result.gates.blockers,
              reasons: result.gates.gates
                .filter((gate) => !gate.ok)
                .map((gate) => gate.reason ?? gate.id),
            }
          : undefined,
        preview: result.preview,
      };
    }
    if ("scheduled" in result) {
      await audit({
        actor,
        action: "campaign.send_now_shifted",
        entity: "campaign",
        entityId: result.campaign.id,
        meta: { scheduledAt: result.scheduledAt.toISOString() },
      });
      refresh();
      return { ok: true, started: false, scheduledAt: result.scheduledAt.toISOString() };
    }
    await audit({
      actor,
      action: "campaign.send_now",
      entity: "campaign",
      entityId: parsed.data.campaignId,
      meta: { planned: result.planned, sendable: result.sendable },
    });
  } catch (error) {
    return failure(error);
  }

  // Honest progress: enqueue happened, one worker batch runs now, the rest
  // continues on the next cron tick. Never "sent to everyone".
  let drained: Awaited<ReturnType<typeof drainMessagingNow>> | null = null;
  try {
    drained = await drainMessagingNow();
  } catch (error) {
    console.error("send-now drain failed", error);
  }
  refresh();
  return {
    ok: true,
    started: true,
    drained: drained
      ? {
          claimed: drained.claimed,
          sent: drained.sent,
          failed: drained.failed,
          retried: drained.retried,
          skipped: drained.skipped,
          paused: drained.paused,
          blocked: drained.blocked,
          nextSlotAt: drained.nextSlotAt,
        }
      : undefined,
  };
}

// ── Pause / resume / cancel / retry ───────────────────────────────────────

export type CampaignStateResult = ActionResult<{ campaign: SerializedCampaign }>;

export async function pauseCampaignAction(input: unknown): Promise<CampaignStateResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = campaignIdSchema
    .extend({ reason: z.string().trim().max(120).optional() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const result = await pauseCampaign(
      parsed.data.campaignId,
      parsed.data.reason ?? "owner_paused",
    );
    if (!result.ok) return { ok: false, error: result.error };
    await audit({
      actor,
      action: "campaign.pause",
      entity: "campaign",
      entityId: result.campaign.id,
      meta: { reason: parsed.data.reason ?? "owner_paused" },
    });
    refresh();
    return { ok: true, campaign: serializeCampaign(result.campaign) };
  } catch (error) {
    return failure(error);
  }
}

export async function resumeCampaignAction(input: unknown): Promise<CampaignStateResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = campaignIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const result = await resumeCampaign(parsed.data.campaignId, {
      actorStaffId: actor.actorStaffId,
    });
    if (!result.ok) {
      return {
        ok: false,
        error: result.error,
        reason: result.reason,
      };
    }
    await audit({
      actor,
      action: "campaign.resume",
      entity: "campaign",
      entityId: result.campaign.id,
    });
    refresh();
    return { ok: true, campaign: serializeCampaign(result.campaign) };
  } catch (error) {
    return failure(error);
  }
}

export async function cancelCampaignAction(input: unknown): Promise<CampaignStateResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = campaignIdSchema
    .extend({ reason: z.string().trim().max(120).optional() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const result = await cancelCampaign(
      parsed.data.campaignId,
      parsed.data.reason ?? "owner_cancelled",
    );
    if (!result.ok) return { ok: false, error: result.error };
    await audit({
      actor,
      action: "campaign.cancel",
      entity: "campaign",
      entityId: result.campaign.id,
      meta: { reason: parsed.data.reason ?? "owner_cancelled", skipped: result.affected },
    });
    refresh();
    return { ok: true, campaign: serializeCampaign(result.campaign) };
  } catch (error) {
    return failure(error);
  }
}

export type RetryFailedResult = ActionResult<{ campaign: SerializedCampaign; retried: number }>;

export async function retryFailedAction(input: unknown): Promise<RetryFailedResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = campaignIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const result = await retryFailedCampaign(parsed.data.campaignId);
    if (!result.ok) return { ok: false, error: result.error, reason: result.reason };
    await audit({
      actor,
      action: "campaign.retry_failed",
      entity: "campaign",
      entityId: result.campaign.id,
      meta: { retried: result.affected },
    });
    refresh();
    return { ok: true, campaign: serializeCampaign(result.campaign), retried: result.affected };
  } catch (error) {
    return failure(error);
  }
}

// ── Test-to-self ──────────────────────────────────────────────────────────

export type TestSendResult =
  | {
      ok: true;
      providerStatus: string;
      providerMessageId: string;
      whatsappHref?: string;
    }
  | { ok: false; error: string };

export async function testSendAction(input: unknown): Promise<TestSendResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = campaignIdSchema.extend({ locale: localeSchema.optional() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  try {
    const campaign = await getCampaignRecord(parsed.data.campaignId);
    if (!campaign) return { ok: false, error: "not_found" };
    const result = await testSendCampaign(parsed.data.campaignId, {
      locale: parsed.data.locale,
    });
    await audit({
      actor,
      action: "campaign.test",
      entity: "campaign",
      entityId: campaign.id,
      meta: {
        templateId: campaign.templateId,
        locale: parsed.data.locale ?? null,
        ok: result.ok,
        providerMessageId: result.ok ? result.providerMessageId : null,
      },
    });
    if (!result.ok) return { ok: false, error: result.error };
    refresh();
    return {
      ok: true,
      providerStatus: result.providerStatus,
      providerMessageId: result.providerMessageId,
      whatsappHref: result.whatsappHref,
    };
  } catch (error) {
    return failure(error);
  }
}

// ── Manual batch ──────────────────────────────────────────────────────────

export type ClaimManualTaskResult =
  | { ok: true; task: Omit<ManualTask, "claimExpiresAt"> & { claimExpiresAt: string } }
  | { ok: false; error: string; nextSlotAt?: string };

export async function claimManualTaskAction(input: unknown): Promise<ClaimManualTaskResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = z
    .object({
      deliveryId: z.string().uuid().nullable().optional(),
      campaignId: z.string().uuid().nullable().optional(),
    })
    .safeParse(input ?? {});
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const result = await claimManualTask({
      deliveryId: parsed.data.deliveryId ?? null,
      campaignId: parsed.data.campaignId ?? null,
    });
    if (!result.ok) return { ok: false, error: result.error, nextSlotAt: result.nextSlotAt };
    await audit({
      actor,
      action: "campaign.manual_claim",
      entity: "message_delivery",
      entityId: result.task.deliveryId,
      meta: { campaignId: result.task.campaignId },
    });
    refresh();
    return {
      ok: true,
      task: { ...result.task, claimExpiresAt: result.task.claimExpiresAt.toISOString() },
    };
  } catch (error) {
    return failure(error);
  }
}

export type ConfirmManualResult =
  { ok: true; alreadyConfirmed: boolean } | { ok: false; error: string };

export async function confirmManualSendAction(input: unknown): Promise<ConfirmManualResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = z.object({ deliveryId: z.string().uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const result = await confirmManualSend({
      deliveryId: parsed.data.deliveryId,
      actorStaffId: actor.actorStaffId,
      actorLabel: actor.actorLabel,
    });
    if (!result.ok) return { ok: false, error: result.error };
    await audit({
      actor,
      action: "campaign.manual_confirm",
      entity: "message_delivery",
      entityId: parsed.data.deliveryId,
      meta: { alreadyConfirmed: result.alreadyConfirmed },
    });
    refresh();
    return { ok: true, alreadyConfirmed: result.alreadyConfirmed };
  } catch (error) {
    return failure(error);
  }
}

export type SkipManualResult = { ok: true } | { ok: false; error: string };

export async function skipManualTaskAction(input: unknown): Promise<SkipManualResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = z
    .object({ deliveryId: z.string().uuid(), reason: z.string().trim().max(120).optional() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const result = await skipManualTask({
      deliveryId: parsed.data.deliveryId,
      reason: parsed.data.reason,
    });
    if (!result.ok) return { ok: false, error: result.error ?? "invalid_state" };
    await audit({
      actor,
      action: "campaign.manual_skip",
      entity: "message_delivery",
      entityId: parsed.data.deliveryId,
      meta: { reason: parsed.data.reason ?? "owner_skipped" },
    });
    refresh();
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

// ── Templates ─────────────────────────────────────────────────────────────

export type TemplateActionResult =
  { ok: true; template: ReturnType<typeof serializeTemplate> } | { ok: false; error: string };

export async function upsertTemplateAction(input: unknown): Promise<TemplateActionResult> {
  const actor = await messagingActor("manager");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const template = await upsertTemplate({
      name: parsed.data.name,
      channel: parsed.data.channel,
      category: parsed.data.category,
      locale: parsed.data.locale,
      bodyAr: parsed.data.bodyAr,
      bodyFr: parsed.data.bodyFr,
      variables: parsed.data.variables,
      providerName: parsed.data.providerName ?? null,
      createdById: actor.actorStaffId,
    });
    await audit({
      actor,
      action: "template.upsert",
      entity: "template",
      entityId: template.id,
      meta: {
        name: template.name,
        channel: template.channel,
        category: template.category,
        locale: template.locale,
      },
    });
    refresh();
    return { ok: true, template: serializeTemplate(template) };
  } catch (error) {
    return failure(error);
  }
}

export async function setTemplateStatusAction(input: unknown): Promise<TemplateActionResult> {
  // Template approval is owner-only (ADR 0009): the manager can prepare a draft
  // but never mark it approved/production-ready.
  const actor = await messagingActor("owner");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = z
    .object({
      templateId: z.string().uuid(),
      status: z.enum(["pending", "approved", "rejected", "disabled"]),
      rejectionReason: z.string().trim().max(300).nullable().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  if (parsed.data.status === "rejected" && !parsed.data.rejectionReason?.trim()) {
    return { ok: false, error: "missing_rejection_reason" };
  }
  try {
    const template = await setTemplateProviderStatus({
      templateId: parsed.data.templateId,
      transition:
        parsed.data.status === "rejected"
          ? { status: "rejected", rejectionReason: parsed.data.rejectionReason!.trim() }
          : { status: parsed.data.status },
    });
    await audit({
      actor,
      action: "template.status",
      entity: "template",
      entityId: template.id,
      meta: { status: template.providerStatus, rejectionReason: template.rejectionReason },
    });
    refresh();
    return { ok: true, template: serializeTemplate(template) };
  } catch (error) {
    return failure(error);
  }
}

// ── Messaging settings / kill switch (owner-only) ─────────────────────────

export type MessagingSettingsResult =
  { ok: true; killSwitch: boolean } | { ok: false; error: string };

export async function saveMessagingSettingsAction(
  input: unknown,
): Promise<MessagingSettingsResult> {
  // Cloud/kill/spend are owner-only capabilities (ADR 0009/0010).
  const actor = await messagingActor("owner");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = z
    .object({
      messagingKillSwitch: z.boolean().optional(),
      whatsappCloudEnabled: z.boolean().optional(),
      whatsappManualEnabled: z.boolean().optional(),
      pushChannelEnabled: z.boolean().optional(),
    })
    .refine((value) => Object.keys(value).length > 0)
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  try {
    const { before, after } = await patchMessagingSettings(parsed.data);
    await audit({
      actor,
      action: "messaging.settings",
      entity: "settings",
      entityId: "1",
      meta: { ...parsed.data },
    });
    if (before.messagingKillSwitch !== after.messagingKillSwitch) {
      await notifyKillSwitchFlip(after.messagingKillSwitch).catch((error: unknown) => {
        console.error("kill switch notification failed", error);
      });
    }
    updateTag("settings");
    refresh();
    return { ok: true, killSwitch: after.messagingKillSwitch };
  } catch (error) {
    return failure(error);
  }
}

// ── Marketing consent capture (owner/counter surface) ─────────────────────

export type MarketingConsentResult =
  | { ok: true; marketingWhatsappOptIn: boolean; marketingPushOptIn: boolean }
  | { ok: false; error: string };

/**
 * Records a separate marketing consent / withdrawal (ADR 0009).
 *
 * Any staff member can capture the customer's explicit choice at the counter
 * (counter+); it is never inferred from the transactional claim flag, and a
 * withdrawal cancels pending marketing deliveries for that customer in the same
 * transaction. The audit row carries the acting staff id.
 */
export async function setMarketingConsentAction(input: unknown): Promise<MarketingConsentResult> {
  const actor = await messagingActor("counter");
  if (!actor) return { ok: false, error: "forbidden" };
  const parsed = z
    .object({
      customerId: z.string().uuid(),
      channel: z.enum(["push", "whatsapp_manual", "whatsapp_cloud", "both"]),
      optIn: z.boolean(),
      source: z.enum(["claim", "card", "counter"]).default("counter"),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  try {
    const rows = await getWriteDb()
      .select({
        id: customers.id,
        consentVersion: customers.consentVersion,
        marketingWhatsappOptIn: customers.marketingWhatsappOptIn,
        marketingPushOptIn: customers.marketingPushOptIn,
      })
      .from(customers)
      .where(and(eq(customers.id, parsed.data.customerId), sql`${customers.deletedAt} IS NULL`))
      .limit(1);
    const customer = rows[0];
    if (!customer) return { ok: false, error: "not_found" };

    const now = new Date();
    const patch = marketingConsentPatch({
      channel: parsed.data.channel,
      optIn: parsed.data.optIn,
      at: now,
      source: parsed.data.source,
    });
    const marketingWhatsappOptIn = patch.marketingWhatsappOptIn ?? customer.marketingWhatsappOptIn;
    const marketingPushOptIn = patch.marketingPushOptIn ?? customer.marketingPushOptIn;

    await getWriteDb().transaction(async (tx) => {
      await tx
        .update(customers)
        .set({
          ...patch,
          consentVersion: nextConsentVersion(customer.consentVersion),
          updatedAt: now,
        })
        .where(eq(customers.id, customer.id));

      if (!parsed.data.optIn) {
        // Withdrawal stops pending marketing work immediately; rows already
        // accepted stay accepted and are never rewritten.
        await tx.execute(sql`
          UPDATE message_deliveries
          SET status = 'skipped', error = 'marketing_opt_out', lease_until = NULL, updated_at = now()
          WHERE customer_id = ${customer.id}::uuid AND status IN ('queued', 'claimed')
        `);
      }

      await tx.insert(auditLog).values({
        action: "customer.marketing_consent",
        entity: "customer",
        entityId: customer.id,
        actorStaffId: actor.actorStaffId,
        meta: {
          channel: parsed.data.channel,
          optIn: parsed.data.optIn,
          source: parsed.data.source,
          actor: actor.actorLabel,
        },
      });
    });

    refresh();
    return { ok: true, marketingWhatsappOptIn, marketingPushOptIn };
  } catch (error) {
    return failure(error);
  }
}

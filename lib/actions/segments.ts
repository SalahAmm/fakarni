"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import {
  AUDIENCE_CHANNELS,
  SEGMENT_KEYS,
  SegmentError,
  bulkPolicyForRole,
  countSegment,
  deleteSavedSegment,
  decodeFilter,
  parseBulkSelection,
  parseFilterGroup,
  peopleFilterHref,
  renameSavedSegment,
  runAudienceSelection,
  runBulkDelete,
  runBulkExport,
  runBulkTag,
  runUndoBulk,
  safeParseFilterGroup,
  saveSavedSegment,
  type AudienceChannel,
  type AudienceSnapshot,
  type BulkDeleteResult,
  type BulkExportResult,
  type BulkSelection,
  type BulkTagMode,
  type BulkTagResult,
  type SavedSegmentView,
  type SegmentActor,
  type SegmentErrorCode,
  type SegmentKey,
  type UndoResult,
} from "@/lib/db/queries/segments";

/**
 * People / segments / bulk Server Actions (v2.1 E5).
 *
 * Every export is a thin, authenticated wrapper:
 * 1. `requireSegmentsActor()` — the current shop guard (owner PIN) with the
 *    ADR 0010 role seam. TODO(E3): swap for `requireStaff("manager")` and a
 *    real `staffId` once staff auth lands; until then the actor is owner.
 * 2. Zod-validate the untrusted payload (the AST is re-validated again in the
 *    data layer, which also re-applies the capability matrix).
 * 3. Call the data layer; it writes `audit_log` with the actor inside the same
 *    transaction as the mutation.
 * 4. `refresh()` so the server-rendered People list re-renders in the same
 *    response (Next 16 single-roundtrip model).
 *
 * Refusals are returned as `{ ok: false, error }` codes, never thrown to the
 * client, so the UI can say «ماشي عندك صلاحية» instead of a stack trace.
 */

export type SegmentActionFailure = {
  ok: false;
  error: SegmentErrorCode;
  detail?: Record<string, unknown>;
};

export type SegmentActionResult<T> = ({ ok: true } & T) | SegmentActionFailure;

/**
 * The only session boundary available today: the owner PIN. TODO(E3): replace
 * with `requireStaff("manager")` and pass the real `staff.id`; audit rows stay
 * attributable because the column already exists (`actor_staff_id`).
 */
async function requireSegmentsActor(): Promise<SegmentActor> {
  await requireAdmin();
  return { role: "owner", staffId: null };
}

function badInput(): SegmentActionFailure {
  return { ok: false, error: "invalid_filter" };
}

function failure(error: unknown): SegmentActionFailure {
  if (error instanceof SegmentError) {
    return { ok: false, error: error.code, detail: error.detail };
  }
  // Never leak a stack or SQL to the owner; the server log keeps the message.
  console.error(
    "segment_action_failed",
    error instanceof Error ? error.message : "unknown error",
  );
  return { ok: false, error: "internal" };
}

function toFilter(raw: unknown) {
  try {
    return parseFilterGroup(raw);
  } catch {
    return null;
  }
}

const filterInputSchema = z.object({ filter: z.unknown() });

const saveSchema = z.object({
  name: z.string().trim().min(1).max(80),
  filter: z.unknown(),
  shared: z.boolean().optional(),
});

const renameSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(80),
});

const deleteSchema = z.object({ id: z.string().min(1).max(64) });

const selectionSchema = z.object({
  selection: z.unknown(),
  expectedCount: z.number().int().min(0).max(100_000).optional(),
  idempotencyKey: z.string().uuid().optional(),
});

const bulkTagSchema = selectionSchema.extend({
  mode: z.enum(["add", "remove"] as const),
  tagName: z.string().trim().min(1).max(40),
});

const undoSchema = z.object({ auditId: z.string().uuid() });

const audienceSchema = z.object({
  selection: z.unknown(),
  channel: z.enum(AUDIENCE_CHANNELS),
  campaignId: z.string().trim().min(1).max(64).optional(),
});

function parseSelection(raw: unknown): BulkSelection | null {
  try {
    return parseBulkSelection(raw);
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Filter sheet live count                                                    */
/* -------------------------------------------------------------------------- */

export type PreviewCountState = { ok: true; count: number } | SegmentActionFailure;

/**
 * Server-side count for the FilterSheet “apply (N)” button. The UI never
 * computes the count from the current page of rows.
 */
export async function previewFilterCountAction(input: unknown): Promise<PreviewCountState> {
  const actor = await requireSegmentsActor();
  if (!bulkPolicyForRole(actor.role).filters) return { ok: false, error: "denied" };
  const parsed = filterInputSchema.safeParse(input);
  if (!parsed.success) return badInput();
  const filter = toFilter(parsed.data.filter);
  if (!filter) return badInput();
  try {
    return { ok: true, count: await countSegment(filter) };
  } catch (error) {
    return failure(error);
  }
}

export type PrepareFilterState =
  | { ok: true; count: number; href: string }
  | SegmentActionFailure;

/**
 * Counts the draft AST server-side and returns the bookmarkable People href.
 * The client never encodes a filter or computes a count itself.
 */
export async function prepareFilterAction(input: unknown): Promise<PrepareFilterState> {
  const actor = await requireSegmentsActor();
  if (!bulkPolicyForRole(actor.role).filters) return { ok: false, error: "denied" };
  const parsed = filterInputSchema.safeParse(input);
  if (!parsed.success) return badInput();
  const filter = toFilter(parsed.data.filter);
  if (!filter) return badInput();
  try {
    return { ok: true, count: await countSegment(filter), href: peopleFilterHref(filter) };
  } catch (error) {
    return failure(error);
  }
}

/* -------------------------------------------------------------------------- */
/* Saved segments                                                             */
/* -------------------------------------------------------------------------- */

export type SaveSegmentState = { ok: true; segment: SavedSegmentView } | SegmentActionFailure;

export async function saveSegmentAction(input: unknown): Promise<SaveSegmentState> {
  const actor = await requireSegmentsActor();
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return badInput();
  const filter = toFilter(parsed.data.filter);
  if (!filter) return badInput();
  try {
    const segment = await saveSavedSegment(
      { name: parsed.data.name, filter, shared: parsed.data.shared },
      actor,
    );
    refresh();
    return { ok: true, segment };
  } catch (error) {
    return failure(error);
  }
}

export async function renameSegmentAction(input: unknown): Promise<SaveSegmentState> {
  const actor = await requireSegmentsActor();
  const parsed = renameSchema.safeParse(input);
  if (!parsed.success) return badInput();
  try {
    const segment = await renameSavedSegment(
      { id: parsed.data.id, name: parsed.data.name },
      actor,
    );
    refresh();
    return { ok: true, segment };
  } catch (error) {
    return failure(error);
  }
}

export type DeleteSegmentState = { ok: true; id: string } | SegmentActionFailure;

export async function deleteSegmentAction(input: unknown): Promise<DeleteSegmentState> {
  const actor = await requireSegmentsActor();
  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) return badInput();
  try {
    const result = await deleteSavedSegment({ id: parsed.data.id }, actor);
    refresh();
    return { ok: true, id: result.id };
  } catch (error) {
    return failure(error);
  }
}

/* -------------------------------------------------------------------------- */
/* Bulk tag                                                                   */
/* -------------------------------------------------------------------------- */

export type BulkTagState = ({ ok: true } & BulkTagResult) | SegmentActionFailure;

export async function bulkTagAction(input: unknown): Promise<BulkTagState> {
  const actor = await requireSegmentsActor();
  const parsed = bulkTagSchema.safeParse(input);
  if (!parsed.success) return badInput();
  const selection = parseSelection(parsed.data.selection);
  if (!selection) return { ok: false, error: "nothing_selected" };
  try {
    const result = await runBulkTag(
      {
        selection,
        mode: parsed.data.mode as BulkTagMode,
        tagName: parsed.data.tagName,
        expectedCount: parsed.data.expectedCount,
        idempotencyKey: parsed.data.idempotencyKey,
      },
      actor,
    );
    refresh();
    return { ok: true, ...result };
  } catch (error) {
    return failure(error);
  }
}

/* -------------------------------------------------------------------------- */
/* Bulk delete + undo                                                         */
/* -------------------------------------------------------------------------- */

export type BulkDeleteState = ({ ok: true } & BulkDeleteResult) | SegmentActionFailure;

export async function bulkDeleteAction(input: unknown): Promise<BulkDeleteState> {
  const actor = await requireSegmentsActor();
  const parsed = selectionSchema.safeParse(input);
  if (!parsed.success) return badInput();
  const selection = parseSelection(parsed.data.selection);
  if (!selection) return { ok: false, error: "nothing_selected" };
  try {
    const result = await runBulkDelete(
      {
        selection,
        expectedCount: parsed.data.expectedCount,
        idempotencyKey: parsed.data.idempotencyKey,
      },
      actor,
    );
    refresh();
    return { ok: true, ...result };
  } catch (error) {
    return failure(error);
  }
}

export type UndoState = ({ ok: true } & UndoResult) | SegmentActionFailure;

/** The one 30 s undo lane for tag add/remove and bulk soft-delete. */
export async function undoBulkAction(input: unknown): Promise<UndoState> {
  const actor = await requireSegmentsActor();
  const parsed = undoSchema.safeParse(input);
  if (!parsed.success) return badInput();
  try {
    const result = await runUndoBulk({ auditId: parsed.data.auditId }, actor);
    refresh();
    return { ok: true, ...result };
  } catch (error) {
    return failure(error);
  }
}

/* -------------------------------------------------------------------------- */
/* Bulk export (CSV; same columns as /api/export/contacts)                    */
/* -------------------------------------------------------------------------- */

export type BulkExportState = ({ ok: true } & BulkExportResult) | SegmentActionFailure;

/**
 * Returns the CSV text to the client island, which turns it into a download.
 * No secrets, no phone in the audit row; the browser never round-trips through
 * a public route for an owner-only selection.
 */
export async function bulkExportAction(input: unknown): Promise<BulkExportState> {
  const actor = await requireSegmentsActor();
  const parsed = selectionSchema.safeParse(input);
  if (!parsed.success) return badInput();
  const selection = parseSelection(parsed.data.selection);
  if (!selection) return { ok: false, error: "nothing_selected" };
  try {
    const result = await runBulkExport(
      { selection, expectedCount: parsed.data.expectedCount },
      actor,
    );
    return { ok: true, ...result };
  } catch (error) {
    return failure(error);
  }
}

/* -------------------------------------------------------------------------- */
/* Campaign audience (preview only — never a send)                            */
/* -------------------------------------------------------------------------- */

export type AudiencePrepState =
  | { ok: true; snapshot: AudienceSnapshot; auditId: string }
  | SegmentActionFailure;

/**
 * Freezes an audience snapshot for the Messages composer: AST/ids + selected /
 * excluded / sendable counts + the mandatory exclusion buckets. It never sends
 * and never schedules; E4/D3 own the composer and the send plan.
 */
export async function prepareAudienceAction(input: unknown): Promise<AudiencePrepState> {
  const actor = await requireSegmentsActor();
  const parsed = audienceSchema.safeParse(input);
  if (!parsed.success) return badInput();
  const selection = parseSelection(parsed.data.selection);
  if (!selection) return { ok: false, error: "nothing_selected" };
  try {
    const result = await runAudienceSelection(
      {
        selection,
        channel: parsed.data.channel as AudienceChannel,
        campaignId: parsed.data.campaignId ?? null,
      },
      actor,
    );
    return { ok: true, snapshot: result.snapshot, auditId: result.auditId };
  } catch (error) {
    return failure(error);
  }
}

"use server";

import { z } from "zod";

import { requireStaff } from "@/lib/auth/guard";
import {
  MAX_BULK_BATCH,
  safeParseFilterGroup,
  selectCustomerIds,
} from "@/lib/db/queries/segments";

/**
 * Messages-lane glue between E5's People filter AST and E4's campaign audience.
 *
 * E4's `previewAudienceAction`/`createCampaignAction` accept an audience as a
 * plain preset (`all|visitors|buyers`), an explicit customer-id snapshot, or a
 * saved-segment id it can resolve. E5's saved segments are filter ASTs, so the
 * composer cannot hand them over directly without guessing; this action is the
 * honest bridge: it validates the AST server-side and returns the bounded id
 * snapshot E4 already understands. No send, no campaign row, no count trusted
 * from the client.
 */

export type ResolveAudienceIdsResult =
  | { ok: true; ids: string[]; truncated: boolean }
  | { ok: false; error: "invalid_filter" | "denied" | "internal" };

const inputSchema = z.object({ filter: z.unknown() });

export async function resolveAudienceIdsAction(
  input: unknown,
): Promise<ResolveAudienceIdsResult> {
  try {
    await requireStaff("manager");
  } catch {
    return { ok: false, error: "denied" };
  }
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_filter" };
  const filter = safeParseFilterGroup(parsed.data.filter);
  if (!filter) return { ok: false, error: "invalid_filter" };
  try {
    const result = await selectCustomerIds(filter, { limit: MAX_BULK_BATCH });
    return { ok: true, ids: result.ids, truncated: result.truncated };
  } catch (error) {
    console.error(
      "messages_audience_resolve_failed",
      error instanceof Error ? error.message : "unknown",
    );
    return { ok: false, error: "internal" };
  }
}

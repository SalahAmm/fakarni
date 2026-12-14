import type { AudienceSnapshot } from "@/lib/db/queries/segments";

/**
 * People → Messages handoff contract (D2 §4, D3 §Composer, 07 §Bulk actions).
 *
 * The bulk «رسالة» action never sends: the People surface previews the audited
 * audience (selected / excluded / sendable) and then hands the exact same
 * audience to the E11 composer:
 *
 * - select-all → `?f=<base64url AST>` — the whole filter, never the ids of the
 *   rows that happen to be loaded. The AST is encoded server-side by the RSC
 *   page (`encodeFilter`), so this module never sees a client-built filter.
 * - explicit selection → `?ids=<uuid,uuid,…>` — validated, de-duplicated and
 *   bounded to the composer's 500-recipient cap; a larger list refuses rather
 *   than silently dropping people.
 *
 * Pure and client-safe (only a type is imported from the server data layer):
 * the People island can call it without pulling SQL into the browser bundle.
 */

export const MESSAGE_COMPOSE_PATH = "/shop/messages/new";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** `encodeFilter` always emits unpadded base64url; anything else is not ours. */
const BASE64URL_RE = /^[A-Za-z0-9_-]{8,4096}$/;

/** Composer campaign cap, mirrored as a defensive default (E5 owns the value). */
const DEFAULT_BATCH_CAP = 500;

export type ComposerHandoff =
  | { ok: true; href: string }
  | { ok: false; reason: "nothing_selected" | "batch_too_large" };

export type ComposerHandoffInput =
  | { kind: "filter"; encodedFilter: string }
  | { kind: "ids"; ids: readonly string[] };

/** Builds the composer URL for the current People selection; never sends. */
export function buildComposerHref(
  input: ComposerHandoffInput,
  batchCap: number = DEFAULT_BATCH_CAP,
): ComposerHandoff {
  if (input.kind === "filter") {
    if (!BASE64URL_RE.test(input.encodedFilter)) {
      return { ok: false, reason: "nothing_selected" };
    }
    return { ok: true, href: `${MESSAGE_COMPOSE_PATH}?f=${input.encodedFilter}` };
  }

  const seen = new Set<string>();
  const ids: string[] = [];
  for (const raw of input.ids) {
    const id = String(raw).trim();
    if (!UUID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  if (ids.length === 0) return { ok: false, reason: "nothing_selected" };

  const cap =
    Number.isFinite(batchCap) && batchCap > 0
      ? Math.floor(batchCap)
      : DEFAULT_BATCH_CAP;
  if (ids.length > cap) return { ok: false, reason: "batch_too_large" };

  return { ok: true, href: `${MESSAGE_COMPOSE_PATH}?ids=${ids.join(",")}` };
}

/**
 * Whether the composer handoff may proceed. A zero-selected audience cannot be
 * handed over (the composer would fall back to its «الكل» preset and silently
 * widen it), so the sheet only offers «راجع/سدّ» until the owner widens the
 * filter in People. A failed preview keeps its numbers-less handoff because the
 * composer recomputes the audience server-side.
 */
export function canHandoff(snapshot: AudienceSnapshot | null): boolean {
  return snapshot === null || snapshot.selected > 0;
}

/**
 * E5's `runAudienceSelection` throws `no_sendable` *with* the frozen snapshot;
 * the action layer forwards it in `detail`. Read it defensively so the owner
 * still sees the exclusion breakdown instead of a bare error.
 */
export function readAudienceSnapshot(
  detail: Record<string, unknown> | undefined,
): AudienceSnapshot | null {
  const raw = detail?.snapshot;
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<AudienceSnapshot>;
  if (candidate.version !== 1) return null;
  if (candidate.kind !== "filter" && candidate.kind !== "ids") return null;
  if (
    candidate.channel !== "push" &&
    candidate.channel !== "whatsapp_manual" &&
    candidate.channel !== "whatsapp_cloud"
  ) {
    return null;
  }
  for (const key of ["selected", "excluded", "sendable", "batchCap"] as const) {
    if (typeof candidate[key] !== "number" || !Number.isFinite(candidate[key])) {
      return null;
    }
  }
  const buckets = candidate.buckets;
  if (!buckets || typeof buckets !== "object") return null;
  for (const key of [
    "noConsent",
    "optedOut",
    "noDevice",
    "alreadyReceived",
    "frequencyCapped",
  ] as const) {
    if (typeof buckets[key] !== "number" || !Number.isFinite(buckets[key])) {
      return null;
    }
  }
  if (typeof candidate.generatedAt !== "string") return null;
  return candidate as AudienceSnapshot;
}

import "server-only";

import { cookies } from "next/headers";

import {
  AB_COOKIE,
  ATTEMPT_COOKIE,
  createAttemptId,
  parseAttemptId,
  resolveVariant,
  type ClaimVariant,
} from "@/lib/funnel/experiment";

/**
 * Request context for the funnel (D1 §10).
 *
 * `proxy.ts` sets `fakarni_att` (30 min, HttpOnly) on `GET /{ar|fr}/claim`; the
 * page reads it back so the server-side `claim_view` and the island's
 * `claim_start`/`claim_submit` share one `attemptId`, which is what metrics use
 * to dedupe views. When the cookie is missing (proxy disabled, first paint of a
 * weird route) a random id is generated and the event is still dedupable within
 * that render.
 */
export async function readAttemptId(): Promise<string> {
  const store = await cookies();
  return parseAttemptId(store.get(ATTEMPT_COOKIE)?.value) ?? createAttemptId();
}

/** Sticky A/B arm; defaults to B (the shipped checkout) when no cookie exists. */
export async function readClaimVariant(): Promise<ClaimVariant> {
  const store = await cookies();
  return resolveVariant(store.get(AB_COOKIE)?.value);
}

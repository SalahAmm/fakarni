/**
 * Funnel constants shared by `proxy.ts`, the claim page and the beacon route.
 *
 * Kept dependency-free (no `server-only`) because the Next 16 proxy, the RSC
 * and the route handler all import it.
 */

export const ATTEMPT_COOKIE = "fakarni_att";
export const ATTEMPT_MAX_AGE_SECONDS = 30 * 60;

export const AB_COOKIE = "fakarni_ab";
export const AB_COOKIE_MAX_AGE_SECONDS = 90 * 24 * 60 * 60;

export const CLAIM_EXPERIMENT = "claim_v21";

export type ClaimVariant = "a" | "b";

const ATTEMPT_RE = /^[a-f0-9]{32}$/;

/** 32 lowercase hex characters, as required by D1 §10. */
export function createAttemptId(): string {
  return globalThis.crypto.randomUUID().replace(/-/g, "");
}

export function parseAttemptId(value: string | null | undefined): string | null {
  return value && ATTEMPT_RE.test(value) ? value : null;
}

export function parseVariantCookie(value: string | null | undefined): ClaimVariant | null {
  if (value === `${CLAIM_EXPERIMENT}.a`) return "a";
  if (value === `${CLAIM_EXPERIMENT}.b`) return "b";
  return null;
}

/** Rollback switch: `CLAIM_V21_VARIANT=a|b` serves one arm without a deploy. */
export function forcedVariant(env: string | undefined = process.env.CLAIM_V21_VARIANT): ClaimVariant | null {
  return env === "a" ? "a" : env === "b" ? "b" : null;
}

export function resolveVariant(cookieValue: string | null | undefined): ClaimVariant {
  return forcedVariant() ?? parseVariantCookie(cookieValue) ?? "b";
}

export function funnelDisabled(): boolean {
  return process.env.FUNNEL_DISABLED === "1";
}

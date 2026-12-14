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

export type ClaimAttemptContext = {
  attemptId?: string;
  variant: ClaimVariant;
};

/**
 * Recover the attempt context a Server Action could not read from FormData.
 *
 * The v2.1 form (variant B) posts hidden `attemptId`/`variant` fields, but the
 * frozen variant A form predates them and the island's own submit path only
 * fills what is in the DOM. Without this the action's `claim_success` /
 * `claim_error` / `claim_blocked` rows had no `attemptId`, so they could never
 * join the same attempt's `claim_view` and a completed claim looked like a
 * separate journey (the other half of the impossible funnel).
 *
 * Pure on purpose: the caller reads `fakarni_att` / `fakarni_ab` and passes the
 * values in, so the rule is unit-testable and a Server Component (where
 * request data is not readable inside `after()`) can simply skip the call.
 * Values already present on the event always win.
 */
export function fillAttemptContext(
  props: { attemptId?: unknown; variant?: unknown },
  cookies: { attempt?: string | null; ab?: string | null } = {},
): ClaimAttemptContext {
  const fromProps =
    typeof props.attemptId === "string" ? parseAttemptId(props.attemptId) : null;
  const attemptId = fromProps ?? parseAttemptId(cookies.attempt ?? null) ?? undefined;
  const variant: ClaimVariant =
    props.variant === "a" || props.variant === "b"
      ? props.variant
      : resolveVariant(cookies.ab ?? null);
  return { ...(attemptId ? { attemptId } : {}), variant };
}

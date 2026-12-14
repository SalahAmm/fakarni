import "server-only";

import { systemErrors } from "@/lib/db/schema";
import { getWriteDb } from "@/lib/db/write";
import {
  MAX_MESSAGE_LENGTH,
  MAX_STACK_LENGTH,
  formatMetadata,
  normalizeErrorPath,
  sanitizeMetadata,
  scrubStack,
  scrubText,
  stableDigest,
  type SafeMetadata,
} from "@/lib/observability/scrub";

/**
 * Server-side unexpected-error capture (ADR 0011, task-19).
 *
 * Contract:
 * - Node runtime only. It is imported by server code, never by a Client
 *   Component (`import "server-only"` enforces the boundary at build time).
 * - It never throws. A missing `DATABASE_URL`, a Neon outage, a timeout or a
 *   broken scrubber degrades to a boolean result; the customer/owner request
 *   path is never affected by observability.
 * - It stores no request bodies, headers, cookies, names, phones, emails or
 *   tokens: `path` is normalized, `message`/`stack` are scrubbed, metadata is
 *   allowlisted and scrubbed. See `lib/observability/scrub.ts`.
 * - `system_errors.digest` is a stable grouping key (same failure ⇒ same
 *   digest). Next's per-render `error.digest` is preserved as `nextDigest`
 *   metadata so an owner/customer screenshot can be matched to a row.
 * - At most `MAX_ROWS_PER_MINUTE` rows per server instance per minute, so an
 *   error storm cannot exhaust the Neon free plan. Saturation is reported once
 *   per window as a structured Vercel log line.
 *
 * Schema note: E2's `system_errors` has `path`, `digest`, `message`, `stack`,
 * `created_at` — there is no `meta`/`context` jsonb column yet. Safe metadata
 * is therefore folded into `message` as a bounded ` | meta: k=v …` suffix
 * (none of the values are PII). If a future additive migration adds
 * `system_errors.meta`, move the suffix there and drop `formatMetadata`.
 *
 * SLO note: targets live in docs/audit/V2-1/OBSERVABILITY.md. The writer is
 * deliberately best-effort: an alert is driven by `/api/health` + the uptime
 * workflow, not by this insert.
 */

/** At most this many rows per instance per minute (storm guard). */
const MAX_ROWS_PER_MINUTE = 60;
const BUDGET_WINDOW_MS = 60_000;

let budgetWindowStartedAt = 0;
let rowsInWindow = 0;
let budgetWarningLogged = false;

export type CaptureResult = {
  /** Stable grouping key (or `"unavailable"` if the capture itself failed). */
  digest: string;
  /** True only when the row was committed to `system_errors`. */
  written: boolean;
};

export type CaptureErrorOptions = {
  /** Route pattern or request path; normalized before storage. */
  path?: string | null;
  /** HTTP method, e.g. `"GET"`. */
  method?: string | null;
  /** Structural facts only; unknown/PII keys are dropped. */
  metadata?: SafeMetadata;
  /** Stacks are secondary evidence; default `true`. */
  includeStack?: boolean;
};

/** Next.js `Instrumentation.onRequestError` request shape (subset). */
export type RequestErrorRequest = {
  path?: string;
  method?: string;
};

/** Next.js `Instrumentation.onRequestError` context shape (subset). */
export type RequestErrorContext = {
  routerKind?: string;
  routePath?: string;
  routeType?: string;
  renderSource?: string;
};

function logEvent(event: string, fields: Record<string, string | number | boolean>): void {
  try {
    console.error(JSON.stringify({ event, ...fields }));
  } catch {
    // Logging must never be the reason a request fails.
  }
}

function errorName(error: unknown): string {
  if (error instanceof Error && typeof error.name === "string" && error.name) {
    return error.name;
  }
  if (typeof error === "string") return "ThrownValue";
  return "Error";
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return typeof error.message === "string" ? error.message : "";
  }
  if (typeof error === "string") return error;
  try {
    return String(error);
  } catch {
    return "Unserializable error";
  }
}

function errorStack(error: unknown): string | null {
  if (error instanceof Error && typeof error.stack === "string") {
    return error.stack;
  }
  return null;
}

/** Next's digest is per-render (not a grouping key); keep it for correlation. */
function nextErrorDigest(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const digest = (error as { digest?: unknown }).digest;
  if (typeof digest !== "string" || digest.length === 0) return null;
  return digest.length <= 100 ? digest : null;
}

function takeWriteBudget(now: number): boolean {
  if (now - budgetWindowStartedAt >= BUDGET_WINDOW_MS) {
    budgetWindowStartedAt = now;
    rowsInWindow = 0;
    budgetWarningLogged = false;
  }
  if (rowsInWindow >= MAX_ROWS_PER_MINUTE) {
    if (!budgetWarningLogged) {
      budgetWarningLogged = true;
      logEvent("system_error_capture_capped", { limit: MAX_ROWS_PER_MINUTE });
    }
    return false;
  }
  rowsInWindow += 1;
  return true;
}

/**
 * Captures one unexpected server error into `system_errors`.
 *
 * Await it from a request error hook, an error boundary's server half, a
 * route-handler catch or a cron catch. Never throws; `written: false` means
 * the row was dropped (no DB, budget exhausted, edge runtime) and the caller
 * should carry on.
 */
export async function captureError(
  error: unknown,
  options: CaptureErrorOptions = {},
): Promise<CaptureResult> {
  let digest = "unavailable";
  try {
    if (process.env.NEXT_RUNTIME === "edge") {
      return { digest, written: false };
    }

    const name = errorName(error);
    const body = scrubText(errorMessage(error), MAX_MESSAGE_LENGTH) || name;
    const path = normalizeErrorPath(options.path);
    digest = stableDigest([path, name, body]);

    const metadata = sanitizeMetadata({
      method: options.method ?? undefined,
      nextDigest: nextErrorDigest(error),
      ...options.metadata,
    });
    const message = `${name}: ${body}${formatMetadata(metadata)}`.slice(0, MAX_MESSAGE_LENGTH);
    const stack =
      options.includeStack === false ? null : scrubStack(errorStack(error), MAX_STACK_LENGTH);

    if (!takeWriteBudget(Date.now())) {
      return { digest, written: false };
    }

    try {
      await getWriteDb().insert(systemErrors).values({ path, digest, message, stack });
      return { digest, written: true };
    } catch {
      // Expected during a Neon outage: this is the only path that logs to
      // Vercel, and it logs identifiers only (no message, no stack, no PII).
      logEvent("system_error_persist_failed", { digest, path });
      return { digest, written: false };
    }
  } catch {
    // A broken scrubber/normalizer must be invisible to the caller.
    return { digest, written: false };
  }
}

/**
 * Adapter for the root `instrumentation.ts` `onRequestError` hook. Wire it as:
 *
 * ```ts
 * // instrumentation.ts (owner: platform integration, not this slice)
 * export async function onRequestError(error, request, context) {
 *   if (process.env.NEXT_RUNTIME !== "nodejs") return;
 *   const { captureRequestError } = await import("./lib/observability/errors");
 *   await captureRequestError(error, request, context);
 * }
 * ```
 *
 * Not wired in this task: E1 owns the app root while the two-app split lands.
 * Until then no server error reaches `system_errors` in production; that gap
 * is a launch check in docs/audit/V2-1/OBSERVABILITY.md.
 */
export async function captureRequestError(
  error: unknown,
  request: RequestErrorRequest | null | undefined,
  context: RequestErrorContext | null | undefined,
): Promise<CaptureResult> {
  const requestPath = request?.path;
  const routePattern = context?.routePath;
  return captureError(error, {
    path: requestPath ?? routePattern,
    method: request?.method,
    metadata: {
      routeType: context?.routeType,
      routerKind: context?.routerKind,
      renderSource: context?.renderSource,
      routePattern,
    },
  });
}

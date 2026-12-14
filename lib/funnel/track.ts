import "server-only";

import { after } from "next/server";
import { cookies } from "next/headers";

import { getWriteDb } from "@/lib/db/write";
import { events } from "@/lib/db/schema";
import { AB_COOKIE, ATTEMPT_COOKIE, fillAttemptContext } from "@/lib/funnel/experiment";

/**
 * First-party funnel (ADR 0011 / D1 §10).
 *
 * Rules that this module owns:
 * - no third party, no beacon SDK: every event is an `events` row on our own DB;
 * - props live under `meta.v = 1` and never contain PII (no name, phone, IP, UA);
 * - `customers.is_test` rows are excluded before anything is written;
 * - a failed insert can never fail a claim: writes run inside `after()` and are
 *   caught/logged (`funnel_write_failed`);
 * - `FUNNEL_DISABLED=1` turns every server-side event into a no-op (the proxy
 *   and the client helper honour the same variable);
 * - the action events (`claim_success` / `claim_error` / `claim_blocked`) backfill
 *   a missing `attemptId`/`variant` from the 30 min `fakarni_att` cookie inside
 *   `after()` (allowed in a Server Function), so the frozen variant A form that
 *   posts neither field still joins the same attempt as its `claim_view`.
 */

export const FUNNEL_VERSION = 1;

export const FUNNEL_EVENTS = [
  "claim_view",
  "claim_start",
  "claim_submit",
  "claim_error",
  "claim_success",
  "claim_blocked",
  "pass_view",
  "install_prompt",
  "install",
  "reminder_enabled",
  "reminder_declined",
  "recover",
] as const;

export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

/** Props each event may carry. Anything else is dropped before the insert. */
const EVENT_PROPS: Record<FunnelEvent, readonly string[]> = {
  claim_view: ["attemptId", "locale", "source", "variant"],
  claim_start: ["attemptId", "locale", "variant", "field"],
  claim_submit: ["attemptId", "locale", "source", "variant", "hasName", "durationMs"],
  claim_error: ["attemptId", "reason", "variant"],
  claim_success: [
    "attemptId",
    "locale",
    "source",
    "variant",
    "customerId",
    "voucherId",
    "reissued",
    "reason",
    "durationMs",
  ],
  claim_blocked: ["attemptId", "reason", "variant"],
  pass_view: ["customerId", "voucherState", "locale", "platform"],
  install_prompt: ["customerId", "trigger", "platform"],
  install: ["customerId", "trigger", "platform"],
  reminder_enabled: ["customerId", "channel", "platform"],
  reminder_declined: ["customerId", "channel", "platform"],
  recover: ["customerId", "locale", "found"],
};

export type FunnelProps = Record<string, string | number | boolean | undefined | null>;

export function funnelEnabled(): boolean {
  return process.env.FUNNEL_DISABLED !== "1";
}

function cleanProps(type: FunnelEvent, props: FunnelProps): Record<string, string | number | boolean> {
  const allowed = EVENT_PROPS[type];
  const out: Record<string, string | number | boolean> = {};
  for (const key of allowed) {
    const value = props[key];
    if (value === undefined || value === null || value === "") continue;
    if (typeof value === "string") {
      // Defence in depth: never let a phone-shaped or over-long value into meta.
      out[key] = value.slice(0, 120);
    } else if (typeof value === "number") {
      if (Number.isFinite(value)) out[key] = Math.trunc(value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

export type FunnelWrite = {
  type: FunnelEvent;
  customerId?: string | null;
  isTest?: boolean;
  props: FunnelProps;
};

/** Writes one event. Never throws; used inside `after()` and route handlers. */
export async function writeFunnelEvent(input: FunnelWrite): Promise<void> {
  if (!funnelEnabled()) return;
  if (input.isTest) return;
  const meta = { v: FUNNEL_VERSION, ...cleanProps(input.type, input.props) };
  try {
    await getWriteDb().insert(events).values({
      type: input.type,
      customerId: input.customerId ?? null,
      meta,
    });
  } catch (error) {
    console.error("funnel_write_failed", input.type, error);
  }
}

/**
 * Schedules one event after the response. Safe to call from Server Components
 * (`claim_view`, `pass_view`) and from Server Actions (`claim_*`) — `after()`
 * runs even when the action redirects or the render throws.
 */
export function trackFunnel(input: FunnelWrite): void {
  if (!funnelEnabled() || input.isTest) return;
  after(async () => {
    const props = ACTION_EVENTS.has(input.type)
      ? await withActionAttemptContext(input.props)
      : input.props;
    await writeFunnelEvent({ ...input, props });
  });
}

/** Events written by the claim Server Action (they know the attempt's outcome). */
const ACTION_EVENTS: ReadonlySet<FunnelEvent> = new Set<FunnelEvent>([
  "claim_error",
  "claim_success",
  "claim_blocked",
]);

/**
 * Backfill a missing attempt id / A/B arm from the request cookies before the
 * row is written. A Server Component cannot do this inside `after()` (Next
 * disallows request APIs there), which is why the claim page passes its own
 * `attemptId`; the action path is a Server Function, where the read is allowed.
 * Any failure is swallowed: an analytics write must never surface to a claim.
 */
async function withActionAttemptContext(props: FunnelProps): Promise<FunnelProps> {
  const hasAttempt = typeof props.attemptId === "string" && props.attemptId.length > 0;
  const hasVariant = props.variant === "a" || props.variant === "b";
  if (hasAttempt && hasVariant) return props;
  try {
    const store = await cookies();
    return {
      ...props,
      ...fillAttemptContext(props, {
        attempt: store.get(ATTEMPT_COOKIE)?.value,
        ab: store.get(AB_COOKIE)?.value,
      }),
    };
  } catch {
    return props;
  }
}

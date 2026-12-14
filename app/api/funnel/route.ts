import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { getReadDb } from "@/lib/db/read";
import { customers } from "@/lib/db/schema";
import { isWellFormedCardToken } from "@/lib/domain/codes";
import { checkRateLimit, clientIpFromHeaders } from "@/lib/security/rate-limit";
import { funnelEnabled, writeFunnelEvent, type FunnelEvent, type FunnelProps } from "@/lib/funnel/track";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * First-party funnel beacon endpoint (D1 §10).
 *
 * POST only, same-origin, zod allowlist of the client event names. The card
 * token resolves to the customer inside this handler (the client never sends a
 * customer id); `is_test` rows are dropped; the IP budget is 120/h and a
 * blocked client gets a silent 429. No third-party analytics, ever.
 */
const payloadSchema = z.object({
  event: z.enum([
    "claim_start",
    "claim_submit",
    "install_prompt",
    "reminder_enabled",
    "reminder_declined",
  ]),
  token: z.string().trim().regex(/^[A-Z0-9]{16}$/).optional(),
  attemptId: z.string().trim().regex(/^[a-f0-9]{32}$/).optional(),
  locale: z.enum(["ar", "fr"]).optional(),
  source: z.enum(["qr", "poster", "counter"]).optional(),
  variant: z.enum(["a", "b"]).optional(),
  field: z.enum(["phone", "name"]).optional(),
  hasName: z.boolean().optional(),
  durationMs: z.number().int().min(0).max(15 * 60 * 1000).optional(),
  trigger: z.enum(["claim_success", "pass"]).optional(),
  platform: z.enum(["ios", "android", "desktop", "in-app", "installed", "unsupported"]).optional(),
  channel: z.enum(["push", "whatsapp"]).optional(),
});

/** Events that must name a card: they are attributed to one customer. */
const TOKEN_EVENTS = new Set(["install_prompt", "reminder_enabled", "reminder_declined"]);

const CORS_SAFE = new Response(null, { status: 204 });

export async function POST(request: Request): Promise<Response> {
  if (!funnelEnabled()) return CORS_SAFE;

  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  // `sendBeacon` may send an opaque `Origin: null` for a same-origin no-cors
  // POST; the fetch fallback sends the real origin. Use Sec-Fetch-Site as the
  // primary cross-site guard and only compare Origin when it is not opaque.
  if (origin && origin !== "null" && origin !== url.origin) {
    return new Response(null, { status: 403 });
  }
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return new Response(null, { status: 403 });
  }

  const rate = await checkRateLimit({
    action: "funnel",
    identity: clientIpFromHeaders(request.headers),
    limit: 120,
    windowSeconds: 60 * 60,
    blockSeconds: 60 * 60,
  });
  if (!rate.allowed) return CORS_SAFE;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }

  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) return new Response(null, { status: 400 });
  const payload = parsed.data;
  const event = payload.event as FunnelEvent;

  let customerId: string | null = null;
  if (TOKEN_EVENTS.has(payload.event)) {
    if (!payload.token || !isWellFormedCardToken(payload.token)) {
      return new Response(null, { status: 400 });
    }
    const rows = await getReadDb()
      .select({ id: customers.id, isTest: customers.isTest })
      .from(customers)
      .where(and(eq(customers.publicToken, payload.token), isNull(customers.deletedAt)))
      .limit(1);
    const customer = rows[0];
    // Unknown or test cards are silently dropped, never a user-visible error.
    if (!customer || customer.isTest) return CORS_SAFE;
    customerId = customer.id;
  }

  const props: FunnelProps = {
    attemptId: payload.attemptId,
    locale: payload.locale,
    source: payload.source,
    variant: payload.variant,
    field: payload.field,
    hasName: payload.hasName,
    durationMs: payload.durationMs,
    trigger: payload.trigger,
    platform: payload.platform,
    channel: payload.channel,
  };

  await writeFunnelEvent({ type: event, customerId, props });
  return CORS_SAFE;
}

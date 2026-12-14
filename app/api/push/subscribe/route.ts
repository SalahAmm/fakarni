import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import { customers, pushSubscriptions } from "@/lib/db/schema";
import { isWellFormedCardToken } from "@/lib/domain/codes";
import { checkRateLimit, clientIpFromHeaders } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Push consent + subscription registration.
 *
 * Consent is explicit: the pass reminder sheet only calls this from the
 * customer's tap (`consent: true`), so a subscription is never stored without
 * a recorded opt-in. The customer row keeps the evidence (`push_opt_in`,
 * `push_opt_in_at`, bumped `consent_version`, `consent_source = 'card'`).
 */
const subscribeSchema = z.object({
  token: z.string().regex(/^[A-Z0-9]{16}$/),
  consent: z.literal(true),
  subscription: z.object({
    endpoint: z.string().url().max(1000),
    keys: z.object({
      p256dh: z.string().min(20).max(200),
      auth: z.string().min(8).max(100),
    }),
  }),
});

export async function POST(request: Request) {
  const ip = clientIpFromHeaders(request.headers);
  const ipRate = await checkRateLimit({
    action: "push-subscribe",
    identity: ip,
    limit: 30,
    windowSeconds: 60 * 60,
    blockSeconds: 15 * 60,
  });
  if (!ipRate.allowed) return new Response(null, { status: 429 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = subscribeSchema.safeParse(body);
  if (!parsed.success || !isWellFormedCardToken(parsed.data.token)) {
    return new Response(null, { status: 400 });
  }
  const { token, subscription } = parsed.data;

  // Per-token limit: one card cannot be used to flood the subscription table
  // even from many IPs (the IP bucket above is per address only).
  const tokenRate = await checkRateLimit({
    action: "push-subscribe-token",
    identity: token,
    limit: 10,
    windowSeconds: 60 * 60,
    blockSeconds: 15 * 60,
  });
  if (!tokenRate.allowed) return new Response(null, { status: 429 });

  const rows = await getReadDb()
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.publicToken, token), isNull(customers.deletedAt)))
    .limit(1);
  const customer = rows[0];
  if (!customer) return new Response(null, { status: 404 });

  // A browser endpoint belongs to exactly one customer. Re-assigning it would
  // silently move another customer's pushes to a new device, so refuse loudly.
  const owned = await getReadDb()
    .select({ customerId: pushSubscriptions.customerId })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, subscription.endpoint))
    .limit(1);
  if (owned[0] && owned[0].customerId !== customer.id) {
    return Response.json({ ok: false, error: "endpoint_owned" }, { status: 409 });
  }

  const now = new Date();
  const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;

  await getWriteDb().transaction(async (tx) => {
    await tx
      .update(customers)
      .set({
        pushOptIn: true,
        pushOptInAt: now,
        consentSource: "card",
        consentVersion: sql`${customers.consentVersion} + 1`,
        updatedAt: now,
      })
      .where(and(eq(customers.id, customer.id), isNull(customers.deletedAt)));

    await tx
      .insert(pushSubscriptions)
      .values({
        customerId: customer.id,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        userAgent,
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: {
          customerId: customer.id,
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
          userAgent,
          failureCount: 0,
        },
      });
  });

  return Response.json({ ok: true });
}

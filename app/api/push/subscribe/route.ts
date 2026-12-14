import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import { customers, pushSubscriptions } from "@/lib/db/schema";
import { isWellFormedCardToken } from "@/lib/domain/codes";
import { checkRateLimit, clientIpFromHeaders } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const subscribeSchema = z.object({
  token: z.string().regex(/^[A-Z0-9]{16}$/),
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
  const rate = await checkRateLimit({
    action: "push-subscribe",
    identity: ip,
    limit: 30,
    windowSeconds: 60 * 60,
    blockSeconds: 15 * 60,
  });
  if (!rate.allowed) return new Response(null, { status: 429 });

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

  const rows = await getReadDb()
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.publicToken, parsed.data.token), isNull(customers.deletedAt)))
    .limit(1);
  const customer = rows[0];
  if (!customer) return new Response(null, { status: 404 });

  const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;
  await getWriteDb()
    .insert(pushSubscriptions)
    .values({
      customerId: customer.id,
      endpoint: parsed.data.subscription.endpoint,
      p256dh: parsed.data.subscription.keys.p256dh,
      auth: parsed.data.subscription.keys.auth,
      userAgent,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: {
        customerId: customer.id,
        p256dh: parsed.data.subscription.keys.p256dh,
        auth: parsed.data.subscription.keys.auth,
        userAgent,
        failureCount: 0,
      },
    });

  await getWriteDb()
    .update(customers)
    .set({ pushOptIn: true, pushOptInAt: new Date(), updatedAt: new Date() })
    .where(eq(customers.id, customer.id));

  return Response.json({ ok: true });
}

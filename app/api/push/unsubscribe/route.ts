import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import { customers, pushSubscriptions } from "@/lib/db/schema";
import { checkRateLimit, clientIpFromHeaders } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z.object({
  token: z.string().regex(/^[A-Z0-9]{16}$/),
  endpoint: z.string().url().max(1000),
});

export async function POST(request: Request) {
  const rate = await checkRateLimit({
    action: "push-unsubscribe",
    identity: clientIpFromHeaders(request.headers),
    limit: 30,
    windowSeconds: 60 * 60,
  });
  if (!rate.allowed) return new Response(null, { status: 429 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return new Response(null, { status: 400 });

  const rows = await getReadDb()
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.publicToken, parsed.data.token), isNull(customers.deletedAt)))
    .limit(1);
  const customer = rows[0];
  if (!customer) return new Response(null, { status: 404 });

  const now = new Date();
  await getWriteDb().transaction(async (tx) => {
    await tx
      .update(customers)
      .set({
        pushOptIn: false,
        consentSource: "card",
        consentVersion: sql`${customers.consentVersion} + 1`,
        updatedAt: now,
      })
      .where(eq(customers.id, customer.id));

    await tx
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.customerId, customer.id),
          eq(pushSubscriptions.endpoint, parsed.data.endpoint),
        ),
      );
  });
  return Response.json({ ok: true });
}

import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import { customers, events } from "@/lib/db/schema";
import { isWellFormedCardToken } from "@/lib/domain/codes";
import { checkRateLimit, clientIpFromHeaders } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * PWA install attribution.
 *
 * The customer card reports once the app is actually installed (an accepted
 * `beforeinstallprompt` or the iOS "Add to Home Screen" `appinstalled` event).
 * The card token identifies the customer; the platform and the offering surface
 * (`claim_success` | `pass`) come from the pass island. This is first-party
 * analytics only: it never grants consent and never changes messaging
 * preferences, and `customers.is_test` rows stay out of the funnel while still
 * recording their install state.
 */
const schema = z.object({
  token: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{16}$/),
  platform: z.enum(["ios", "android", "desktop", "in-app"]),
  trigger: z.enum(["claim_success", "pass"]).optional(),
});

export async function POST(request: Request) {
  const rate = await checkRateLimit({
    action: "install-report",
    identity: clientIpFromHeaders(request.headers),
    limit: 10,
    windowSeconds: 60 * 60,
    blockSeconds: 60 * 60,
  });
  if (!rate.allowed) return new Response(null, { status: 429 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success || !isWellFormedCardToken(parsed.data.token)) {
    return new Response(null, { status: 400 });
  }

  const rows = await getReadDb()
    .select({ id: customers.id, isTest: customers.isTest })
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
        // First install instant is the meaningful one; platform is refreshed
        // when the same card later opens from another device platform.
        installedAt: sql`coalesce(${customers.installedAt}, ${now.toISOString()}::timestamptz)`,
        installPlatform: parsed.data.platform,
        updatedAt: now,
      })
      .where(and(eq(customers.id, customer.id), isNull(customers.deletedAt)));

    // Test rows never enter the funnel (ADR 0011), but their install state is
    // still recorded above so the onboarding demo card behaves like a card.
    if (!customer.isTest) {
      await tx.insert(events).values({
        type: "install",
        customerId: customer.id,
        meta: {
          v: 1,
          platform: parsed.data.platform,
          trigger: parsed.data.trigger ?? null,
        },
      });
    }
  });

  return Response.json({ ok: true });
}

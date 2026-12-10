import { z } from "zod";

import { getWriteDb } from "@/lib/db/write";
import { events } from "@/lib/db/schema";
import { checkRateLimit, clientIpFromHeaders } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z.object({
  type: z.enum([
    "product_view",
    "whatsapp_click",
    "claim",
    "push_enabled",
    "poster_print",
    "card_view",
  ]),
  productId: z.string().uuid().optional(),
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const rate = await checkRateLimit({
    action: "event",
    identity: clientIpFromHeaders(request.headers),
    limit: 120,
    windowSeconds: 60 * 60,
  });
  if (!rate.allowed) return new Response(null, { status: 204 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 204 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return new Response(null, { status: 204 });
  const productId =
    parsed.data.productId && UUID_RE.test(parsed.data.productId)
      ? parsed.data.productId
      : null;

  try {
    await getWriteDb().insert(events).values({
      type: parsed.data.type,
      productId,
    });
  } catch {
    // Events are best-effort and must never break the customer flow.
  }
  return new Response(null, { status: 204 });
}

import { getValidAdminSettings } from "@/lib/auth/guard";
import { getWriteDb } from "@/lib/db/write";
import { outcomeSchema, recordOutcomeInTx } from "@/lib/outcomes/record";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Offline-outbox sync target. The owner phone queues outcome taps while
 * offline; on reconnect it replays them here with their idempotency keys.
 * Same guard + same write core as the Server Action — a replayed key is a
 * no-op, so a lost response can never double-record.
 */
export async function POST(request: Request) {
  const settings = await getValidAdminSettings();
  if (!settings) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const parsed = outcomeSchema.safeParse(body);
  if (!parsed.success || !parsed.data.idempotencyKey) {
    return Response.json({ ok: false, error: "invalid_outcome" }, { status: 400 });
  }

  try {
    await getWriteDb().transaction(async (tx) => {
      await recordOutcomeInTx(tx, parsed.data);
    });
  } catch (error) {
    console.error("offline outcome sync failed", error);
    return Response.json({ ok: false, error: "sync_failed" }, { status: 500 });
  }

  return Response.json({ ok: true });
}

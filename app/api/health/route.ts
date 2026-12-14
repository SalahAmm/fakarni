import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

type HealthBody = {
  ok: boolean;
  service: "fakarni";
  db: boolean;
  schema: boolean;
};

function healthResponse(body: HealthBody, status: number): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

// Readiness probe: one round trip that proves the database answers *and* the
// schema the owner surface needs is present. It must never leak the error or
// the connection string; the JSON body only carries booleans.
export async function GET() {
  try {
    const result = await getReadDb().execute<{
      has_outcomes: boolean;
      has_promises: boolean;
      has_reminders: boolean;
      has_outbox: boolean;
    }>(
      sql`select
        to_regclass('public.outcomes') is not null as has_outcomes,
        to_regclass('public.promises') is not null as has_promises,
        to_regclass('public.reminder_plans') is not null as has_reminders,
        to_regclass('public.whatsapp_outbox') is not null as has_outbox`,
    );
    const row = result.rows[0];
    const schemaReady =
      row?.has_outcomes === true &&
      row?.has_promises === true &&
      row?.has_reminders === true &&
      row?.has_outbox === true;

    if (!schemaReady) {
      return healthResponse({ ok: false, service: "fakarni", db: true, schema: false }, 503);
    }

    return healthResponse({ ok: true, service: "fakarni", db: true, schema: true }, 200);
  } catch {
    // Unreachable DB, missing DATABASE_URL, timeout, TLS failure: all 503.
    // Do not echo the driver error (it can contain host/connection details).
    return healthResponse({ ok: false, service: "fakarni", db: false, schema: false }, 503);
  }
}

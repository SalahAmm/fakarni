import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

// A readiness probe must answer while the platform still has budget: an
// unreachable Neon endpoint should produce a fast 503, not a hung function.
const PROBE_TIMEOUT_MS = 5_000;

type HealthBody = {
  ok: boolean;
  service: "fakarni";
  db: boolean;
  schema: boolean;
};

function healthResponse(body: HealthBody, status: number): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("health probe timed out")), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Readiness = the database answers *and* every table the v2.1 owner surface,
// the 48h loop and the observability writer need exists. Missing tables mean a
// migration did not run (or ran against a different branch); the route reports
// `schema: false` and the caller gets 503. The body never names a table, never
// echoes a driver error and never includes the connection string.
async function schemaIsReady(): Promise<boolean> {
  const result = await getReadDb().execute<{
    has_outcomes: boolean;
    has_promises: boolean;
    has_reminders: boolean;
    has_outbox: boolean;
    has_staff: boolean;
    has_message_deliveries: boolean;
    has_system_errors: boolean;
  }>(
    sql`select
      to_regclass('public.outcomes') is not null as has_outcomes,
      to_regclass('public.promises') is not null as has_promises,
      to_regclass('public.reminder_plans') is not null as has_reminders,
      to_regclass('public.whatsapp_outbox') is not null as has_outbox,
      to_regclass('public.staff') is not null as has_staff,
      to_regclass('public.message_deliveries') is not null as has_message_deliveries,
      to_regclass('public.system_errors') is not null as has_system_errors`,
  );

  const row = result.rows[0];
  return (
    row?.has_outcomes === true &&
    row?.has_promises === true &&
    row?.has_reminders === true &&
    row?.has_outbox === true &&
    row?.has_staff === true &&
    row?.has_message_deliveries === true &&
    row?.has_system_errors === true
  );
}

// Readiness probe for the uptime workflow (.github/workflows/uptime.yml) and the
// operator runbook. It must never leak the error or the connection string; the
// JSON body only carries booleans.
export async function GET() {
  try {
    const schemaReady = await withTimeout(schemaIsReady(), PROBE_TIMEOUT_MS);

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

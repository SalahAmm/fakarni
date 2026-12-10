import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    await getReadDb().execute(sql`SELECT 1`);
    return Response.json({ ok: true, service: "fakarni" });
  } catch {
    return Response.json({ ok: false, service: "fakarni" }, { status: 503 });
  }
}

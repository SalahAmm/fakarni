import { getCronSecret, safeEqual } from "@/lib/env";
import { runAutomation } from "@/lib/automation/cron";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

async function handle(request: Request) {
  const secret = getCronSecret();
  if (!secret) {
    return Response.json({ ok: false, error: "cron_not_configured" }, { status: 503 });
  }
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!safeEqual(token, secret)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  const result = await runAutomation();
  // `locked` means another worker owns the lease; that is a healthy tick, not a
  // failure, so the scheduler must see 200 or it will retry-storm.
  const status = result.ok || result.locked ? 200 : 500;
  return Response.json(result, { status });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}

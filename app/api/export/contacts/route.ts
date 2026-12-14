import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";

import { writeAudit } from "@/lib/auth/audit";
import { getShopContext } from "@/lib/auth/guard";
import { can, isStaffRole, type StaffRole } from "@/lib/auth/roles";
import { getReadDb } from "@/lib/db/read";
import { checkRateLimit, clientIpFromHeaders } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

/**
 * `GET /api/export/contacts` — the full visitor CSV.
 *
 * Manager+ (D2 §1 and D5 §9 list «Poster / new / export» under manager; the
 * capability is `visitors.export` in `lib/auth/roles.ts`). Deletion stays
 * owner-only (`data.delete`); this route is the read/export capability only.
 *
 * The role check is server-side and authoritative: the URL is guessable, so a
 * counter session must get 403, never a file. Every successful export writes an
 * `audit_log` row with the real acting staff id (ADR 0010) — counts only, no
 * customer name/phone in the meta — and is rate limited per staff+IP. If the
 * audit row cannot be written the export fails closed: a PII dump must never be
 * untraceable.
 *
 * Test rows are never exportable (`customers.is_test = false`), matching the
 * queue/metrics/campaign exclusion rule; the in-app bulk export filters them too.
 *
 * Browser downloads go through `/shop/export/contacts` (same handler): the
 * `fakarni_shop` cookie is scoped to `/shop`, so this `/api` URL never receives
 * a staff session from a browser and answers 401. Keep both paths working for
 * tests/bookmarks; there is still one implementation.
 */
export async function GET() {
  const context = await getShopContext();
  if (!context) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const role: StaffRole = isStaffRole(context.staff.role) ? context.staff.role : "counter";
  if (!can(role, "visitors.export")) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const requestHeaders = await headers();
  const rate = await checkRateLimit({
    action: "contacts-export",
    identity: `${context.staff.id}:${clientIpFromHeaders(requestHeaders)}`,
    limit: 10,
    windowSeconds: 60 * 60,
    blockSeconds: 15 * 60,
  });
  if (!rate.allowed) {
    return new NextResponse("Too Many Requests", {
      status: 429,
      headers: { "retry-after": String(rate.retryAfterSeconds) },
    });
  }

  const result = await getReadDb().execute(sql`
    SELECT c.name, c.phone, c.locale, c.whatsapp_opt_in, c.stage,
           c.created_at,
           v.code AS voucher_code, v.title_ar, v.title_fr,
           v.expires_at, v.used_at,
           (SELECT o.kind FROM outcomes o
            WHERE o.customer_id = c.id AND o.reverted_at IS NULL
            ORDER BY o.created_at DESC LIMIT 1) AS last_outcome
    FROM customers c
    LEFT JOIN LATERAL (
      SELECT * FROM vouchers WHERE customer_id = c.id ORDER BY issued_at DESC LIMIT 1
    ) v ON true
    WHERE c.deleted_at IS NULL AND c.is_test = false
    ORDER BY c.created_at DESC
  `);
  const rows = result.rows as Array<Record<string, unknown>>;

  const audited = await writeAudit({
    action: "visitors.exported",
    entity: "customer",
    actorStaffId: context.staff.id,
    meta: { format: "csv", scope: "all", count: rows.length, role },
  });
  if (!audited) {
    return new NextResponse("Export failed", { status: 500 });
  }

  const header = [
    "name",
    "phone",
    "locale",
    "whatsapp_opt_in",
    "stage",
    "created_at",
    "voucher_code",
    "voucher_title",
    "voucher_expires_at",
    "voucher_used_at",
    "last_outcome",
  ];

  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.name,
        row.phone,
        row.locale,
        row.whatsapp_opt_in,
        row.stage,
        row.created_at,
        row.voucher_code,
        row.title_ar ?? row.title_fr,
        row.expires_at,
        row.used_at,
        row.last_outcome,
      ]
        .map(csvCell)
        .join(","),
    );
  }

  return new NextResponse(`\uFEFF${lines.join("\r\n")}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="fakarni-visitors-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}

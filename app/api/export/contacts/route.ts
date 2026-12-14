import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";

import { getValidAdminSettings } from "@/lib/auth/guard";
import { getReadDb } from "@/lib/db/read";

export const dynamic = "force-dynamic";

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function GET() {
  const admin = await getValidAdminSettings();
  if (!admin) {
    return new NextResponse("Unauthorized", { status: 401 });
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
    WHERE c.deleted_at IS NULL
    ORDER BY c.created_at DESC
  `);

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
  for (const row of result.rows as Array<Record<string, unknown>>) {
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

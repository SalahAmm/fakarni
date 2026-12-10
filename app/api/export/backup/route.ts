import { getValidAdminSettings } from "@/lib/auth/guard";
import { getReadDb } from "@/lib/db/read";
import {
  categories,
  customers,
  pointsLedger,
  products,
  productVariants,
  purchases,
  referrals,
  settings,
  vouchers,
} from "@/lib/db/schema";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const current = await getValidAdminSettings();
  if (!current) return new Response("Unauthorized", { status: 401 });
  const db = getReadDb();

  const [
    settingsRow,
    categoryRows,
    productRows,
    variantRows,
    customerRows,
    voucherRows,
    purchaseRows,
    ledgerRows,
    referralRows,
  ] = await Promise.all([
    db.select().from(settings).limit(1),
    db.select().from(categories),
    db.select().from(products),
    db.select().from(productVariants),
    db.select().from(customers),
    db.select().from(vouchers),
    db.select().from(purchases),
    db.select().from(pointsLedger),
    db.select().from(referrals),
  ]);

  const rawSettings = settingsRow[0];
  const safeSettings = rawSettings
    ? (() => {
        const { pinHash: _pinHash, pinVersion: _pinVersion, sessionVersion: _sessionVersion, ...safe } = rawSettings;
        return safe;
      })()
    : null;

  const payload = {
    exportedAt: new Date().toISOString(),
    version: 1,
    settings: safeSettings,
    categories: categoryRows,
    products: productRows,
    variants: variantRows,
    customers: customerRows,
    vouchers: voucherRows,
    purchases: purchaseRows,
    pointsLedger: ledgerRows,
    referrals: referralRows,
  };
  const filename = `fakarni-backup-${new Date().toISOString().slice(0, 10)}.json`;
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

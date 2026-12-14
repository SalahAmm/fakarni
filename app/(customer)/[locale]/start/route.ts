import { redirect } from "next/navigation";

import { readCustomerSession } from "@/lib/auth/session";
import { getCustomerByToken } from "@/lib/db/queries/customers";
import { getSettingsRow } from "@/lib/db/queries/public";
import { defaultLocale, isLocale } from "@/lib/domain/locales";

export const dynamic = "force-dynamic";

/**
 * Customer entry point (ADR 0008): `/start` is customer-only.
 *
 * It never resolves to an owner screen. A device holding a legacy owner cookie
 * is still a customer here — the owner app starts at `/shop`, whose PIN wall
 * owns that session. If the shop is not configured yet, setup lives in the shop
 * app, so send the visitor there.
 *
 * The pass is opened only when an **active** voucher exists (D1 §8): an expired
 * or used card would bounce straight back to `/claim`, so `/start` answers with
 * the claim screen instead of a loop.
 *
 * Redirects are relative (`redirect()`), never `new URL(..., request.origin)`:
 * an absolute redirect would leak the deployment origin (localhost in dev,
 * Vercel preview host in staging) into the response `Location`.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string }> },
) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;

  const settings = await getSettingsRow();
  if (!settings) redirect("/shop/setup");

  const customer = await readCustomerSession();
  if (customer) {
    const card = await getCustomerByToken(customer.cardToken);
    const active = card?.vouchers.some((voucher) => voucher.state === "active");
    if (active) redirect(`/${locale}/card/${customer.cardToken}`);
  }

  redirect(`/${locale}/claim`);
}

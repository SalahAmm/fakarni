import { NextResponse } from "next/server";

import { readAdminSession, readCustomerSession } from "@/lib/auth/session";
import { getSettingsRow } from "@/lib/db/queries/public";
import { defaultLocale, isLocale } from "@/lib/domain/locales";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ locale: string }> },
) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const origin = new URL(request.url).origin;

  const settings = await getSettingsRow();
  if (!settings) {
    return NextResponse.redirect(new URL(`/${locale}/setup`, origin));
  }

  const admin = await readAdminSession();
  if (admin) {
    return NextResponse.redirect(new URL(`/${locale}/admin`, origin));
  }

  const customer = await readCustomerSession();
  if (customer) {
    return NextResponse.redirect(
      new URL(`/${locale}/card/${customer.cardToken}`, origin),
    );
  }

  return NextResponse.redirect(new URL(`/${locale}/claim`, origin));
}

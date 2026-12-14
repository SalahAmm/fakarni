import type { Metadata } from "next";
import Link from "next/link";

import { CardScanner } from "@/components/admin/card-scanner";
import { CounterCustomer, type CounterCustomerData } from "@/components/admin/counter-customer";
import { requireAdmin } from "@/lib/auth/guard";
import { getCustomerByPhone, getCustomerByToken } from "@/lib/db/queries/customers";
import { getCustomerOutcomes } from "@/lib/db/queries/today";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { displayCustomerName } from "@/lib/domain/customer-name";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { getOwnerCopy } from "@/lib/i18n/owner";

export const metadata: Metadata = { title: "Scanner", robots: { index: false } };

export default async function ScanPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string; phone?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  await requireAdmin(locale);
  const { token, phone } = await searchParams;

  let customer: CounterCustomerData | null = null;
  let lookupError: string | null = null;

  if (token) {
    const found = await getCustomerByToken(token);
    if (found) {
      const outcomes = await getCustomerOutcomes(found.id);
      customer = {
        id: found.id,
        name: displayCustomerName(found.name, locale),
        phone: found.phone,
        token: found.publicToken,
        stage: found.stage,
        createdAt: found.createdAt,
        vouchers: found.vouchers.map((voucher) => ({
          code: voucher.code,
          title: voucher.title[locale],
          expiresAt: voucher.expiresAt,
          usedAt: voucher.usedAt,
        })),
        outcomes: outcomes.map((outcome) => ({
          kind: outcome.kind,
          createdAt: new Date(outcome.created_at).toISOString(),
        })),
      };
    } else {
      lookupError = copy.scan.notFound;
    }
  } else if (phone) {
    const normalized = normalizeAlgerianPhone(phone);
    if (!normalized) {
      lookupError = copy.errors.invalid_phone;
    } else {
      const found = await getCustomerByPhone(normalized);
      if (found) {
        const outcomes = await getCustomerOutcomes(found.id);
        customer = {
          id: found.id,
          name: displayCustomerName(found.name, locale),
          phone: found.phone,
          token: found.publicToken,
          stage: found.stage === "buyer" ? "buyer" : "visitor",
          createdAt: found.createdAt.toISOString(),
          vouchers: found.vouchers.map((voucher) => ({
            code: voucher.code,
            title: locale === "ar" ? voucher.titleAr : voucher.titleFr,
            expiresAt: voucher.expiresAt.toISOString(),
            usedAt: voucher.usedAt?.toISOString() ?? null,
          })),
          outcomes: outcomes.map((outcome) => ({
            kind: outcome.kind,
            createdAt: new Date(outcome.created_at).toISOString(),
          })),
        };
      } else {
        lookupError = copy.scan.notFound;
      }
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{copy.scan.title}</h1>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{copy.scan.hint}</p>
        </div>
        {customer ? (
          <Link href={`/${locale}/admin/scan`} className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground active:bg-secondary">
            {copy.scan.scanAnother}
          </Link>
        ) : null}
      </div>

      {lookupError ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive-foreground" role="alert">
          {lookupError}
        </p>
      ) : null}

      {customer ? (
        <CounterCustomer locale={locale} customer={customer} />
      ) : (
        <CardScanner
          locale={locale}
          copy={{
            cameraTitle: copy.scan.title,
            cameraHint: copy.scan.hint,
            startCamera: copy.scan.start,
            stopCamera: copy.scan.stop,
            cameraDenied: copy.scan.denied,
            invalidQr: copy.scan.invalid,
            manualTitle: copy.scan.manual,
            manualPlaceholder: "05 55 12 34 56",
            search: copy.scan.search,
            searching: copy.common.loading,
          }}
        />
      )}
    </div>
  );
}

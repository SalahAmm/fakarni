import type { Metadata } from "next";
import Link from "next/link";

import { CardScanner } from "@/components/admin/card-scanner";
import { CustomerPanel, type PanelCustomer, type PanelVoucher } from "@/components/admin/customer-panel";
import { requireAdmin } from "@/lib/auth/guard";
import { getCustomerByPhone, getCustomerByToken } from "@/lib/db/queries/customers";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { voucherState } from "@/lib/domain/vouchers";
import { getDictionary } from "@/lib/i18n";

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
  const dict = getDictionary(locale);
  await requireAdmin(locale);
  const { token, phone } = await searchParams;

  let customer: PanelCustomer | null = null;
  let lookupError: string | null = null;

  if (token) {
    const found = await getCustomerByToken(token);
    if (found) {
      customer = {
        id: found.id,
        publicToken: found.publicToken,
        name: found.name,
        phone: found.phone,
        locale: found.locale,
        stage: found.stage,
        points: found.points,
        createdAt: found.createdAt,
        vouchers: found.vouchers.map((voucher) => ({
          id: voucher.id,
          code: voucher.code,
          title: voucher.title,
          expiresAt: voucher.expiresAt,
          state: voucher.state,
        })),
      };
    } else {
      lookupError = dict.admin.scan.notFound;
    }
  } else if (phone) {
    const normalized = normalizeAlgerianPhone(phone);
    if (!normalized) {
      lookupError = dict.errors.invalid_phone;
    } else {
      const found = await getCustomerByPhone(normalized);
      if (found) {
        const vouchers: PanelVoucher[] = found.vouchers.map((voucher) => ({
          id: voucher.id,
          code: voucher.code,
          title: { ar: voucher.titleAr, fr: voucher.titleFr },
          expiresAt: voucher.expiresAt.toISOString(),
          state: voucherState(voucher),
        }));
        customer = {
          id: found.id,
          publicToken: found.publicToken,
          name: found.name,
          phone: found.phone,
          locale: found.locale === "fr" ? "fr" : "ar",
          stage: found.stage === "buyer" ? "buyer" : "visitor",
          points: found.points,
          createdAt: found.createdAt.toISOString(),
          vouchers,
        };
      } else {
        lookupError = dict.admin.scan.notFound;
      }
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {dict.admin.scan.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{dict.admin.scan.cameraHint}</p>
        </div>
        {customer ? (
          <Link
            href={`/${locale}/admin/scan`}
            className="inline-flex h-10 items-center rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-accent"
          >
            {dict.admin.scan.search}
          </Link>
        ) : null}
      </div>

      {lookupError ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive-foreground" role="alert">
          {lookupError}
        </p>
      ) : null}

      {customer ? (
        <CustomerPanel
          locale={locale}
          customer={customer}
          dict={dict}
          idempotencyKey={crypto.randomUUID()}
        />
      ) : (
        <CardScanner
          locale={locale}
          copy={{
            cameraTitle: dict.admin.scan.cameraTitle,
            cameraHint: dict.admin.scan.cameraHint,
            startCamera: dict.admin.scan.startCamera,
            stopCamera: dict.admin.scan.stopCamera,
            cameraDenied: dict.admin.scan.cameraDenied,
            invalidQr: dict.admin.scan.invalidQr,
            manualTitle: dict.admin.scan.manualTitle,
            manualPlaceholder: dict.admin.scan.manualPlaceholder,
            search: dict.admin.scan.search,
            searching: dict.admin.scan.searching,
          }}
        />
      )}
    </div>
  );
}

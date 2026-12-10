import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { CustomerPanel, type PanelCustomer, type PanelVoucher } from "@/components/admin/customer-panel";
import { requireAdmin } from "@/lib/auth/guard";
import {
  getCustomerById,
  getCustomerLedger,
  getCustomerPurchases,
} from "@/lib/db/queries/customers";
import { deleteCustomerAction, saveCustomerNotesAction } from "@/lib/actions/purchases";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatDzd } from "@/lib/domain/money";
import { formatDateTime } from "@/lib/domain/time";
import { voucherState } from "@/lib/domain/vouchers";
import { getDictionary } from "@/lib/i18n";
import { publicInputClass } from "@/lib/ui/public-styles";

export const metadata: Metadata = { title: "Fiche client", robots: { index: false } };

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale: rawLocale, id } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  await requireAdmin(locale);
  const customer = await getCustomerById(id);
  if (!customer) notFound();
  const [purchases, ledger] = await Promise.all([
    getCustomerPurchases(id),
    getCustomerLedger(id),
  ]);

  const vouchers: PanelVoucher[] = customer.vouchers.map((voucher) => ({
    id: voucher.id,
    code: voucher.code,
    title: { ar: voucher.titleAr, fr: voucher.titleFr },
    expiresAt: voucher.expiresAt.toISOString(),
    state: voucherState(voucher),
  }));
  const panel: PanelCustomer = {
    id: customer.id,
    publicToken: customer.publicToken,
    name: customer.name,
    phone: customer.phone,
    locale: customer.locale === "fr" ? "fr" : "ar",
    stage: customer.stage === "buyer" ? "buyer" : "visitor",
    points: customer.points,
    createdAt: customer.createdAt.toISOString(),
    vouchers,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/${locale}/admin/customers`} className="text-sm font-medium text-muted-foreground hover:text-foreground">
          {dict.admin.customers.backToList}
        </Link>
      </div>

      <CustomerPanel locale={locale} customer={panel} dict={dict} idempotencyKey={crypto.randomUUID()} />

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="text-sm font-bold text-foreground">{dict.admin.customers.purchases}</h2>
          {purchases.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">{dict.admin.customers.empty}</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {purchases.map((purchase) => (
                <li key={purchase.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <span className="text-muted-foreground">{formatDateTime(purchase.createdAt, locale)}</span>
                  <span className="font-semibold tabular text-foreground">{formatDzd(purchase.totalDa, locale)}</span>
                  <span className="text-muted-foreground">{formatDzd(purchase.paidDa, locale)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="text-sm font-bold text-foreground">{dict.admin.customers.ledger}</h2>
          {ledger.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">{dict.admin.customers.empty}</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {ledger.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <span className="text-muted-foreground">{entry.reason} · {formatDateTime(entry.createdAt, locale, { dateStyle: "short" })}</span>
                  <span className={`font-semibold tabular ${entry.delta >= 0 ? "text-success-foreground" : "text-destructive-foreground"}`}>
                    {entry.delta > 0 ? "+" : ""}{entry.delta}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="grid gap-3 sm:grid-cols-2">
        <form action={saveCustomerNotesAction} className="space-y-2 rounded-2xl border border-border bg-card p-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="customerId" value={customer.id} />
          <h2 className="text-sm font-bold text-foreground">{dict.admin.customers.notes}</h2>
          <textarea name="notes" defaultValue={customer.notes ?? ""} rows={4} className={`${publicInputClass} h-auto py-2`} />
          <button type="submit" className="inline-flex h-10 items-center rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground">
            {dict.admin.customers.saveNotes}
          </button>
        </form>

        <form action={deleteCustomerAction} className="space-y-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="customerId" value={customer.id} />
          <h2 className="text-sm font-bold text-destructive-foreground">{dict.admin.customers.delete}</h2>
          <p className="text-xs leading-5 text-muted-foreground">{dict.admin.customers.deleteConfirm}</p>
          <ConfirmSubmit
            message={dict.admin.customers.deleteConfirm}
            className="inline-flex h-10 items-center rounded-xl bg-destructive px-3 text-xs font-semibold text-white"
          >
            {dict.admin.customers.delete}
          </ConfirmSubmit>
        </form>
      </section>
    </div>
  );
}

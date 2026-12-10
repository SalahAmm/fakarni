import Link from "next/link";
import { ExternalLink, Gift, MessageCircle, RefreshCw } from "lucide-react";

import {
  AdjustPointsForm,
  PurchaseForm,
  RedeemPointsForm,
  VoucherSummary,
  type PanelCopy,
  type PanelVoucher,
} from "@/components/admin/customer-forms";

export type { PanelVoucher };
import {
  grantVoucherAction,
  rotateCardTokenAction,
} from "@/lib/actions/purchases";
import type { Locale } from "@/lib/domain/locales";
import { formatDateTime } from "@/lib/domain/time";
import { formatPoints } from "@/lib/domain/money";
import { whatsappHref } from "@/lib/domain/whatsapp";
import type { Dictionary } from "@/lib/i18n";
import {
  publicInputClass,
  publicLabelClass,
  publicSecondaryButtonClass,
} from "@/lib/ui/public-styles";

export type PanelCustomer = {
  id: string;
  publicToken: string;
  name: string;
  phone: string;
  locale: Locale;
  stage: "visitor" | "buyer";
  points: number;
  createdAt: string;
  vouchers: PanelVoucher[];
};

export function customerPanelCopy(locale: Locale, dict: Dictionary): PanelCopy {
  return {
    purchaseTitle: dict.admin.scan.purchaseTitle,
    total: dict.admin.scan.total,
    paid: dict.admin.scan.paid,
    note: dict.admin.scan.note,
    notePlaceholder: dict.admin.scan.notePlaceholder,
    useVoucher: dict.admin.scan.useVoucher,
    submitPurchase: dict.admin.scan.submitPurchase,
    purchaseDone: dict.admin.scan.purchaseDone,
    redeemTitle: dict.admin.scan.redeemTitle,
    redeemPoints: dict.admin.scan.redeemPoints,
    redeemNote: dict.admin.scan.redeemNote,
    redeemSubmit: dict.admin.scan.redeemSubmit,
    adjustTitle: dict.admin.scan.adjustTitle,
    adjustDelta: dict.admin.scan.adjustDelta,
    adjustReason: dict.admin.scan.adjustReason,
    adjustSubmit: dict.admin.scan.adjustSubmit,
    activeVouchers: dict.admin.scan.activeVouchers,
    noVoucher: dict.admin.scan.noVoucher,
    errors: dict.errors,
  };
}

export function CustomerPanel({
  locale,
  customer,
  dict,
  idempotencyKey,
}: {
  locale: Locale;
  customer: PanelCustomer;
  dict: Dictionary;
  idempotencyKey: string;
}) {
  const copy = customerPanelCopy(locale, dict);
  const message = `${dict.admin.scan.customer}: ${customer.name} — ${customer.phone}`;
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">{dict.admin.scan.customer}</p>
            <h2 className="mt-0.5 text-2xl font-bold text-foreground">{customer.name}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground" dir="ltr">{customer.phone}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${customer.stage === "buyer" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
              {customer.stage === "buyer" ? dict.admin.scan.buyer : dict.admin.scan.visitor}
            </span>
            <span className="rounded-full bg-brand/10 px-2.5 py-1 text-[11px] font-bold text-brand">
              {formatPoints(customer.points, locale)}
            </span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href={whatsappHref(customer.phone, message)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent"
          >
            <MessageCircle className="size-3.5" aria-hidden="true" />
            {dict.admin.scan.whatsapp}
          </a>
          <Link
            href={`/${locale}/card/${customer.publicToken}`}
            target="_blank"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            {dict.admin.scan.openCard}
          </Link>
          <Link
            href={`/${locale}/admin/customers/${customer.id}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent"
          >
            {dict.admin.customers.detailTitle}
          </Link>
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">
          {dict.admin.customers.joined}: {formatDateTime(customer.createdAt, locale, { dateStyle: "medium" })}
        </p>
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        <PurchaseForm
          locale={locale}
          customerId={customer.id}
          idempotencyKey={idempotencyKey}
          vouchers={customer.vouchers}
          copy={copy}
        />
        <VoucherSummary locale={locale} vouchers={customer.vouchers} copy={copy} />
        <RedeemPointsForm locale={locale} customerId={customer.id} copy={copy} />
        <AdjustPointsForm locale={locale} customerId={customer.id} copy={copy} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <form action={grantVoucherAction} className="space-y-2 rounded-2xl border border-border bg-card p-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="customerId" value={customer.id} />
          <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Gift className="size-4 text-brand" aria-hidden="true" />
            {dict.admin.scan.manualVoucherTitle}
          </h3>
          <div>
            <label className={publicLabelClass} htmlFor={`gift-title-${customer.id}`}>{dict.admin.scan.manualVoucherTitleField}</label>
            <input id={`gift-title-${customer.id}`} name="title" required maxLength={80} className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor={`gift-days-${customer.id}`}>{dict.admin.scan.manualVoucherDays}</label>
            <input id={`gift-days-${customer.id}`} name="days" type="number" min={1} max={365} defaultValue={14} className={publicInputClass} />
          </div>
          <button type="submit" className={`${publicSecondaryButtonClass} w-full`}>
            {dict.admin.scan.manualVoucherSubmit}
          </button>
        </form>

        <form action={rotateCardTokenAction} className="space-y-2 rounded-2xl border border-border bg-card p-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="customerId" value={customer.id} />
          <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
            <RefreshCw className="size-4 text-brand" aria-hidden="true" />
            {dict.admin.scan.rotateToken}
          </h3>
          <p className="text-xs leading-5 text-muted-foreground">{dict.admin.scan.rotateConfirm}</p>
          <button type="submit" className={`${publicSecondaryButtonClass} w-full`}>
            {dict.admin.scan.rotateToken}
          </button>
        </form>
      </div>
    </div>
  );
}

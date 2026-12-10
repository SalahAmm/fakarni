"use client";

import { useActionState } from "react";

import {
  adjustPointsAction,
  logPurchaseAction,
  redeemPointsAction,
  type PointsState,
  type PurchaseState,
} from "@/lib/actions/purchases";
import type { Locale } from "@/lib/domain/locales";
import { formatDzd, formatPoints } from "@/lib/domain/money";
import { formatDateTime } from "@/lib/domain/time";
import {
  publicInputClass,
  publicLabelClass,
  publicPrimaryButtonClass,
  publicSecondaryButtonClass,
  publicErrorClass,
} from "@/lib/ui/public-styles";

export type PanelVoucher = {
  id: string;
  code: string;
  title: { ar: string; fr: string };
  expiresAt: string;
  state: "active" | "used" | "expired";
};

export type PanelCopy = {
  purchaseTitle: string;
  total: string;
  paid: string;
  note: string;
  notePlaceholder: string;
  useVoucher: string;
  submitPurchase: string;
  purchaseDone: string;
  redeemTitle: string;
  redeemPoints: string;
  redeemNote: string;
  redeemSubmit: string;
  adjustTitle: string;
  adjustDelta: string;
  adjustReason: string;
  adjustSubmit: string;
  activeVouchers: string;
  noVoucher: string;
  errors: Record<string, string>;
};

function Alert({ code, copy }: { code?: string; copy: PanelCopy }) {
  if (!code) return null;
  return (
    <p className={publicErrorClass} role="alert">
      {copy.errors[code] ?? code}
    </p>
  );
}

export function PurchaseForm({
  locale,
  customerId,
  idempotencyKey,
  vouchers,
  copy,
}: {
  locale: Locale;
  customerId: string;
  idempotencyKey: string;
  vouchers: PanelVoucher[];
  copy: PanelCopy;
}) {
  const active = vouchers.filter((voucher) => voucher.state === "active");
  const [state, action, pending] = useActionState<PurchaseState, FormData>(
    logPurchaseAction,
    {},
  );

  return (
    <form action={action} className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="customerId" value={customerId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <h3 className="text-sm font-bold text-foreground">{copy.purchaseTitle}</h3>
      <Alert code={state.error} copy={copy} />
      {state.success ? (
        <p className="rounded-xl border border-success/30 bg-success/5 px-3 py-2 text-xs leading-5 text-success-foreground">
          {copy.purchaseDone} · {formatPoints(state.pointsEarned ?? 0, locale)} · {formatPoints(state.newBalance ?? 0, locale)}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={publicLabelClass} htmlFor={`total-${customerId}`}>{copy.total}</label>
          <input id={`total-${customerId}`} name="total" type="text" inputMode="numeric" required dir="ltr" className={`${publicInputClass} text-left`} />
        </div>
        <div>
          <label className={publicLabelClass} htmlFor={`paid-${customerId}`}>{copy.paid}</label>
          <input id={`paid-${customerId}`} name="paid" type="text" inputMode="numeric" dir="ltr" className={`${publicInputClass} text-left`} />
        </div>
      </div>
      <div>
        <label className={publicLabelClass} htmlFor={`note-${customerId}`}>{copy.note}</label>
        <input id={`note-${customerId}`} name="note" maxLength={200} placeholder={copy.notePlaceholder} className={publicInputClass} />
      </div>
      {active.length > 0 ? (
        <div>
          <label className={publicLabelClass} htmlFor={`voucher-${customerId}`}>{copy.useVoucher}</label>
          <select id={`voucher-${customerId}`} name="voucherId" className={publicInputClass} defaultValue="">
            <option value="">—</option>
            {active.map((voucher) => (
              <option key={voucher.id} value={voucher.id}>
                {voucher.title[locale]} · {voucher.code} · {formatDateTime(voucher.expiresAt, locale, { dateStyle: "short" })}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">{copy.noVoucher}</p>
      )}
      <button type="submit" disabled={pending} className={`${publicPrimaryButtonClass} w-full`}>
        {copy.submitPurchase}
      </button>
    </form>
  );
}

export function RedeemPointsForm({
  locale,
  customerId,
  copy,
}: {
  locale: Locale;
  customerId: string;
  copy: PanelCopy;
}) {
  const [state, action, pending] = useActionState<PointsState, FormData>(
    redeemPointsAction,
    {},
  );
  return (
    <form action={action} className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="customerId" value={customerId} />
      <h3 className="text-sm font-bold text-foreground">{copy.redeemTitle}</h3>
      <Alert code={state.error} copy={copy} />
      {state.success ? (
        <p className="text-xs font-medium text-success-foreground">
          {formatPoints(state.balance ?? 0, locale)}
        </p>
      ) : null}
      <div>
        <label className={publicLabelClass} htmlFor={`points-${customerId}`}>{copy.redeemPoints}</label>
        <input id={`points-${customerId}`} name="points" type="number" min={1} required className={publicInputClass} />
      </div>
      <div>
        <label className={publicLabelClass} htmlFor={`redeem-note-${customerId}`}>{copy.redeemNote}</label>
        <input id={`redeem-note-${customerId}`} name="note" maxLength={120} className={publicInputClass} />
      </div>
      <button type="submit" disabled={pending} className={`${publicSecondaryButtonClass} w-full`}>
        {copy.redeemSubmit}
      </button>
    </form>
  );
}

export function AdjustPointsForm({
  locale,
  customerId,
  copy,
}: {
  locale: Locale;
  customerId: string;
  copy: PanelCopy;
}) {
  const [state, action, pending] = useActionState<PointsState, FormData>(
    adjustPointsAction,
    {},
  );
  return (
    <form action={action} className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="customerId" value={customerId} />
      <h3 className="text-sm font-bold text-foreground">{copy.adjustTitle}</h3>
      <Alert code={state.error} copy={copy} />
      <div>
        <label className={publicLabelClass} htmlFor={`delta-${customerId}`}>{copy.adjustDelta}</label>
        <input id={`delta-${customerId}`} name="delta" type="number" required className={publicInputClass} />
      </div>
      <div>
        <label className={publicLabelClass} htmlFor={`reason-${customerId}`}>{copy.adjustReason}</label>
        <input id={`reason-${customerId}`} name="reason" maxLength={120} className={publicInputClass} />
      </div>
      <button type="submit" disabled={pending} className={`${publicSecondaryButtonClass} w-full`}>
        {copy.adjustSubmit}
      </button>
    </form>
  );
}

export function VoucherSummary({
  locale,
  vouchers,
  copy,
}: {
  locale: Locale;
  vouchers: PanelVoucher[];
  copy: PanelCopy;
}) {
  const active = vouchers.filter((voucher) => voucher.state === "active");
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <h3 className="text-sm font-bold text-foreground">{copy.activeVouchers}</h3>
      {active.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">{copy.noVoucher}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {active.map((voucher) => (
            <li key={voucher.id} className="rounded-lg bg-muted/60 px-3 py-2 text-xs">
              <p className="font-semibold text-foreground">{voucher.title[locale]}</p>
              <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{voucher.code} · {formatDateTime(voucher.expiresAt, locale, { dateStyle: "short" })}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export { formatDzd };

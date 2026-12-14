import { QrCode } from "lucide-react";

/**
 * Compact order summary for the one-screen claim (D1 §3).
 *
 * Gift + no-payment-today badge, gift name, validity row and one QR line. No
 * clock time here: the absolute expiry belongs to the pass, not to the order.
 * All strings are approved copy (`claim.summary*`, `pass.qrCaption`); the gift
 * name is shop data. Height stays inside the 96/112 px budget at 320/390.
 */
export function ClaimSummary({
  labels,
  giftName,
  qrMessage,
}: {
  labels: {
    title: string;
    price: string;
    validityLabel: string;
    validity: string;
  };
  giftName: string;
  qrMessage: string;
}) {
  return (
    <section
      aria-label={labels.title}
      className="mt-4 overflow-hidden rounded-[20px] bg-card"
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-2.5">
        <p className="min-w-0 truncate text-footnote text-muted-foreground">
          <span>{labels.title}</span>
          <span aria-hidden="true"> · </span>
          <span className="font-semibold text-foreground">{giftName}</span>
        </p>
        <span className="shrink-0 rounded-full bg-success-soft px-2.5 py-0.5 text-caption font-semibold text-success-foreground">
          {labels.price}
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 border-t border-separator px-4 py-1.5">
        <span className="shrink-0 text-footnote text-muted-foreground">
          {labels.validityLabel}
        </span>
        <span className="min-w-0 truncate text-footnote font-medium text-foreground">
          {labels.validity}
        </span>
      </div>
      <p className="flex items-center gap-2 px-4 pb-2 text-caption leading-5 text-muted-foreground">
        <QrCode className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 truncate">{qrMessage}</span>
      </p>
    </section>
  );
}

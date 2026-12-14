"use client";

import { useState } from "react";
import { PenLine } from "lucide-react";

import { OutcomeGrid } from "@/components/owner/outcome-grid";
import { WhatsappConfirm } from "@/components/owner/whatsapp-confirm";
import { Sheet } from "@/components/system/sheet";
import type { Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

/** The one customer to act on right now: why, then two taps. */
export function TodayNextUp({
  locale,
  customerId,
  name,
  phone,
  whatsappOptIn,
  giftLine,
  reason,
  message,
  variantLabel,
  giftActive,
}: {
  locale: Locale;
  customerId: string;
  name: string;
  phone: string;
  whatsappOptIn: boolean;
  giftLine: string | null;
  reason: string;
  message: string;
  variantLabel: string;
  giftActive: boolean;
}) {
  const copy = getCopy(locale);
  const [recordOpen, setRecordOpen] = useState(false);

  return (
    <>
      <section className="rounded-[20px] bg-card p-4 shadow-[0_1px_0_var(--separator)]">
        <div className="flex items-center justify-between gap-2">
          <p className="text-caption font-semibold tracking-wide text-muted-foreground uppercase">
            {copy.today.nextLabel}
          </p>
          <span className="inline-flex max-w-[65%] items-center truncate rounded-full bg-brand-soft px-2.5 py-1 text-caption font-semibold text-brand-soft-foreground">
            {reason}
          </span>
        </div>
        <h2 className="mt-2 truncate text-title-2 font-semibold text-foreground">{name}</h2>
        <p className="mt-0.5 text-footnote text-muted-foreground" dir="ltr">
          {phone}
        </p>
        {giftLine ? (
          <p className="mt-1 line-clamp-2 text-callout text-foreground/80">{giftLine}</p>
        ) : null}
        <div className="mt-3 flex items-stretch gap-2">
          <div className="min-w-0 flex-1">
            <WhatsappConfirm
              locale={locale}
              customerId={customerId}
              name={name}
              phone={phone}
              whatsappOptIn={whatsappOptIn}
              message={message}
              variantLabel={variantLabel}
            />
          </div>
          <button
            type="button"
            onClick={() => setRecordOpen(true)}
            className="inline-flex h-14 shrink-0 items-center justify-center gap-1.5 rounded-[14px] border border-separator bg-card px-3 text-footnote font-semibold text-foreground active:bg-overlay-press"
          >
            <PenLine className="size-4" aria-hidden="true" strokeWidth={1.8} />
            {copy.today.action.record}
          </button>
        </div>
      </section>

      <Sheet
        open={recordOpen}
        onOpenChange={setRecordOpen}
        title={name}
        description={phone}
        footer={
          <button
            type="button"
            onClick={() => setRecordOpen(false)}
            className="inline-flex h-12 w-full items-center justify-center rounded-[14px] bg-fill text-callout font-semibold text-foreground active:bg-overlay-press"
          >
            {copy.common.close}
          </button>
        }
      >
        <OutcomeGrid
          locale={locale}
          customerId={customerId}
          name={name}
          giftActive={giftActive}
        />
      </Sheet>
    </>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Trash2 } from "lucide-react";

import { deleteVisitorAction } from "@/app/[locale]/admin/(protected)/actions";
import { OutcomeGrid } from "@/components/owner/outcome-grid";
import { WhatsappConfirm } from "@/components/owner/whatsapp-confirm";
import { Sheet } from "@/components/system/sheet";
import type { Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatDate, hoursBetween } from "@/lib/domain/time";
import { formatHours, getCopy } from "@/lib/i18n/v2";

export type VisitorSheetCustomer = {
  customerId: string;
  publicToken: string;
  name: string;
  phone: string;
  createdAt: string;
  stage: "visitor" | "buyer";
  whatsappOptIn: boolean;
  voucherTitle: string | null;
  expiresAt: string | null;
  usedAt: string | null;
  lastOutcome: string | null;
  lastOutcomeAt: string | null;
  note: string | null;
};

const OUTCOME_LABEL_KEYS = ["gift_used", "returned", "bought", "lost"] as const;

/**
 * The visitor fiche, opened from a `?visitor=` URL segment.
 *
 * The page is a server component, so the sheet renders with server data and
 * closing it navigates back to the same list URL without the segment. Writes
 * (outcomes, delete) call the owner actions and refresh the route.
 */
export function VisitorSheet({
  locale,
  customer,
  shopName,
  message,
  closeHref,
}: {
  locale: Locale;
  customer: VisitorSheetCustomer;
  shopName: string;
  message: string;
  closeHref: string;
}) {
  const copy = getCopy(locale);
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  const now = new Date();
  const hoursLeft = customer.expiresAt ? hoursBetween(now, customer.expiresAt) : null;
  const giftActive = Boolean(
    customer.expiresAt && !customer.usedAt && (hoursLeft ?? 0) > 0,
  );
  const giftStatus = customer.usedAt
    ? copy.sheet.giftUsed
    : hoursLeft !== null && hoursLeft <= 0
      ? copy.sheet.giftExpired
      : hoursLeft !== null
        ? copy.sheet.giftRemaining.replace(
            "{hours}",
            formatHours(locale, Math.max(1, hoursLeft)),
          )
        : null;

  const outcomeLabels: Record<string, string | undefined> = {
    gift_used: copy.outcome.gift,
    returned: copy.outcome.returned,
    bought: copy.outcome.bought,
    lost: copy.outcome.lost,
  };
  const lastOutcomeLabel =
    customer.lastOutcome &&
    (OUTCOME_LABEL_KEYS as readonly string[]).includes(customer.lastOutcome)
      ? outcomeLabels[customer.lastOutcome]
      : undefined;
  const lastOutcomeLine =
    lastOutcomeLabel && customer.lastOutcomeAt
      ? `${lastOutcomeLabel} · ${formatDate(customer.lastOutcomeAt, locale, {
          day: "numeric",
          month: "short",
        })}`
      : null;

  const close = () => {
    setOpen(false);
    startTransition(() => router.push(closeHref));
  };

  const remove = () => {
    startTransition(async () => {
      await deleteVisitorAction({ locale, customerId: customer.customerId });
      setConfirmDelete(false);
      setOpen(false);
      router.push(closeHref);
      router.refresh();
    });
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      title={customer.name}
      description={
        <>
          <span dir="ltr">{formatAlgerianPhoneLocal(customer.phone)}</span>
          <span aria-hidden="true"> · </span>
          <span>{formatDate(customer.createdAt, locale)}</span>
        </>
      }
      footer={
        confirmDelete ? (
          <div className="space-y-2">
            <p className="text-callout font-medium text-foreground">
              {copy.sheet.deleteConfirm}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={remove}
                disabled={pending}
                className="inline-flex h-12 flex-1 items-center justify-center rounded-[10px] bg-destructive text-footnote font-semibold text-destructive-foreground active:opacity-90 disabled:opacity-60"
              >
                {copy.queue.confirmYes}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={pending}
                className="inline-flex h-12 flex-1 items-center justify-center rounded-[10px] bg-card text-footnote font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
              >
                {copy.queue.confirmNo}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={close}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-[14px] bg-fill text-callout font-semibold text-foreground active:bg-overlay-press"
            >
              {copy.sheet.close}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label={copy.sheet.delete}
              className="inline-flex size-12 shrink-0 items-center justify-center rounded-[14px] border border-destructive/30 text-destructive active:bg-destructive/10"
            >
              <Trash2 className="size-5" aria-hidden="true" strokeWidth={1.8} />
            </button>
          </div>
        )
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {customer.stage === "buyer" ? (
            <span className="inline-flex h-6 items-center rounded-full bg-brand-soft px-2 text-caption font-semibold text-brand-soft-foreground">
              {copy.today.reason.buyer}
            </span>
          ) : null}
          {lastOutcomeLine ? (
            <span className="inline-flex h-6 items-center rounded-full bg-success-soft px-2 text-caption font-semibold text-success">
              {copy.sheet.lastOutcome} · {lastOutcomeLine}
            </span>
          ) : null}
        </div>

        {customer.voucherTitle ? (
          <section
            aria-label={copy.sheet.gift}
            className="rounded-[14px] bg-fill px-3 py-2.5"
          >
            <p className="text-caption font-semibold text-muted-foreground">
              {copy.sheet.gift}
            </p>
            <p className="mt-0.5 text-body font-semibold text-foreground">
              {customer.voucherTitle}
            </p>
            {giftStatus ? (
              <p className="mt-0.5 text-footnote text-muted-foreground">{giftStatus}</p>
            ) : null}
          </section>
        ) : null}

        {customer.note ? (
          <section aria-label={copy.sheet.note} className="rounded-[14px] bg-card">
            <p className="text-caption font-semibold text-muted-foreground">
              {copy.sheet.note}
            </p>
            <p className="mt-0.5 text-callout text-foreground">{customer.note}</p>
          </section>
        ) : null}

        <WhatsappConfirm
          locale={locale}
          customerId={customer.customerId}
          name={customer.name}
          phone={customer.phone}
          whatsappOptIn={customer.whatsappOptIn}
          message={message}
          variantLabel={copy.queue.variant.followUp}
        />

        <section aria-label={copy.outcome.saved}>
          <OutcomeGrid
            locale={locale}
            customerId={customer.customerId}
            name={customer.name}
            giftActive={giftActive}
          />
        </section>

        <a
          href={`/${locale}/card/${customer.publicToken}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border border-separator bg-card text-callout font-semibold text-foreground active:bg-overlay-press"
        >
          <ExternalLink className="size-4" aria-hidden="true" strokeWidth={1.8} />
          {copy.sheet.openCard}
        </a>
        <p className="text-center text-caption text-muted-foreground">
          {shopName}
        </p>
      </div>
    </Sheet>
  );
}

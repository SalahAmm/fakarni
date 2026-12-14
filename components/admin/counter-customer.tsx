"use client";

import { useEffect, useState, useTransition } from "react";
import { ExternalLink, Gift, MessageCircle } from "lucide-react";

import { toast } from "sonner";

import { markOutcomeAction, undoOutcomeAction, deleteCustomerAction } from "@/lib/actions/outcomes";
import type { Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatDateTime, remainingHoursLabel } from "@/lib/domain/time";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getOwnerCopy } from "@/lib/i18n/owner";
import { enqueueOutcome, flushOutbox, type OutboxItem } from "@/lib/outcomes/outbox";

export type CounterVoucher = {
  code: string;
  title: string;
  expiresAt: string;
  usedAt: string | null;
};

export type CounterCustomerData = {
  id: string;
  name: string;
  phone: string;
  token: string;
  stage: "visitor" | "buyer";
  createdAt: string;
  vouchers: CounterVoucher[];
  outcomes: Array<{ kind: string; createdAt: string }>;
};

export function CounterCustomer({
  locale,
  customer,
}: {
  locale: Locale;
  customer: CounterCustomerData;
}) {
  const copy = getOwnerCopy(locale);
  const [pending, startTransition] = useTransition();
  const [waConfirm, setWaConfirm] = useState(false);
  const [queuedNotice, setQueuedNotice] = useState(false);

  useEffect(() => {
    const flush = () => {
      void flushOutbox();
    };
    flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, []);
  const outcomeLabel = (kind: string) =>
    ({
      contacted: copy.scan.contacted,
      returned: copy.scan.returned,
      bought: copy.scan.bought,
      lost: copy.scan.lost,
      gift_used: copy.scan.useGift,
    })[kind] ?? kind;
  const active = customer.vouchers.find((voucher) => !voucher.usedAt) ?? customer.vouchers[0] ?? null;
  const message =
    locale === "ar"
      ? `سلام ${customer.name}، معاك ${copy.poster.shop}. هديتك محجوزة. تحب تجي تختار؟`
      : `Bonjour ${customer.name}, ${copy.poster.shop} ici. Votre cadeau est réservé. Souhaitez-vous passer ?`;

  const send = (kind: "contacted" | "gift_used" | "returned" | "bought" | "lost") => {
    if (
      (kind === "bought" || kind === "lost") &&
      !window.confirm(
        locale === "ar"
          ? "هذا القرار نهائي. تأكد؟"
          : "Cette décision est définitive. Confirmer ?",
      )
    ) {
      return;
    }
    const idempotencyKey = crypto.randomUUID();
    const payload: OutboxItem = { idempotencyKey, customerId: customer.id, kind, note: "", locale };
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueueOutcome(payload);
      setQueuedNotice(true);
      return;
    }
    const data = new FormData();
    data.set("locale", locale);
    data.set("customerId", customer.id);
    data.set("kind", kind);
    data.set("idempotencyKey", idempotencyKey);
    startTransition(async () => {
      try {
        const res = await markOutcomeAction(data);
        if (res?.outcomeId) {
          const outcomeId = res.outcomeId;
          toast.success(copy.today.outcomeSaved, {
            action: {
              label: copy.today.undo,
              onClick: async () => {
                const undoData = new FormData();
                undoData.set("locale", locale);
                undoData.set("outcomeId", outcomeId);
                await undoOutcomeAction(undoData);
              },
            },
          });
        }
      } catch {
        enqueueOutcome(payload);
        setQueuedNotice(true);
      }
    });
  };

  return (
    <div className="space-y-3">
      <section className="sheet-shadow rounded-[20px] border border-border bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {copy.scan.customer}
            </p>
            <h2 className="mt-0.5 text-xl font-semibold text-foreground">{customer.name}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground" dir="ltr">{formatAlgerianPhoneLocal(customer.phone)}</p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${customer.stage === "buyer" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
            {customer.stage === "buyer" ? copy.card.buyer : copy.card.visitor}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <a
            href={whatsappHref(customer.phone, message)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setWaConfirm(true)}
            className="pressable inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            {copy.scan.whatsapp}
          </a>
          {waConfirm ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-medium leading-5 text-foreground">
                {locale === "ar" ? "بعتّ الرسالة؟" : "Message envoyé ?"}
              </span>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setWaConfirm(false);
                  send("contacted");
                }}
                className="pressable inline-flex h-11 items-center rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground disabled:opacity-60"
              >
                {copy.scan.contacted}
              </button>
              <button
                type="button"
                onClick={() => setWaConfirm(false)}
                className="pressable inline-flex h-11 items-center rounded-full border border-border bg-card px-4 text-[13px] font-semibold text-foreground"
              >
                {locale === "ar" ? "لا بعد" : "Pas encore"}
              </button>
            </span>
          ) : null}
          <a
            href={`/${locale}/card/${customer.token}`}
            target="_blank"
            rel="noopener noreferrer"
            className="pressable inline-flex h-11 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-[13px] font-semibold text-foreground"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            {copy.scan.openCard}
          </a>
        </div>
      </section>

      <section className="sheet-shadow rounded-[20px] border border-border bg-card p-4">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Gift className="size-4 text-brand" aria-hidden="true" />
          {copy.scan.gift}
        </p>
        {active ? (
          <div className="mt-2 rounded-[14px] bg-muted p-3">
            <p className="text-sm font-semibold text-foreground">{active.title}</p>
            <p className="mt-1 font-mono text-[11px] text-muted-foreground">{active.code}</p>
            <p className="mt-1 text-xs font-medium text-foreground/75">
              {active.usedAt
                ? copy.scan.used
                : remainingHoursLabel(active.expiresAt, locale)}
            </p>
          </div>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">{copy.today.noVoucher}</p>
        )}
        {queuedNotice ? (
          <p role="status" className="mt-3 rounded-[14px] bg-muted px-3.5 py-2.5 text-[12px] leading-5 text-muted-foreground">
            {locale === "ar"
              ? "تسجل بلا شبكة — يتبعت وحده كي ترجع الشبكة."
              : "Enregistré hors ligne — envoyé dès le retour du réseau."}
          </p>
        ) : null}
        <div className="mt-3 flex flex-col divide-y divide-border overflow-hidden rounded-[14px] border border-border">
          <button type="button" onClick={() => send("gift_used")} disabled={pending} className="pressable inline-flex h-14 items-center justify-start px-4 text-[15px] font-semibold text-stamp disabled:opacity-60">
            {copy.scan.useGift}
          </button>
          <button type="button" onClick={() => send("returned")} disabled={pending} className="pressable inline-flex h-14 items-center justify-start px-4 text-[15px] font-semibold text-success-foreground disabled:opacity-60">
            {copy.scan.returned}
          </button>
          <button type="button" onClick={() => send("bought")} disabled={pending} className="pressable inline-flex h-14 items-center justify-start px-4 text-[15px] font-semibold text-primary disabled:opacity-60">
            {copy.scan.bought}
          </button>
          <button type="button" onClick={() => send("lost")} disabled={pending} className="pressable inline-flex h-14 items-center justify-start px-4 text-[15px] font-medium text-muted-foreground disabled:opacity-60">
            {copy.scan.lost}
          </button>
        </div>
      </section>

      <section className="sheet-shadow rounded-[20px] border border-border bg-card p-4">
        <p className="text-xs font-semibold text-foreground">{copy.scan.outcomes}</p>
        {customer.outcomes.length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">{copy.scan.noOutcomes}</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {customer.outcomes.map((outcome, index) => (
              <li key={`${outcome.kind}-${outcome.createdAt}-${index}`} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                <span className="font-medium text-foreground">{outcomeLabel(outcome.kind)}</span>
                <span className="text-muted-foreground">{formatDateTime(outcome.createdAt, locale, { dateStyle: "short" })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form
        action={deleteCustomerAction}
        onSubmit={(event) => {
          if (!window.confirm(locale === "ar" ? "تحذف هذا الزائر نهائياً من التطبيق؟" : "Supprimer définitivement ce visiteur de l’app ?")) {
            event.preventDefault();
          }
        }}
      >
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="customerId" value={customer.id} />
        <button type="submit" className="mx-auto block h-10 px-2 text-[12px] text-stamp underline decoration-1 underline-offset-2">
          {locale === "ar" ? "حذف الزائر" : "Supprimer le visiteur"}
        </button>
      </form>
    </div>
  );
}

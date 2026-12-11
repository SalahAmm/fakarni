"use client";

import { useTransition } from "react";
import { ExternalLink, Gift, MessageCircle } from "lucide-react";

import { markOutcomeAction, deleteCustomerAction } from "@/lib/actions/outcomes";
import type { Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatDateTime, remainingHoursLabel } from "@/lib/domain/time";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getOwnerCopy } from "@/lib/i18n/owner";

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
    const data = new FormData();
    data.set("locale", locale);
    data.set("customerId", customer.id);
    data.set("kind", kind);
    startTransition(async () => {
      await markOutcomeAction(data);
    });
  };

  return (
    <div className="space-y-3">
      <section className="rounded-[4px] border border-border bg-card p-4">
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
            onClick={() => send("contacted")}
            className="inline-flex h-10 items-center gap-1.5 rounded-none bg-tape px-3 text-xs font-semibold text-primary-foreground active:scale-[0.99]"
          >
            <MessageCircle className="size-3.5" aria-hidden="true" />
            {copy.scan.whatsapp}
          </a>
          <a
            href={`/${locale}/card/${customer.token}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-1.5 rounded-none border border-border bg-background px-3 text-xs font-semibold text-foreground active:bg-secondary"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            {copy.scan.openCard}
          </a>
        </div>
      </section>

      <section className="rounded-[4px] border border-border bg-card p-4">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Gift className="size-4 text-brand" aria-hidden="true" />
          {copy.scan.gift}
        </p>
        {active ? (
          <div className="mt-2 rounded-none bg-muted/60 p-3">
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
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => send("gift_used")} disabled={pending} className="inline-flex h-11 items-center justify-center rounded-none border border-stamp bg-transparent text-xs font-semibold text-stamp active:bg-stamp/5 disabled:opacity-60">
            {copy.scan.useGift}
          </button>
          <button type="button" onClick={() => send("returned")} disabled={pending} className="inline-flex h-11 items-center justify-center rounded-none border border-success/30 bg-success/5 text-xs font-semibold text-success-foreground active:bg-success/10 disabled:opacity-60">
            {copy.scan.returned}
          </button>
          <button type="button" onClick={() => send("bought")} disabled={pending} className="inline-flex h-11 items-center justify-center rounded-none bg-tape text-xs font-semibold text-primary-foreground active:scale-[0.99] disabled:opacity-60">
            {copy.scan.bought}
          </button>
          <button type="button" onClick={() => send("lost")} disabled={pending} className="inline-flex h-11 items-center justify-center rounded-none border border-border text-xs font-medium text-muted-foreground active:bg-secondary disabled:opacity-60">
            {copy.scan.lost}
          </button>
        </div>
      </section>

      <section className="rounded-[4px] border border-border bg-card p-4">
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

"use client";

import { useState, useTransition } from "react";
import { ChevronDown, MessageCircle } from "lucide-react";

import { markOutcomeAction } from "@/lib/actions/outcomes";
import type { Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getOwnerCopy } from "@/lib/i18n/owner";

export function TodayActions({
  locale,
  customerId,
  name,
  phone,
  customerLocale,
  consent,
  gift,
  expiresLabel,
}: {
  locale: Locale;
  customerId: string;
  name: string;
  phone: string;
  customerLocale: "ar" | "fr";
  consent: boolean;
  gift: string | null;
  expiresLabel: string | null;
}) {
  const copy = getOwnerCopy(locale);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  const message =
    customerLocale === "ar"
      ? `سلام ${name}، ${gift ?? "هديتك"} محجوزة${expiresLabel ? ` حتى ${expiresLabel}` : ""}. تحب تجي تختار؟`
      : `Bonjour ${name}, ${gift ?? "votre cadeau"} est réservé${expiresLabel ? ` jusqu’au ${expiresLabel}` : ""}. Souhaitez-vous passer choisir ?`;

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
    data.set("customerId", customerId);
    data.set("kind", kind);
    startTransition(async () => {
      await markOutcomeAction(data);
      setOpen(false);
    });
  };

  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-1">
        {consent ? (
          <button
            type="button"
            onClick={() => {
              const url = whatsappHref(phone, message);
              const opened = window.open(url, "_blank");
              if (opened) opened.opener = null;
              else window.location.href = url;
              send("contacted");
            }}
            disabled={pending}
            className="inline-flex h-11 items-center gap-1.5 rounded-none bg-tape px-2.5 text-[12px] font-semibold text-primary-foreground active:bg-tape/90 disabled:opacity-60"
          >
            <MessageCircle className="size-3.5" aria-hidden="true" />
            {copy.today.whatsapp}
          </button>
        ) : (
          <span className="inline-flex h-11 items-center px-1 text-[11px] text-muted-foreground">
            {locale === "ar" ? "بلا إذن واتساب" : "Sans consentement WhatsApp"}
          </span>
        )}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="inline-flex h-11 items-center gap-1 rounded-none border border-foreground/20 px-2.5 text-[12px] font-semibold text-foreground active:bg-muted"
        >
          {locale === "ar" ? "سجّل النتيجة" : "Résultat"}
          <ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </div>
      {open ? (
        <div className="mt-1 grid grid-cols-2 gap-1 border-s-2 border-tape/30 ps-2">
          <button type="button" onClick={() => send("gift_used")} disabled={pending} className="inline-flex h-11 items-center justify-center rounded-none border border-stamp/40 text-[12px] font-semibold text-stamp active:bg-stamp/5 disabled:opacity-60">
            {copy.today.giftAction}
          </button>
          <button type="button" onClick={() => send("returned")} disabled={pending} className="inline-flex h-11 items-center justify-center rounded-none border border-success/30 text-[12px] font-semibold text-success-foreground active:bg-success/5 disabled:opacity-60">
            {copy.today.returnedAction}
          </button>
          <button type="button" onClick={() => send("bought")} disabled={pending} className="inline-flex h-11 items-center justify-center rounded-none border border-tape/30 text-[12px] font-semibold text-tape active:bg-tape/5 disabled:opacity-60">
            {copy.today.boughtAction}
          </button>
          <button type="button" onClick={() => send("lost")} disabled={pending} className="inline-flex h-11 items-center justify-center rounded-none text-[12px] font-medium text-muted-foreground active:bg-muted disabled:opacity-60">
            {copy.today.lostAction}
          </button>
        </div>
      ) : null}
    </div>
  );
}

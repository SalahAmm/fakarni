"use client";

import { useEffect, useState, useTransition } from "react";
import { ChevronDown, MessageCircle } from "lucide-react";

import { markOutcomeAction } from "@/lib/actions/outcomes";
import type { Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getOwnerCopy } from "@/lib/i18n/owner";
import {
  enqueueOutcome,
  flushOutbox,
  readOutbox,
  type OutboxItem,
} from "@/lib/outcomes/outbox";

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
  // WhatsApp is opened for the owner, never auto-recorded: "contacted" is
  // written only when the owner confirms the message actually went out.
  const [waConfirm, setWaConfirm] = useState(false);
  const [queuedNotice, setQueuedNotice] = useState(
    () => typeof window !== "undefined" && readOutbox().length > 0,
  );
  const outcomeTitle = locale === "ar" ? "سجّل النتيجة" : "Résultat";
  const closeLabel = locale === "ar" ? "إغلاق" : "Fermer";

  useEffect(() => {
    const flush = () => {
      void flushOutbox().then(() => {
        if (readOutbox().length === 0) setQueuedNotice(false);
      });
    };
    flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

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
    const idempotencyKey = crypto.randomUUID();
    const payload: OutboxItem = { idempotencyKey, customerId, kind, note: "", locale };
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueueOutcome(payload);
      setQueuedNotice(true);
      setOpen(false);
      return;
    }
    const data = new FormData();
    data.set("locale", locale);
    data.set("customerId", customerId);
    data.set("kind", kind);
    data.set("idempotencyKey", idempotencyKey);
    startTransition(async () => {
      try {
        await markOutcomeAction(data);
        setOpen(false);
      } catch {
        enqueueOutcome(payload);
        setQueuedNotice(true);
        setOpen(false);
      }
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
              setWaConfirm(true);
            }}
            disabled={pending}
            className="pressable inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground disabled:opacity-60"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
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
          className="pressable inline-flex h-11 items-center gap-1 rounded-full border border-border bg-card px-4 text-[13px] font-semibold text-foreground"
        >
          {outcomeTitle}
          <ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </div>
      {waConfirm ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-[14px] bg-muted px-3.5 py-3">
          <span className="text-[13px] font-medium leading-5 text-foreground">
            {locale === "ar" ? "بعتّ الرسالة؟" : "Message envoyé ?"}
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setWaConfirm(false);
                send("contacted");
              }}
              className="pressable inline-flex h-11 items-center rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground disabled:opacity-60"
            >
              {copy.today.contacted}
            </button>
            <button
              type="button"
              onClick={() => setWaConfirm(false)}
              className="pressable inline-flex h-11 items-center rounded-full border border-border bg-card px-4 text-[13px] font-semibold text-foreground"
            >
              {locale === "ar" ? "لا بعد" : "Pas encore"}
            </button>
          </span>
        </div>
      ) : null}
      {queuedNotice ? (
        <p
          role="status"
          className="mt-2 rounded-[14px] bg-muted px-3.5 py-2.5 text-[12px] leading-5 text-muted-foreground"
        >
          {locale === "ar"
            ? "تسجل بلا شبكة — يتبعت وحده كي ترجع الشبكة."
            : "Enregistré hors ligne — envoyé dès le retour du réseau."}
        </p>
      ) : null}
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <button
            type="button"
            aria-label={closeLabel}
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-night/45"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={outcomeTitle}
            className="sheet-shadow relative z-10 w-full max-w-[480px] rounded-t-[26px] border border-border bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
          >
            <div className="grabber mx-auto mb-3" aria-hidden="true" />
            <h3 className="px-1 pb-2 text-[15px] font-semibold text-foreground">{outcomeTitle}</h3>
            <div className="flex flex-col divide-y divide-border overflow-hidden rounded-[20px] border border-border">
              <button type="button" autoFocus onClick={() => send("gift_used")} disabled={pending} className="pressable inline-flex h-14 items-center justify-start px-4 text-[15px] font-semibold text-stamp disabled:opacity-60">
                {copy.today.giftAction}
              </button>
              <button type="button" onClick={() => send("returned")} disabled={pending} className="pressable inline-flex h-14 items-center justify-start px-4 text-[15px] font-semibold text-success-foreground disabled:opacity-60">
                {copy.today.returnedAction}
              </button>
              <button type="button" onClick={() => send("bought")} disabled={pending} className="pressable inline-flex h-14 items-center justify-start px-4 text-[15px] font-semibold text-primary disabled:opacity-60">
                {copy.today.boughtAction}
              </button>
              <button type="button" onClick={() => send("lost")} disabled={pending} className="pressable inline-flex h-14 items-center justify-start px-4 text-[15px] font-medium text-muted-foreground disabled:opacity-60">
                {copy.today.lostAction}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

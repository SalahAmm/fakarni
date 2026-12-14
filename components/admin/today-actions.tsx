"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ChevronDown, MessageCircle } from "lucide-react";
import { toast } from "sonner";

import { markOutcomeAction, undoOutcomeAction } from "@/lib/actions/outcomes";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import type { Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getOwnerCopy } from "@/lib/i18n/owner";
import { enqueueOutcome, flushOutbox, readOutbox } from "@/lib/outcomes/outbox";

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
  const [open, setOpen] = useState(false);
  // WhatsApp is opened for the owner, never auto-recorded: "contacted" is
  // written only when the owner confirms the message actually went out.
  const [waConfirm, setWaConfirm] = useState(false);
  const [queuedNotice, setQueuedNotice] = useState(
    () => typeof window !== "undefined" && readOutbox().length > 0,
  );
  const outcomeTitle = locale === "ar" ? "سجّل النتيجة" : "Résultat";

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

  const outcomeMutation = useMutation({
    mutationFn: async (vars: { kind: string; idempotencyKey: string }) => {
      const data = new FormData();
      data.set("locale", locale);
      data.set("customerId", customerId);
      data.set("kind", vars.kind);
      data.set("idempotencyKey", vars.idempotencyKey);
      return markOutcomeAction(data);
    },
    onSuccess: (res) => {
      setOpen(false);
      if (res?.outcomeId) {
        const outcomeId = res.outcomeId;
        toast.success(copy.today.outcomeSaved, {
          action: {
            label: copy.today.undo,
            onClick: async () => {
              const data = new FormData();
              data.set("locale", locale);
              data.set("outcomeId", outcomeId);
              await undoOutcomeAction(data);
            },
          },
        });
      }
    },
    onError: (_error, vars) => {
      enqueueOutcome({
        idempotencyKey: vars.idempotencyKey,
        customerId,
        kind: vars.kind,
        note: "",
        locale,
      });
      setQueuedNotice(true);
      setOpen(false);
    },
  });
  const pending = outcomeMutation.isPending;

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
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueueOutcome({ idempotencyKey, customerId, kind, note: "", locale });
      setQueuedNotice(true);
      setOpen(false);
      return;
    }
    outcomeMutation.mutate({ kind, idempotencyKey });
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
      <Drawer open={open} onOpenChange={(next) => setOpen(next)}>
        <DrawerContent aria-label={outcomeTitle}>
          <DrawerTitle className="px-1 pb-2 text-[15px] font-semibold text-foreground">
            {outcomeTitle}
          </DrawerTitle>
          <div className="flex flex-col divide-y divide-border overflow-hidden rounded-[20px] border border-border">
            <button type="button" onClick={() => send("gift_used")} disabled={pending} className="pressable inline-flex h-14 items-center justify-start px-4 text-[15px] font-semibold text-stamp disabled:opacity-60">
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
        </DrawerContent>
      </Drawer>
    </div>
  );
}

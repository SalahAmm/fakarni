"use client";

import { useState, useTransition } from "react";
import { MessageCircle } from "lucide-react";

import { markOutcomeAction } from "@/lib/actions/outcomes";
import type { Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getCopy } from "@/lib/i18n/v2";

/**
 * One-tap WhatsApp with an honest confirmation.
 *
 * Opening WhatsApp writes nothing. Only «إيه» records `contacted`, so the
 * follow-up log can never claim a message that the owner did not send.
 */
export function WhatsappConfirm({
  locale,
  customerId,
  name,
  phone,
  whatsappOptIn,
  message,
  variantLabel,
  disabled = false,
  onRecorded,
}: {
  locale: Locale;
  customerId: string;
  name: string;
  phone: string;
  whatsappOptIn: boolean;
  message: string;
  variantLabel?: string;
  disabled?: boolean;
  onRecorded?: () => void;
}) {
  const copy = getCopy(locale);
  const [phase, setPhase] = useState<"idle" | "confirm" | "sent">("idle");
  const [pending, startTransition] = useTransition();

  if (!whatsappOptIn) {
    return (
      <p className="flex min-h-11 items-center text-footnote text-muted-foreground">
        {copy.queue.noConsent}
      </p>
    );
  }

  const open = () => {
    const url = whatsappHref(phone, message);
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (!opened) window.location.assign(url);
    setPhase("confirm");
  };

  const confirm = () => {
    const data = new FormData();
    data.set("locale", locale);
    data.set("customerId", customerId);
    data.set("kind", "contacted");
    startTransition(async () => {
      await markOutcomeAction(data);
      setPhase("sent");
      onRecorded?.();
    });
  };

  if (phase === "sent") {
    return (
      <p
        role="status"
        className="flex min-h-11 items-center text-callout font-medium text-success-foreground"
      >
        {copy.queue.sent}
      </p>
    );
  }

  if (phase === "confirm") {
    return (
      <div className="rounded-[14px] bg-fill p-3">
        <p className="text-callout font-medium text-foreground">
          {copy.queue.confirmQuestion.replace("{name}", name)}
        </p>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={confirm}
            disabled={pending}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] bg-primary text-footnote font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
          >
            {copy.queue.confirmYes}
          </button>
          <button
            type="button"
            onClick={() => setPhase("idle")}
            disabled={pending}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] bg-card text-footnote font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
          >
            {copy.queue.confirmNo}
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={open}
      disabled={disabled}
      aria-label={copy.common.aria.whatsapp}
      className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-primary px-4 text-body font-semibold text-primary-foreground transition-colors active:bg-primary-pressed disabled:pointer-events-none disabled:opacity-50"
    >
      <MessageCircle className="size-5" aria-hidden="true" strokeWidth={1.9} />
      <span className="truncate">{copy.today.action.whatsapp}</span>
      {variantLabel ? (
        <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-caption font-medium">
          {variantLabel}
        </span>
      ) : null}
    </button>
  );
}

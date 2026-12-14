"use client";

import { useState, useTransition } from "react";
import { MessageCircle } from "lucide-react";

import {
  claimWhatsappTaskAction,
  confirmWhatsappSentAction,
} from "@/lib/actions/reminders";
import type { Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getCopy } from "@/lib/i18n/v2";

type Phase = "idle" | "confirm" | "sent" | "error";

/**
 * One queued manual WhatsApp reminder from `whatsapp_outbox`.
 *
 * The claim is what makes the card safe on two phones: the server hands out a
 * ten-minute lease and the prefilled body, nothing is marked sent until the
 * owner confirms; «إيه» calls the confirmation action, which is idempotent.
 */
export function ReminderTask({
  locale,
  outboxId,
  name,
  phone,
  bodyText,
  onConfirmed,
}: {
  locale: Locale;
  outboxId: string;
  name: string;
  phone: string;
  bodyText: string | null;
  onConfirmed: () => void;
}) {
  const copy = getCopy(locale);
  const [phase, setPhase] = useState<Phase>("idle");
  const [pending, startTransition] = useTransition();

  const open = () => {
    startTransition(async () => {
      const result = await claimWhatsappTaskAction({ locale, outboxId });
      const href =
        result.ok
          ? result.whatsappHref
          : result.error === "already_claimed" && bodyText
            ? whatsappHref(phone, bodyText)
            : null;
      if (!href) {
        setPhase("error");
        return;
      }
      const opened = window.open(href, "_blank", "noopener,noreferrer");
      if (!opened) window.location.assign(href);
      setPhase("confirm");
    });
  };

  const confirm = () => {
    startTransition(async () => {
      const result = await confirmWhatsappSentAction({ locale, outboxId });
      if (!result.ok) {
        setPhase("error");
        return;
      }
      setPhase("sent");
      onConfirmed();
    });
  };

  return (
    <div className="space-y-2">
      {bodyText ? (
        <div className="rounded-[14px] bg-fill p-3">
          <p className="text-caption font-semibold text-muted-foreground">
            {copy.queue.segment.reminders}
          </p>
          <p className="mt-1 text-callout whitespace-pre-wrap text-foreground">
            {bodyText}
          </p>
          <p className="mt-2 text-caption text-muted-foreground">
            {copy.queue.remindersManual}
          </p>
        </div>
      ) : (
        <p className="text-footnote text-muted-foreground">
          {copy.queue.remindersUnavailable}
        </p>
      )}

      {phase === "sent" ? (
        <p
          role="status"
          className="flex min-h-11 items-center text-callout font-medium text-success"
        >
          {copy.queue.sent}
        </p>
      ) : phase === "confirm" ? (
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
      ) : (
        <button
          type="button"
          onClick={open}
          disabled={pending}
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-primary px-4 text-body font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
        >
          <MessageCircle className="size-5" aria-hidden="true" strokeWidth={1.9} />
          {copy.queue.whatsapp}
        </button>
      )}

      {phase === "error" ? (
        <div className="flex items-center gap-2" role="alert">
          <p className="min-w-0 flex-1 text-footnote font-medium text-destructive">
            {copy.queue.error}
          </p>
          <button
            type="button"
            onClick={() => setPhase("idle")}
            className="inline-flex h-11 items-center rounded-[10px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press"
          >
            {copy.common.retry}
          </button>
        </div>
      ) : null}
    </div>
  );
}

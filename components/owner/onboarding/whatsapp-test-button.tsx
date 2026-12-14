"use client";

import { useState, useTransition } from "react";
import { MessageCircle } from "lucide-react";

import { buttonVariants } from "@/components/system/button";
import { confirmWhatsappTestAction, startWhatsappTestAction } from "@/lib/actions/onboarding";
import type { Locale } from "@/lib/domain/locales";

/**
 * Step 4 island: the manual WhatsApp handoff + honest confirmation.
 *
 * Opening WhatsApp writes nothing. «إيه» writes the step marker; there is no
 * claim of delivery (manual mode, ADR 0009). A copy fallback keeps the test
 * usable when the popup/browser handoff fails, exactly like the queue's
 * `HandoffBar`.
 */
export function WhatsappTestButton({
  locale,
  variant,
  labels,
}: {
  locale: Locale;
  /** One primary per card: only the current step's CTA is filled. */
  variant: "primary" | "secondary";
  labels: {
    cta: string;
    open: string;
    copy: string;
    copied: string;
    confirm: string;
    yes: string;
    no: string;
    sent: string;
    error: string;
  };
}) {
  const [phase, setPhase] = useState<"idle" | "confirm" | "sent">("idle");
  const [href, setHref] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  const start = () => {
    setError(false);
    setCopied(false);
    startTransition(async () => {
      const result = await startWhatsappTestAction({ locale });
      if (!result.ok) {
        setError(true);
        return;
      }
      setHref(result.href);
      setMessage(result.message);
      setName(result.name);
      setPhase("confirm");
      // Best effort; the explicit link below is always available.
      window.open(result.href, "_blank", "noopener,noreferrer");
    });
  };

  const confirm = () => {
    setError(false);
    startTransition(async () => {
      const result = await confirmWhatsappTestAction({ locale });
      if (!result.ok) {
        setError(true);
        return;
      }
      setPhase("sent");
    });
  };

  const copy = async () => {
    if (!message) return;
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  };

  if (phase === "sent") {
    return (
      <p role="status" className="text-callout text-success-foreground font-medium">
        {labels.sent}
      </p>
    );
  }

  if (phase === "confirm") {
    return (
      <div className="bg-fill w-full rounded-[14px] p-3">
        <p className="text-callout text-foreground font-medium">
          {labels.confirm.replace("{name}", name)}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={confirm}
            disabled={pending}
            className={buttonVariants({ variant: "primary" })}
          >
            {labels.yes}
          </button>
          <button
            type="button"
            onClick={() => setPhase("idle")}
            disabled={pending}
            className={buttonVariants({ variant: "secondary" })}
          >
            {labels.no}
          </button>
          <button type="button" onClick={copy} className={buttonVariants({ variant: "ghost" })}>
            {copied ? labels.copied : labels.copy}
          </button>
        </div>
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-footnote text-primary mt-1 inline-flex min-h-11 items-center font-semibold"
          >
            {labels.open}
          </a>
        ) : null}
        {copyFailed && message ? (
          <textarea
            readOnly
            value={message}
            aria-label={labels.copy}
            rows={3}
            className="border-separator bg-card text-footnote text-foreground mt-2 w-full rounded-[10px] border p-2"
          />
        ) : null}
        {error ? (
          <p role="alert" className="text-footnote text-destructive mt-2">
            {labels.error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={start}
        disabled={pending}
        className={buttonVariants({ variant })}
      >
        <MessageCircle className="size-4" aria-hidden="true" strokeWidth={1.9} />
        {labels.cta}
      </button>
      {error ? (
        <p role="alert" className="text-footnote text-destructive w-full">
          {labels.error}
        </p>
      ) : null}
    </div>
  );
}

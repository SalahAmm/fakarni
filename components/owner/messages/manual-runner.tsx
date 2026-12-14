"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, SkipForward } from "lucide-react";

import {
  claimManualTaskAction,
  confirmManualSendAction,
  skipManualTaskAction,
} from "@/lib/actions/campaigns";
import type { Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { getShopCopy } from "@/lib/i18n/v2";

type Task = {
  deliveryId: string;
  campaignId: string;
  customerId: string;
  name: string;
  phone: string;
  bodyText: string;
  whatsappHref: string;
  remaining: number;
  position: number;
  total: number;
};

type Phase = "idle" | "task" | "confirm" | "done" | "error";

/**
 * Manual WhatsApp batch runner — one card at a time, never called bulk.
 *
 * The server hands out a 10-minute lease and the prefilled body; opening
 * WhatsApp writes nothing. Only «إيه» records `sent`, and a skip is stored with
 * its reason. The runner is capped at 20 by the engine (ADR 0009).
 */
export function ManualRunner({
  locale,
  campaignId = null,
  initialPending,
}: {
  locale: Locale;
  campaignId?: string | null;
  initialPending?: number;
}) {
  const copy = getShopCopy(locale);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [phase, setPhase] = useState<Phase>("idle");
  const [task, setTask] = useState<Task | null>(null);
  const [confirmed, setConfirmed] = useState(0);
  const [copied, setCopied] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const claimNext = useCallback(() => {
    startTransition(async () => {
      const result = await claimManualTaskAction({ campaignId });
      if (!result.ok) {
        setTask(null);
        if (result.error === "nothing_pending") {
          setPhase("done");
        } else {
          setError(
            result.error === "outside_window"
              ? copy.messages.timing.window
              : copy.messages.manual.error,
          );
          setPhase("error");
        }
        return;
      }
      const next: Task = {
        deliveryId: result.task.deliveryId,
        campaignId: result.task.campaignId,
        customerId: result.task.customerId,
        name: result.task.name,
        phone: result.task.phone,
        bodyText: result.task.bodyText,
        whatsappHref: result.task.whatsappHref,
        remaining: result.task.remaining,
        position: result.task.position,
        total: result.task.total,
      };
      setTask(next);
      setPhase("task");
      setCopied(false);
      setBlocked(false);
      setError(null);
    });
  }, [campaignId, copy.messages.manual.error, copy.messages.timing.window]);

  const openWhatsapp = () => {
    if (!task) return;
    const href =
      task.whatsappHref || whatsappHref(task.phone, task.bodyText);
    const opened = window.open(href, "_blank", "noopener,noreferrer");
    if (!opened) {
      setBlocked(true);
    }
    setPhase("confirm");
  };

  const copyBody = () => {
    if (!task) return;
    const body = task.bodyText;
    if (!body) return;
    void navigator.clipboard?.writeText(body).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };

  const confirm = () => {
    if (!task) return;
    startTransition(async () => {
      const result = await confirmManualSendAction({ deliveryId: task.deliveryId });
      if (!result.ok) {
        setError(copy.messages.manual.error);
        setPhase("error");
        return;
      }
      setConfirmed((value) => value + 1);
      router.refresh();
      claimNext();
    });
  };

  const skip = () => {
    if (!task) return;
    startTransition(async () => {
      const result = await skipManualTaskAction({
        deliveryId: task.deliveryId,
        reason: "owner_skipped",
      });
      if (!result.ok) {
        setError(copy.messages.manual.error);
        setPhase("error");
        return;
      }
      router.refresh();
      claimNext();
    });
  };

  if (phase === "done") {
    return (
      <section className="rounded-[20px] bg-card px-4 py-5 text-center">
        <p role="status" className="text-headline font-semibold text-foreground">
          {copy.messages.manual.done}
        </p>
        <p className="mt-1 text-footnote text-muted-foreground">
          {copy.messages.manual.confirmHint}
        </p>
        <button
          type="button"
          onClick={claimNext}
          disabled={pending}
          className="mt-3 inline-flex h-11 items-center justify-center rounded-[12px] px-4 text-footnote font-semibold text-brand active:bg-overlay-press disabled:opacity-60"
        >
          {copy.messages.manual.restart}
        </button>
      </section>
    );
  }

  if (!task) {
    return (
      <section className="rounded-[20px] bg-card px-4 py-4">
        <p className="text-callout font-semibold text-foreground">
          {copy.messages.manual.title}
        </p>
        <p className="mt-1 text-footnote text-muted-foreground">
          {copy.messages.manual.confirmHint}
        </p>
        {typeof initialPending === "number" && initialPending > 0 ? (
          <p className="mt-1 text-footnote text-muted-foreground">
            {copy.messages.home.queue.replace("{n}", String(initialPending))}
          </p>
        ) : null}
        <button
          type="button"
          onClick={claimNext}
          disabled={pending}
          className="mt-3 inline-flex h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-primary text-body font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
        >
          <MessageCircle className="size-5" aria-hidden="true" strokeWidth={1.9} />
          {copy.messages.manual.open}
        </button>
        {error ? (
          <p role="alert" className="mt-2 text-footnote font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </section>
    );
  }

  return (
    <section className="space-y-3 rounded-[20px] bg-card px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-caption font-medium text-muted-foreground">
          {copy.messages.manual.title}
        </p>
        <p className="num shrink-0 text-footnote font-medium text-muted-foreground">
          <bdi>
            {copy.messages.manual.progress
              .replace("{current}", String(task.position + confirmed))
              .replace("{total}", String(task.total))}
          </bdi>
        </p>
      </div>

      <h2 className="truncate text-title-2 font-semibold text-foreground">{task.name}</h2>
      <p className="text-footnote text-muted-foreground">
        <bdi dir="ltr">{formatAlgerianPhoneLocal(task.phone)}</bdi>
      </p>

      <div className="rounded-[14px] bg-fill p-3">
        <p className="text-callout whitespace-pre-wrap text-foreground">{task.bodyText}</p>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={copyBody}
            className="inline-flex h-11 items-center rounded-[10px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press"
          >
            {copied ? copy.messages.manual.copied : copy.messages.manual.copy}
          </button>
        </div>
      </div>

      {phase === "confirm" ? (
        <div className="rounded-[14px] bg-fill p-3">
          <p className="text-callout font-semibold text-foreground">
            {copy.messages.manual.confirmQuestion.replace("{name}", task.name)}
          </p>
          <p className="mt-0.5 text-caption text-muted-foreground">
            {copy.messages.manual.confirmHint}
          </p>
          {blocked ? (
            <p className="mt-1 text-footnote font-medium text-destructive">
              {copy.messages.manual.blocked}
            </p>
          ) : null}
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={confirm}
              disabled={pending}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] bg-primary text-footnote font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
            >
              {copy.messages.manual.confirmYes}
            </button>
            <button
              type="button"
              onClick={() => setPhase("task")}
              disabled={pending}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] bg-card text-footnote font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
            >
              {copy.messages.manual.confirmNo}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={openWhatsapp}
          disabled={pending}
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-primary px-4 text-body font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
        >
          <MessageCircle className="size-5" aria-hidden="true" strokeWidth={1.9} />
          {copy.messages.manual.open}
        </button>
      )}

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={skip}
          disabled={pending}
          className="inline-flex h-11 items-center gap-1.5 rounded-[10px] px-3 text-footnote font-semibold text-muted-foreground active:bg-overlay-press disabled:opacity-60"
        >
          <SkipForward className="size-4" aria-hidden="true" strokeWidth={1.8} />
          {copy.messages.manual.skip}
        </button>
        <p className="text-caption text-muted-foreground">
          {copy.messages.manual.position
            .replace("{current}", String(task.position + confirmed))
            .replace("{total}", String(task.total))}
        </p>
      </div>

      {phase === "error" && error ? (
        <div className="flex items-center gap-2" role="alert">
          <p className="min-w-0 flex-1 text-footnote font-medium text-destructive">{error}</p>
          <button
            type="button"
            onClick={claimNext}
            className="inline-flex h-11 items-center rounded-[10px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press"
          >
            {copy.messages.test.again}
          </button>
        </div>
      ) : null}
    </section>
  );
}

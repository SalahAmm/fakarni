"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pause, Play, RotateCcw, X } from "lucide-react";

import {
  cancelCampaignAction,
  pauseCampaignAction,
  resumeCampaignAction,
  retryFailedAction,
} from "@/lib/actions/campaigns";
import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";
import { buttonVariants } from "@/components/system/button";

type CampaignStatus = "draft" | "scheduled" | "sending" | "paused" | "completed" | "cancelled" | "failed";

function reasonCopy(
  copy: ReturnType<typeof getShopCopy>,
  reason: string | null | undefined,
): string | null {
  if (!reason) return null;
  if (reason === "kill_switch") return copy.messages.gate.kill;
  if (reason === "outside_window") return copy.messages.timing.window;
  if (reason === "not_schedulable" || reason === "invalid_state") {
    return copy.messages.action.error;
  }
  return copy.messages.action.error;
}

/**
 * Campaign controls: pause / resume / cancel pending / retry failed / edit draft.
 *
 * Sent rows are never reopened by any action; cancel only stops queued work and
 * says so, and retry re-queues failed rows only. All of it is re-checked by the
 * Server Action, so a manager sees «خاص المالك» and no button.
 */
export function CampaignActions({
  locale,
  campaignId,
  status,
  failedCount,
  isOwner,
}: {
  locale: Locale;
  campaignId: string;
  status: CampaignStatus;
  failedCount: number;
  isOwner: boolean;
}) {
  const copy = getShopCopy(locale);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const run = (
    action: () => Promise<{ ok: boolean; reason?: string; error?: string }>,
  ) => {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        const mapped = reasonCopy(copy, result.reason) ?? reasonCopy(copy, result.error);
        setError(mapped ?? copy.messages.action.error);
        return;
      }
      setConfirmCancel(false);
      router.refresh();
    });
  };

  if (!isOwner) {
    return (
      <section className="rounded-[20px] bg-card px-4 py-3">
        <p className="text-footnote text-muted-foreground">
          {copy.messages.gate.managerOnly}
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-2" aria-label={copy.messages.action.pause}>
      {status === "draft" ? (
        <Link
          href={`/shop/messages/new?draft=${campaignId}`}
          className={buttonVariants({ variant: "primary", size: "lg" })}
        >
          {copy.messages.home.continueDraft}
        </Link>
      ) : null}

      {status === "scheduled" || status === "sending" ? (
        <button
          type="button"
          onClick={() => run(() => pauseCampaignAction({ campaignId }))}
          disabled={pending}
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-fill text-body font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
        >
          <Pause className="size-5" aria-hidden="true" strokeWidth={1.9} />
          {copy.messages.action.pause}
        </button>
      ) : null}

      {status === "paused" ? (
        <button
          type="button"
          onClick={() => run(() => resumeCampaignAction({ campaignId }))}
          disabled={pending}
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-primary text-body font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
        >
          <Play className="size-5" aria-hidden="true" strokeWidth={1.9} />
          {copy.messages.action.resume}
        </button>
      ) : null}

      {failedCount > 0 && status !== "sending" && status !== "cancelled" ? (
        <button
          type="button"
          onClick={() => run(() => retryFailedAction({ campaignId }))}
          disabled={pending}
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-fill text-body font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
        >
          <RotateCcw className="size-5" aria-hidden="true" strokeWidth={1.9} />
          {copy.messages.action.retryFailed.replace("{n}", String(failedCount))}
        </button>
      ) : null}
      {failedCount > 0 ? (
        <p className="text-caption text-muted-foreground">
          {copy.messages.action.retryHint}
        </p>
      ) : null}

      {status === "draft" ||
      status === "scheduled" ||
      status === "sending" ||
      status === "paused" ? (
        confirmCancel ? (
          <div className="rounded-[14px] bg-fill p-3">
            <p className="text-callout font-semibold text-foreground">
              {copy.messages.cancel.confirm}
            </p>
            <p className="mt-0.5 text-footnote text-muted-foreground">
              {copy.messages.cancel.hint}
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => run(() => cancelCampaignAction({ campaignId }))}
                disabled={pending}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] bg-destructive/10 text-footnote font-semibold text-destructive active:bg-destructive/20 disabled:opacity-60"
              >
                {copy.messages.action.cancel}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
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
            onClick={() => setConfirmCancel(true)}
            disabled={pending}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[12px] text-footnote font-semibold text-muted-foreground active:bg-overlay-press disabled:opacity-60"
          >
            <X className="size-4" aria-hidden="true" strokeWidth={1.8} />
            {copy.messages.action.cancel}
          </button>
        )
      ) : null}

      {error ? (
        <p role="alert" className="text-footnote font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}

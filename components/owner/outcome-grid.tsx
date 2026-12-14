"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Gift, HandCoins, RotateCcw, ShoppingBag, UserX } from "lucide-react";

import { undoOutcomeAction } from "@/app/[locale]/admin/(protected)/actions";
import { markOutcomeAction } from "@/lib/actions/outcomes";
import type { Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

type OutcomeKind = "gift_used" | "returned" | "bought" | "lost";

/**
 * The four outcome taps, ordered by what the counter does first:
 * gift → returned → bought → lost. Gift and lost ask in place; every write
 * leaves one four-second undo.
 */
export function OutcomeGrid({
  locale,
  customerId,
  name,
  giftActive,
  onRecorded,
}: {
  locale: Locale;
  customerId: string;
  name: string;
  giftActive: boolean;
  onRecorded?: (kind: OutcomeKind) => void;
}) {
  const copy = getCopy(locale);
  const [confirm, setConfirm] = useState<"gift_used" | "lost" | null>(null);
  const [lastKind, setLastKind] = useState<OutcomeKind | null>(null);
  const [pending, startTransition] = useTransition();
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const record = (kind: OutcomeKind) => {
    const data = new FormData();
    data.set("locale", locale);
    data.set("customerId", customerId);
    data.set("kind", kind);
    startTransition(async () => {
      await markOutcomeAction(data);
      setConfirm(null);
      setLastKind(kind);
      onRecorded?.(kind);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setLastKind(null), 4000);
    });
  };

  const undo = () => {
    startTransition(async () => {
      const result = await undoOutcomeAction({ locale, customerId, kind: lastKind });
      if (result.ok) setLastKind(null);
    });
  };

  const tap = (kind: OutcomeKind) => {
    if (kind === "gift_used" || kind === "lost") {
      setConfirm(kind);
      return;
    }
    record(kind);
  };

  if (confirm) {
    const question =
      confirm === "gift_used" ? copy.outcome.confirmGift : copy.outcome.confirmLost;
    return (
      <div className="rounded-[14px] bg-fill p-3">
        <p className="text-callout font-medium text-foreground">{question}</p>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={() => record(confirm)}
            disabled={pending}
            className="inline-flex h-12 flex-1 items-center justify-center rounded-[10px] bg-primary text-footnote font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
          >
            {copy.queue.confirmYes}
          </button>
          <button
            type="button"
            onClick={() => setConfirm(null)}
            disabled={pending}
            className="inline-flex h-12 flex-1 items-center justify-center rounded-[10px] bg-card text-footnote font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
          >
            {copy.queue.confirmNo}
          </button>
        </div>
      </div>
    );
  }

  const cells: Array<{
    kind: OutcomeKind;
    label: string;
    icon: typeof Gift;
    className: string;
    disabled?: boolean;
  }> = [
    {
      kind: "gift_used",
      label: copy.outcome.gift,
      icon: Gift,
      className: "border border-gift/40 text-gift active:bg-gift-soft",
      disabled: !giftActive,
    },
    {
      kind: "returned",
      label: copy.outcome.returned,
      icon: RotateCcw,
      className: "bg-primary text-primary-foreground active:bg-primary-pressed",
    },
    {
      kind: "bought",
      label: copy.outcome.bought,
      icon: ShoppingBag,
      className: "bg-fill text-foreground active:bg-overlay-press",
    },
    {
      kind: "lost",
      label: copy.outcome.lost,
      icon: UserX,
      className: "border border-separator text-muted-foreground active:bg-overlay-press",
    },
  ];

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {cells.map((cell) => {
          const Icon = cell.icon;
          return (
            <button
              key={cell.kind}
              type="button"
              onClick={() => tap(cell.kind)}
              disabled={pending || cell.disabled}
              className={`flex h-14 items-center justify-center gap-2 rounded-[14px] px-2 text-footnote font-semibold disabled:opacity-40 ${cell.className}`}
            >
              <Icon className="size-4.5 shrink-0" aria-hidden="true" strokeWidth={1.8} />
              <span className="truncate">{cell.label}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-caption text-muted-foreground">{name}</p>

      {lastKind ? (
        <div
          role="status"
          className="fixed inset-x-3 bottom-[calc(var(--tabbar-h)+var(--safe-b)+0.75rem)] z-50 mx-auto flex max-w-[416px] items-center gap-3 rounded-[14px] border border-separator bg-card px-4 py-2 shadow-[var(--shadow-toast)]"
        >
          <p className="min-w-0 flex-1 text-callout font-medium text-foreground">
            {copy.outcome.saved}
          </p>
          <button
            type="button"
            onClick={undo}
            disabled={pending}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press disabled:opacity-60"
          >
            <HandCoins className="size-4" aria-hidden="true" strokeWidth={1.8} />
            {copy.outcome.undo}
          </button>
        </div>
      ) : null}
    </>
  );
}

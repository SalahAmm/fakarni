"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const HOLD_MS = 2000;

/**
 * 2-second hold-to-send confirmation (D3 §Review, D2 §11).
 *
 * The only confirmation in the Messages lane: no `window.confirm`, no browser
 * dialog. Releasing before 2 s cancels and sends nothing; the fill is the count
 * the owner can see. Keyboard: hold Space/Enter for the same 2 s.
 */
export function HoldButton({
  label,
  holdLabel,
  onConfirm,
  disabled = false,
  pending = false,
  className,
  testId,
}: {
  label: string;
  holdLabel: string;
  onConfirm: () => void;
  disabled?: boolean;
  pending?: boolean;
  className?: string;
  testId?: string;
}) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = useRef<number | null>(null);
  const startedAt = useRef<number>(0);
  const fired = useRef(false);

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    setHolding(false);
    setProgress(0);
  }, []);

  useEffect(() => clear, [clear]);

  const start = useCallback(() => {
    if (disabled || pending || holding || fired.current) return;
    fired.current = true;
    setHolding(true);
    startedAt.current = performance.now();
    const tick = () => {
      const elapsed = performance.now() - startedAt.current;
      setProgress(Math.min(1, elapsed / HOLD_MS));
      if (elapsed < HOLD_MS) {
        frame.current = requestAnimationFrame(tick);
      }
    };
    frame.current = requestAnimationFrame(tick);
    timer.current = setTimeout(() => {
      setProgress(1);
      setHolding(false);
      fired.current = false;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      timer.current = null;
      onConfirm();
    }, HOLD_MS);
  }, [disabled, holding, onConfirm, pending]);

  const cancel = useCallback(() => {
    fired.current = false;
    clear();
  }, [clear]);

  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled || pending}
      aria-label={`${label}. ${holdLabel}`}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture?.(event.pointerId);
        start();
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        if (event.repeat) return;
        start();
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") cancel();
      }}
      className={cn(
        "relative flex min-h-14 w-full touch-none items-center justify-center overflow-hidden rounded-[14px] bg-primary px-4 text-body font-semibold text-primary-foreground select-none active:bg-primary-pressed disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 start-0 w-full origin-left bg-primary-pressed/70 rtl:origin-right"
        style={{ transform: `scaleX(${progress})` }}
      />
      <span className="relative z-10 text-center text-balance">
        {holding ? holdLabel : pending ? holdLabel : label}
      </span>
    </button>
  );
}

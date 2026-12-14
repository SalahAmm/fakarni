"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Delete, Lock } from "lucide-react";

import { Button } from "@/components/system/button";
import { Sheet } from "@/components/system/sheet";
import { loginAction, type LoginState } from "@/lib/actions/auth";
import type { Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getCopy } from "@/lib/i18n/v2";

const PIN_LENGTH = 6;
/** Legacy shops may still verify a 4-digit PIN; new PINs are always 6. */
const PIN_MIN_LENGTH = 4;
const MAX_ATTEMPTS = 5;
const BLOCK_MS = 15 * 60 * 1000;
const REASON_KEY = "fakarni_lock_reason";
const ATTEMPTS_KEY = "fakarni_pin_attempts";
const BLOCK_KEY = "fakarni_pin_block_until";
export const UNLOCKED_KEY = "fakarni_admin_unlocked";

export type LockReason = "cold" | "background" | "idle" | "manual" | "changed";

function readStored(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

/**
 * Six-cell PIN pad used by the lock screen and the login gate.
 *
 * The keypad is the primary input; a visually hidden input carries the value for
 * autofill and screen readers. Wrong attempts and the server rate-limit window
 * are surfaced as a remaining-count and a live countdown. There is no recovery
 * path in the app: the support sheet only opens WhatsApp to the owner.
 */
export function PinPad({
  locale,
  next,
  reason: initialReason,
  supportPhone,
  mode = "lock",
}: {
  locale: Locale;
  next: string;
  reason: LockReason;
  supportPhone: string;
  /** `login` is the first entry; `lock` is the auto-lock gate. */
  mode?: "lock" | "login";
}) {
  const copy = getCopy(locale);
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const [digits, setDigits] = useState("");
  const [reason, setReason] = useState<LockReason>(initialReason);
  const [attempts, setAttempts] = useState(0);
  const [blockUntil, setBlockUntil] = useState(0);
  const [blockMinutes, setBlockMinutes] = useState(0);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [offline, setOffline] = useState(false);
  const lastError = useRef<string | undefined>(undefined);

  // sessionStorage cannot be read during SSR, and a lazy state initializer
  // would render client-only values on hydration. Reading once after mount is
  // the hydration-safe way to restore the reason/attempts/block window.
  /* eslint-disable react-hooks/set-state-in-effect -- hydration-safe sessionStorage restore */
  useEffect(() => {
    const stored = readStored(REASON_KEY);
    if (
      stored === "background" ||
      stored === "idle" ||
      stored === "manual" ||
      stored === "changed"
    ) {
      setReason(stored);
    }
    setAttempts(Number(readStored(ATTEMPTS_KEY) ?? 0) || 0);
    const storedBlock = Number(readStored(BLOCK_KEY) ?? 0) || 0;
    if (storedBlock > Date.now()) {
      setBlockUntil(storedBlock);
      setBlockMinutes(Math.max(1, Math.ceil((storedBlock - Date.now()) / 60_000)));
    } else if (storedBlock) {
      writeStored(BLOCK_KEY, null);
    }
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Keep the remaining-minutes label fresh while the server rate-limit window
  // is open; the render itself never reads the clock.
  useEffect(() => {
    if (!blockUntil) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((blockUntil - Date.now()) / 60_000));
      setBlockMinutes(left);
      if (left <= 0) {
        setBlockUntil(0);
        writeStored(BLOCK_KEY, null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [blockUntil]);

  // The server action result is the only source of truth for attempts: one
  // error event must clear the digits and bump the counter exactly once.
  /* eslint-disable react-hooks/set-state-in-effect -- one-shot reaction to the server action result */
  useEffect(() => {
    const error = state.error;
    if (!error || error === lastError.current) return;
    lastError.current = error;
    if (error === "wrong_pin") {
      setDigits("");
      setAttempts((current) => {
        const raised = current + 1;
        writeStored(ATTEMPTS_KEY, String(raised));
        return raised;
      });
    }
    if (error === "rate_limited") {
      const until = Date.now() + BLOCK_MS;
      writeStored(BLOCK_KEY, String(until));
      setBlockUntil(until);
      setBlockMinutes(Math.ceil(BLOCK_MS / 60_000));
    }
  }, [state]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const blocked = blockUntil > 0;
  const minutesLeft = Math.max(1, blockMinutes);
  const remainingAttempts = Math.max(0, MAX_ATTEMPTS - attempts);
  const filled = digits.length;

  const wrongMessage = useMemo(() => {
    if (state.error !== "wrong_pin" && !(attempts > 0 && filled === 0)) return null;
    return copy.lock.wrong.replace("{n}", String(remainingAttempts));
  }, [attempts, copy.lock.wrong, filled, remainingAttempts, state.error]);

  const press = (digit: string) => {
    if (blocked || pending) return;
    setDigits((current) => (current.length >= PIN_LENGTH ? current : `${current}${digit}`));
  };

  const erase = () => setDigits((current) => current.slice(0, -1));

  const claimFormRef = useRef<HTMLFormElement>(null);

  const submit = () => {
    if (digits.length < PIN_MIN_LENGTH || blocked || pending) return;
    try {
      window.sessionStorage.setItem(UNLOCKED_KEY, "1");
      window.sessionStorage.removeItem(REASON_KEY);
      window.sessionStorage.removeItem(ATTEMPTS_KEY);
      window.sessionStorage.removeItem(BLOCK_KEY);
    } catch {
      // ignore
    }
    claimFormRef.current?.requestSubmit();
  };

  return (
    <div className="mx-auto flex w-full max-w-[390px] flex-col items-center px-4 pt-6 pb-[calc(1.5rem+var(--safe-b))]">
      <div className="flex w-full flex-col items-center text-center">
        <div className="flex size-14 items-center justify-center rounded-[20px] bg-brand-soft text-brand-soft-foreground">
          <Lock className="size-6" aria-hidden="true" strokeWidth={1.8} />
        </div>
        <h1 className="mt-4 text-title-1 font-semibold text-foreground text-balance">
          {mode === "login" ? copy.login.title : copy.lock.title}
        </h1>
        <p className="mt-1 max-w-[30ch] text-callout text-muted-foreground text-pretty">
          {mode === "login" ? copy.login.sub : copy.lock.sub}
        </p>
        <p className="mt-2 min-h-4 text-footnote text-muted-foreground">
          {mode === "login" ? null : copy.lock.reason[reason]}
        </p>
      </div>

      <form ref={claimFormRef} action={action} className="mt-6 w-full">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="next" value={next} />
        <input
          name="pin"
          value={digits}
          onChange={(event) => setDigits(event.target.value.replace(/\D/g, "").slice(0, PIN_LENGTH))}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label={copy.lock.code}
          className="sr-only"
          tabIndex={-1}
        />

        {/*
          Same elastic row as `StaffLogin` (QA-RUN-2 B3): fixed-px gaps and a
          304 px cap keep the six cells inside the viewport at 200 % text while
          each cell stays ≥44 px wide and 56 px tall.
        */}
        <div
          className="mx-auto grid w-full max-w-[304px] grid-cols-6 gap-[4px] min-[360px]:gap-[8px]"
          role="status"
          aria-live="polite"
          aria-label={`${filled} / ${PIN_LENGTH}`}
        >
          {Array.from({ length: PIN_LENGTH }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              className={`flex aspect-[11/14] min-h-[44px] min-w-0 items-center justify-center rounded-[10px] border bg-card transition-colors ${
                index === filled
                  ? "border-brand"
                  : index < filled
                    ? "border-separator"
                    : "border-separator/70"
              }`}
            >
              {index < filled ? (
                <span className="size-3 rounded-full bg-foreground" />
              ) : index === filled ? (
                <span className="h-5 w-0.5 animate-[caret-blink_1s_ease-out_infinite] rounded-full bg-brand" />
              ) : null}
            </span>
          ))}
        </div>

        <div className="mt-5 min-h-10">
          {blocked ? (
            <p className="text-center text-footnote font-medium text-destructive" role="alert">
              {copy.lock.rate.replace("{minutes}", String(minutesLeft))}
            </p>
          ) : wrongMessage ? (
            <p className="text-center text-footnote font-medium text-destructive" role="alert">
              {wrongMessage}
            </p>
          ) : offline ? (
            <p className="text-center text-footnote text-warning" role="status">
              {copy.lock.offline}
            </p>
          ) : null}
        </div>

        {/* Phone keypad order is always 1-2-3 from the left, in Arabic too:
            RTL grid flow would mirror it to 3-2-1 and break counter muscle
            memory. Only the digits block is LTR; labels stay RTL. */}
        <div dir="ltr" className="mx-auto mt-4 grid w-fit grid-cols-3 gap-x-4 gap-y-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => press(digit)}
              disabled={blocked || pending}
              className="size-[70px] rounded-full text-title-2 font-medium text-foreground transition-colors active:bg-overlay-press disabled:opacity-40"
            >
              <span className="num">{digit}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={erase}
            disabled={blocked || pending || filled === 0}
            aria-label={copy.common.aria.previous}
            className="flex size-[70px] items-center justify-center rounded-full text-foreground transition-colors active:bg-overlay-press disabled:opacity-30"
          >
            <Delete className="size-6" aria-hidden="true" strokeWidth={1.7} />
          </button>
          <button
            type="button"
            onClick={() => press("0")}
            disabled={blocked || pending}
            className="size-[70px] rounded-full text-title-2 font-medium text-foreground transition-colors active:bg-overlay-press disabled:opacity-40"
          >
            <span className="num">0</span>
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={filled < PIN_MIN_LENGTH || blocked || pending}
            className="flex size-[70px] items-center justify-center rounded-full bg-primary text-footnote font-semibold text-primary-foreground transition-colors active:bg-primary-pressed disabled:bg-fill disabled:text-muted-foreground"
          >
            {mode === "login" ? copy.login.cta : copy.lock.cta}
          </button>
        </div>
      </form>

      <button
        type="button"
        onClick={() => setForgotOpen(true)}
        className="mt-7 inline-flex min-h-11 items-center px-2 text-callout font-medium text-brand"
      >
        {copy.lock.forgot}
      </button>

      <Sheet
        open={forgotOpen}
        onOpenChange={setForgotOpen}
        title={copy.lock.forgot}
        description={copy.lock.noRecovery}
        footer={
          <div className="flex flex-col gap-2">
            <a
              href={whatsappHref(supportPhone, "")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-14 w-full items-center justify-center rounded-[14px] bg-primary text-body font-semibold text-primary-foreground active:bg-primary-pressed"
            >
              {copy.queue.openWhatsapp}
            </a>
            <Button variant="secondary" size="lg" onClick={() => setForgotOpen(false)}>
              {copy.common.close}
            </Button>
          </div>
        }
      >
        <p className="text-callout text-muted-foreground">{copy.lock.noRecovery}</p>
      </Sheet>
    </div>
  );
}

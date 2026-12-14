"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Delete, Lock, UserRound } from "lucide-react";

import { loginAction, type LoginState } from "@/lib/actions/auth";
import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

const PIN_MAX_LENGTH = 6;
/** A migrated owner may still type the legacy 4-digit PIN; new PINs are 6. */
const OWNER_MIN_LENGTH = 4;
const STAFF_MIN_LENGTH = 6;
const MAX_ATTEMPTS = 5;

export type LockReason = "cold" | "background" | "idle" | "manual" | "changed";

export type StaffCard = {
  id: string;
  name: string;
  role: "owner" | "manager" | "counter";
};

/**
 * Staff login/lock screen (ADR 0010): pick who you are from the active staff
 * cards, then enter your own PIN. The server action is the only verifier; the
 * client keeps the keypad state, the remaining-attempts hint and the rate-limit
 * countdown.
 *
 * A single active staff member is preselected (the counter phone case); a
 * multi-staff shop always shows the picker while locked, because the session
 * cookie is cleared and no device remembers who was using it.
 *
 * The migration fallback for a pre-staff shop is the legacy `PinPad`; this
 * component is only rendered once at least one staff row exists.
 */
export function StaffLogin({
  locale,
  staff,
  next,
  reason,
  mode,
  backspaceLabel,
}: {
  locale: Locale;
  staff: StaffCard[];
  next: string;
  reason: LockReason;
  mode: "login" | "lock";
  /** Localized aria label for the backspace key (from the shared labels). */
  backspaceLabel: string;
}) {
  const copy = getShopCopy(locale);
  const loginCopy = copy.shop.login;
  const lockCopy = copy.shop.lock;
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const [selectedId, setSelectedId] = useState<string | null>(
    staff.length === 1 ? (staff[0]?.id ?? null) : null,
  );
  const [activeReason, setActiveReason] = useState<LockReason>(reason);
  const [digits, setDigits] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const [offline, setOffline] = useState(false);
  const lastError = useRef<string | undefined>(undefined);
  const formRef = useRef<HTMLFormElement>(null);

  const selected = staff.find((member) => member.id === selectedId) ?? null;
  const minLength = selected?.role === "owner" ? OWNER_MIN_LENGTH : STAFF_MIN_LENGTH;
  const filled = digits.length;
  const remainingAttempts = Math.max(0, MAX_ATTEMPTS - attempts);

  /* eslint-disable react-hooks/set-state-in-effect -- hydration-safe browser capability restore */
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    // The lock reason and the last staff member are UX hints only (never auth):
    // sessionStorage is per-tab and the server still checks the PIN.
    try {
      const stored = window.sessionStorage.getItem("fakarni_lock_reason");
      if (
        stored === "background" ||
        stored === "idle" ||
        stored === "manual" ||
        stored === "changed"
      ) {
        setActiveReason(stored);
      }
      const lastStaff = window.sessionStorage.getItem("fakarni_last_staff");
      if (lastStaff && staff.some((member) => member.id === lastStaff)) {
        setSelectedId(lastStaff);
      }
    } catch {
      // ignore
    }

    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
    // The staff list is server-rendered and stable for the page lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect -- one-shot reaction to the server action result */
  useEffect(() => {
    const error = state.error;
    if (!error || error === lastError.current) return;
    lastError.current = error;
    if (error === "wrong_pin") {
      setDigits("");
      setAttempts((current) => Math.min(MAX_ATTEMPTS, current + 1));
    }
    if (error === "rate_limited") setBlocked(true);
    if (error === "select_staff") setSelectedId(null);
  }, [state]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const press = (digit: string) => {
    if (blocked || pending || !selected) return;
    setDigits((current) =>
      current.length >= PIN_MAX_LENGTH ? current : `${current}${digit}`,
    );
  };

  const erase = () => setDigits((current) => current.slice(0, -1));

  const submit = () => {
    if (!selected || blocked || pending || digits.length < minLength) return;
    try {
      window.sessionStorage.setItem("fakarni_admin_unlocked", "1");
      window.sessionStorage.removeItem("fakarni_lock_reason");
      if (selected) window.sessionStorage.setItem("fakarni_last_staff", selected.id);
    } catch {
      // ignore
    }
    formRef.current?.requestSubmit();
  };

  const errorMessage =
    state.error === "wrong_pin" && attempts > 0
      ? loginCopy.wrong.replace("{n}", String(remainingAttempts))
      : state.error === "deactivated"
        ? loginCopy.deactivated
        : state.error === "rate_limited"
          ? loginCopy.rate.replace("{minutes}", "15")
          : null;

  return (
    <div className="mx-auto flex w-full max-w-[390px] flex-col items-center px-4 pt-6 pb-[calc(1.5rem+var(--safe-b))]">
      <div className="flex w-full flex-col items-center text-center">
        <div className="flex size-14 items-center justify-center rounded-[20px] bg-brand-soft text-brand-soft-foreground">
          {selected ? (
            <Lock className="size-6" aria-hidden="true" strokeWidth={1.8} />
          ) : (
            <UserRound className="size-6" aria-hidden="true" strokeWidth={1.8} />
          )}
        </div>
        <h1 className="mt-4 text-title-1 font-semibold text-foreground text-balance">
          {selected ? loginCopy.title : loginCopy.pickStaff}
        </h1>
        <p className="mt-1 max-w-[30ch] text-callout text-muted-foreground text-pretty">
          {selected && mode === "lock"
            ? lockCopy.reason[activeReason as keyof typeof lockCopy.reason]
            : loginCopy.sub}
        </p>
      </div>

      {selected ? (
        <form ref={formRef} action={action} className="mt-6 w-full">
          <input type="hidden" name="staffId" value={selected.id} />
          <input type="hidden" name="next" value={next} />
          <input
            name="pin"
            value={digits}
            onChange={(event) =>
              setDigits(event.target.value.replace(/\D/g, "").slice(0, PIN_MAX_LENGTH))
            }
            inputMode="numeric"
            autoComplete="off"
            aria-label={loginCopy.pin}
            className="sr-only"
            tabIndex={-1}
          />

          <div className="flex items-center justify-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-full bg-brand-soft text-footnote font-semibold text-brand-soft-foreground">
              {selected.name.slice(0, 1)}
            </span>
            <span className="text-callout font-semibold text-foreground">{selected.name}</span>
            <span className="text-footnote text-muted-foreground">
              {copy.shop.role[selected.role]}
            </span>
          </div>

          {/*
            Elastic PIN dots (QA-RUN-2 B3 / WCAG 1.4.4): the row used to be
            `w-fit` with rem-sized 56 × 44 cells, so at 200 % text six cells plus
            gaps measured 608 px and the page overflowed by 250 px at 390.
            The grid fills the screen width (max 304 px = the original 6 × 44 +
            5 × 8 row), and the gaps are fixed px so the cells keep ≥44 px at
            any root font size. `aspect-[11/14]` restores the 44 × 56 shape.
          */}
          <div
            className="mx-auto mt-5 grid w-full max-w-[304px] grid-cols-6 gap-[4px] min-[360px]:gap-[8px]"
            role="status"
            aria-live="polite"
            aria-label={`${filled} / ${PIN_MAX_LENGTH}`}
          >
            {Array.from({ length: PIN_MAX_LENGTH }, (_, index) => (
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

          <div className="mt-4 min-h-10">
            {blocked || state.error === "rate_limited" ? (
              <p className="text-center text-footnote font-medium text-destructive" role="alert">
                {loginCopy.rate.replace("{minutes}", "15")}
              </p>
            ) : errorMessage ? (
              <p className="text-center text-footnote font-medium text-destructive" role="alert">
                {errorMessage}
              </p>
            ) : offline ? (
              <p className="text-center text-footnote text-warning" role="status">
                {loginCopy.offline}
              </p>
            ) : null}
          </div>

          {/* Phone keypad order is always 1-2-3 from the left, in Arabic too:
              RTL grid flow would mirror it to 3-2-1 and break counter muscle
              memory. Only the digits block is LTR; labels stay RTL. */}
          <div
            dir="ltr"
            className="mx-auto mt-3 grid w-fit grid-cols-3 gap-x-4 gap-y-3"
          >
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
              aria-label={backspaceLabel}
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
              disabled={filled < minLength || blocked || pending}
              className="flex size-[70px] items-center justify-center rounded-full bg-primary text-footnote font-semibold text-primary-foreground transition-colors active:bg-primary-pressed disabled:bg-fill disabled:text-muted-foreground"
            >
              {loginCopy.cta}
            </button>
          </div>

          <label className="mt-5 flex min-h-11 items-center justify-center gap-2 text-footnote text-muted-foreground">
            <input type="checkbox" name="remember" className="size-4 accent-brand" />
            {loginCopy.remember}
          </label>

          {staff.length > 1 ? (
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setDigits("");
              }}
              className="mx-auto mt-1 inline-flex min-h-11 items-center px-2 text-callout font-medium text-brand"
            >
              {lockCopy.notMe}
            </button>
          ) : null}
        </form>
      ) : (
        <div className="mt-6 w-full space-y-2">
          {staff.map((member) => (
            <button
              key={member.id}
              type="button"
              onClick={() => {
                setSelectedId(member.id);
                setDigits("");
              }}
              className="flex min-h-14 w-full items-center gap-3 rounded-[16px] border border-separator bg-card px-4 text-start transition-colors active:bg-overlay-press"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-callout font-semibold text-brand-soft-foreground">
                {member.name.slice(0, 1)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-callout font-semibold text-foreground">
                  {member.name}
                </span>
                <span className="block text-footnote text-muted-foreground">
                  {copy.shop.role[member.role]}
                </span>
              </span>
            </button>
          ))}
          <p className="pt-3 text-center text-footnote text-muted-foreground">
            {loginCopy.support}
          </p>
        </div>
      )}
    </div>
  );
}

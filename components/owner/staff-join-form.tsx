"use client";

import { useActionState } from "react";

import { joinAction, type JoinState } from "@/lib/actions/auth";
import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

const inputClass =
  "mt-1 h-12 w-full rounded-[12px] border border-separator bg-background px-3 text-body text-foreground outline-none focus-visible:border-brand";

/**
 * Invite claim island: `/shop/join?code=…` shows the shop + role, then this form
 * posts the new member's own name and 6-digit PIN. The invite is consumed
 * atomically on the server (24 h, single use) and the new staff is signed in on
 * the dedicated device row.
 */
export function StaffJoinForm({ locale, code }: { locale: Locale; code: string }) {
  const copy = getShopCopy(locale);
  const staffCopy = copy.staff;
  const [state, action, pending] = useActionState<JoinState, FormData>(joinAction, {});

  const error =
    state.error === "expired" || state.error === "used"
      ? staffCopy.join[state.error]
      : state.error
        ? staffCopy.join.error
        : null;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="code" value={code} />
      <div>
        <label
          htmlFor="join-name"
          className="block text-footnote font-semibold text-foreground"
        >
          {staffCopy.join.name}
        </label>
        <input
          id="join-name"
          name="name"
          required
          minLength={2}
          maxLength={80}
          autoComplete="name"
          className={inputClass}
        />
      </div>
      <div>
        <label
          htmlFor="join-pin"
          className="block text-footnote font-semibold text-foreground"
        >
          {staffCopy.join.pin}
        </label>
        <input
          id="join-pin"
          name="pin"
          required
          type="password"
          inputMode="numeric"
          pattern="[0-9]{6}"
          minLength={6}
          maxLength={6}
          autoComplete="new-password"
          dir="ltr"
          className={`${inputClass} text-center tracking-[0.5em]`}
        />
      </div>
      <div>
        <label
          htmlFor="join-pin-confirm"
          className="block text-footnote font-semibold text-foreground"
        >
          {staffCopy.join.pinConfirm}
        </label>
        <input
          id="join-pin-confirm"
          name="pinConfirm"
          required
          type="password"
          inputMode="numeric"
          pattern="[0-9]{6}"
          minLength={6}
          maxLength={6}
          autoComplete="new-password"
          dir="ltr"
          className={`${inputClass} text-center tracking-[0.5em]`}
        />
      </div>
      {error ? (
        <p className="text-footnote font-medium text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-12 w-full items-center justify-center rounded-[14px] bg-primary text-callout font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
      >
        {staffCopy.join.cta}
      </button>
    </form>
  );
}

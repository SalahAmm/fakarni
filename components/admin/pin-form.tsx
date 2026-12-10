"use client";

import { useActionState } from "react";

import { changePinAction } from "@/lib/actions/auth";
import {
  publicErrorClass,
  publicInputClass,
  publicLabelClass,
  publicSecondaryButtonClass,
} from "@/lib/ui/public-styles";

export function PinForm({
  locale,
  copy,
}: {
  locale: "ar" | "fr";
  copy: {
    currentPin: string;
    newPin: string;
    confirmPin: string;
    changePin: string;
    saved: string;
    errors: Record<string, string>;
  };
}) {
  const [state, action, pending] = useActionState<
    { error?: string; success?: boolean },
    FormData
  >(changePinAction, {});
  const error = state.error ? copy.errors[state.error] ?? state.error : null;

  return (
    <form action={action} className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <input type="hidden" name="locale" value={locale} />
      <h2 className="text-base font-bold text-foreground">{copy.changePin}</h2>
      {error ? <p className={publicErrorClass}>{error}</p> : null}
      {state.success ? <p className="text-sm text-success-foreground">{copy.saved}</p> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className={publicLabelClass} htmlFor="current-pin">{copy.currentPin}</label>
          <input id="current-pin" name="currentPin" type="password" inputMode="numeric" maxLength={6} dir="ltr" className={`${publicInputClass} text-center`} />
        </div>
        <div>
          <label className={publicLabelClass} htmlFor="new-pin">{copy.newPin}</label>
          <input id="new-pin" name="newPin" type="password" inputMode="numeric" maxLength={6} dir="ltr" className={`${publicInputClass} text-center`} />
        </div>
        <div>
          <label className={publicLabelClass} htmlFor="confirm-pin">{copy.confirmPin}</label>
          <input id="confirm-pin" name="confirmPin" type="password" inputMode="numeric" maxLength={6} dir="ltr" className={`${publicInputClass} text-center`} />
        </div>
      </div>
      <button type="submit" disabled={pending} className={publicSecondaryButtonClass}>
        {copy.changePin}
      </button>
    </form>
  );
}

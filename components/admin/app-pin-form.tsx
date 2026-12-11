"use client";

import { useActionState } from "react";

import { changePinAction } from "@/lib/actions/auth";
import type { Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

const inputClass =
  "h-12 w-full rounded-none border border-input bg-card px-3 text-center text-base text-foreground outline-none focus:border-tape focus:ring-2 focus:ring-tape/20";

export function AppPinForm({ locale }: { locale: Locale }) {
  const copy = getOwnerCopy(locale);
  const errors = copy.errors as Record<string, string>;
  const [state, action, pending] = useActionState<
    { error?: string; success?: boolean },
    FormData
  >(changePinAction, {});
  const error = state.error ? errors[state.error] ?? state.error : null;

  return (
    <form action={action} className="space-y-3 rounded-[4px] border border-border bg-card p-4">
      <input type="hidden" name="locale" value={locale} />
      <h2 className="text-sm font-semibold text-foreground">{copy.settings.security}</h2>
      {error ? <p className="text-xs font-medium text-destructive-foreground">{error}</p> : null}
      <div className="grid grid-cols-3 gap-2">
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold text-foreground">{copy.settings.pinCurrent}</span>
          <input name="currentPin" type="password" inputMode="numeric" maxLength={6} dir="ltr" className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold text-foreground">{copy.settings.pinNew}</span>
          <input name="newPin" type="password" inputMode="numeric" minLength={6} maxLength={6} dir="ltr" className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold text-foreground">{copy.settings.pinConfirm}</span>
          <input name="confirmPin" type="password" inputMode="numeric" minLength={6} maxLength={6} dir="ltr" className={inputClass} />
        </label>
      </div>
      <button type="submit" disabled={pending} className="inline-flex h-10 items-center rounded-none border border-border bg-background px-3 text-xs font-semibold text-foreground active:bg-secondary disabled:opacity-60">
        {copy.settings.changePin}
      </button>
    </form>
  );
}

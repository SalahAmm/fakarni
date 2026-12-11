"use client";

import { useActionState } from "react";

import { loginAction, type LoginState } from "@/lib/actions/auth";
import type { Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

export function AppLoginForm({
  locale,
  next,
}: {
  locale: Locale;
  next: string;
}) {
  const copy = getOwnerCopy(locale);
  const errors = copy.errors as Record<string, string>;
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const error = state.error ? errors[state.error] ?? state.error : null;

  return (
    <form
      action={action}
      onSubmit={() => {
        try {
          window.sessionStorage.setItem("fakarni_admin_unlocked", "1");
        } catch {
          // ignore
        }
      }}
      className="space-y-4"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      {error ? (
        <p className="border-s-2 border-stamp bg-stamp/5 px-3 py-2 text-[13px] leading-5 text-stamp" role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <label htmlFor="owner-pin" className="mb-1 block text-[13px] font-semibold leading-5 text-foreground">
          {copy.login.pin}
        </label>
        <input
          id="owner-pin"
          name="pin"
          required
          autoFocus
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          pattern="[0-9]{4,6}"
          maxLength={6}
          dir="ltr"
          placeholder="••••••"
          className="h-16 w-full rounded-none border border-input bg-card px-4 text-center text-[28px] font-semibold leading-8 tracking-[0.35em] text-foreground outline-none focus:border-tape focus:ring-2 focus:ring-tape/20"
        />
      </div>
      <label className="flex items-center gap-3 border border-border bg-card px-3 py-3 text-[13px] leading-5 text-foreground/85">
        <input type="checkbox" name="remember" className="size-4 rounded-none accent-tape" />
        {copy.login.remember}
      </label>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-14 w-full items-center justify-center rounded-none bg-tape text-base font-semibold text-primary-foreground active:bg-tape/90 disabled:opacity-60"
      >
        {pending ? copy.login.loggingIn : copy.login.login}
      </button>
      <p className="text-center text-[12px] leading-5 text-muted-foreground">{copy.login.lost}</p>
      <p className="text-center text-[11px] leading-5 text-muted-foreground/80">{copy.login.lockHint}</p>
    </form>
  );
}

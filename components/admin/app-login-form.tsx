"use client";

import { useActionState } from "react";

import { loginAction, type LoginState } from "@/lib/actions/auth";
import type { Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";
import { publicErrorClass, publicPrimaryButtonClass } from "@/lib/ui/public-styles";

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
        <p className={publicErrorClass} role="alert">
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
          className="h-16 w-full rounded-[20px] border border-input/40 bg-muted px-4 text-center text-[28px] font-semibold leading-8 tracking-[0.35em] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:bg-card focus:ring-2 focus:ring-ring/25"
        />
      </div>
      <label className="flex items-center gap-3 rounded-[14px] bg-muted px-4 py-3 text-[13px] leading-5 text-foreground/85">
        <input type="checkbox" name="remember" className="size-6 shrink-0 accent-primary" />
        {copy.login.remember}
      </label>
      <button type="submit" disabled={pending} className={publicPrimaryButtonClass}>
        {pending ? copy.login.loggingIn : copy.login.login}
      </button>
      <p className="text-center text-[12px] leading-5 text-muted-foreground">{copy.login.lost}</p>
      <p className="text-center text-[11px] leading-5 text-muted-foreground/80">{copy.login.lockHint}</p>
    </form>
  );
}

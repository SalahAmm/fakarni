"use client";

import { useActionState } from "react";

import { loginAction, type LoginState } from "@/lib/actions/auth";
import { publicInputClass, publicLabelClass, publicPrimaryButtonClass } from "@/lib/ui/public-styles";

export function LoginForm({
  locale,
  copy,
}: {
  locale: "ar" | "fr";
  copy: {
    pin: string;
    pinPlaceholder: string;
    login: string;
    loggingIn: string;
    errors: Record<string, string>;
  };
}) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const error = state.error ? copy.errors[state.error] ?? state.error : null;

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      {error ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive-foreground" role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <label htmlFor="admin-pin" className={publicLabelClass}>
          {copy.pin}
        </label>
        <input
          id="admin-pin"
          name="pin"
          required
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          pattern="[0-9]{4,6}"
          maxLength={6}
          dir="ltr"
          placeholder={copy.pinPlaceholder}
          className={`${publicInputClass} text-center tracking-[0.4em]`}
        />
      </div>
      <button type="submit" disabled={pending} className={`${publicPrimaryButtonClass} w-full`}>
        {pending ? copy.loggingIn : copy.login}
      </button>
    </form>
  );
}

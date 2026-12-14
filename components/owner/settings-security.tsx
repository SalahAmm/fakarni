"use client";

import { useActionState } from "react";

import { changePinAction } from "@/lib/actions/auth";
import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

type PinState = { error?: string; success?: boolean };

/**
 * Change the shop PIN (legacy settings.pin_* path until E3's per-staff PIN lands).
 *
 * Six digits for the new code (legacy 4–6 digit verification still opens
 * existing shops, but the app never writes a shorter PIN again) and no reset
 * path: the copy says so and the server action enforces it. When E3 replaces this
 * with the per-staff PIN, the owner remains the only role that resets team codes.
 */
export function SettingsSecurityForm({ locale }: { locale: Locale }) {
  const copy = getShopCopy(locale);
  const [state, action, pending] = useActionState<PinState, FormData>(
    changePinAction,
    {},
  );

  const error =
    state.error === "pin_format"
      ? copy.staff.setup.errPin
      : state.error === "pin_mismatch"
        ? copy.staff.setup.errPinMatch
        : state.error
          ? copy.settings.security.error
          : null;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="locale" value={locale} />
      <p className="text-footnote text-muted-foreground">{copy.settings.security.hint}</p>
      {(
        [
          ["currentPin", copy.settings.security.current],
          ["newPin", copy.settings.security.new],
          ["confirmPin", copy.settings.security.confirm],
        ] as const
      ).map(([name, label]) => (
        <div key={name}>
          <label
            htmlFor={`pin-${name}`}
            className="block text-footnote font-semibold text-foreground"
          >
            {label}
          </label>
          <input
            id={`pin-${name}`}
            name={name}
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            autoComplete="off"
            dir="ltr"
            className="mt-1 h-12 w-full rounded-[12px] border border-separator bg-background px-3 text-center text-body tracking-[0.5em] text-foreground outline-none focus-visible:border-brand"
          />
        </div>
      ))}
      {error ? (
        <p className="text-footnote font-medium text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {state.success ? (
        <p role="status" className="text-footnote font-medium text-success-foreground">
          {copy.settings.security.saved}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-12 w-full items-center justify-center rounded-[14px] bg-primary text-callout font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
      >
        {copy.settings.security.change}
      </button>
    </form>
  );
}

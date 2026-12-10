"use client";

import Link from "next/link";
import { useActionState } from "react";

import { recoverAction, type RecoverState } from "@/lib/actions/claim";
import type { Locale } from "@/lib/domain/locales";
import {
  publicErrorClass,
  publicInputClass,
  publicLabelClass,
  publicPrimaryButtonClass,
} from "@/lib/ui/public-styles";

export type RecoverFormCopy = {
  phone: string;
  phonePlaceholder: string;
  submit: string;
  submitting: string;
  noCard: string;
  newCard: string;
  claimHref: string;
  errors: Record<string, string>;
};

export function RecoverForm({
  locale,
  copy,
}: {
  locale: Locale;
  copy: RecoverFormCopy;
}) {
  const [state, action, pending] = useActionState<RecoverState, FormData>(
    recoverAction,
    {},
  );
  const error = state.error ? copy.errors[state.error] ?? state.error : null;

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      {error ? (
        <div className={publicErrorClass} role="alert">
          <p>{error}</p>
          {state.error === "card_not_found" ? (
            <Link href={copy.claimHref} className="mt-2 inline-block font-semibold text-brand underline">
              {copy.newCard}
            </Link>
          ) : null}
        </div>
      ) : null}
      <div>
        <label htmlFor="recover-phone" className={publicLabelClass}>
          {copy.phone}
        </label>
        <input
          id="recover-phone"
          name="phone"
          required
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          placeholder={copy.phonePlaceholder}
          className={`${publicInputClass} text-left`}
        />
      </div>
      <button type="submit" disabled={pending} className={`${publicPrimaryButtonClass} w-full`}>
        {pending ? copy.submitting : copy.submit}
      </button>
    </form>
  );
}

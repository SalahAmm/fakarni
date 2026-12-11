"use client";

import { useActionState } from "react";

import { createPassAction, type NewVisitorState } from "@/lib/actions/staff-claim";
import type { Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

export function NewVisitorForm({ locale }: { locale: Locale }) {
  const copy = getOwnerCopy(locale);
  const errors = copy.errors as Record<string, string>;
  const [state, action, pending] = useActionState<NewVisitorState, FormData>(
    createPassAction,
    {},
  );
  const error = state.error ? errors[state.error] ?? state.error : null;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      {error ? (
        <p className="border-s-2 border-stamp bg-stamp/5 px-3 py-2 text-[13px] leading-5 text-stamp" role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <label htmlFor="new-name" className="block text-[13px] font-semibold leading-5 text-foreground">
          {copy.claim.name}
        </label>
        <input
          id="new-name"
          name="name"
          required
          autoFocus
          minLength={2}
          maxLength={80}
          autoComplete="off"
          className="h-12 w-full rounded-none border-0 border-b border-foreground/20 bg-transparent px-0 text-base text-foreground outline-none focus:border-tape focus:ring-0"
        />
      </div>
      <div>
        <label htmlFor="new-phone" className="block text-[13px] font-semibold leading-5 text-foreground">
          {copy.claim.phone}
        </label>
        <input
          id="new-phone"
          name="phone"
          required
          type="tel"
          inputMode="tel"
          autoComplete="off"
          dir="ltr"
          placeholder="05 55 12 34 56"
          className="h-12 w-full rounded-none border-0 border-b border-foreground/20 bg-transparent px-0 text-left text-base text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-tape focus:ring-0"
        />
      </div>
      <label className="flex items-start gap-2.5 py-1 text-[13px] leading-5 text-foreground/80">
        <input type="checkbox" name="consent" required className="mt-0.5 size-4 shrink-0 rounded-none border-foreground/30 accent-tape" />
        <span>{copy.claim.consent}</span>
      </label>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-14 w-full items-center justify-center rounded-none bg-tape text-base font-semibold text-primary-foreground active:bg-tape/90 disabled:opacity-60"
      >
        {pending ? copy.claim.submitting : copy.claim.submit}
      </button>
    </form>
  );
}

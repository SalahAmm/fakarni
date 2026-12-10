"use client";

import Link from "next/link";
import { useActionState } from "react";

import { claimAction, type ClaimState } from "@/lib/actions/claim";
import type { Locale } from "@/lib/domain/locales";
import {
  publicErrorClass,
  publicHelpClass,
  publicInputClass,
  publicLabelClass,
  publicPrimaryButtonClass,
} from "@/lib/ui/public-styles";

export type ClaimFormCopy = {
  name: string;
  namePlaceholder: string;
  phone: string;
  phonePlaceholder: string;
  phoneHelp: string;
  birthday: string;
  birthdayHelp: string;
  referral: string;
  referralHelp: string;
  consent: string;
  submit: string;
  submitting: string;
  alreadyMember: string;
  recoverLink: string;
  termsPrefix: string;
  terms: string;
  privacy: string;
  optional: string;
  errors: Record<string, string>;
};

export function ClaimForm({
  locale,
  source,
  copy,
  termsHref,
  privacyHref,
  recoverHref,
}: {
  locale: Locale;
  source?: string;
  copy: ClaimFormCopy;
  termsHref: string;
  privacyHref: string;
  recoverHref: string;
}) {
  const [state, action, pending] = useActionState<ClaimState, FormData>(
    claimAction,
    {},
  );

  const topError = state.error ? copy.errors[state.error] ?? state.error : null;
  const fieldError = (key: string) => {
    const code = state.fieldErrors?.[key];
    return code ? copy.errors[code] ?? code : null;
  };

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      {source ? <input type="hidden" name="source" value={source} /> : null}

      {topError && !state.fieldErrors ? (
        <p className={publicErrorClass} role="alert">
          {topError}
        </p>
      ) : null}

      <div>
        <label htmlFor="claim-name" className={publicLabelClass}>
          {copy.name}
        </label>
        <input
          id="claim-name"
          name="name"
          required
          minLength={2}
          maxLength={80}
          autoComplete="name"
          placeholder={copy.namePlaceholder}
          className={publicInputClass}
          aria-invalid={Boolean(fieldError("name"))}
        />
        {fieldError("name") ? (
          <p className="mt-1.5 text-xs font-medium text-destructive-foreground">
            {fieldError("name")}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor="claim-phone" className={publicLabelClass}>
          {copy.phone}
        </label>
        <input
          id="claim-phone"
          name="phone"
          required
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          placeholder={copy.phonePlaceholder}
          className={`${publicInputClass} text-left`}
          aria-describedby="claim-phone-help"
          aria-invalid={Boolean(fieldError("phone"))}
        />
        <p id="claim-phone-help" className={publicHelpClass}>
          {fieldError("phone") ?? copy.phoneHelp}
        </p>
      </div>

      <details className="rounded-xl border border-border bg-muted/40 px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold text-foreground">
          {copy.optional}
        </summary>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="claim-birthday" className={publicLabelClass}>
              {copy.birthday}
            </label>
            <input
              id="claim-birthday"
              name="birthday"
              type="date"
              className={publicInputClass}
              aria-describedby="claim-birthday-help"
            />
            <p id="claim-birthday-help" className={publicHelpClass}>
              {fieldError("birthday") ?? copy.birthdayHelp}
            </p>
          </div>
          <div>
            <label htmlFor="claim-referral" className={publicLabelClass}>
              {copy.referral}
            </label>
            <input
              id="claim-referral"
              name="referral"
              maxLength={12}
              dir="ltr"
              autoCapitalize="characters"
              className={`${publicInputClass} text-left uppercase`}
              aria-describedby="claim-referral-help"
            />
            <p id="claim-referral-help" className={publicHelpClass}>
              {fieldError("referral") ?? copy.referralHelp}
            </p>
          </div>
        </div>
      </details>

      <label className="flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm leading-6 text-foreground/85">
        <input
          type="checkbox"
          name="consent"
          className="mt-1 size-5 shrink-0 rounded border-border accent-primary"
        />
        <span>{copy.consent}</span>
      </label>

      <p className="text-xs leading-5 text-muted-foreground">
        {copy.termsPrefix}{" "}
        <Link href={termsHref} className="underline underline-offset-2 hover:text-foreground">
          {copy.terms}
        </Link>{" "}
        ·{" "}
        <Link href={privacyHref} className="underline underline-offset-2 hover:text-foreground">
          {copy.privacy}
        </Link>
      </p>

      <button type="submit" disabled={pending} className={`${publicPrimaryButtonClass} w-full`}>
        {pending ? copy.submitting : copy.submit}
      </button>

      <p className="text-center text-sm text-muted-foreground">
        {copy.alreadyMember}{" "}
        <Link href={recoverHref} className="font-semibold text-brand hover:underline">
          {copy.recoverLink}
        </Link>
      </p>
    </form>
  );
}

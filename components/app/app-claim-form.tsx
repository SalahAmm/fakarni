"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";

import { claimAction, type ClaimState } from "@/lib/actions/claim";
import type { Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";
import {
  publicErrorClass,
  publicHelpClass,
  publicInputClass,
  publicLabelClass,
  publicPrimaryButtonClass,
} from "@/lib/ui/public-styles";

export function AppClaimForm({
  locale,
  termsHref,
  privacyHref,
  recoverHref,
  source = "qr",
  errorCode,
}: {
  locale: Locale;
  termsHref: string;
  privacyHref: string;
  recoverHref: string;
  source?: string;
  errorCode?: string;
}) {
  const copy = getOwnerCopy(locale);
  const errors = copy.errors as Record<string, string>;
  const [state, action, pending] = useActionState<ClaimState, FormData>(
    claimAction,
    errorCode ? { error: errorCode } : {},
  );
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const error = state.error ? errors[state.error] ?? errors.invalid_claim : null;
  const fieldError = state.fieldErrors?.phone
    ? errors[state.fieldErrors.phone] ?? null
    : null;
  const phoneRef = useRef<HTMLInputElement>(null);

  // Server phone errors land back on the page: move focus to the field so the
  // correction is one edit away, instead of stranding the customer at the CTA.
  useEffect(() => {
    if (fieldError) phoneRef.current?.focus();
  }, [fieldError]);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="source" value={source} />
      {error ? (
        <p className={publicErrorClass} role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <label htmlFor="claim-name" className={publicLabelClass}>
          {copy.claim.name}
        </label>
        <input
          id="claim-name"
          name="name"
          maxLength={80}
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={publicInputClass}
        />
      </div>
      <div>
        <label htmlFor="claim-phone" className={publicLabelClass}>
          {copy.claim.phone}
        </label>
        <input
          ref={phoneRef}
          id="claim-phone"
          name="phone"
          required
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="05 55 12 34 56"
          aria-describedby="claim-phone-help"
          aria-invalid={Boolean(fieldError)}
          className={`${publicInputClass} text-left tabular`}
        />
        <p
          id="claim-phone-help"
          className={fieldError ? "mt-1.5 text-[12px] font-medium leading-5 text-stamp" : publicHelpClass}
          role={fieldError ? "alert" : undefined}
        >
          {fieldError ?? copy.claim.phoneHelp}
        </p>
      </div>
      <label className="flex items-start gap-3 rounded-[14px] bg-muted px-4 py-3 text-[13px] leading-6 text-foreground/85">
        <input
          type="checkbox"
          name="consent"
          required
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          className="mt-1 size-6 shrink-0 accent-primary"
        />
        <span>{copy.claim.consent}</span>
      </label>
      <button type="submit" disabled={pending} className={publicPrimaryButtonClass}>
        {pending ? copy.claim.submitting : copy.claim.submit}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] leading-5 text-muted-foreground">
        <span>
          <Link href={termsHref} prefetch={false} className="underline decoration-1 underline-offset-2">
            {copy.claim.terms}
          </Link>{" "}
          ·{" "}
          <Link href={privacyHref} prefetch={false} className="underline decoration-1 underline-offset-2">
            {copy.claim.privacy}
          </Link>
        </span>
        <span>
          {copy.claim.haveCard}{" "}
          <Link href={recoverHref} prefetch={false} className="font-semibold text-primary underline-offset-2 hover:underline">
            {copy.claim.recover}
          </Link>
        </span>
      </div>
    </form>
  );
}

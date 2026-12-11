import Link from "next/link";

import { claimFormAction } from "@/lib/actions/claim";
import type { Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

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
  const error = errorCode
    ? errors[errorCode] ?? errors.invalid_claim
    : null;

  return (
    <form action={claimFormAction} className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="source" value={source} />
      {error ? (
        <p className="border-s-2 border-stamp bg-stamp/5 px-3 py-2 text-[13px] leading-5 text-stamp" role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <label htmlFor="claim-name" className="block text-[13px] font-semibold leading-5 text-foreground">
          {copy.claim.name}
        </label>
        <input
          id="claim-name"
          name="name"
          required
          minLength={2}
          maxLength={80}
          autoComplete="name"
          className="h-12 w-full rounded-none border-0 border-b border-foreground/20 bg-transparent px-0 text-base text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-tape focus:ring-0"
        />
      </div>
      <div>
        <label htmlFor="claim-phone" className="block text-[13px] font-semibold leading-5 text-foreground">
          {copy.claim.phone}
        </label>
        <input
          id="claim-phone"
          name="phone"
          required
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          placeholder="05 55 12 34 56"
          aria-describedby="claim-phone-help"
          className="h-12 w-full rounded-none border-0 border-b border-foreground/20 bg-transparent px-0 text-left text-base text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-tape focus:ring-0"
        />
        <p id="claim-phone-help" className="mt-1 text-[12px] leading-5 text-muted-foreground">
          {copy.claim.phoneHelp}
        </p>
      </div>
      <label className="flex items-start gap-2.5 py-1 text-[13px] leading-5 text-foreground/80">
        <input type="checkbox" name="consent" required className="mt-0.5 size-4 shrink-0 rounded-none border-foreground/30 accent-tape" />
        <span>{copy.claim.consent}</span>
      </label>
      <button
        type="submit"
        className="inline-flex h-14 w-full items-center justify-center rounded-none bg-tape text-base font-semibold text-primary-foreground transition-colors active:bg-tape/90"
      >
        {copy.claim.submit}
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
          <Link href={recoverHref} prefetch={false} className="font-semibold text-tape underline-offset-2 hover:underline">
            {copy.claim.recover}
          </Link>
        </span>
      </div>
    </form>
  );
}

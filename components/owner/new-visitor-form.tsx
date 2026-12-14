"use client";

import { useActionState, useState, useTransition } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Check, UserPlus } from "lucide-react";

import {
  createStaffVisitorAction,
  lookupExistingVisitorAction,
  type OwnerCustomer,
  type StaffClaimState,
} from "@/app/[locale]/admin/(protected)/actions";
import { markOutcomeAction } from "@/lib/actions/outcomes";
import type { Locale } from "@/lib/domain/locales";
import { normalizeAlgerianPhone } from "@/lib/domain/phone";
import { getCopy } from "@/lib/i18n/v2";

type Step = "phone" | "details" | "existing" | "saved";

/**
 * Staff-assisted claim: the phone is asked first and checked against the
 * existing customers before a new card can be created, so the same customer
 * never gets a second 48-hour gift from the counter.
 */
export function NewVisitorForm({ locale }: { locale: Locale }) {
  const copy = getCopy(locale);
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [existing, setExisting] = useState<OwnerCustomer | null>(null);
  const [pending, startTransition] = useTransition();
  const [state, formAction, submitting] = useActionState<StaffClaimState, FormData>(
    createStaffVisitorAction,
    {},
  );

  const actionError =
    state.error === "invalid_phone"
      ? copy.claim.errPhone
      : state.error
        ? copy.new.error
        : null;

  const checkPhone = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const raw = phone.trim();
    if (!normalizeAlgerianPhone(raw)) {
      setError(copy.claim.errPhone);
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const found = await lookupExistingVisitorAction({ locale, phone: raw });
        if (found) {
          setExisting(found);
          setStep("existing");
          return;
        }
        setStep("details");
      } catch {
        setError(copy.new.error);
      }
    });
  };

  const recordInterest = () => {
    if (!existing) return;
    const data = new FormData();
    data.set("locale", locale);
    data.set("customerId", existing.id);
    data.set("kind", "contacted");
    startTransition(async () => {
      await markOutcomeAction(data);
      setStep("saved");
    });
  };

  const reset = () => {
    setExisting(null);
    setError(null);
    setStep("phone");
  };

  if (step === "existing" && existing) {
    return (
      <div className="space-y-4">
        <div className="rounded-[20px] bg-brand-soft p-4">
          <p className="flex items-center gap-2 text-headline font-semibold text-brand-soft-foreground">
            <UserPlus className="size-5" aria-hidden="true" strokeWidth={1.8} />
            {copy.new.existing}
          </p>
          <p className="mt-1 text-callout text-brand-soft-foreground/80">
            {copy.new.existingHint}
          </p>
          <p className="mt-2 text-body font-semibold text-brand-soft-foreground">
            {existing.name}
          </p>
          <p className="text-footnote text-brand-soft-foreground/80" dir="ltr">
            {existing.phone}
          </p>
        </div>
        <Link
          href={`/${locale}/admin/scan?token=${encodeURIComponent(existing.publicToken)}`}
          className="inline-flex h-14 w-full items-center justify-center rounded-[14px] bg-primary text-body font-semibold text-primary-foreground active:bg-primary-pressed"
        >
          {copy.new.openCard}
        </Link>
        <button
          type="button"
          onClick={recordInterest}
          disabled={pending}
          className="inline-flex h-12 w-full items-center justify-center rounded-[14px] bg-card text-callout font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
        >
          {copy.new.interest}
        </button>
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-11 w-full items-center justify-center gap-1.5 text-footnote font-medium text-muted-foreground"
        >
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" strokeWidth={1.8} />
          {copy.common.back}
        </button>
      </div>
    );
  }

  if (step === "saved") {
    return (
      <div className="flex flex-col items-center rounded-[20px] bg-card px-6 py-10 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-success-soft text-success">
          <Check className="size-7" aria-hidden="true" strokeWidth={2} />
        </span>
        <p className="mt-3 text-headline font-semibold text-foreground">
          {copy.outcome.saved}
        </p>
        <Link
          href={`/${locale}/admin/scan`}
          className="mt-5 inline-flex h-12 w-full max-w-xs items-center justify-center rounded-[14px] bg-primary text-body font-semibold text-primary-foreground active:bg-primary-pressed"
        >
          {copy.scan.title}
        </Link>
      </div>
    );
  }

  if (step === "phone") {
    return (
      <form onSubmit={checkPhone} className="space-y-4">
        <p className="text-callout text-muted-foreground">{copy.new.hint}</p>
        <div>
          <label
            htmlFor="new-visitor-phone"
            className="block text-footnote font-semibold text-foreground"
          >
            {copy.new.phone}
          </label>
          <input
            id="new-visitor-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            dir="ltr"
            autoComplete="off"
            autoFocus
            enterKeyHint="next"
            required
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder={copy.scan.searchPlaceholder}
            className="mt-1 h-12 w-full rounded-[12px] border border-separator bg-card px-3 text-start text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-brand"
          />
        </div>
        {error ? (
          <p className="text-footnote font-medium text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-14 w-full items-center justify-center rounded-[14px] bg-primary text-body font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
        >
          {copy.setup.next}
        </button>
      </form>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="phone" value={phone} />
      <button
        type="button"
        onClick={() => setStep("phone")}
        className="inline-flex h-11 items-center gap-1.5 text-footnote font-medium text-muted-foreground"
      >
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" strokeWidth={1.8} />
        <span dir="ltr">{phone}</span>
      </button>

      <div>
        <label
          htmlFor="new-visitor-name"
          className="block text-footnote font-semibold text-foreground"
        >
          {copy.new.name}
        </label>
        <input
          id="new-visitor-name"
          name="name"
          required
          minLength={2}
          maxLength={80}
          autoComplete="off"
          enterKeyHint="done"
          className="mt-1 h-12 w-full rounded-[12px] border border-separator bg-card px-3 text-body text-foreground outline-none focus-visible:border-brand"
        />
      </div>

      <label className="flex items-start gap-2.5 py-1 text-footnote leading-6 text-foreground/80">
        <input
          type="checkbox"
          name="consent"
          className="mt-1.5 size-4 shrink-0 rounded-[4px] border-separator accent-[var(--primary)]"
        />
        <span>{copy.new.consent}</span>
      </label>

      {actionError ? (
        <p className="text-footnote font-medium text-destructive" role="alert">
          {actionError}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex h-14 w-full items-center justify-center rounded-[14px] bg-primary text-body font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
      >
        {submitting ? copy.new.pending : copy.new.submit}
      </button>
    </form>
  );
}

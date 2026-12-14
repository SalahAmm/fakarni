"use client";

import Link from "next/link";
import { useActionState } from "react";

import { recoverAction, type RecoverState } from "@/lib/actions/claim";
import type { Locale } from "@/lib/domain/locales";

export type RecoverLabels = {
  phone: string;
  placeholder: string;
  cta: string;
  pending: string;
  notFound: string;
  rate: string;
  errPhone: string;
  note: string;
  newCard: string;
  newCardHref: string;
};

export function RecoverForm({
  locale,
  labels,
}: {
  locale: Locale;
  labels: RecoverLabels;
}) {
  const [state, action, pending] = useActionState<RecoverState, FormData>(
    recoverAction,
    {},
  );

  const error =
    state.error === "invalid_phone"
      ? labels.errPhone
      : state.error === "card_not_found"
        ? labels.notFound
        : state.error === "rate_limited"
          ? labels.rate.replace("{minutes}", "15")
          : null;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="locale" value={locale} />

      <label className="block">
        <span className="mb-1.5 block px-1 text-footnote font-medium text-muted-foreground">
          {labels.phone}
        </span>
        <input
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          enterKeyHint="go"
          required
          dir="ltr"
          maxLength={30}
          placeholder={labels.placeholder}
          aria-invalid={Boolean(error) || undefined}
          className="num h-14 w-full rounded-[14px] bg-card px-4 text-start text-body text-foreground outline-none placeholder:text-muted-foreground-soft focus-visible:ring-2 focus-visible:ring-ring/50"
        />
      </label>

      {error ? (
        <p role="alert" className="rounded-[14px] bg-destructive/10 px-3.5 py-2.5 text-footnote font-medium text-destructive">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-14 w-full items-center justify-center rounded-[14px] bg-primary px-4 text-body font-semibold text-primary-foreground active:bg-primary-pressed disabled:pointer-events-none disabled:opacity-50"
      >
        {pending ? labels.pending : labels.cta}
      </button>

      <p className="px-1 text-footnote text-muted-foreground">{labels.note}</p>

      <p className="text-center text-footnote text-muted-foreground">
        <Link href={labels.newCardHref} className="font-semibold text-brand">
          {labels.newCard}
        </Link>
      </p>
    </form>
  );
}

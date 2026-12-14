import { claimFormAction } from "@/lib/actions/claim";
import type { Locale } from "@/lib/domain/locales";
import { cn } from "@/lib/utils";

export type ClaimFormLegacyLabels = {
  name: string;
  phone: string;
  phonePlaceholder: string;
  phoneHelp: string;
  consent: string;
  cta: string;
  pending: string;
  errPhone: string;
  errPhoneEmpty: string;
};

/**
 * Frozen variant A of the `claim_v21` experiment (D1 §11).
 *
 * This is the v2 claim form kept as a plain Server-Action POST: no island, no
 * value preservation, errors come back as `?error=` and the two field values
 * are lost (documented and accepted). It exists so the experiment can serve B
 * and roll back to A without a deploy, and so the funnel compares the new
 * checkout against the screen it replaced rather than against nothing.
 */
export function ClaimFormLegacy({
  locale,
  source,
  labels,
  banner,
}: {
  locale: Locale;
  source: "qr" | "poster" | "counter";
  labels: ClaimFormLegacyLabels;
  banner: string | null;
}) {
  const invalidPhone = banner !== null && banner === labels.errPhone;

  return (
    <form action={claimFormAction} className="mt-4 space-y-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="source" value={source} />

      {banner && !invalidPhone ? (
        <p
          role="alert"
          className="rounded-[14px] bg-destructive/10 px-3.5 py-2.5 text-footnote font-medium text-destructive"
        >
          {banner}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-[20px] bg-card">
        <div className="flex min-h-14 items-center gap-3 px-4">
          <label
            htmlFor="claim-name"
            className="w-20 shrink-0 text-footnote font-medium text-muted-foreground"
          >
            {labels.name}
          </label>
          <input
            id="claim-name"
            name="name"
            required
            minLength={2}
            maxLength={80}
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            className="h-11 min-w-0 flex-1 bg-transparent text-body text-foreground outline-none"
            aria-label={labels.name}
          />
        </div>
        <div className="mx-4 h-px bg-separator" aria-hidden="true" />
        <div className="flex min-h-14 items-center gap-3 px-4">
          <label
            htmlFor="claim-phone"
            className="w-20 shrink-0 text-footnote font-medium text-muted-foreground"
          >
            {labels.phone}
          </label>
          <input
            id="claim-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            enterKeyHint="done"
            dir="ltr"
            required
            maxLength={30}
            placeholder={labels.phonePlaceholder}
            aria-invalid={invalidPhone || undefined}
            aria-describedby="claim-phone-help-legacy"
            className="num h-11 min-w-0 flex-1 bg-transparent text-start text-body text-foreground outline-none placeholder:text-muted-foreground-soft"
          />
        </div>
      </div>

      <p
        id="claim-phone-help-legacy"
        className={cn(
          "min-h-5 px-1 text-footnote leading-5",
          invalidPhone ? "font-medium text-destructive" : "text-muted-foreground",
        )}
      >
        {invalidPhone ? labels.errPhone : labels.phoneHelp}
      </p>

      <label className="flex min-h-11 items-start gap-3 rounded-[20px] bg-card px-4 py-3">
        <input
          type="checkbox"
          name="consent"
          className="mt-0.5 size-5 shrink-0 rounded-[6px] accent-primary"
        />
        <span className="text-footnote leading-5 text-foreground/80">
          {labels.consent}
        </span>
      </label>

      <button
        type="submit"
        className="inline-flex h-14 w-full items-center justify-center rounded-[14px] bg-primary px-4 text-body font-semibold text-primary-foreground transition-colors active:bg-primary-pressed disabled:pointer-events-none disabled:opacity-50"
      >
        {labels.cta}
      </button>
    </form>
  );
}

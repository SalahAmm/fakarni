import { claimFormAction } from "@/lib/actions/claim";
import type { Locale } from "@/lib/domain/locales";
import { cn } from "@/lib/utils";

export type ClaimFormLabels = {
  name: string;
  phone: string;
  phonePlaceholder: string;
  phoneHelp: string;
  consent: string;
  cta: string;
  pending: string;
  errName: string;
  errPhone: string;
  errFailed: string;
  errRate: string;
  errOffline: string;
  /** Minutes advertised by claim.errRate; mirrors the action's 15-minute block. */
  rateMinutes: number;
};

/**
 * Progressive-enhancement claim form.
 *
 * Native inputs and a Server Action, no hydration on the money path. Errors are
 * returned by the action as `?error=` and rendered here; the trade-off is that
 * the two field values are not preserved across a server error (a URL or cookie
 * draft would leak the phone number into history). The action is idempotent by
 * normalized phone, so retrying is safe.
 */
export function ClaimForm({
  locale,
  source,
  labels,
  error,
}: {
  locale: Locale;
  source: string;
  labels: ClaimFormLabels;
  error?: string;
}) {
  const phoneError = error === "invalid_phone" ? labels.errPhone : null;
  const banner = phoneError
    ? null
    : error === "rate_limited"
      ? labels.errRate.replace("{minutes}", String(labels.rateMinutes))
      : error === "claim_failed" || error === "invalid_claim"
        ? labels.errFailed
        : error === "offline"
          ? labels.errOffline
          : null;

  return (
    <form action={claimFormAction} className="space-y-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="source" value={source} />
      {banner ? (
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
            aria-invalid={Boolean(phoneError) || undefined}
            aria-describedby="claim-phone-help"
            className="num h-11 min-w-0 flex-1 bg-transparent text-start text-body text-foreground outline-none placeholder:text-muted-foreground/60"
          />
        </div>
      </div>

      <p
        id="claim-phone-help"
        className={cn(
          "min-h-5 px-1 text-footnote leading-5",
          phoneError ? "font-medium text-destructive" : "text-muted-foreground",
        )}
      >
        {phoneError ?? labels.phoneHelp}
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

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";

import { claimAction, claimFormAction } from "@/lib/actions/claim";
import type { Locale } from "@/lib/domain/locales";
import { formatMinutes } from "@/lib/i18n/v2/format";
import { trackClientEvent } from "@/lib/funnel/client";
import { cn } from "@/lib/utils";

export type ClaimFormLabels = {
  phone: string;
  phonePlaceholder: string;
  phoneHelp: string;
  /** Row label: the deck's plain «الاسم» / «Nom». */
  name: string;
  /** Opt-in cue, kept in the placeholder only (D1 §4). */
  nameOptional: string;
  consent: string;
  cta: string;
  pending: string;
  errPhoneEmpty: string;
  errPhoneFormat: string;
  errFailed: string;
  errOffline: string;
  retryIn: string;
  giftUsedNote: string;
  trustLine: string;
  trustPrivacy: string;
  recover: string;
  whatsappCta: string;
};

export type ClaimFormError = {
  error?: string;
  phoneError?: "empty" | "format";
  retryAfterSeconds?: number;
};

type FieldError = "empty" | "format" | null;

function retryMessage(locale: Locale, template: string, seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return template.replace("{minutes}", formatMinutes(locale, minutes));
}

function subscribeToNetwork(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeToNetwork,
    () => navigator.onLine,
    () => true,
  );
}

const subscribeNever = () => () => {};

/**
 * True after hydration.
 *
 * The form carries a real Server Action as `action` until React hydrates, which
 * is what makes the no-JS POST work. React 19 intercepts the submit itself when
 * `action` is a function (the synthetic `onSubmit` never runs), so once the
 * island is interactive the action becomes `undefined` and the island owns the
 * submit: `claimAction` keeps the values and the focus, `claimFormAction` stays
 * the only path that redirects.
 */
function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

/**
 * The one small claim island (D1 §3–§5).
 *
 * It owns only the states a server render cannot: pending, field/banner errors,
 * value preservation, focus and the two funnel beacons. Everything else is
 * server-rendered inside the form (`children`) so the no-JS POST keeps working:
 * with JavaScript the island calls `claimAction` and navigates itself; without
 * it the native form posts to `claimFormAction`.
 */
export function ClaimForm({
  locale,
  source,
  attemptId,
  variant,
  labels,
  initialError,
  recoverHref,
  whatsappHref,
  children,
}: {
  locale: Locale;
  source: "qr" | "poster" | "counter";
  attemptId: string;
  variant: "a" | "b";
  labels: ClaimFormLabels;
  initialError?: ClaimFormError;
  recoverHref: string;
  whatsappHref: string;
  children?: ReactNode;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const startedRef = useRef<number | null>(null);
  const startedTrackedRef = useRef(false);
  const submittingRef = useRef(false);
  const online = useOnline();
  const hydrated = useHydrated();

  const [pending, setPending] = useState(false);
  const [fieldError, setFieldError] = useState<FieldError>(() => {
    if (initialError?.phoneError) return initialError.phoneError;
    if (initialError?.error === "invalid_phone") return "format";
    return null;
  });
  const [banner, setBanner] = useState<string | null>(() => {
    const error = initialError?.error;
    if (!error || error === "invalid_phone") return null;
    if (error === "rate_limited") {
      return retryMessage(locale, labels.retryIn, initialError.retryAfterSeconds ?? 900);
    }
    if (error === "gift_used") return labels.giftUsedNote;
    if (error === "offline") return labels.errOffline;
    return labels.errFailed;
  });
  const [showWhatsapp, setShowWhatsapp] = useState(
    () => initialError?.error === "gift_used",
  );

  // bfcache / back button: a ghost "pending" must reset to idle (D1 §12).
  useEffect(() => {
    const onPageShow = () => {
      submittingRef.current = false;
      setPending(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  function trackStart(field: "phone" | "name") {
    if (startedTrackedRef.current) return;
    startedTrackedRef.current = true;
    startedRef.current = Date.now();
    trackClientEvent("claim_start", { attemptId, locale, variant, field });
  }

  function focusPhone() {
    // Keep the input and the values; only the focus moves (D1 §4).
    phoneRef.current?.focus();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    const form = formRef.current;
    if (!form) return;
    submittingRef.current = true;

    const formData = new FormData(form);
    formData.set("attemptId", attemptId);
    formData.set("variant", variant);
    const startedAt = startedRef.current ?? Date.now();
    startedRef.current = startedAt;
    formData.set("startedAt", String(startedAt));
    const name = String(formData.get("name") ?? "").trim();

    trackClientEvent("claim_submit", {
      attemptId,
      locale,
      source,
      variant,
      hasName: name.length > 0,
      durationMs: Date.now() - startedAt,
    });

    setPending(true);
    setFieldError(null);
    setBanner(null);
    setShowWhatsapp(false);

    try {
      const result = await claimAction(formData);
      if (result.ok) {
        router.replace(`/${locale}/card/${result.token}?welcome=1`);
        return;
      }
      if (result.reason === "invalid_phone") {
        const phone = result.fieldErrors?.phone ?? "format";
        setFieldError(phone);
        setBanner(null);
        focusPhone();
      } else if (result.reason === "rate_limited") {
        setBanner(
          retryMessage(locale, labels.retryIn, result.retryAfterSeconds ?? 900),
        );
      } else if (result.reason === "gift_used") {
        setBanner(labels.giftUsedNote);
        setShowWhatsapp(true);
      } else if (result.reason === "offline") {
        setBanner(labels.errOffline);
      } else {
        setBanner(labels.errFailed);
      }
      submittingRef.current = false;
      setPending(false);
    } catch {
      // A thrown fetch/network error is the reachable offline state: values are
      // kept, nothing navigates, the CTA comes back enabled.
      setBanner(labels.errOffline);
      submittingRef.current = false;
      setPending(false);
    }
  }

  const phoneErrorText =
    fieldError === "empty"
      ? labels.errPhoneEmpty
      : fieldError === "format"
        ? labels.errPhoneFormat
        : null;

  // A device that is already offline gets the honest banner without waiting
  // for a failed submit; a real error always wins over the connectivity note.
  const visibleBanner = banner ?? (online ? null : labels.errOffline);

  return (
    <form
      ref={formRef}
      action={hydrated ? undefined : claimFormAction}
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="flex flex-1 flex-col"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="attemptId" value={attemptId} />
      <input type="hidden" name="variant" value={variant} />

      <fieldset disabled={pending} className="m-0 min-w-0 border-0 p-0">
        <div className="overflow-hidden rounded-[20px] bg-card">
          <div className="flex min-h-14 flex-col justify-center gap-0.5 px-4 py-2">
            <label
              htmlFor="claim-phone"
              className="text-footnote font-medium leading-5 text-muted-foreground"
            >
              {labels.phone}
            </label>
            <input
              ref={phoneRef}
              id="claim-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              enterKeyHint="go"
              dir="ltr"
              required
              maxLength={30}
              placeholder={labels.phonePlaceholder}
              aria-invalid={phoneErrorText ? true : undefined}
              aria-describedby="claim-phone-help"
              onFocus={() => trackStart("phone")}
              className="num h-6 min-w-0 bg-transparent text-start text-body text-foreground outline-none placeholder:text-muted-foreground-soft"
            />
          </div>
          <div className="mx-4 h-px bg-separator" aria-hidden="true" />
          <div className="flex min-h-14 flex-col justify-center gap-0.5 px-4 py-2">
            <label
              htmlFor="claim-name"
              className="text-footnote font-medium leading-5 text-muted-foreground"
            >
              {labels.nameOptional}
            </label>
            <input
              ref={nameRef}
              id="claim-name"
              name="name"
              type="text"
              autoComplete="name"
              autoCapitalize="words"
              enterKeyHint="go"
              maxLength={80}
              onFocus={() => trackStart("name")}
              className="h-6 min-w-0 bg-transparent text-body text-foreground outline-none placeholder:text-muted-foreground-soft"
            />
          </div>
        </div>

        <p
          id="claim-phone-help"
          role={phoneErrorText ? "alert" : undefined}
          className={cn(
            "min-h-5 px-1 pt-1 text-footnote leading-5",
            phoneErrorText
              ? "font-medium text-destructive"
              : "text-muted-foreground",
          )}
        >
          {phoneErrorText ?? labels.phoneHelp}
        </p>

        {children}

        <p className="mt-3 px-1 text-footnote leading-5 text-muted-foreground">
          {labels.trustLine}
        </p>
        <p className="px-1 text-footnote leading-5 text-muted-foreground">
          {labels.trustPrivacy}
        </p>
        <p className="mt-1 px-1 text-footnote">
          <Link
            href={recoverHref}
            prefetch={false}
            className="font-semibold text-brand"
          >
            {labels.recover}
          </Link>
        </p>

        <label className="mt-3 flex min-h-11 items-start gap-3 rounded-[20px] bg-card px-4 py-3">
          <input
            type="checkbox"
            name="consent"
            className="mt-0.5 size-5 shrink-0 rounded-[6px] accent-primary"
          />
          <span className="text-footnote leading-5 text-foreground/80">
            {labels.consent}
          </span>
        </label>
      </fieldset>

      <div
        className="sticky bottom-0 z-30 -mx-4 mt-auto border-t border-separator bg-background px-4 pt-3"
        style={{ paddingBlockEnd: "max(8px, env(safe-area-inset-bottom))" }}
      >
        <div aria-live="polite" aria-atomic="true">
          {visibleBanner ? (
            <div
              role="alert"
              className="mb-2 rounded-[14px] bg-destructive/10 px-3.5 py-2.5 text-footnote font-medium leading-5 text-destructive"
            >
              {visibleBanner}
              {showWhatsapp ? (
                <>
                  {" "}
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2"
                  >
                    {labels.whatsappCta}
                  </a>
                </>
              ) : null}
            </div>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="mt-2 inline-flex h-14 w-full items-center justify-center rounded-[14px] bg-primary px-4 text-body font-semibold text-primary-foreground transition-colors active:bg-primary-pressed disabled:pointer-events-none disabled:opacity-60"
        >
          {pending ? labels.pending : labels.cta}
        </button>
      </div>
    </form>
  );
}

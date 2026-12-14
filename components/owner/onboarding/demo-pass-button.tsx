"use client";

import { useState, useTransition } from "react";
import { ExternalLink } from "lucide-react";

import { buttonVariants } from "@/components/system/button";
import { cleanupTestRowsAction, createDemoPassAction } from "@/lib/actions/onboarding";
import type { Locale } from "@/lib/domain/locales";

/**
 * Step 2 island: create/open the seeded `is_test` demo pass and clean it up.
 *
 * The customer-app card URL is emitted by the server action (`cardUrl()`), so
 * the shop never builds a customer `<Link>` itself (D5 §3). The card is always a
 * real anchor (popup-safe), and the same surface offers the one-tap soft-delete
 * of the test row (D5 §15) without ever touching a real customer.
 */
export function DemoPassButton({
  locale,
  variant,
  initialHref,
  hasDemo,
  labels,
}: {
  locale: Locale;
  /** One primary per card: only the current step's CTA is filled. */
  variant: "primary" | "secondary";
  initialHref: string | null;
  hasDemo: boolean;
  labels: {
    cta: string;
    badge: string;
    hint: string;
    cleanup: string;
    error: string;
  };
}) {
  const [href, setHref] = useState<string | null>(initialHref);
  const [demoExists, setDemoExists] = useState(hasDemo);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();
  const [cleaning, startCleaning] = useTransition();

  const create = () => {
    setError(false);
    startTransition(async () => {
      const result = await createDemoPassAction({ locale });
      if (!result.ok) {
        setError(true);
        return;
      }
      setHref(result.cardHref);
      setDemoExists(true);
      // Best effort: the anchor below is the guaranteed path.
      window.open(result.cardHref, "_blank", "noopener,noreferrer");
    });
  };

  const cleanup = () => {
    setError(false);
    startCleaning(async () => {
      const result = await cleanupTestRowsAction();
      if (!result.ok) {
        setError(true);
        return;
      }
      setHref(null);
      setDemoExists(false);
    });
  };

  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant })}
        >
          <ExternalLink className="size-4" aria-hidden="true" strokeWidth={1.8} />
          {labels.cta}
        </a>
      ) : (
        <button
          type="button"
          onClick={create}
          disabled={pending}
          className={buttonVariants({ variant })}
        >
          {labels.cta}
        </button>
      )}

      {demoExists ? (
        <button
          type="button"
          onClick={cleanup}
          disabled={cleaning}
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          {labels.cleanup}
        </button>
      ) : null}

      {demoExists ? (
        <p className="text-footnote text-muted-foreground flex w-full flex-wrap items-center gap-1.5">
          <span className="bg-fill text-caption text-foreground rounded-full px-2 py-0.5 font-medium">
            {labels.badge}
          </span>
          <span>{labels.hint}</span>
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-footnote text-destructive w-full">
          {labels.error}
        </p>
      ) : null}
    </div>
  );
}

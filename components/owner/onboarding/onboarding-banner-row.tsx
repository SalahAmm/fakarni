"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";

import { buttonVariants } from "@/components/system/button";

/**
 * The one dismissible Home onboarding row (D2 §8). It is a row, not a modal:
 * the owner can always ignore it, use the tab bar, or open onboarding from the
 * banner. Dismissal is a per-device UI preference only — the progress itself is
 * server-derived and never local. It comes back after 7 days so the ≥80% 6/6
 * completion target is not lost to one early dismissal.
 */
const DISMISS_KEY = "fakarni_onboarding_banner_until_v1";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function OnboardingBannerRow({
  title,
  hint,
  cta,
  dismiss,
  href,
}: {
  title: string;
  hint: string;
  cta: string;
  dismiss: string;
  href: string;
}) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    try {
      const until = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
      // Hydration-safe by design: localStorage is only readable after mount, and
      // the row must render (visible) until a previous dismissal is known.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Number.isFinite(until) && until > Date.now()) setHidden(true);
    } catch {
      // localStorage can be unavailable; the row stays visible.
    }
  }, []);

  const dismissRow = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now() + SEVEN_DAYS_MS));
    } catch {
      // UI-only preference: failing to persist never blocks anything.
    }
  };

  if (hidden) return null;

  return (
    <section
      aria-label={title}
      className="bg-brand-soft flex min-h-14 items-center gap-2 rounded-[20px] px-4 py-2.5"
    >
      <div className="min-w-0 flex-1">
        <p className="text-callout text-brand-soft-foreground truncate font-semibold">{title}</p>
        <p className="text-footnote text-brand-soft-foreground/80 truncate">{hint}</p>
      </div>
      <Link href={href} className={buttonVariants({ variant: "primary", size: "sm" })}>
        {cta}
      </Link>
      <button
        type="button"
        onClick={dismissRow}
        aria-label={dismiss}
        className="text-brand-soft-foreground/70 active:bg-overlay-press inline-flex size-11 shrink-0 items-center justify-center rounded-full"
      >
        <X className="size-4" aria-hidden="true" strokeWidth={1.8} />
      </button>
    </section>
  );
}

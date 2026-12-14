"use client";

import { useEffect, useState } from "react";
import { Smartphone } from "lucide-react";

/**
 * D5 §8 readiness pre-flight: "this phone is for the shop" + the handoff rule.
 *
 * Not counted in 6/6 and never blocks the loop. It is dismissed for 7 days with
 * a local UI preference only; the real shop install prompt is E9/E11's
 * `ShopInstallProvider` (never the customer install sheet), so this card never
 * fakes an installed state — it explains the browser steps and gets out of the
 * way.
 */
const DISMISS_KEY = "fakarni_onboarding_preflight_until_v1";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function OnboardingPreflight({
  title,
  body,
  boundary,
  steps,
  later,
}: {
  title: string;
  body: string;
  boundary: string;
  steps: string;
  later: string;
}) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    try {
      const until = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
      // Hydration-safe by design: the 7-day dismissal is only readable after
      // mount, so the card renders until a previous dismissal is known.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Number.isFinite(until) && until > Date.now()) setHidden(true);
    } catch {
      // Preference storage can be unavailable; the card simply stays visible.
    }
  }, []);

  const dismiss = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now() + SEVEN_DAYS_MS));
    } catch {
      // UI-only preference.
    }
  };

  if (hidden) return null;

  return (
    <section className="bg-card rounded-[20px] p-4">
      <div className="flex items-start gap-3">
        <span className="bg-brand-soft text-brand-soft-foreground flex size-8 shrink-0 items-center justify-center rounded-full">
          <Smartphone className="size-4" aria-hidden="true" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-headline text-foreground font-semibold">{title}</h2>
          <p className="text-callout text-muted-foreground mt-0.5">{body}</p>
          <p className="text-footnote text-muted-foreground mt-1">{steps}</p>
          <p className="text-footnote text-foreground/80 mt-1 font-medium">{boundary}</p>
          <button
            type="button"
            onClick={dismiss}
            className="text-footnote text-primary active:bg-overlay-press mt-2 inline-flex h-11 items-center rounded-[10px] px-1 font-semibold"
          >
            {later}
          </button>
        </div>
      </div>
    </section>
  );
}

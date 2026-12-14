"use client";

import { useEffect, useRef } from "react";

import { markOnboardingCompleteAction } from "@/lib/actions/onboarding";

/**
 * Stores the one-time completion timestamp (D2 §8) after the page has proven
 * 6/6 from real rows. Renders nothing; the server action re-checks progress and
 * is idempotent, so a double mount can never write two completion rows. The
 * session guard keeps a normal onboarding page visit to one extra round-trip.
 */
const SESSION_KEY = "fakarni_onboarding_completed_marker_v1";

export function OnboardingCompletionMarker() {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    try {
      if (window.sessionStorage.getItem(SESSION_KEY) === "1") return;
    } catch {
      // Storage can be unavailable; the server-side idempotency still holds.
    }
    void markOnboardingCompleteAction().then((result) => {
      if (!result.ok) return;
      try {
        window.sessionStorage.setItem(SESSION_KEY, "1");
      } catch {
        // Best effort only.
      }
    });
  }, []);

  return null;
}

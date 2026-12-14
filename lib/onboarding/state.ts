/**
 * Owner onboarding progress (D2 §8 / D5 §8).
 *
 * The six steps are derived from real server rows only — there is no local
 * counter and no `settings.onboarding_state` column (the task forbids schema
 * changes). Each fact below is the timestamp of the row that proves the step:
 *
 *   1 اطبع البوستر            `audit_log` `onboarding.poster.printed`
 *   2 جرّب بطاقة              `audit_log` `onboarding.demo` (survives cleanup)
 *   3 امسحها وسجّل نتيجة       a live `outcomes` row on the `is_test` customer
 *   4 جرّب واتساب             `audit_log` `onboarding.whatsapp_test`
 *   5 زيد صاحبك               `staff` > 1 or any `staff_invites` row
 *   6 اقفل للعميل وافتح       `onboarding.lock` followed by a later login
 *
 * This module is pure (no `server-only`, no DB import) so the derivation is
 * unit-tested in `tests/onboarding.test.ts`; `lib/onboarding/progress.ts` fills
 * the facts from Postgres.
 */

export const ONBOARDING_TOTAL = 6;

/**
 * `audit_log.action` values owned by onboarding. They are the durable proof for
 * the steps that have no domain row of their own, and they stay readable after
 * the demo customer is soft-deleted.
 */
export const ONBOARDING_AUDIT_ACTIONS = {
  posterPrinted: "onboarding.poster.printed",
  demoCreated: "onboarding.demo",
  whatsappTested: "onboarding.whatsapp_test",
  locked: "onboarding.lock",
  testCleaned: "onboarding.test_cleaned",
  completed: "onboarding.completed",
} as const;

/** First-party funnel event from D2 §14; props never contain PII. */
export const ONBOARDING_EVENT = "shop.onboarding.step_done";

export type OnboardingStepId = 1 | 2 | 3 | 4 | 5 | 6;

/** The D2 §8 minimum «جاهز» set: print the poster, try a card, record an outcome. */
export const ONBOARDING_READY_STEPS: readonly OnboardingStepId[] = [1, 2, 3];

export const ONBOARDING_STEP_IDS: readonly OnboardingStepId[] = [1, 2, 3, 4, 5, 6];

export type OnboardingFacts = {
  posterPrintedAt: Date | null;
  /** The seeded demo pass was created (audit row kept after cleanup). */
  demoPassCreatedAt: Date | null;
  /** One non-reverted outcome on the `is_test` demo customer. */
  outcomeRecordedAt: Date | null;
  /** The manual WhatsApp handoff was confirmed by the owner. */
  whatsappTestedAt: Date | null;
  /** A second staff member or a single-use invite row exists. */
  staffInvitedAt: Date | null;
  /** «قفل للعميل» was tapped from onboarding. */
  lockAt: Date | null;
  /** The first successful login (unlock) after `lockAt`, or null. */
  unlockAt: Date | null;
};

export const EMPTY_ONBOARDING_FACTS: OnboardingFacts = {
  posterPrintedAt: null,
  demoPassCreatedAt: null,
  outcomeRecordedAt: null,
  whatsappTestedAt: null,
  staffInvitedAt: null,
  lockAt: null,
  unlockAt: null,
};

export type OnboardingProgress = {
  /** Number of completed steps, 0–6. */
  done: number;
  total: typeof ONBOARDING_TOTAL;
  /** First incomplete step id, or null when all six are done. */
  nextStep: OnboardingStepId | null;
  /** Completion per step id (`steps[0]` is step 1). */
  steps: [boolean, boolean, boolean, boolean, boolean, boolean];
  /** Steps 1–3 done: the owner can take walk-ins. */
  ready: boolean;
  /** All six done: the shop loop is proven end to end. */
  complete: boolean;
};

/**
 * Step 6 is only proven by a *sequence*: locking and then getting back in. A
 * login before the lock (or from another tab) never counts.
 */
export function lockVerified(facts: Pick<OnboardingFacts, "lockAt" | "unlockAt">): boolean {
  if (!facts.lockAt || !facts.unlockAt) return false;
  return facts.unlockAt.getTime() >= facts.lockAt.getTime();
}

export function computeOnboardingProgress(facts: OnboardingFacts): OnboardingProgress {
  const steps: OnboardingProgress["steps"] = [
    facts.posterPrintedAt !== null,
    facts.demoPassCreatedAt !== null,
    facts.outcomeRecordedAt !== null,
    facts.whatsappTestedAt !== null,
    facts.staffInvitedAt !== null,
    lockVerified(facts),
  ];

  const done = steps.filter(Boolean).length;
  const firstIncomplete = steps.findIndex((step) => !step);
  const nextStep = firstIncomplete === -1 ? null : ((firstIncomplete + 1) as OnboardingStepId);
  const ready = ONBOARDING_READY_STEPS.every((step) => steps[step - 1]);

  return {
    done,
    total: ONBOARDING_TOTAL,
    nextStep,
    steps,
    ready,
    complete: done === ONBOARDING_TOTAL,
  };
}

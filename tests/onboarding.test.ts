import { describe, expect, it } from "vitest";

import {
  EMPTY_ONBOARDING_FACTS,
  ONBOARDING_TOTAL,
  computeOnboardingProgress,
  lockVerified,
  type OnboardingFacts,
} from "@/lib/onboarding/state";

const T0 = new Date("2026-12-14T08:00:00.000Z");
const T1 = new Date("2026-12-14T08:05:00.000Z");

function facts(patch: Partial<OnboardingFacts> = {}): OnboardingFacts {
  return { ...EMPTY_ONBOARDING_FACTS, ...patch };
}

describe("onboarding progress (D2 §8)", () => {
  it("starts at 0/6 with step 1 as next", () => {
    const progress = computeOnboardingProgress(facts());
    expect(progress.done).toBe(0);
    expect(progress.total).toBe(ONBOARDING_TOTAL);
    expect(progress.nextStep).toBe(1);
    expect(progress.ready).toBe(false);
    expect(progress.complete).toBe(false);
    expect(progress.steps).toEqual([false, false, false, false, false, false]);
  });

  it("derives each step from its own real row", () => {
    const progress = computeOnboardingProgress(
      facts({ posterPrintedAt: T0, demoPassCreatedAt: T0, outcomeRecordedAt: T0 }),
    );
    expect(progress.steps).toEqual([true, true, true, false, false, false]);
    expect(progress.done).toBe(3);
    expect(progress.nextStep).toBe(4);
    // D2: steps 1–3 are the minimum «جاهز» set.
    expect(progress.ready).toBe(true);
    expect(progress.complete).toBe(false);
  });

  it("keeps step 2 done after the test row is cleaned up", () => {
    // The fact is the creation audit row, not the live row, so soft-deleting
    // the demo customer (D5 §15 "cleanup after 7 days") never regresses «2/6».
    const progress = computeOnboardingProgress(facts({ demoPassCreatedAt: T0 }));
    expect(progress.steps[1]).toBe(true);
    expect(progress.done).toBe(1);
  });

  it("resumes at the first gap, not at the count", () => {
    // Poster and outcome done but the demo card step was skipped: the resume
    // point is step 2 even though two other steps are already behind the owner.
    const progress = computeOnboardingProgress(
      facts({ posterPrintedAt: T0, outcomeRecordedAt: T0, staffInvitedAt: T0 }),
    );
    expect(progress.done).toBe(3);
    expect(progress.nextStep).toBe(2);
  });

  it("does not call the shop ready on only the poster", () => {
    expect(computeOnboardingProgress(facts({ posterPrintedAt: T0 })).ready).toBe(false);
    expect(computeOnboardingProgress(facts({ demoPassCreatedAt: T0 })).ready).toBe(false);
  });

  it("requires poster + demo + outcome for «جاهز», not WhatsApp or invite", () => {
    const ready = computeOnboardingProgress(
      facts({
        posterPrintedAt: T0,
        demoPassCreatedAt: T0,
        outcomeRecordedAt: T0,
        whatsappTestedAt: T0,
        staffInvitedAt: T0,
      }),
    );
    expect(ready.ready).toBe(true);
    expect(ready.done).toBe(5);
    expect(ready.nextStep).toBe(6);
  });

  it("reports 6/6 and no next step when all six are proven", () => {
    const progress = computeOnboardingProgress(
      facts({
        posterPrintedAt: T0,
        demoPassCreatedAt: T0,
        outcomeRecordedAt: T0,
        whatsappTestedAt: T0,
        staffInvitedAt: T0,
        lockAt: T0,
        unlockAt: T1,
      }),
    );
    expect(progress.done).toBe(6);
    expect(progress.nextStep).toBeNull();
    expect(progress.complete).toBe(true);
    expect(progress.ready).toBe(true);
  });

  it("never counts a lock without a later unlock", () => {
    expect(lockVerified({ lockAt: T0, unlockAt: null })).toBe(false);
    expect(lockVerified({ lockAt: null, unlockAt: T1 })).toBe(false);
    // An unlock from before the lock is not proof of coming back in.
    expect(lockVerified({ lockAt: T1, unlockAt: T0 })).toBe(false);
    expect(lockVerified({ lockAt: T0, unlockAt: T0 })).toBe(true);
    expect(computeOnboardingProgress(facts({ lockAt: T1, unlockAt: T0 })).steps[5]).toBe(false);
  });
});

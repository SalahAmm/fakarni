import type { Metadata } from "next";
import Link from "next/link";

import {
  lockForOnboardingAction,
  openDemoScanAction,
  printPosterAction,
} from "@/lib/actions/onboarding";
import { DemoPassButton } from "@/components/owner/onboarding/demo-pass-button";
import { OnboardingCompletionMarker } from "@/components/owner/onboarding/onboarding-completion-marker";
import { OnboardingPreflight } from "@/components/owner/onboarding/onboarding-preflight";
import { OnboardingStepCard } from "@/components/owner/onboarding/step-card";
import { WhatsappTestButton } from "@/components/owner/onboarding/whatsapp-test-button";
import { buttonVariants } from "@/components/system/button";
import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import { cardUrl } from "@/lib/domain/urls";
import { getCopy, getShopCopy } from "@/lib/i18n/v2";
import { getOnboardingProgress } from "@/lib/onboarding/progress";
import { getShopLocale } from "@/lib/shop/locale";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getShopLocale();
  return {
    title: getShopCopy(locale).onboarding.title,
    robots: { index: false, follow: false },
  };
}

/**
 * Owner onboarding — the six D2 §8 steps, resumable and derived from real rows.
 *
 * Every step is a normal row on a normal page: the owner can skip, use the tab
 * bar, or come back later, and the checklist never blocks the shop loop. Steps 1
 * and 6 are Server Action forms (they leave the page), step 2 and 4 are small
 * islands (new tab / WhatsApp + copy fallback), steps 3 and 5 are plain links to
 * existing owner surfaces. Progress is re-read on every render from
 * `getOnboardingProgress()` — there is no client-side counter and no schema
 * addition.
 */
export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ locked?: string; error?: string }>;
}) {
  const locale = await getShopLocale();
  const shop = getShopCopy(locale);
  const copy = shop.onboarding;
  const ownerCopy = getCopy(locale);
  const context = await requireStaffPage("owner");
  const { progress, demo } = await getOnboardingProgress(context.staff.id);
  const { error } = await searchParams;

  const progressLabel = copy.progress
    .replace("{done}", String(progress.done))
    .replace("{total}", String(progress.total));
  const demoHref =
    demo && demo.cardActive ? cardUrl(locale, demo.publicToken) : null;
  const stepDone = (step: number) => progress.steps[step - 1] === true;
  const variantFor = (step: number) =>
    progress.nextStep === step ? ("primary" as const) : ("secondary" as const);
  const skipFor = (step: number) => ({
    href: step < 6 ? `#step-${step + 1}` : "/shop",
    label: copy.skip,
  });

  return (
    <div className="space-y-3">
      <PageTitle
        title={copy.title}
        subtitle={copy.sub}
        actions={
          // A quiet counter pill, not floating digits: «0/6» stays legible at
          // arm's length and `.num` keeps the Latin digits LTR inside RTL.
          <span
            aria-label={progressLabel}
            className="num bg-fill text-foreground inline-flex items-center rounded-full px-3 py-1.5 text-callout font-semibold"
          >
            {progressLabel}
          </span>
        }
      />

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.done}
        aria-valuetext={progressLabel}
        aria-label={progressLabel}
        className="bg-fill ring-separator/60 h-2 overflow-hidden rounded-full ring-1 ring-inset"
      >
        <div
          className="bg-primary h-full rounded-full"
          style={{ width: `${(progress.done / progress.total) * 100}%` }}
        />
      </div>

      {progress.done > 0 && !progress.complete ? (
        <p className="text-footnote text-muted-foreground px-1">{copy.resume}</p>
      ) : null}

      {error === "demo" ? (
        <p role="alert" className="text-footnote text-destructive px-1">
          {copy.error}
        </p>
      ) : null}

      <OnboardingPreflight
        title={copy.preflight.title}
        body={copy.preflight.body}
        boundary={copy.preflight.boundary}
        steps={shop.shop.install.steps}
        later={copy.preflight.later}
      />

      <ol className="space-y-3">
        <OnboardingStepCard
          step={1}
          title={copy.step1.title}
          why={copy.step1.why}
          done={stepDone(1)}
          current={progress.nextStep === 1}
          skip={stepDone(1) ? null : skipFor(1)}
        >
          <form action={printPosterAction}>
            <button type="submit" className={buttonVariants({ variant: variantFor(1) })}>
              {copy.step1.cta}
            </button>
          </form>
        </OnboardingStepCard>

        <OnboardingStepCard
          step={2}
          title={copy.step2.title}
          why={copy.step2.why}
          done={stepDone(2)}
          current={progress.nextStep === 2}
          skip={stepDone(2) ? null : skipFor(2)}
        >
          <DemoPassButton
            locale={locale}
            variant={variantFor(2)}
            initialHref={demoHref}
            hasDemo={demo !== null}
            labels={{
              cta: copy.step2.cta,
              badge: copy.testBadge,
              hint: copy.testHint,
              cleanup: shop.bulk.delete,
              error: copy.error,
            }}
          />
        </OnboardingStepCard>

        <OnboardingStepCard
          step={3}
          title={copy.step3.title}
          why={copy.step3.why}
          done={stepDone(3)}
          current={progress.nextStep === 3}
          skip={stepDone(3) ? null : skipFor(3)}
        >
          <form action={openDemoScanAction}>
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" className={buttonVariants({ variant: variantFor(3) })}>
              {copy.step3.cta}
            </button>
          </form>
        </OnboardingStepCard>

        <OnboardingStepCard
          step={4}
          title={copy.step4.title}
          why={copy.step4.why}
          done={stepDone(4)}
          current={progress.nextStep === 4}
          skip={stepDone(4) ? null : skipFor(4)}
        >
          <WhatsappTestButton
            locale={locale}
            variant={variantFor(4)}
            labels={{
              cta: copy.step4.cta,
              open: ownerCopy.queue.openWhatsapp,
              copy: ownerCopy.queue.copy,
              copied: ownerCopy.queue.copied,
              confirm: ownerCopy.queue.confirmQuestion,
              yes: ownerCopy.queue.confirmYes,
              no: ownerCopy.queue.confirmNo,
              sent: ownerCopy.queue.sent,
              error: copy.error,
            }}
          />
        </OnboardingStepCard>

        <OnboardingStepCard
          step={5}
          title={copy.step5.title}
          why={copy.step5.why}
          done={stepDone(5)}
          current={progress.nextStep === 5}
          skip={stepDone(5) ? null : skipFor(5)}
        >
          <Link href="/shop/team" className={buttonVariants({ variant: variantFor(5) })}>
            {copy.step5.cta}
          </Link>
        </OnboardingStepCard>

        <OnboardingStepCard
          step={6}
          title={copy.step6.title}
          why={copy.step6.why}
          done={stepDone(6)}
          current={progress.nextStep === 6}
          skip={stepDone(6) ? null : skipFor(6)}
        >
          <form action={lockForOnboardingAction}>
            <button type="submit" className={buttonVariants({ variant: variantFor(6) })}>
              {copy.step6.cta}
            </button>
          </form>
        </OnboardingStepCard>
      </ol>

      {progress.complete ? (
        <section
          role="status"
          className="bg-brand-soft text-brand-soft-foreground rounded-[20px] p-4"
        >
          <p className="text-headline font-semibold">{copy.done}</p>
          <Link href="/shop" className={`${buttonVariants({ variant: "primary" })} mt-3`}>
            {shop.shop.tab.home}
          </Link>
          <OnboardingCompletionMarker />
        </section>
      ) : progress.ready ? (
        <section role="status" className="bg-card rounded-[20px] p-4">
          <p className="text-headline text-foreground font-semibold">{copy.ready}</p>
          <p className="text-callout text-muted-foreground mt-1">{copy.readyHint}</p>
        </section>
      ) : null}
    </div>
  );
}

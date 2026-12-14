import type { Locale } from "@/lib/domain/locales";
import { getShopContext } from "@/lib/auth/guard";
import { getShopCopy } from "@/lib/i18n/v2";
import { getOnboardingProgress } from "@/lib/onboarding/progress";

import { OnboardingBannerRow } from "./onboarding-banner-row";

/**
 * The single Home onboarding banner (D2 §8 / D5 §8).
 *
 * Contract: it takes only the shop locale, derives everything else from real
 * rows, returns `null` once the six steps are done, and renders exactly one
 * dismissible row that links to `/shop/onboarding`. It never blocks the Home
 * loop and never opens a modal, so E7 can mount it as the first row after the
 * page title without any other coupling.
 */
export async function OnboardingBanner({ locale }: { locale: Locale }) {
  const context = await getShopContext();
  if (!context) return null;
  // Onboarding is the owner's first run; managers and counters never see it.
  if (context.staff.role !== "owner") return null;

  const { progress } = await getOnboardingProgress(context.staff.id);
  if (progress.complete) return null;

  const copy = getShopCopy(locale).onboarding;
  const hint = copy.card.hint
    .replace("{done}", String(progress.done))
    .replace("{total}", String(progress.total));

  return (
    <OnboardingBannerRow
      title={copy.card.title}
      hint={hint}
      cta={copy.card.cta}
      dismiss={copy.card.dismiss}
      href="/shop/onboarding"
    />
  );
}

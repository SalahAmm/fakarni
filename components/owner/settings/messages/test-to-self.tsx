import { Send } from "lucide-react";

import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

import { SectionHeading, StateChip } from "./rows";

/**
 * Test-to-self card (D3 §Review/Test-to-self, D2 §7).
 *
 * Two honest paths, never a fake send:
 * - Manual: a `wa.me` handoff to the shop's own WhatsApp number with a prefilled
 *   sample; the owner presses send in WhatsApp and nothing is counted.
 * - Cloud: the real provider test lives on each approved template row below
 *   (`templates.test`), because the first Cloud send is gated per template +
 *   locale and a campaign row must not be invented here.
 */
export function TestToSelf({
  locale,
  isOwner,
  manualHref,
  shopPhone,
}: {
  locale: Locale;
  isOwner: boolean;
  manualHref: string;
  /** Already formatted in the shop's local `05…` shape. */
  shopPhone: string;
}) {
  const copy = getShopCopy(locale);
  const [before, after] = copy.messages.test.cta.split("{phone}");

  return (
    <section
      id="messaging-test"
      aria-label={copy.messages.test.title}
      className="rounded-[20px] bg-card px-4 py-4"
    >
      <SectionHeading
        icon={<Send />}
        title={copy.messages.test.title}
        hint={copy.messages.test.hint}
      />
      <p className="mt-1 text-caption text-muted-foreground">
        {copy.messages.review.testRequired}
      </p>
      {isOwner ? (
        <a
          href={manualHref}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex min-h-12 items-center justify-center rounded-[14px] bg-fill px-4 text-center text-callout font-semibold text-foreground active:bg-overlay-press"
        >
          <span className="text-balance">
            {before}
            <bdi dir="ltr">{shopPhone}</bdi>
            {after}
          </span>
        </a>
      ) : (
        <div className="mt-3 flex items-center gap-2">
          <StateChip tone="muted">{copy.flags.readOnly}</StateChip>
          <p className="text-footnote font-medium text-muted-foreground">
            {copy.messages.gate.managerOnly}
          </p>
        </div>
      )}
      <p className="mt-2 text-caption text-muted-foreground">{copy.messages.channel.manualHint}</p>
    </section>
  );
}

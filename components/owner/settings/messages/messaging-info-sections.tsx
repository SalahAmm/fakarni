import { Clock3, History, Wallet } from "lucide-react";

import { Num } from "@/components/system/num";
import type { MessagingAuditEntry } from "@/app/(shop)/shop/(protected)/settings/messages/messaging-settings-data";
import type { Locale } from "@/lib/domain/locales";
import { DEFAULT_CAMPAIGN_DAILY_CAP } from "@/lib/domain/messaging";
import { formatDateTime } from "@/lib/domain/time";
import { getShopCopy } from "@/lib/i18n/v2";

import { FixAction, InfoRow, SectionHeading, StateChip } from "./rows";

/**
 * Read-only halves of Messaging Settings.
 *
 * The schema has no settings-level per-message price, monthly spend cap or
 * campaign daily cap columns yet (E4 reported the follow-up), and the window,
 * quiet hours and 14-day frequency are fixed contract values in v1. The screen
 * therefore states them without faking a save; the only honest fix offered is
 * the per-campaign cap in the composer (E11), where the engine reads it.
 */

export function SpendCostSection({
  locale,
  isOwner,
}: {
  locale: Locale;
  isOwner: boolean;
}) {
  const copy = getShopCopy(locale);

  return (
    <section
      id="messaging-spend"
      aria-label={copy.settings.messages.price}
      className="rounded-[20px] bg-card px-4 py-4"
    >
      <SectionHeading
        icon={<Wallet />}
        title={copy.settings.messages.price}
        hint={copy.settings.messages.priceHint}
      />
      <div className="mt-1">
        <InfoRow
          label={copy.settings.messages.price}
          value={<StateChip tone="muted">{copy.settings.messages.priceUnknown}</StateChip>}
        />
        <InfoRow
          label={copy.settings.messages.cap}
          value={<StateChip tone="blocked">{copy.messages.gate.spend}</StateChip>}
          hint={copy.settings.messages.capHint}
        />
        <InfoRow
          label={copy.settings.messages.dailyCap}
          value={<Num>{DEFAULT_CAMPAIGN_DAILY_CAP}</Num>}
          hint={copy.settings.messages.dailyCapHint}
        />
        <InfoRow
          label={copy.messages.review.costUnknown}
          hint={copy.messages.review.costHint}
          action={
            isOwner ? (
              <FixAction href="/shop/messages/new" label={copy.messages.gate.fix.spend} />
            ) : undefined
          }
        />
      </div>
    </section>
  );
}

export function SendWindowSection({ locale }: { locale: Locale }) {
  const copy = getShopCopy(locale);

  return (
    <section
      id="messaging-window"
      aria-label={copy.messages.timing.title}
      className="rounded-[20px] bg-card px-4 py-4"
    >
      <SectionHeading
        icon={<Clock3 />}
        title={copy.messages.timing.title}
        hint={copy.flags.readOnly}
      />
      <div className="mt-1">
        <InfoRow label={copy.settings.messages.window} />
        <InfoRow label={copy.settings.messages.quiet} />
        <InfoRow label={copy.settings.messages.frequency} hint={copy.settings.messages.frequencyFixed} />
        <InfoRow label={copy.messages.timing.snap} />
      </div>
    </section>
  );
}

export type { MessagingAuditEntry };

/** Recent messaging-setting changes, read from `audit_log` (ADR 0010). */
export function MessagingAuditSection({
  locale,
  entries,
}: {
  locale: Locale;
  entries: MessagingAuditEntry[];
}) {
  const copy = getShopCopy(locale);

  const actionLabel = (action: string): string => {
    if (action === "messaging.settings") return copy.settings.messages.title;
    if (action.startsWith("template.")) return copy.templates.title;
    if (action === "campaign.test") return copy.messages.test.title;
    return copy.messages.title;
  };

  return (
    <section
      id="messaging-audit"
      aria-label={copy.messages.home.history}
      className="rounded-[20px] bg-card px-4 py-4"
    >
      <SectionHeading icon={<History />} title={copy.messages.home.history} />
      {entries.length === 0 ? (
        <p className="py-2 text-footnote text-muted-foreground">{copy.empty.history}</p>
      ) : (
        <ul className="mt-1 divide-y divide-separator/60">
          {entries.map((entry) => (
            <li key={entry.id} className="flex min-h-11 items-center justify-between gap-3 py-1.5">
              <span className="min-w-0">
                <span className="block truncate text-callout text-foreground">
                  {actionLabel(entry.action)}
                </span>
                {entry.actorName ? (
                  <span className="block truncate text-caption text-muted-foreground">
                    {entry.actorName}
                  </span>
                ) : null}
              </span>
              <Num className="shrink-0 text-caption text-muted-foreground">
                {formatDateTime(entry.createdAt, locale, {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                })}
              </Num>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

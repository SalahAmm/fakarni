import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Num } from "@/components/system/num";
import { requireStaffPage } from "@/lib/auth/guard";
import { getMessagingOverview } from "@/lib/db/queries/owner/settings";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { robots: { index: false } };

function InfoRow({ label, value, hint }: { label: string; value?: ReactNode; hint?: string }) {
  return (
    <div className="border-t border-separator/60 py-2 first:border-t-0">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className="text-callout text-foreground">{label}</span>
        {value ? (
          <span className="text-end text-callout font-semibold text-foreground">{value}</span>
        ) : null}
      </div>
      {hint ? <p className="text-caption text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/**
 * Messages section (D2 §7): template state, send window, quiet hours, frequency
 * cap, official-WhatsApp state and the daily cap are shown from real settings.
 *
 * Read-only in this slice: the editable caps/kill switch belong to E4's
 * messaging UI (the engine reads these settings), so this screen never fakes a
 * save. Owner-only: `requireStaff("owner")` keeps it that way once E3 lands.
 */
export default async function SettingsMessagesPage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const settings = await requireStaffPage("owner").then((context) => context.settings);
  const templates = await getMessagingOverview();

  return (
    <div className="space-y-3">
      <h1 className="sr-only">{copy.settings.hub.messages}</h1>
      <p className="px-1 pt-1 text-footnote text-muted-foreground">
        {copy.settings.hub.messagesHint}
      </p>
      <section className="rounded-[20px] bg-card px-4 py-4">
        <InfoRow
          label={copy.settings.messages.templates}
          value={copy.settings.messages.templatesStatus
            .replace("{approved}", String(templates.templatesApproved))
            .replace("{pending}", String(templates.templatesPending))}
        />
        <InfoRow label={copy.settings.messages.window} />
        <InfoRow label={copy.settings.messages.frequency} hint={copy.settings.messages.frequencyFixed} />
        <InfoRow label={copy.settings.messages.quiet} />
        <InfoRow
          label={copy.settings.messages.cloud}
          value={
            settings.whatsappCloudEnabled
              ? copy.settings.messages.cloudOn
              : copy.settings.messages.cloudOff
          }
          hint={copy.settings.messages.cloudHint}
        />
        <InfoRow
          label={copy.settings.messages.dailyCap}
          value={<Num>{settings.reminderDailyCap}</Num>}
          hint={copy.settings.messages.dailyCapHint}
        />
        {settings.messagingKillSwitch ? (
          <InfoRow label={copy.settings.messages.killOn} hint={copy.settings.messages.killHint} />
        ) : null}
        <p className="pt-2 text-caption text-muted-foreground">
          {copy.settings.messages.managerOnly}
        </p>
      </section>
    </div>
  );
}

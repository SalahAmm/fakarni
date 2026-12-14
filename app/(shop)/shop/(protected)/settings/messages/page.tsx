import type { Metadata } from "next";

import { ChannelSettings } from "@/components/owner/settings/messages/channel-settings";
import { CloudGates } from "@/components/owner/settings/messages/cloud-gates";
import {
  MessagingAuditSection,
  SendWindowSection,
  SpendCostSection,
} from "@/components/owner/settings/messages/messaging-info-sections";
import { TemplateManager } from "@/components/owner/settings/messages/template-manager";
import { TestToSelf } from "@/components/owner/settings/messages/test-to-self";
import { KillSwitchCard } from "@/components/owner/messages/kill-switch";
import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import { formatAlgerianPhoneLocal, phoneDigits } from "@/lib/domain/phone";
import { renderTemplate } from "@/lib/domain/templates";
import { appendStopLine } from "@/lib/notifications/messaging/content";
import { getShopCopy } from "@/lib/i18n/v2";
import { getShopLocale } from "@/lib/shop/locale";

import { loadMessagingSettingsPageData } from "./messaging-settings-data";
import { cloudGateState } from "./messaging-settings-model";

export const metadata: Metadata = { robots: { index: false } };

/**
 * Messaging Settings (D2 §7 «الرسائل», D3 channels/gates/templates/kill switch).
 *
 * Editable for the owner — channel flags, Cloud gates with one fix each,
 * template library create/edit/record-status, test-to-self, kill switch — and
 * read-only for a manager, who reaches this section directly. Every mutation
 * goes through E4's owner-guarded Server Actions; the UI never fakes a save and
 * never claims a provider approval, delivery or automatic WhatsApp.
 *
 * The spend cap, per-message price and daily campaign cap have no settings
 * columns yet (E4 follow-up): the screen states that honestly and points at the
 * per-campaign cap the engine actually reads. Quiet hours, the 09:00–19:00
 * window and the 14-day frequency are fixed v1 contract values, so they are
 * read-only.
 */
export default async function SettingsMessagesPage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  // Manager keeps read-only access; every mutating Server Action is owner-only.
  const context = await requireStaffPage("manager");
  const isOwner = context.staff.role === "owner";
  const settings = context.settings;
  const data = await loadMessagingSettingsPageData();

  const gates = cloudGateState({
    whatsappCloudEnabled: data.snapshot.cloudEnabled,
    whatsappCloudConfigured: data.snapshot.cloudConfigured,
    webhookConfigured: data.snapshot.webhookConfigured,
    approvedTemplates: data.counts.cloudApproved,
    marketingConsented: data.marketingConsented,
    // No settings-level monthly cap column yet; the engine reads the
    // per-campaign cap. Never present this gate as green without a real cap.
    spendCapConfigured: false,
  });

  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;
  const giftName = locale === "ar" ? settings.giftNameAr : settings.giftNameFr;
  // A readable sample for the owner's own number: the playbook default with the
  // shop's real values and the non-editable STOP line, sent by hand in WhatsApp.
  const manualSample = appendStopLine(
    renderTemplate(copy.playbook.followup.default, {
      name: shopName,
      shop: shopName,
      gift: giftName,
      url: "",
    }),
  );
  const manualHref = `https://wa.me/${phoneDigits(settings.whatsappE164)}?text=${encodeURIComponent(
    manualSample,
  )}`;
  const shopPhone = formatAlgerianPhoneLocal(settings.whatsappE164);

  return (
    <div className="space-y-3">
      <PageTitle
        title={copy.settings.messages.title}
        subtitle={copy.settings.hub.messagesHint}
      />
      {!isOwner ? (
        <p className="px-1 text-footnote font-medium text-muted-foreground">{copy.flags.readOnly}</p>
      ) : null}

      <ChannelSettings
        locale={locale}
        isOwner={isOwner}
        pushDevices={data.pushDevices}
        settings={{
          pushChannelEnabled: data.snapshot.pushEnabled,
          whatsappManualEnabled: data.snapshot.manualEnabled,
          whatsappCloudEnabled: data.snapshot.cloudEnabled,
          whatsappCloudConfigured: data.snapshot.cloudConfigured,
          webhookConfigured: data.snapshot.webhookConfigured,
        }}
      />

      <KillSwitchCard locale={locale} killSwitch={data.snapshot.killSwitch} isOwner={isOwner} />

      <CloudGates
        locale={locale}
        isOwner={isOwner}
        gates={gates}
        approvedTemplates={data.counts.approved}
        pendingTemplates={data.counts.pending}
      />

      <TemplateManager locale={locale} isOwner={isOwner} groups={data.groups} />

      <TestToSelf locale={locale} isOwner={isOwner} manualHref={manualHref} shopPhone={shopPhone} />

      <SpendCostSection locale={locale} isOwner={isOwner} />
      <SendWindowSection locale={locale} />
      <MessagingAuditSection locale={locale} entries={data.recentAudit} />
    </div>
  );
}

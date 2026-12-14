import type { Metadata } from "next";
import Link from "next/link";
import {
  BellRing,
  FileText,
  Gift,
  History,
  MessageCircle,
  MessagesSquare,
  Newspaper,
  Sparkles,
} from "lucide-react";

import { KillSwitchCard } from "@/components/owner/messages/kill-switch";
import { buttonVariants } from "@/components/system/button";
import { Num } from "@/components/system/num";
import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import type { Locale } from "@/lib/domain/locales";
import { formatDate, formatTime } from "@/lib/domain/time";
import { campaignStateLabelKey, nextMessagesPrimary } from "@/lib/domain/messages-lane";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

import { getMessagesHomeData, type MessagesHomeData } from "./messages-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "الرسائل", robots: { index: false } };

type Channel = "push" | "whatsapp_manual" | "whatsapp_cloud";

function channelLabel(locale: Locale, channel: string): string {
  const copy = getShopCopy(locale);
  if (channel === "push") return copy.messages.channel.push;
  if (channel === "whatsapp_manual") return copy.messages.channel.manual;
  return copy.messages.channel.cloud;
}

function clock(locale: Locale, value: string): string {
  return formatTime(value, locale, { hour: "2-digit", minute: "2-digit", hour12: false });
}

function when(locale: Locale, value: string | null): string | null {
  if (!value) return null;
  return `${formatDate(value, locale, { day: "numeric", month: "short" })} · ${clock(locale, value)}`;
}

/**
 * Messages home — playbooks first, campaigns second (D3 §Messages home).
 *
 * One deterministic primary (pending manual → draft → scheduled today → start),
 * four plain-language playbooks with readiness, the campaign list with honest
 * states, and the owner-only kill switch. No charts, no customer claim.
 */
export default async function MessagesHomePage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const context = await requireStaffPage("manager");
  const isOwner = context.staff.role === "owner";
  const data: MessagesHomeData = await getMessagesHomeData();

  const settings = context.settings;
  const killSwitch = settings.messagingKillSwitch;
  const pendingManual = data.counts.pendingManual;
  const scheduledToday = data.counts.scheduledToday;
  const nextKey = nextMessagesPrimary({
    pendingManual,
    drafts: data.drafts,
    scheduledToday,
  });

  const nextLabels: Record<typeof nextKey, string> = {
    pendingManual: copy.messages.home.pendingManual,
    continueDraft: copy.messages.home.continueDraft,
    viewScheduled: copy.messages.home.viewScheduled,
    start: copy.messages.home.start,
  };
  const nextHref =
    nextKey === "pendingManual"
      ? "/shop/messages/manual"
      : nextKey === "continueDraft" && data.latestDraftId
        ? `/shop/messages/${data.latestDraftId}`
        : nextKey === "viewScheduled"
          ? "/shop/messages/history?state=scheduled"
          : "/shop/messages/new";

  const liveCampaigns = data.campaigns.filter((campaign) =>
    ["scheduled", "sending", "paused"].includes(campaign.status),
  );
  const historyCampaigns = data.campaigns
    .filter((campaign) => ["completed", "cancelled", "failed"].includes(campaign.status))
    .slice(0, 6);
  const draftCampaigns = data.campaigns.filter((campaign) => campaign.status === "draft");

  const campaignTitle = (titleAr: string, titleFr: string) =>
    locale === "ar" ? titleAr : titleFr || titleAr;

  const planCards = [
    {
      key: "reminder",
      icon: BellRing,
      title: copy.messages.plan.reminder,
      state: data.reminder.enabled
        ? copy.messages.plan.state.engine
        : copy.messages.plan.state.paused,
      stateTone: data.reminder.enabled ? "ready" : "muted",
      hint: copy.messages.plan.reminderHint,
      meta: [
        data.reminder.nextRunAt
          ? copy.messages.plan.nextRun.replace(
              "{time}",
              when(locale, data.reminder.nextRunAt) ?? "",
            )
          : null,
        data.reminder.lastRunAt
          ? copy.messages.plan.lastResult.replace(
              "{result}",
              clock(locale, data.reminder.lastRunAt),
            )
          : null,
        copy.messages.plan.readOnly,
      ].filter(Boolean) as string[],
      href: "/shop/settings",
      primary: isOwner ? copy.messages.gate.fix.provider : null,
    },
    {
      key: "followup",
      icon: Sparkles,
      title: copy.messages.plan.followup,
      state:
        data.consented.whatsapp > 0
          ? copy.messages.plan.state.ready
          : copy.messages.plan.state.needsSetup,
      stateTone: data.consented.whatsapp > 0 ? "ready" : "muted",
      hint: copy.messages.plan.followupHint,
      meta: [copy.automation.consented.replace("{n}", String(data.consented.whatsapp))],
      href: "/shop/messages/new?plan=followup",
      primary: copy.messages.home.start,
    },
    {
      key: "winback",
      icon: Gift,
      title: copy.messages.plan.winback,
      state:
        data.consented.whatsapp > 0
          ? copy.messages.plan.state.ready
          : copy.messages.plan.state.needsSetup,
      stateTone: data.consented.whatsapp > 0 ? "ready" : "muted",
      hint: copy.messages.plan.winbackHint,
      meta: [copy.automation.consented.replace("{n}", String(data.consented.whatsapp))],
      href: "/shop/messages/new?plan=winback",
      primary: copy.messages.home.start,
    },
    {
      key: "news",
      icon: Newspaper,
      title: copy.messages.plan.news,
      state:
        data.consented.whatsapp > 0
          ? copy.messages.plan.state.ready
          : copy.messages.plan.state.noConsent,
      stateTone: data.consented.whatsapp > 0 ? "ready" : "blocked",
      hint: copy.messages.plan.newsHint,
      meta: [copy.automation.consented.replace("{n}", String(data.consented.whatsapp))],
      href: "/shop/messages/new?plan=news",
      primary: copy.messages.home.start,
    },
  ];

  return (
    <div className="space-y-3">
      <PageTitle
        title={copy.messages.title}
        subtitle={copy.messages.home.status
          .replace("{pending}", String(pendingManual))
          .replace("{scheduled}", String(scheduledToday))}
        actions={
          <span
            className={`inline-flex h-8 items-center rounded-full px-3 text-caption font-semibold ${
              killSwitch
                ? "bg-destructive/10 text-destructive"
                : "bg-success-soft text-success"
            }`}
          >
            {killSwitch ? copy.messages.home.killOn : copy.messages.home.killOff}
          </span>
        }
      />

      {pendingManual > 0 ? (
        <Link
          href="/shop/messages/manual"
          className="flex min-h-14 items-center gap-3 rounded-[20px] bg-card px-4 py-3 active:bg-overlay-press"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
            <MessageCircle className="size-5" aria-hidden="true" strokeWidth={1.8} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-callout font-semibold text-foreground">
              {copy.messages.home.queue.replace("{n}", String(pendingManual))}
            </span>
            <span className="block text-caption text-muted-foreground">
              {copy.messages.channel.manualHint}
            </span>
          </span>
          <Num className="text-footnote font-semibold text-brand">{pendingManual}</Num>
        </Link>
      ) : null}

      <section className="rounded-[20px] bg-card px-4 py-4">
        <p className="text-caption font-medium text-muted-foreground">
          {copy.messages.home.next}
        </p>
        <h2 className="mt-1 text-title-2 font-semibold text-foreground text-balance">
          {nextLabels[nextKey]}
        </h2>
        {nextKey === "pendingManual" || nextKey === "start" ? (
          <p className="mt-1 text-footnote text-muted-foreground">
            {nextKey === "pendingManual"
              ? copy.messages.channel.manualHint
              : copy.messages.home.emptyHint}
          </p>
        ) : null}
        <Link href={nextHref} className={`mt-3 ${buttonVariants({ size: "lg" })}`}>
          {nextLabels[nextKey]}
        </Link>
        {!isOwner ? (
          <p className="mt-2 text-caption text-muted-foreground">
            {copy.messages.gate.managerOnly}
          </p>
        ) : null}
      </section>

      <KillSwitchCard locale={locale} killSwitch={killSwitch} isOwner={isOwner} />

      <section aria-labelledby="messages-playbooks" className="space-y-2">
        <h2
          id="messages-playbooks"
          className="px-1 text-headline font-semibold text-foreground"
        >
          {copy.messages.home.emptyHint}
        </h2>
        {planCards.map((plan) => {
          const Icon = plan.icon;
          return (
            <article key={plan.key} className="rounded-[20px] bg-card px-4 py-3">
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand"
                >
                  <Icon className="size-5" strokeWidth={1.8} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-callout font-semibold text-foreground">{plan.title}</h3>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-caption font-semibold ${
                        plan.stateTone === "ready"
                          ? "bg-success-soft text-success"
                          : plan.stateTone === "blocked"
                            ? "bg-destructive/10 text-destructive"
                            : "bg-fill text-muted-foreground"
                      }`}
                    >
                      {plan.state}
                    </span>
                  </div>
                  <p className="mt-0.5 text-footnote text-muted-foreground">{plan.hint}</p>
                  {plan.meta.length > 0 ? (
                    <ul className="mt-1 space-y-0.5">
                      {plan.meta.map((line) => (
                        <li key={line} className="text-caption text-muted-foreground">
                          {line}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {plan.primary ? (
                    <Link
                      href={plan.href}
                      className="mt-2 inline-flex h-11 items-center rounded-[12px] bg-fill px-4 text-footnote font-semibold text-foreground active:bg-overlay-press"
                    >
                      {plan.primary}
                    </Link>
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {draftCampaigns.length > 0 ? (
        <CampaignGroup
          locale={locale}
          title={copy.messages.state.draft}
          rows={draftCampaigns.slice(0, 3)}
          campaignTitle={campaignTitle}
        />
      ) : null}

      {liveCampaigns.length > 0 ? (
        <CampaignGroup
          locale={locale}
          title={copy.messages.live.title}
          rows={liveCampaigns}
          campaignTitle={campaignTitle}
        />
      ) : null}

      {historyCampaigns.length > 0 ? (
        <section aria-labelledby="messages-history" className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2
              id="messages-history"
              className="text-headline font-semibold text-foreground"
            >
              {copy.messages.home.history}
            </h2>
            <Link
              href="/shop/messages/history"
              className="inline-flex h-11 items-center gap-1 px-2 text-footnote font-semibold text-brand active:bg-overlay-press"
            >
              <History className="size-4" aria-hidden="true" strokeWidth={1.8} />
              {copy.messages.home.history}
            </Link>
          </div>
          {historyCampaigns.map((campaign) => (
            <Link
              key={campaign.id}
              href={`/shop/messages/${campaign.id}`}
              className="flex min-h-14 items-center gap-3 rounded-[16px] bg-card px-4 py-2.5 active:bg-overlay-press"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-callout font-semibold text-foreground">
                  {campaignTitle(campaign.titleAr, campaign.titleFr)}
                </span>
                <span className="block text-caption text-muted-foreground">
                  {channelLabel(locale, campaign.channel)}
                  {" · "}
                  {copy.messages.review.audience.replace("{n}", String(campaign.total))}
                  {when(locale, campaign.scheduledAt ?? campaign.finishedAt)
                    ? ` · ${when(locale, campaign.scheduledAt ?? campaign.finishedAt)}`
                    : ""}
                </span>
              </span>
              <span className="shrink-0 text-caption font-semibold text-muted-foreground">
                {copy.messages.state[campaignStateLabelKey(campaign.status)]}
              </span>
            </Link>
          ))}
        </section>
      ) : null}

      {data.campaigns.length === 0 ? (
        <section className="rounded-[20px] bg-card px-4 py-6 text-center">
          <MessagesSquare
            className="mx-auto size-7 text-muted-foreground"
            aria-hidden="true"
            strokeWidth={1.7}
          />
          <h2 className="mt-2 text-headline font-semibold text-foreground">
            {copy.messages.home.empty}
          </h2>
          <p className="mt-1 text-footnote text-muted-foreground">
            {copy.messages.home.emptyHint}
          </p>
          <Link
            href="/shop/messages/new"
            className={`mt-3 ${buttonVariants({ size: "lg" })}`}
          >
            {copy.messages.home.start}
          </Link>
        </section>
      ) : null}

      <section className="grid grid-cols-2 gap-2">
        <Link
          href="/shop/messages/templates"
          className="flex min-h-14 items-center gap-2 rounded-[16px] bg-card px-4 py-3 active:bg-overlay-press"
        >
          <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" strokeWidth={1.8} />
          <span className="min-w-0">
            <span className="block text-footnote font-semibold text-foreground">
              {copy.messages.home.templates}
            </span>
            <span className="block text-caption text-muted-foreground">
              {copy.settings.messages.templatesStatus
                .replace("{approved}", String(data.templates.approved))
                .replace("{pending}", String(data.templates.pending))}
            </span>
          </span>
        </Link>
        <Link
          href="/shop/messages/history"
          className="flex min-h-14 items-center gap-2 rounded-[16px] bg-card px-4 py-3 active:bg-overlay-press"
        >
          <History className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" strokeWidth={1.8} />
          <span className="min-w-0">
            <span className="block text-footnote font-semibold text-foreground">
              {copy.messages.home.history}
            </span>
            <span className="block text-caption text-muted-foreground">
              {copy.messages.live.recipients}
            </span>
          </span>
        </Link>
      </section>
    </div>
  );
}

function CampaignGroup({
  locale,
  title,
  rows,
  campaignTitle,
}: {
  locale: Locale;
  title: string;
  rows: MessagesHomeData["campaigns"];
  campaignTitle: (titleAr: string, titleFr: string) => string;
}) {
  const copy = getShopCopy(locale);
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-headline font-semibold text-foreground">{title}</h2>
      {rows.map((campaign) => (
        <Link
          key={campaign.id}
          href={`/shop/messages/${campaign.id}`}
          className="flex min-h-14 items-center gap-3 rounded-[16px] bg-card px-4 py-2.5 active:bg-overlay-press"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-callout font-semibold text-foreground">
              {campaignTitle(campaign.titleAr, campaign.titleFr)}
            </span>
            <span className="block text-caption text-muted-foreground">
              {channelLabel(locale, campaign.channel)}
              {" · "}
              {copy.messages.review.audience.replace("{n}", String(campaign.total))}
              {when(locale, campaign.scheduledAt) ? ` · ${when(locale, campaign.scheduledAt)}` : ""}
            </span>
          </span>
          <span className="shrink-0 text-caption font-semibold text-brand">
            {copy.messages.state[campaignStateLabelKey(campaign.status)]}
          </span>
        </Link>
      ))}
    </section>
  );
}

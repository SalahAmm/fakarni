import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";

import { EmptyState } from "@/components/system/empty-state";
import { buttonVariants } from "@/components/system/button";
import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import { listCampaignSummaries } from "@/lib/db/queries/messaging";
import {
  CAMPAIGN_STATES,
  campaignStateLabelKey,
  isCampaignState,
} from "@/lib/domain/messages-lane";
import { formatDate, formatTime } from "@/lib/domain/time";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "سجل الرسائل", robots: { index: false } };

function channelLabel(
  copy: ReturnType<typeof getShopCopy>,
  channel: string,
): string {
  if (channel === "push") return copy.messages.channel.push;
  if (channel === "whatsapp_manual") return copy.messages.channel.manual;
  return copy.messages.channel.cloud;
}

/**
 * Messages history: sent, scheduled, failed — one filter row, no charts.
 * Every row links to the same live/results route; nothing dead-ends.
 */
export default async function MessagesHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  await requireStaffPage("manager");
  const { state: rawState } = await searchParams;
  const active = rawState && isCampaignState(rawState) ? rawState : null;

  const campaigns = await listCampaignSummaries(100);
  const rows = active
    ? campaigns.filter((campaign) => campaign.status === active)
    : campaigns;

  return (
    <div className="space-y-3">
      <PageTitle
        title={copy.messages.home.history}
        subtitle={
          <span className="num">
            {copy.messages.live.recipients} · <bdi>{campaigns.length}</bdi>
          </span>
        }
      />

      <nav
        aria-label={copy.messages.home.history}
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5"
      >
        <Link
          href="/shop/messages/history"
          aria-current={active === null ? "page" : undefined}
          className={`inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-footnote font-semibold ${
            active === null
              ? "bg-primary text-primary-foreground"
              : "bg-card text-foreground/70 active:bg-overlay-press"
          }`}
        >
          {copy.people.chip.all}
        </Link>
        {CAMPAIGN_STATES.filter((state) => state !== "draft").map((state) => (
          <Link
            key={state}
            href={`/shop/messages/history?state=${state}`}
            aria-current={active === state ? "page" : undefined}
            className={`inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-footnote font-semibold ${
              active === state
                ? "bg-primary text-primary-foreground"
                : "bg-card text-foreground/70 active:bg-overlay-press"
            }`}
          >
            {copy.messages.state[campaignStateLabelKey(state)]}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          <EmptyState
            icon={<History aria-hidden="true" />}
            title={copy.messages.home.empty}
            body={copy.messages.home.emptyHint}
            primary={
              <Link
                href="/shop/messages/new"
                className={buttonVariants({ size: "lg" })}
              >
                {copy.messages.home.start}
              </Link>
            }
          />
        </div>
      ) : (
        <section className="overflow-hidden rounded-[20px] bg-card">
          <ul className="divide-y divide-separator/70">
            {rows.map((campaign) => {
              const title =
                locale === "ar" ? campaign.titleAr : campaign.titleFr || campaign.titleAr;
              const when = campaign.scheduledAt ?? campaign.finishedAt ?? campaign.createdAt;
              return (
                <li key={campaign.id}>
                  <Link
                    href={`/shop/messages/${campaign.id}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-2.5 active:bg-overlay-press"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-semibold text-foreground">
                        {title}
                      </span>
                      <span className="block text-caption text-muted-foreground">
                        {channelLabel(copy, campaign.channel)}
                        {" · "}
                        {copy.messages.review.audience.replace("{n}", String(campaign.total))}
                        {" · "}
                        {formatDate(when, locale, { day: "numeric", month: "short" })}
                        {" · "}
                        {formatTime(when, locale, {
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                        })}
                      </span>
                    </span>
                    <span className="shrink-0 text-caption font-semibold text-muted-foreground">
                      {copy.messages.state[campaignStateLabelKey(campaign.status)]}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { BarChart3, Gift, MessageSquare, RotateCcw, Users } from "lucide-react";

import { EmptyState } from "@/components/system/empty-state";
import { Num } from "@/components/system/num";
import { PageTitle } from "@/components/system/stat-tile";
import { buttonVariants } from "@/components/system/button";
import { requireStaffPage } from "@/lib/auth/guard";
import { getOwnerInsights, type CampaignObservation } from "@/lib/db/queries/owner/insights";
import { remainingReturnSample } from "@/lib/domain/owner-home";
import { formatDate } from "@/lib/domain/time";
import { getInsightsCopy, type InsightsCopy } from "@/lib/i18n/v2/insights";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { robots: { index: false } };

function Section({
  title,
  windowLabel,
  icon,
  children,
}: {
  title: string;
  windowLabel?: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[20px] bg-card px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex min-w-0 items-center gap-2 text-headline font-semibold text-foreground">
          <span className="shrink-0 text-muted-foreground" aria-hidden="true">
            {icon}
          </span>
          <span className="truncate">{title}</span>
        </h2>
        {windowLabel ? (
          <span className="shrink-0 text-caption text-muted-foreground">{windowLabel}</span>
        ) : null}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function CountLine({ template, value }: { template: string; value: number }) {
  const [before, after] = template.split("{n}");
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 border-t border-separator/60 py-1 first:border-t-0">
      <span className="text-callout text-foreground">
        {before}
        <Num>{value}</Num>
        {after ?? ""}
      </span>
    </div>
  );
}

function CampaignStatus({ status, copy }: { status: string; copy: InsightsCopy }) {
  const known = copy.campaigns.status[status as keyof InsightsCopy["campaigns"]["status"]];
  return (
    <span className="shrink-0 rounded-full bg-fill px-2 py-0.5 text-caption font-medium text-muted-foreground">
      {known ?? status}
    </span>
  );
}

function CampaignRow({
  campaign,
  copy,
}: {
  campaign: CampaignObservation;
  copy: InsightsCopy;
}) {
  const titleAr = campaign.titleAr.trim();
  const titleFr = campaign.titleFr.trim();
  return (
    <li className="border-t border-separator/60 py-2 first:border-t-0">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-callout font-semibold text-foreground">
          {titleAr || titleFr || campaign.id}
        </p>
        <CampaignStatus status={campaign.status} copy={copy} />
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted-foreground">
        <span>
          {copy.campaigns.sent.replace(
            "{n}",
            String(campaign.accepted || campaign.legacySent),
          )}
        </span>
        <span>{copy.campaigns.delivered.replace("{n}", String(campaign.delivered))}</span>
        <span>
          {copy.campaigns.failed.replace(
            "{n}",
            String(campaign.failed || campaign.legacyFailed),
          )}
        </span>
        <span>{copy.campaigns.acted.replace("{n}", String(campaign.attributedOutcomes))}</span>
      </div>
    </li>
  );
}

/**
 * Insights (D2 §7): 48 h return rate (n>=10), first-party claim funnel, campaign
 * attribution as an observation, staff activity, gift usage. Only real rows are
 * read; there is no revenue estimate anywhere on this screen.
 *
 * Role gate: owner/manager only. Today the legacy guard authenticates the single
 * owner; when E3 lands `requireStaff`, this page must call
 * `requireStaff(["owner", "manager"])` and the counter role must keep the screen
 * out of navigation and get the neutral «ماشي عندك صلاحية» if the URL is typed.
 */
export default async function InsightsPage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const insights = getInsightsCopy(locale);
  // Owner/manager only: a counter who types the URL is redirected to Home and
  // the neutral role message comes from the shared error surface.
  await requireStaffPage("manager");

  const data = await getOwnerInsights();
  const returnRemaining = remainingReturnSample(data.rate);

  return (
    <div className="space-y-3">
      <PageTitle title={insights.title} subtitle={insights.sub} />
      <p className="px-1 text-caption text-muted-foreground">{insights.note}</p>

      <Section
        title={insights.return.title}
        icon={<RotateCcw className="size-4" strokeWidth={1.8} />}
      >
        {data.rate.ready ? (
          <>
            <p className="text-body font-medium text-foreground text-pretty">
              {insights.return.line
                .replace("{returned}", String(data.rate.returned))
                .replace("{total}", String(data.rate.completed))
                .replace("{rate}", String(data.rate.percent ?? 0))}
            </p>
            <p className="mt-1 text-caption text-muted-foreground">
              {insights.return.giftLine.replace("{giftUsed}", String(data.rate.giftUsed))}
            </p>
          </>
        ) : (
          <p className="text-body font-medium text-foreground">
            {insights.return.collecting.replace("{remaining}", String(returnRemaining))}
          </p>
        )}
        <p className="mt-1 text-footnote text-muted-foreground">{insights.return.hint}</p>
      </Section>

      <Section
        title={insights.funnel.title}
        windowLabel={insights.funnel.window}
        icon={<BarChart3 className="size-4" strokeWidth={1.8} />}
      >
        {data.funnel.hasData ? (
          <>
            <CountLine template={insights.funnel.views} value={data.funnel.view.attempts} />
            <CountLine template={insights.funnel.starts} value={data.funnel.start.attempts} />
            <CountLine template={insights.funnel.submits} value={data.funnel.submit.attempts} />
            <CountLine
              template={insights.funnel.successes}
              value={data.funnel.success.attempts}
            />
            {data.funnel.completionPercent !== null ? (
              <p className="mt-2 text-footnote font-medium text-foreground">
                {insights.funnel.rate.replace("{rate}", String(data.funnel.completionPercent))}
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-callout text-muted-foreground">{insights.funnel.collecting}</p>
        )}
      </Section>

      <Section
        title={insights.campaigns.title}
        windowLabel={insights.campaigns.window}
        icon={<MessageSquare className="size-4" strokeWidth={1.8} />}
      >
        {data.campaigns.length === 0 ? (
          <p className="text-callout text-muted-foreground">{insights.campaigns.empty}</p>
        ) : (
          <>
            <ul>
              {data.campaigns.map((campaign) => (
                <CampaignRow key={campaign.id} campaign={campaign} copy={insights} />
              ))}
            </ul>
            <p className="mt-2 text-caption text-muted-foreground text-pretty">
              {insights.campaigns.observation}
            </p>
          </>
        )}
      </Section>

      <Section
        title={insights.staff.title}
        windowLabel={insights.staff.window}
        icon={<Users className="size-4" strokeWidth={1.8} />}
      >
        {data.staff.length === 0 ? (
          <p className="text-callout text-muted-foreground">{insights.staff.empty}</p>
        ) : (
          <ul>
            {data.staff.map((member) => (
              <li
                key={member.staffId}
                className="flex items-center justify-between gap-3 border-t border-separator/60 py-2 first:border-t-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-callout font-semibold text-foreground">
                    {member.name}
                  </p>
                  <p className="text-caption text-muted-foreground">
                    {insights.staff.role[member.role]}
                    {member.lastActiveAt
                      ? ` · ${insights.staff.lastActive.replace("{time}", formatDate(member.lastActiveAt, locale, { day: "numeric", month: "short" }))}`
                      : ` · ${insights.staff.never}`}
                  </p>
                </div>
                <div className="shrink-0 text-end text-caption text-muted-foreground">
                  <p>{insights.staff.outcomes.replace("{n}", String(member.outcomes))}</p>
                  <p>{insights.staff.contacts.replace("{n}", String(member.contacts))}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={insights.gift.title} icon={<Gift className="size-4" strokeWidth={1.8} />}>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-callout text-foreground">
          <span>{insights.gift.issued.replace("{n}", String(data.gift.issued))}</span>
          <span>{insights.gift.used.replace("{n}", String(data.gift.used))}</span>
          {data.gift.percent !== null ? (
            <span>{insights.gift.useRate.replace("{rate}", String(data.gift.percent))}</span>
          ) : null}
        </div>
      </Section>

      {data.campaigns.length === 0 && data.staff.length === 0 && !data.funnel.hasData ? (
        <EmptyState
          icon={<BarChart3 aria-hidden="true" />}
          title={insights.empty}
          body={insights.emptyHint}
          primary={
            <Link
              href="/shop/visitors"
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              {insights.links.visitors}
            </Link>
          }
        />
      ) : null}

      <div className="flex flex-wrap gap-2 px-1 pb-2">
        <Link
          href="/shop/visitors"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          {insights.links.visitors}
        </Link>
        <Link
          href="/shop/settings"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          {copy.shop.more.settings}
        </Link>
      </div>
    </div>
  );
}

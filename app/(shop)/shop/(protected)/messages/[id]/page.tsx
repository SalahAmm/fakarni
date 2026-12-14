import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldAlert } from "lucide-react";

import { CampaignActions } from "@/components/owner/messages/campaign-actions";
import { ManualRunner } from "@/components/owner/messages/manual-runner";
import { EmptyState } from "@/components/system/empty-state";
import { Num } from "@/components/system/num";
import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import {
  campaignStateLabelKey,
  countersLine,
  deliveryStatusLabelKey,
  isCampaignState,
  isStalled,
  progressLine,
  summarizeDeliveryBuckets,
} from "@/lib/domain/messages-lane";
import { formatDate, formatTime } from "@/lib/domain/time";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";
import { listCampaignDeliveries } from "@/lib/db/queries/messaging";

import { getCampaignDetail } from "../messages-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "الحالة", robots: { index: false } };

const STATUS_FILTERS = [
  "queued",
  "sent",
  "delivered",
  "failed",
  "skipped",
] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseStatus(raw: string | undefined): StatusFilter | null {
  return STATUS_FILTERS.find((status) => status === raw) ?? null;
}

function clock(locale: "ar" | "fr", value: string): string {
  return formatTime(value, locale, { hour: "2-digit", minute: "2-digit", hour12: false });
}

/**
 * One campaign, one route (D3 §Live and results).
 *
 * draft/ready → review link; scheduled/sending/paused → live rail with honest
 * counters; completed/cancelled/failed → results. `sent` is accepted, never
 * delivered; skipped rows keep their bucket reason; a stalled worker says so.
 */
export default async function CampaignDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const context = await requireStaffPage("manager");
  const isOwner = context.staff.role === "owner";
  const { id } = await params;
  const { status: rawStatus } = await searchParams;
  const status = parseStatus(rawStatus);
  if (!UUID_RE.test(id)) notFound();

  const detail = await getCampaignDetail(id);
  if (!detail) notFound();

  const campaign = detail.campaign;
  const counters = summarizeDeliveryBuckets(detail.byStatus);
  const pendingManual = counters.queued;
  const campaignStatus = isCampaignState(campaign.status) ? campaign.status : "draft";
  const stateLabel = copy.messages.state[campaignStateLabelKey(campaign.status)];
  const stalled = isStalled(campaign.status, detail.lastActivityAt, new Date());
  const deliveries = status
    ? await listCampaignDeliveries(campaign.id, { status, limit: 100 })
    : detail.deliveries;

  const title = locale === "ar" ? campaign.titleAr : campaign.titleFr || campaign.titleAr;
  const channelLabel =
    campaign.channel === "push"
      ? copy.messages.channel.push
      : campaign.channel === "whatsapp_manual"
        ? copy.messages.channel.manual
        : copy.messages.channel.cloud;

  const statusChips: Array<{ key: StatusFilter; label: string; count: number }> = [
    { key: "queued", label: copy.messages.status.queued, count: counters.queued },
    { key: "sent", label: copy.messages.status.accepted, count: counters.accepted },
    { key: "delivered", label: copy.messages.status.delivered, count: counters.delivered },
    { key: "failed", label: copy.messages.status.failed, count: counters.failed },
    { key: "skipped", label: copy.messages.status.skipped, count: counters.skipped },
  ];

  const snapshot = (campaign.audience ?? {}) as {
    snapshot?: {
      selected?: number;
      excluded?: Record<string, number>;
      languageSplit?: { ar?: number; fr?: number };
    };
  };
  const storedSnapshot = snapshot.snapshot;

  const skipReasonLabel = (reason: string): string => {
    switch (reason) {
      case "marketing_opt_out":
      case "webhook_stop":
        return copy.messages.exclusion.optedOut;
      case "frequency_cap":
        return copy.messages.exclusion.frequency;
      case "loop_open":
        return copy.messages.exclusion.loop;
      case "already_targeted":
        return copy.messages.exclusion.alreadyTargeted;
      case "invalid_phone":
        return copy.messages.exclusion.invalidPhone;
      case "no_marketing_whatsapp_consent":
      case "no_marketing_push_consent":
        return copy.messages.exclusion.noConsent;
      case "no_channel":
        return copy.messages.exclusion.noChannel;
      case "owner_skipped":
        return copy.messages.manual.skip;
      case "deleted":
        return copy.messages.exclusion.deleted;
      case "test":
        return copy.messages.exclusion.test;
      default:
        return reason;
    }
  };

  return (
    <div className="space-y-3">
      <PageTitle
        title={title}
        subtitle={
          <>
            <span className="block">
              {stateLabel} · {channelLabel}
            </span>
            {campaign.scheduledAt ? (
              <span className="block text-caption">
                {copy.messages.review.schedule.replace(
                  "{time}",
                  `${formatDate(campaign.scheduledAt, locale, { day: "numeric", month: "short" })} · ${clock(locale, campaign.scheduledAt)}`,
                )}
              </span>
            ) : null}
          </>
        }
        actions={
          <span
            className={`rounded-full px-2.5 py-0.5 text-caption font-semibold ${
              campaign.status === "failed"
                ? "bg-destructive/10 text-destructive"
                : "bg-fill text-muted-foreground"
            }`}
          >
            {stateLabel}
          </span>
        }
      />

      <section className="space-y-2 rounded-[20px] bg-card px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <span
            className={`rounded-full px-2.5 py-0.5 text-caption font-semibold ${
              campaign.status === "failed"
                ? "bg-destructive/10 text-destructive"
                : campaign.status === "paused"
                  ? "bg-fill text-muted-foreground"
                  : "bg-success-soft text-success"
            }`}
          >
            {stateLabel}
          </span>
          <span className="num text-footnote font-semibold text-foreground">
            <bdi>
              {progressLine(copy.messages.live.progress, counters.done, counters.total)}
            </bdi>
          </span>
        </div>
        <p className="text-callout font-medium text-foreground">
          {countersLine(copy.messages.live.counters, counters)}
        </p>
        {counters.unconfirmed > 0 ? (
          <p className="text-footnote text-muted-foreground">
            {copy.messages.status.unconfirmed} · {copy.messages.result.deliveryNote}
          </p>
        ) : null}
        {context.settings.messagingKillSwitch ? (
          <p className="rounded-[12px] bg-destructive/5 px-3 py-2 text-footnote font-medium text-destructive">
            {copy.messages.kill.on} · {copy.messages.kill.hint}
          </p>
        ) : null}
        {stalled ? (
          <p className="flex items-start gap-2 rounded-[12px] bg-destructive/5 px-3 py-2 text-footnote font-medium text-destructive">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" strokeWidth={1.8} />
            {copy.messages.stalled} {copy.messages.stalledHint}
          </p>
        ) : null}
        <p className="text-caption text-muted-foreground">{copy.messages.result.deliveryNote}</p>
      </section>

      <CampaignActions
        locale={locale}
        campaignId={campaign.id}
        status={campaignStatus}
        failedCount={counters.failed}
        isOwner={isOwner}
      />

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-headline font-semibold text-foreground">
            {copy.messages.live.recipients}
          </h2>
          <Link
            href={`/shop/messages/${campaign.id}`}
            aria-current={status === null ? "page" : undefined}
            className={`inline-flex h-11 items-center rounded-full px-3 text-footnote font-semibold ${
              status === null
                ? "bg-primary text-primary-foreground"
                : "bg-card text-foreground/70 active:bg-overlay-press"
            }`}
          >
            {copy.people.chip.all}
          </Link>
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
          {statusChips.map((chip) => (
            <Link
              key={chip.key}
              href={`/shop/messages/${campaign.id}?status=${chip.key}`}
              aria-current={status === chip.key ? "page" : undefined}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-footnote font-semibold ${
                status === chip.key
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-foreground/70 active:bg-overlay-press"
              }`}
            >
              {chip.label}
              <span className="num text-caption">{chip.count}</span>
            </Link>
          ))}
        </div>

        {deliveries.length === 0 ? (
          <div className="rounded-[20px] bg-card">
            <EmptyState
              title={copy.messages.live.empty}
              body={copy.messages.live.title}
            />
          </div>
        ) : (
          <section className="overflow-hidden rounded-[20px] bg-card">
            <ul className="divide-y divide-separator/70">
              {deliveries.map((delivery) => {
                const label = deliveryStatusLabelKey(delivery.status, {
                  channel: delivery.channel,
                  providerStatus: delivery.providerStatus,
                });
                return (
                  <li key={delivery.deliveryId}>
                    <div className="flex min-h-14 items-center gap-3 px-4 py-2.5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body font-semibold text-foreground">
                          {delivery.customerName || copy.people.deleted}
                        </span>
                        <span className="block text-caption text-muted-foreground">
                          <bdi dir="ltr">{delivery.phoneMasked ?? "—"}</bdi>
                          {" · "}
                          {delivery.locale === "ar" ? "AR" : "FR"}
                          {delivery.sentAt ? ` · ${clock(locale, delivery.sentAt)}` : ""}
                          {delivery.error ? ` · ${skipReasonLabel(delivery.error)}` : ""}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 text-caption font-semibold ${
                          label === "delivered"
                            ? "text-success"
                            : label === "failed"
                              ? "text-destructive"
                              : "text-muted-foreground"
                        }`}
                      >
                        {copy.messages.status[label]}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </section>

      {campaign.channel === "whatsapp_manual" &&
      campaign.status === "sending" &&
      pendingManual > 0 ? (
        isOwner ? (
          <ManualRunner
            locale={locale}
            campaignId={campaign.id}
            initialPending={pendingManual}
          />
        ) : (
          <p className="rounded-[14px] bg-fill px-3 py-2 text-footnote text-muted-foreground">
            {copy.messages.gate.managerOnly}
          </p>
        )
      ) : null}

      <section className="space-y-1.5 rounded-[20px] bg-card px-4 py-3">
        <h2 className="text-headline font-semibold text-foreground">
          {copy.messages.result.title}
        </h2>
        {campaign.status === "draft" || campaign.total === 0 ? (
          <p className="text-footnote text-muted-foreground">{copy.messages.result.empty}</p>
        ) : (
          <>
            <ResultRow label={copy.messages.result.total} value={campaign.total} />
            <ResultRow label={copy.messages.result.accepted} value={counters.accepted} />
            <ResultRow label={copy.messages.result.delivered} value={counters.delivered} />
            <ResultRow label={copy.messages.result.failed} value={counters.failed} />
            <ResultRow label={copy.messages.result.skipped} value={counters.skipped} />
            <ResultRow label={copy.messages.result.optOuts} value={detail.optOuts7d} />
            <p className="text-caption text-muted-foreground">{copy.messages.result.optOutsHint}</p>
            {storedSnapshot?.selected ? (
              <p className="text-caption text-muted-foreground">
                {copy.messages.audience.selected.replace("{n}", String(storedSnapshot.selected))}
                {" · "}
                {copy.messages.audience.languageSplit
                  .replace("{ar}", String(storedSnapshot.languageSplit?.ar ?? 0))
                  .replace("{fr}", String(storedSnapshot.languageSplit?.fr ?? 0))}
              </p>
            ) : null}
            <p className="text-footnote text-muted-foreground">
              {copy.messages.result.cost.replace(
                "{amount}",
                String(campaign.costEstimate),
              )}
            </p>
            <p className="text-caption text-muted-foreground">{copy.messages.review.costHint}</p>            {detail.skippedByReason.length > 0 ? (
              <div className="pt-1">
                {detail.skippedByReason.map((reason) => (
                  <p key={reason.reason} className="text-caption text-muted-foreground">
                    {skipReasonLabel(reason.reason)} · {reason.count}
                  </p>
                ))}
              </div>
            ) : null}
          </>
        )}
        <p className="pt-1 text-caption text-muted-foreground">
          {copy.messages.result.deliveryNote}
        </p>
      </section>
    </div>
  );
}

function ResultRow({
  label,
  value,
  labelWithAmount,
}: {
  label: string;
  value: number;
  labelWithAmount?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-footnote text-muted-foreground">
        {labelWithAmount ?? label}
      </span>
      <Num className="text-footnote font-semibold text-foreground">{value}</Num>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle } from "lucide-react";

import { ManualRunner } from "@/components/owner/messages/manual-runner";
import { buttonVariants } from "@/components/system/button";
import { EmptyState } from "@/components/system/empty-state";
import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

import { getManualLaneData } from "../messages-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "المتابعة اليدوية", robots: { index: false } };

/**
 * The manual WhatsApp runner (D3 §Manual batch).
 *
 * One card at a time, lease-backed and server-positioned: opening WhatsApp
 * writes nothing, «بعثت؟» confirms with the actor, «حيّد» skips with a reason.
 * Manual is capped at 20 and is never presented as automatic bulk.
 */
export default async function ManualMessagesPage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const context = await requireStaffPage("manager");
  const isOwner = context.staff.role === "owner";
  const data = await getManualLaneData();

  return (
    <div className="space-y-3">
      <PageTitle
        title={copy.messages.manual.title}
        subtitle={
          data.pending > 0
            ? copy.messages.home.queue.replace("{n}", String(data.pending))
            : copy.messages.channel.manualHint
        }
      />

      <p className="rounded-[14px] bg-fill px-3 py-2 text-caption text-muted-foreground">
        {copy.messages.channel.manualHint} · {copy.messages.manual.confirmHint}
      </p>

      {isOwner && data.pending > 0 ? (
        <ManualRunner locale={locale} initialPending={data.pending} />
      ) : !isOwner ? (
        <div className="rounded-[20px] bg-card px-4 py-4">
          <p className="text-footnote text-muted-foreground">
            {copy.messages.gate.managerOnly}
          </p>
        </div>
      ) : (
        <div className="rounded-[20px] bg-card">
          <EmptyState
            icon={<MessageCircle aria-hidden="true" />}
            title={copy.empty.queue}
            body={copy.messages.channel.manualHint}
            primary={
              <Link href="/shop/messages" className={buttonVariants({ size: "lg" })}>
                {copy.messages.title}
              </Link>
            }
          />
        </div>
      )}

      {data.campaigns.length > 0 ? (
        <section className="space-y-1.5 rounded-[20px] bg-card px-4 py-3">
          <h2 className="text-callout font-semibold text-foreground">
            {copy.messages.home.viewScheduled}
          </h2>
          {data.campaigns.map((campaign) => (
            <Link
              key={campaign.campaignId}
              href={`/shop/messages/${campaign.campaignId}`}
              className="flex min-h-11 items-center justify-between gap-3 active:bg-overlay-press"
            >
              <span className="min-w-0 truncate text-footnote text-foreground">
                {locale === "ar" ? campaign.titleAr : campaign.titleFr || campaign.titleAr}
              </span>
              <span className="num shrink-0 text-caption font-semibold text-muted-foreground">
                {campaign.pending}
              </span>
            </Link>
          ))}
        </section>
      ) : null}
    </div>
  );
}

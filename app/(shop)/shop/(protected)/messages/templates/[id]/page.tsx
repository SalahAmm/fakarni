import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";

import { buttonVariants } from "@/components/system/button";
import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import { getTemplateRecord, loadTemplatePair } from "@/lib/notifications/messaging/templates";
import { formatDateTime } from "@/lib/domain/time";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "القالب", robots: { index: false } };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function statusLabel(copy: ReturnType<typeof getShopCopy>, status: string): string {
  if (status === "approved") return copy.templates.status.approved;
  if (status === "pending") return copy.templates.status.pending;
  if (status === "rejected") return copy.templates.status.rejected;
  return copy.templates.status.draft;
}

/**
 * Template detail: read-only provider state, AR/FR bodies and variables.
 *
 * Editing an approved body creates a new provider draft, and the app cannot
 * submit or approve; the only action offered is «استعمل في رسالة» with the
 * current body, so Cloud keeps naming the missing approval instead of faking it.
 */
export default async function TemplateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  await requireStaffPage("manager");
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const record = await getTemplateRecord(id);
  if (!record) notFound();
  const pair = await loadTemplatePair(record.id);

  return (
    <div className="space-y-3">
      <PageTitle
        title={copy.templates.detailTitle}
        subtitle={record.name}
        actions={
          <Link
            href="/shop/messages/templates"
            className="inline-flex h-11 items-center rounded-[12px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press"
          >
            {copy.templates.detail.back}
          </Link>
        }
      />

      <section className="space-y-2 rounded-[20px] bg-card px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-footnote text-muted-foreground">
            {copy.messages.step.channel}
          </span>
          <span className="text-footnote font-medium text-foreground">
            {record.channel === "push"
              ? copy.messages.channel.push
              : copy.messages.channel.cloud}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-footnote text-muted-foreground">
            {copy.templates.categoryNote}
          </span>
          <span className="text-footnote font-medium text-foreground">
            {copy.templates.category[record.category]}
          </span>
        </div>
        {(["ar", "fr"] as const).map((key) => {
          const row = pair.pair[key];
          const status = row?.providerStatus ?? "draft";
          return (
            <div
              key={key}
              className="flex items-center justify-between gap-3 border-t border-separator/60 pt-2"
            >
              <span className="text-footnote text-muted-foreground">
                {key === "ar" ? copy.filters.locale.arabic : copy.filters.locale.french}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-caption font-semibold ${
                  status === "approved"
                    ? "bg-success-soft text-success"
                    : status === "rejected"
                      ? "bg-destructive/10 text-destructive"
                      : "bg-fill text-muted-foreground"
                }`}
              >
                {statusLabel(copy, status)}
              </span>
            </div>
          );
        })}
        <div className="flex items-center justify-between gap-3 border-t border-separator/60 pt-2">
          <span className="text-footnote text-muted-foreground">
            {copy.templates.providerName}
          </span>
          <span className="text-footnote font-medium text-foreground" dir="ltr">
            {record.providerName ?? "—"}
          </span>
        </div>
        <p className="text-caption text-muted-foreground">
          {copy.templates.detail.timeline
            .replace("{status}", statusLabel(copy, record.providerStatus))
            .replace("{time}", formatDateTime(record.updatedAt, locale))}
        </p>
        {record.rejectionReason ? (
          <p className="text-footnote font-medium text-destructive">
            {copy.templates.rejectionReason.replace("{reason}", record.rejectionReason)}
          </p>
        ) : null}
        <p className="text-caption text-muted-foreground">{copy.templates.detail.reviewNote}</p>
      </section>

      {(["ar", "fr"] as const).map((key) => {
        const body = key === "ar" ? record.bodyAr : record.bodyFr;
        if (!body) return null;
        return (
          <section key={key} className="rounded-[20px] bg-card px-4 py-3">
            <div className="flex items-center gap-2">
              <FileText className="size-4 text-muted-foreground" aria-hidden="true" strokeWidth={1.8} />
              <h2 className="text-callout font-semibold text-foreground">
                {key === "ar" ? copy.messages.message.arabic : copy.messages.message.french}
              </h2>
            </div>
            <p
              className="mt-2 whitespace-pre-wrap text-callout text-foreground"
              dir={key === "ar" ? "rtl" : "ltr"}
            >
              {body}
            </p>
          </section>
        );
      })}

      <section className="rounded-[20px] bg-card px-4 py-3">
        <h2 className="text-callout font-semibold text-foreground">
          {copy.templates.variables}
        </h2>
        {record.variables.length === 0 ? (
          <p className="mt-1 text-caption text-muted-foreground">{copy.playbook.default.variables}</p>
        ) : (
          <p className="mt-1 text-footnote text-foreground" dir="ltr">
            {record.variables.join(" · ")}
          </p>
        )}
        <p className="mt-2 text-caption text-muted-foreground">{copy.templates.pendingNote}</p>
        <Link
          href={`/shop/messages/new?template=${record.id}&channel=whatsapp_cloud`}
          className={`mt-3 ${buttonVariants({ size: "lg" })}`}
        >
          {copy.templates.use}
        </Link>
      </section>
    </div>
  );
}

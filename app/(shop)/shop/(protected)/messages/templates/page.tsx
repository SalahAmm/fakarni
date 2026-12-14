import type { Metadata } from "next";
import Link from "next/link";
import { FileText } from "lucide-react";

import { EmptyState } from "@/components/system/empty-state";
import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import { listTemplates } from "@/lib/notifications/messaging/templates";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "القوالب", robots: { index: false } };

const STATUS_TONE: Record<string, string> = {
  approved: "bg-success-soft text-success",
  rejected: "bg-destructive/10 text-destructive",
  pending: "bg-fill text-muted-foreground",
  draft: "bg-fill text-muted-foreground",
  disabled: "bg-fill text-muted-foreground",
};

function statusLabel(copy: ReturnType<typeof getShopCopy>, status: string): string {
  if (status === "approved") return copy.templates.status.approved;
  if (status === "pending") return copy.templates.status.pending;
  if (status === "rejected") return copy.templates.status.rejected;
  return copy.templates.status.draft;
}

/**
 * Templates library (D3 §Templates library).
 *
 * Groups rows by the AR/FR pair Meta sees. The app never submits or approves a
 * template; it only shows the recorded provider state, so the timeline copy says
 * the review happens on WhatsApp and can take days.
 */
export default async function TemplatesPage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  await requireStaffPage("manager");
  const groups = await listTemplates();

  return (
    <div className="space-y-3">
      <PageTitle title={copy.templates.title} subtitle={copy.templates.sub} />

      {groups.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          <EmptyState
            icon={<FileText aria-hidden="true" />}
            title={copy.templates.empty}
            body={copy.templates.pendingNote}
          />
        </div>
      ) : (
        <section className="overflow-hidden rounded-[20px] bg-card">
          <ul className="divide-y divide-separator/70">
            {groups.map((group) => {
              const primary = group.rows.ar ?? group.rows.fr;
              if (!primary) return null;
              const missing = (["ar", "fr"] as const).filter((key) => !group.rows[key]);
              return (
                <li key={`${group.channel}:${group.name}`}>
                  <Link
                    href={`/shop/messages/templates/${primary.id}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-2.5 active:bg-overlay-press"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-semibold text-foreground">
                        {group.name}
                      </span>
                      <span className="block text-caption text-muted-foreground">
                        {copy.templates.category[group.category]}
                        {" · "}
                        {group.channel === "push"
                          ? copy.messages.channel.push
                          : copy.messages.channel.cloud}
                        {missing.length > 0 ? (
                          <>
                            {" · "}
                            {copy.templates.missingLocale.replace(
                              "{locale}",
                              missing
                                .map((key) =>
                                  key === "ar"
                                    ? copy.filters.locale.arabic
                                    : copy.filters.locale.french,
                                )
                                .join(" / "),
                            )}
                          </>
                        ) : null}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-caption font-semibold ${
                        STATUS_TONE[group.providerStatus] ?? STATUS_TONE.draft
                      }`}
                    >
                      {statusLabel(copy, group.providerStatus)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <p className="px-1 text-caption text-muted-foreground">{copy.templates.statusNote}</p>
      <p className="px-1 text-caption text-muted-foreground">
        {copy.templates.editHint}
      </p>
    </div>
  );
}

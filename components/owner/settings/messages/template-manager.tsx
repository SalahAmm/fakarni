"use client";

import { useState } from "react";
import { FileText, Plus } from "lucide-react";

import {
  aggregateTemplateStatus,
  type TemplateGroupView,
  type TemplateProviderStatus,
} from "@/app/(shop)/shop/(protected)/settings/messages/messaging-settings-model";
import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

import { SectionHeading, StateChip } from "./rows";
import { TemplateForm } from "./template-form";
import { TemplateRow } from "./template-row";

function channelLabel(copy: ReturnType<typeof getShopCopy>, channel: TemplateGroupView["channel"]) {
  if (channel === "push") return copy.messages.channel.push;
  if (channel === "whatsapp_manual") return copy.messages.channel.manual;
  return copy.messages.channel.cloud;
}

function groupStatusLabel(
  copy: ReturnType<typeof getShopCopy>,
  status: TemplateProviderStatus,
): string {
  if (status === "disabled") return copy.settings.messages.cloudOff;
  return copy.templates.status[status];
}

/**
 * Template library inside Messaging Settings (D3 §Templates library).
 *
 * Groups rows into the AR/FR pair Meta sees, shows the recorded provider status
 * and rejection reason, and lets the owner create/edit a row or record a status
 * through E4's Server Actions. The app never submits to or approves at Meta: the
 * section states that the review happens on WhatsApp and may take days.
 */
export function TemplateManager({
  locale,
  isOwner,
  groups,
}: {
  locale: Locale;
  isOwner: boolean;
  groups: TemplateGroupView[];
}) {
  const copy = getShopCopy(locale);
  const [creating, setCreating] = useState(false);

  return (
    <section
      id="messaging-templates"
      aria-label={copy.templates.title}
      className="rounded-[20px] bg-card px-4 py-4"
    >
      <div className="flex items-start justify-between gap-3">
        <SectionHeading icon={<FileText />} title={copy.templates.title} hint={copy.templates.sub} />
        {isOwner ? (
          <button
            type="button"
            onClick={() => setCreating((value) => !value)}
            aria-expanded={creating}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-[12px] bg-fill px-3 text-footnote font-semibold text-foreground active:bg-overlay-press"
          >
            <Plus className="size-4" aria-hidden="true" strokeWidth={1.8} />
            {copy.templates.add}
          </button>
        ) : null}
      </div>

      {creating && isOwner ? (
        <div className="mt-3 rounded-[16px] bg-fill px-3 py-3">
          <TemplateForm
            locale={locale}
            mode="create"
            onDone={() => setCreating(false)}
            onCancel={() => setCreating(false)}
          />
        </div>
      ) : null}

      {groups.length === 0 ? (
        <div className="mt-3 rounded-[16px] bg-fill px-3 py-4 text-center">
          <p className="text-callout font-semibold text-foreground">{copy.templates.empty}</p>
        </div>
      ) : (
        <ul className="mt-2 divide-y divide-separator/60">
          {groups.map((group) => {
            const missing = (["ar", "fr"] as const).filter((key) => !group.rows[key]);
            const pairStatus = aggregateTemplateStatus([
              group.rows.ar?.providerStatus,
              group.rows.fr?.providerStatus,
            ]);
            return (
              <li key={group.key} className="py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-callout font-semibold text-foreground" dir="ltr">
                      {group.name}
                    </p>
                    <p className="text-caption text-muted-foreground">
                      {copy.templates.category[group.category]}
                      {" · "}
                      {channelLabel(copy, group.channel)}
                      {missing.length > 0
                        ? ` · ${copy.templates.missingLocale.replace(
                            "{locale}",
                            missing
                              .map((key) =>
                                key === "ar"
                                  ? copy.filters.locale.arabic
                                  : copy.filters.locale.french,
                              )
                              .join(" / "),
                          )}`
                        : null}
                    </p>
                  </div>
                  <StateChip
                    tone={
                      pairStatus === "approved"
                        ? "ok"
                        : pairStatus === "rejected"
                          ? "blocked"
                          : "muted"
                    }
                  >
                    {groupStatusLabel(copy, pairStatus)}
                  </StateChip>
                </div>

                <div className="mt-1 divide-y divide-separator/40">
                  {(["ar", "fr"] as const).map((key) => {
                    const row = group.rows[key];
                    return row ? (
                      <TemplateRow key={row.id} locale={locale} row={row} isOwner={isOwner} />
                    ) : (
                      <p key={key} className="py-2 text-caption text-muted-foreground">
                        {copy.templates.missingLocale.replace(
                          "{locale}",
                          key === "ar" ? copy.filters.locale.arabic : copy.filters.locale.french,
                        )}
                      </p>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-2 text-caption text-muted-foreground">{copy.templates.statusNote}</p>
      {!isOwner ? (
        <p className="mt-1 text-footnote font-medium text-muted-foreground">
          {copy.flags.managerSees}
        </p>
      ) : null}
    </section>
  );
}

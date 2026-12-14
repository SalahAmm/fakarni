import { ShieldCheck } from "lucide-react";

import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

import type { CloudGateState } from "@/app/(shop)/shop/(protected)/settings/messages/messaging-settings-model";

import { FixAction, InfoRow, SectionHeading, StateChip } from "./rows";

const GATE_IDS = ["provider", "template", "consent", "spend"] as const;

/**
 * The four blocking Cloud gates (D3 §Cloud four gates), each with exactly one
 * status line and one fix action for the owner. A manager sees the same statuses
 * with no action, because every fix is owner-level (provider, template approval,
 * consent acquisition, spend cap).
 *
 * This is a readiness summary only: the authoritative gate is evaluated per
 * campaign in E4 with the audience's locales and the projected spend.
 */
export function CloudGates({
  locale,
  isOwner,
  gates,
  approvedTemplates,
  pendingTemplates,
}: {
  locale: Locale;
  isOwner: boolean;
  gates: CloudGateState;
  approvedTemplates: number;
  pendingTemplates: number;
}) {
  const copy = getShopCopy(locale);

  const rows = {
    provider: {
      ok: gates.provider,
      label: copy.settings.messages.provider,
      blocked: copy.messages.gate.provider,
      hint: copy.settings.messages.providerHint,
      fix: { href: "#messaging-channels", label: copy.messages.gate.fix.provider },
    },
    template: {
      ok: gates.template,
      label: copy.templates.title,
      blocked: copy.messages.gate.template,
      hint: copy.settings.messages.templatesStatus
        .replace("{approved}", String(approvedTemplates))
        .replace("{pending}", String(pendingTemplates)),
      fix: { href: "#messaging-templates", label: copy.messages.gate.fix.template },
    },
    consent: {
      ok: gates.consent,
      label: copy.consent.marketing,
      blocked: copy.messages.gate.consent,
      hint: copy.consent.marketingHint,
      fix: { href: "/shop/people", label: copy.messages.gate.fix.consent },
    },
    spend: {
      ok: gates.spend,
      label: copy.settings.messages.cap,
      blocked: copy.messages.gate.spend,
      hint: copy.settings.messages.capRequired,
      fix: { href: "/shop/messages/new", label: copy.messages.gate.fix.spend },
    },
  } as const;

  const okLabel = (id: (typeof GATE_IDS)[number]) => {
    if (id === "provider") return copy.settings.messages.providerConnected;
    if (id === "template") return copy.templates.status.approved;
    return copy.messages.plan.state.ready;
  };

  return (
    <section
      id="messaging-gates"
      aria-label={copy.messages.gate.title}
      className="rounded-[20px] bg-card px-4 py-4"
    >
      <SectionHeading icon={<ShieldCheck />} title={copy.messages.gate.title} />
      <div className="mt-1">
        {GATE_IDS.map((id) => {
          const row = rows[id];
          return (
            <InfoRow
              key={id}
              label={row.label}
              value={
                <StateChip tone={row.ok ? "ok" : "blocked"}>
                  {row.ok ? okLabel(id) : row.blocked}
                </StateChip>
              }
              hint={row.ok ? undefined : row.hint}
              action={
                !row.ok && isOwner ? (
                  <FixAction href={row.fix.href} label={row.fix.label} />
                ) : undefined
              }
            />
          );
        })}
      </div>
      {!isOwner ? (
        <p className="pt-2 text-footnote font-medium text-muted-foreground">
          {copy.flags.managerSees}
        </p>
      ) : null}
    </section>
  );
}

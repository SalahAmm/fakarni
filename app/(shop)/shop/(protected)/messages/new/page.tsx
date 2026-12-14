import type { Metadata } from "next";

import { MessagesComposer, type ComposerInitial } from "@/components/owner/messages/composer";
import { segmentOptionName } from "@/components/owner/messages/segment-labels";
import { EmptyState } from "@/components/system/empty-state";
import { requireStaffPage } from "@/lib/auth/guard";
import { isStaffRole } from "@/lib/auth/roles";
import { decodeFilter, listSavedSegments, selectCustomerIds } from "@/lib/db/queries/segments";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { nextSendWindowInstant } from "@/lib/domain/messaging";
import { toAlgiersInputValue } from "@/lib/domain/messages-lane";
import { loadMessagingSettings } from "@/lib/notifications/messaging/campaigns";
import { listTemplates } from "@/lib/notifications/messaging/templates";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

import { getDraftForComposer } from "../messages-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "رسالة جديدة", robots: { index: false } };

const PLANS = ["followup", "winback", "news"] as const;
type PlanKey = (typeof PLANS)[number];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parsePlan(raw: string | undefined): PlanKey | null {
  return PLANS.find((plan) => plan === raw) ?? null;
}

/**
 * Composer entry (D3 §Composer): one page, a playbook default, a saved segment
 * from People, and the E4 Server Actions behind review/test/hold-to-send.
 *
 * The page resolves the `?f=` People filter to a bounded id snapshot server-side
 * (E5), so the audience is never trusted from the client and never exceeds the
 * 500-recipient campaign cap.
 */
export default async function NewMessagePage({
  searchParams,
}: {
  searchParams: Promise<{
    plan?: string;
    draft?: string;
    f?: string;
    ids?: string;
    segment?: string;
    template?: string;
    channel?: string;
  }>;
}) {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const context = await requireStaffPage("manager");
  const role = isStaffRole(context.staff.role) ? context.staff.role : "counter";
  const {
    plan: rawPlan,
    draft: rawDraft,
    f: rawFilter,
    ids: rawIds,
    template: rawTemplate,
    channel: rawChannel,
  } = await searchParams;

  const [snapshot, templateGroups] = await Promise.all([
    loadMessagingSettings(),
    listTemplates(),
  ]);

  let draft = null;
  if (rawDraft && UUID_RE.test(rawDraft)) {
    draft = await getDraftForComposer(rawDraft);
  }

  let savedSegments: Awaited<ReturnType<typeof listSavedSegments>> | null = null;
  try {
    savedSegments = await listSavedSegments({
      staffId: context.staff.id,
      role: role === "counter" ? "counter" : role,
    });
  } catch (error) {
    // Saved segments are additive: a missing table or a read error must not
    // block the composer, it just falls back to the two plain presets.
    console.error(
      "messages_composer_segments_failed",
      error instanceof Error ? error.message : "unknown",
    );
  }

  const filter = rawFilter ? decodeFilter(rawFilter) : null;
  const filterIds = filter
    ? await selectCustomerIds(filter, { limit: 500 }).catch(() => null)
    : null;
  // People's bulk bar may hand over an explicit id snapshot instead of an AST;
  // both are bounded to the same 500-recipient campaign cap and re-validated
  // server-side before the audience action ever sees them.
  const explicitIds =
    rawIds
      ?.split(",")
      .map((value) => value.trim())
      .filter((value) => UUID_RE.test(value))
      .slice(0, 500) ?? [];

  const plan = parsePlan(rawPlan);
  const planAr = plan ? getShopCopy("ar").playbook[plan].default : "";
  const planFr = plan ? getShopCopy("fr").playbook[plan].default : "";

  const titles = plan
    ? {
        ar: getShopCopy("ar").messages.plan[plan],
        fr: getShopCopy("fr").messages.plan[plan],
      }
    : {
        ar: getShopCopy("ar").messages.title,
        fr: getShopCopy("fr").messages.title,
      };

  const templates = templateGroups
    .filter((group) => group.channel === "whatsapp_cloud")
    .map((group) => {
      const primary = group.rows.ar ?? group.rows.fr;
      if (!primary) return null;
      const approvedLocales = (["ar", "fr"] as const).filter(
        (key) =>
          group.rows[key]?.providerStatus === "approved" &&
          Boolean(group.rows[key]?.providerName),
      );
      return {
        templateId: primary.id,
        name: group.name,
        category: group.category,
        approvedLocales: [...approvedLocales],
        bodyAr: primary.bodyAr,
        bodyFr: primary.bodyFr,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const segments = savedSegments
    ? [...savedSegments.seeded, ...savedSegments.shared, ...savedSegments.personal].map(
        (segment) => ({
          id: segment.id,
          // Seeded rows store the internal camelCase key as their name; the
          // owner only ever sees the approved deck label (DESIGN-QA P1-3).
          name: segmentOptionName(copy, segment),
          seeded: segment.seeded,
          key: segment.key,
          count: segment.count,
          filter: segment.filter,
        }),
      )
    : [];

  const nextSlot = nextSendWindowInstant(new Date());
  const nextSlotIso = nextSlot.toISOString();
  const nextSlotLocal = toAlgiersInputValue(nextSlot);

  const audience: ComposerInitial["audience"] = draft
    ? (() => {
        const stored = (draft.audience ?? {}) as {
          kind?: string;
          segment?: string;
          customerIds?: unknown;
        };
        const ids = Array.isArray(stored.customerIds)
          ? stored.customerIds.filter((value): value is string => typeof value === "string")
          : null;
        if (stored.kind === "customers" && ids && ids.length > 0) {
          return {
            kind: "ids",
            ids,
            label: copy.messages.audience.selected.replace("{n}", String(ids.length)),
            truncated: false,
          };
        }
        const segment =
          stored.segment === "visitors" || stored.segment === "buyers"
            ? stored.segment
            : "all";
        return { kind: "segment", segment };
      })()
    : explicitIds.length > 0
      ? {
          kind: "ids",
          ids: explicitIds,
          label: copy.messages.audience.selected.replace("{n}", String(explicitIds.length)),
          truncated: false,
        }
      : filterIds && filterIds.ids.length > 0
        ? {
            kind: "ids",
            ids: filterIds.ids,
            label: copy.messages.audience.selected.replace("{n}", String(filterIds.ids.length)),
            truncated: filterIds.truncated,
          }
        : { kind: "segment", segment: "all" };

  const channel: ComposerInitial["channel"] = draft
    ? draft.channel
    : rawChannel === "push" ||
        rawChannel === "whatsapp_manual" ||
        rawChannel === "whatsapp_cloud"
      ? rawChannel
      : rawTemplate
        ? "whatsapp_cloud"
        : "whatsapp_manual";
  const bodyAr = draft ? draft.bodyAr : planAr;
  const bodyFr = draft ? draft.bodyFr : planFr;
  const preselectedTemplate = rawTemplate
    ? templates.find((template) => template.templateId === rawTemplate)?.templateId
    : undefined;

  const initial: ComposerInitial = {
    draftId: draft?.id ?? null,
    plan,
    titleAr: draft ? draft.titleAr : titles.ar,
    titleFr: draft ? draft.titleFr : titles.fr,
    bodyAr,
    bodyFr,
    channel,
    templateId:
      draft?.templateId ?? preselectedTemplate ?? templates[0]?.templateId ?? null,
    audience,
    scheduledAtLocal: nextSlotLocal,
    // TODO(schema): no per-message price / monthly cap columns exist yet; the
    // owner enters both for this send and the estimate is labelled تقدير.
    unitPrice: 0,
    spendCap: null,
  };

  if (!snapshot) {
    return (
      <div className="rounded-[20px] bg-card">
        <EmptyState title={copy.messages.review.error} body={copy.messages.home.offline} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <header className="space-y-1 px-1">
        <h1 className="text-title-1 font-semibold text-foreground">
          {copy.messages.home.start}
        </h1>
        <p className="text-footnote text-muted-foreground">
          {copy.messages.channel.manualHint} · {copy.messages.timing.frequency}
        </p>
      </header>
      <MessagesComposer
        locale={locale}
        initial={initial}
        flags={{
          cloudEnabled: context.settings.whatsappCloudEnabled,
          cloudConfigured: snapshot.whatsappCloudConfigured,
          webhookConfigured: snapshot.webhookConfigured,
          pushEnabled: context.settings.pushChannelEnabled,
          pushConfigured: snapshot.pushConfigured,
          manualEnabled: context.settings.whatsappManualEnabled,
          killSwitch: context.settings.messagingKillSwitch,
          role,
          shopPhone: formatAlgerianPhoneLocal(context.settings.whatsappE164),
          senderName: context.staff.name,
        }}
        segments={segments}
        templates={templates}
        titles={titles}
        nextSlotLocal={nextSlotLocal}
        nextSlotIso={nextSlotIso}
      />
    </div>
  );
}

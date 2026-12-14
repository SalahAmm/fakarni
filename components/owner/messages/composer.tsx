"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, MessageSquareText, Send, ShieldAlert } from "lucide-react";

import { HoldButton } from "@/components/owner/messages/hold-button";
import { buttonVariants } from "@/components/system/button";
import { STOP_LINE } from "@/lib/notifications/messaging/content";
import {
  createCampaignAction,
  previewAudienceAction,
  scheduleCampaignAction,
  sendCampaignNowAction,
  testSendAction,
  updateCampaignAction,
} from "@/lib/actions/campaigns";
import { resolveAudienceIdsAction } from "@/app/(shop)/shop/(protected)/messages/actions";
import type { Locale } from "@/lib/domain/locales";
import {
  exclusionRows,
  fromAlgiersInputValue,
  gateRows,
  manualCapExceeded,
  reviewDiff,
} from "@/lib/domain/messages-lane";
import { getShopCopy } from "@/lib/i18n/v2";

export type ComposerChannel = "push" | "whatsapp_manual" | "whatsapp_cloud";
export type ComposerPlan = "followup" | "winback" | "news";

export type ComposerFlagState = {
  cloudEnabled: boolean;
  cloudConfigured: boolean;
  webhookConfigured: boolean;
  pushEnabled: boolean;
  pushConfigured: boolean;
  manualEnabled: boolean;
  killSwitch: boolean;
  role: "owner" | "manager" | "counter";
  shopPhone: string;
  senderName: string;
};

export type ComposerSegmentOption = {
  id: string;
  name: string;
  seeded: boolean;
  key: string | null;
  count: number;
  filter: unknown;
};

export type ComposerTemplateOption = {
  templateId: string;
  name: string;
  category: "utility" | "marketing";
  approvedLocales: Array<"ar" | "fr">;
  bodyAr: string;
  bodyFr: string;
};

export type ComposerInitial = {
  draftId: string | null;
  plan: ComposerPlan | null;
  titleAr: string;
  titleFr: string;
  bodyAr: string;
  bodyFr: string;
  channel: ComposerChannel;
  templateId: string | null;
  audience:
    | { kind: "segment"; segment: "all" | "visitors" | "buyers" }
    | { kind: "ids"; ids: string[]; label: string; truncated: boolean };
  scheduledAtLocal: string;
  unitPrice: number;
  spendCap: number | null;
};

type PreviewPayload = {
  selected: number;
  excluded: Record<string, number | undefined>;
  sendable: Record<ComposerChannel, number>;
  languageSplit: { ar: number; fr: number };
  currentChannel: { languages: Array<"ar" | "fr"> };
  gates: {
    ready: boolean;
    gates: Array<{ id: string; ok: boolean; reason: string | null }>;
    blockers: string[];
  };
  cost: { known: boolean; amountDa: number | null };
  manualCapExceeded: boolean;
  zeroSendable: boolean;
  testRequired: boolean;
};

type PreviewRequest = {
  channel: ComposerChannel;
  audience:
    | { segment: "all" | "visitors" | "buyers" }
    | { segment: "all"; customerIds: string[] };
  templateId: string | null;
  costEstimate: number;
  spendCap: number | null;
  category: "marketing";
};

type PreviewState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; preview: PreviewPayload; request: PreviewRequest }
  | { status: "error"; error: string };

function reasonToCopy(
  copy: ReturnType<typeof getShopCopy>,
  reason: string | null | undefined,
): string {
  switch (reason) {
    case "kill_switch":
      return copy.messages.gate.kill;
    case "outside_window":
      return copy.messages.timing.window;
    case "zero_sendable":
      return copy.messages.audience.zero;
    case "manual_too_many":
      return copy.messages.manual.tooMany;
    case "template_missing":
    case "template_not_approved":
    case "template_variables_missing":
    case "template_category_mismatch":
    case "test_required":
      return copy.messages.gate.template;
    case "marketing_consent_missing":
      return copy.messages.gate.consent;
    case "spend_cap_unset":
    case "spend_cap_exceeded":
    case "cost_unknown":
      return copy.messages.gate.spend;
    case "provider_disabled":
    case "provider_not_configured":
    case "webhook_not_configured":
      return copy.messages.gate.provider;
    case "push_disabled":
    case "push_not_configured":
      return copy.messages.channel.push;
    case "whatsapp_disabled":
      return copy.messages.channel.manual;
    default:
      return copy.messages.review.error;
  }
}

/**
 * One-page Messages composer (D3 §Composer/§Review).
 *
 * Every count, exclusion bucket, gate and cost is recomputed by E4's Server
 * Actions; this island only edits the draft. Nothing is sent from the form:
 * review → test-to-self → hold-to-send. The server refuses a manager and every
 * blocked gate with the same code the UI shows, never a raw error.
 */
export function MessagesComposer({
  locale,
  initial,
  flags,
  segments,
  templates,
  titles,
  nextSlotLocal,
  nextSlotIso,
}: {
  locale: Locale;
  initial: ComposerInitial;
  flags: ComposerFlagState;
  segments: ComposerSegmentOption[];
  templates: ComposerTemplateOption[];
  titles: { ar: string; fr: string };
  nextSlotLocal: string;
  nextSlotIso: string;
}) {
  const copy = getShopCopy(locale);
  const router = useRouter();
  const isOwner = flags.role === "owner";

  const [channel, setChannel] = useState<ComposerChannel>(initial.channel);
  const [audience, setAudience] = useState<
    | { kind: "segment"; segment: "all" | "visitors" | "buyers" }
    | { kind: "ids"; ids: string[]; label: string; truncated: boolean }
  >(initial.audience);
  const [segmentBusy, setSegmentBusy] = useState(false);
  const [audienceError, setAudienceError] = useState<string | null>(null);
  const [bodyAr, setBodyAr] = useState(initial.bodyAr);
  const [bodyFr, setBodyFr] = useState(initial.bodyFr);
  const [titleAr, setTitleAr] = useState(initial.titleAr);
  const [titleFr, setTitleFr] = useState(initial.titleFr);
  const [templateId, setTemplateId] = useState<string | null>(
    initial.templateId ?? templates[0]?.templateId ?? null,
  );
  const [timing, setTiming] = useState<"now" | "schedule">("now");
  const [scheduledAtLocal, setScheduledAtLocal] = useState(
    initial.scheduledAtLocal || nextSlotLocal,
  );
  const [unitPrice, setUnitPrice] = useState(initial.unitPrice);
  const [spendCap, setSpendCap] = useState<number | null>(initial.spendCap);
  const [costEstimate, setCostEstimate] = useState(0);

  const [fetchedPreview, setFetchedPreview] = useState<PreviewState>({
    status: "loading",
  });
  const [draftId, setDraftId] = useState<string | null>(initial.draftId);
  const [mode, setMode] = useState<"edit" | "review">("edit");
  const [reviewPreview, setReviewPreview] = useState<PreviewPayload | null>(null);
  const [reviewDiffLine, setReviewDiffLine] = useState<{
    changed: number;
    optedOut: number;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [testState, setTestState] = useState<
    Record<string, "idle" | "pending" | "done" | "failed">
  >({});
  const [testError, setTestError] = useState<string | null>(null);
  const [actionPending, startAction] = useTransition();
  const requestId = useRef(0);

  const previewInput = useCallback(
    (cost: number): PreviewRequest => ({
      channel,
      audience:
        audience.kind === "ids"
          ? { segment: "all" as const, customerIds: audience.ids }
          : { segment: audience.segment },
      templateId: channel === "whatsapp_cloud" ? templateId : null,
      costEstimate: Math.max(0, Math.round(cost)),
      spendCap: channel === "whatsapp_cloud" ? spendCap : null,
      category: "marketing" as const,
    }),
    [audience, channel, spendCap, templateId],
  );

  const previewRequest = useMemo(
    () => previewInput(costEstimate),
    [previewInput, costEstimate],
  );

  useEffect(() => {
    if (!isOwner) return;
    const id = ++requestId.current;
    const timer = setTimeout(() => {
      // The debounced request is an async callback, the sanctioned place for an
      // effect to change state; nothing is set synchronously in the effect body.
      setFetchedPreview({ status: "loading" });
      void previewAudienceAction(previewRequest).then(
        (result) => {
          if (id !== requestId.current) return;
          if (!result.ok) {
            setFetchedPreview({
              status: "error",
              error: reasonToCopy(copy, result.error === "invalid" ? "invalid" : result.error),
            });
            return;
          }
          const preview = result.preview as unknown as PreviewPayload;
          setFetchedPreview({ status: "ready", preview, request: previewRequest });
          const sendable = preview.sendable[channel] ?? 0;
          const desired = unitPrice > 0 ? Math.round(unitPrice * sendable) : 0;
          if (desired !== costEstimate) setCostEstimate(desired);
        },
        () => {
          if (id !== requestId.current) return;
          setFetchedPreview({ status: "error", error: copy.messages.gate.managerOnly });
        },
      );
    }, 450);
    return () => clearTimeout(timer);
    // `previewRequest` is the whole payload; `unitPrice` feeds the next round's
    // cost and `copy` is stable per locale.
  }, [previewRequest, costEstimate, unitPrice, isOwner, copy, channel]);

  // Render-derived state: a manager never sees a preview, and an edited form
  // shows «جاري الحساب» immediately instead of the previous counts.
  const previewState: PreviewState = !isOwner
    ? { status: "error", error: copy.messages.gate.managerOnly }
    : fetchedPreview.status === "ready" && fetchedPreview.request !== previewRequest
      ? { status: "loading" }
      : fetchedPreview;

  const preview = previewState.status === "ready" ? previewState.preview : null;
  const previewLoading = previewState.status === "loading";
  const manualTooMany = manualCapExceeded(preview?.sendable.whatsapp_manual ?? 999);

  const pushAvailable =
    flags.pushEnabled && flags.pushConfigured && !flags.killSwitch;
  const manualAvailable =
    flags.manualEnabled && !flags.killSwitch && !manualTooMany;

  const channelReason = (key: ComposerChannel): string | null => {
    if (flags.killSwitch) return copy.messages.gate.kill;
    if (key === "push") {
      if (!pushAvailable) return copy.messages.channel.unavailable;
      return null;
    }
    if (key === "whatsapp_manual") {
      if (manualTooMany) return copy.messages.manual.tooMany;
      if (!manualAvailable) return copy.messages.channel.unavailable;
      return null;
    }
    if (!flags.cloudEnabled) return copy.messages.cloudOff;
    if (!flags.cloudConfigured || !flags.webhookConfigured) {
      return copy.messages.gate.provider;
    }
    if (!templateId) return copy.messages.gate.template;
    if (preview && !preview.gates.ready) {
      const firstBlocked = gateRows(preview.gates.gates).find((gate) => !gate.ok);
      if (firstBlocked) return copy.messages.gate[firstBlocked.labelKey];
    }
    return null;
  };

  const selectSavedSegment = (id: string) => {
    if (!id) return;
    const option = segments.find((segment) => segment.id === id);
    if (!option) return;
    setAudienceError(null);
    setSegmentBusy(true);
    void resolveAudienceIdsAction({ filter: option.filter }).then(
      (result) => {
        setSegmentBusy(false);
        if (!result.ok) {
          setAudienceError(
            result.error === "denied"
              ? copy.messages.gate.managerOnly
              : copy.messages.audience.zero,
          );
          return;
        }
        if (result.ids.length === 0) {
          setAudienceError(copy.messages.audience.zero);
          return;
        }
        setAudience({
          kind: "ids",
          ids: result.ids,
          label: option.name,
          truncated: result.truncated,
        });
      },
      () => {
        setSegmentBusy(false);
        setAudienceError(copy.messages.gate.managerOnly);
      },
    );
  };

  const exclusions = exclusionRows(preview?.excluded ?? {});
  const languageSplit = preview?.languageSplit ?? { ar: 0, fr: 0 };

  const waBodyLength = (body: string) => {
    const trimmed = body.trim();
    if (!trimmed) return trimmed.length;
    return /(^|\n)\s*(stop|إيقاف|ايقاف)\s*$/i.test(trimmed)
      ? trimmed.length
      : `${trimmed}\n\n${STOP_LINE}`.length;
  };
  const tooLongWhatsapp =
    channel === "whatsapp_manual" && (waBodyLength(bodyAr) > 320 || waBodyLength(bodyFr) > 320);
  const tooLongPushTitle =
    channel === "push" && (titleAr.length > 45 || titleFr.length > 45);
  const tooLongPushBody =
    channel === "push" && (bodyAr.length > 120 || bodyFr.length > 120);
  const bodyMissing =
    channel === "whatsapp_cloud"
      ? false
      : !bodyAr.trim() || !bodyFr.trim() || (channel === "push" && (!titleAr.trim() || !titleFr.trim()));

  const channelSendable = preview?.sendable[channel] ?? 0;
  const displayCost =
    channel === "whatsapp_cloud"
      ? unitPrice <= 0
        ? null
        : Math.round(unitPrice * channelSendable)
      : 0;

  const canReview =
    isOwner &&
    !actionPending &&
    previewState.status === "ready" &&
    !preview?.zeroSendable &&
    channelSendable > 0 &&
    !bodyMissing &&
    !(channel === "whatsapp_manual" && manualTooMany) &&
    !tooLongWhatsapp &&
    !tooLongPushTitle &&
    !tooLongPushBody &&
    channelReason(channel) === null;

  const buildDraftInput = () => ({
    titleAr: channel === "push" ? titleAr : titles.ar || titleAr || copy.messages.title,
    titleFr: channel === "push" ? titleFr : titles.fr || titleFr || copy.messages.title,
    bodyAr: channel === "whatsapp_cloud" ? bodyAr : bodyAr,
    bodyFr: channel === "whatsapp_cloud" ? bodyFr : bodyFr,
    url: null,
    channel,
    templateId: channel === "whatsapp_cloud" ? templateId : null,
    audience:
      audience.kind === "ids"
        ? { segment: "all" as const, customerIds: audience.ids }
        : { segment: audience.segment },
    costEstimate: channel === "whatsapp_cloud" ? displayCost ?? 0 : 0,
    spendCap: channel === "whatsapp_cloud" ? spendCap : null,
  });

  const openReview = () => {
    setActionError(null);
    startAction(async () => {
      const payload = buildDraftInput();
      const saved = draftId
        ? await updateCampaignAction(draftId, payload)
        : await createCampaignAction(payload);
      if (!saved.ok) {
        setActionError(reasonToCopy(copy, saved.reason ?? saved.error));
        return;
      }
      setDraftId(saved.campaign.id);
      const fresh = await previewAudienceAction(previewInput(costEstimate));
      if (!fresh.ok) {
        setActionError(reasonToCopy(copy, fresh.error));
        return;
      }
      const nextPreview = fresh.preview as unknown as PreviewPayload;
      if (preview) {
        setReviewDiffLine(
          reviewDiff(
            { sendable: preview.sendable[channel] ?? 0, selected: preview.selected },
            {
              sendable: nextPreview.sendable[channel] ?? 0,
              selected: nextPreview.selected,
            },
          ),
        );
      }
      setReviewPreview(nextPreview);
      setMode("review");
    });
  };

  const runTest = (testLocale: "ar" | "fr") => {
    if (!draftId) return;
    setTestError(null);
    setTestState((state) => ({ ...state, [testLocale]: "pending" }));
    void testSendAction({ campaignId: draftId, locale: testLocale }).then(
      (result) => {
        if (!result.ok) {
          setTestState((state) => ({ ...state, [testLocale]: "failed" }));
          setTestError(
            result.error === "template_not_approved"
              ? copy.messages.gate.template
              : copy.messages.test.failed.replace(
                  "{reason}",
                  reasonToCopy(copy, result.error),
                ),
          );
          return;
        }
        setTestState((state) => ({ ...state, [testLocale]: "done" }));
        if (result.whatsappHref) {
          window.open(result.whatsappHref, "_blank", "noopener,noreferrer");
        }
      },
      () => {
        setTestState((state) => ({ ...state, [testLocale]: "failed" }));
        setTestError(copy.messages.test.failed.replace("{reason}", copy.messages.gate.managerOnly));
      },
    );
  };

  const holdToSend = () => {
    if (!draftId) return;
    setActionError(null);
    startAction(async () => {
      const result =
        timing === "now"
          ? await sendCampaignNowAction({ campaignId: draftId })
          : await scheduleCampaignAction({
              campaignId: draftId,
              scheduledAt: fromAlgiersInputValue(scheduledAtLocal) ?? nextSlotIso,
            });
      if (!result.ok) {
        setActionError(reasonToCopy(copy, result.reason ?? result.error));
        return;
      }
      router.push(`/shop/messages/${draftId}`);
    });
  };

  const testLocales: Array<"ar" | "fr"> =
    reviewPreview?.currentChannel.languages.length
      ? reviewPreview.currentChannel.languages
      : ["ar"];
  const reviewScheduleIso = fromAlgiersInputValue(scheduledAtLocal) ?? nextSlotIso;
  const testsReady = testLocales.every((item) => testState[item] === "done");
  const testStatusText = testsReady
    ? copy.messages.test.done
    : testLocales.some((item) => testState[item] === "failed")
      ? copy.messages.test.failed.replace("{reason}", copy.messages.gate.template)
      : copy.messages.test.required;

  // Named blockers, in the order the owner should fix them. The same reasons are
  // re-checked by the Server Action; this list only explains the disabled hold.
  const reviewBlockers = reviewPreview
    ? [
        !isOwner ? copy.messages.gate.managerOnly : null,
        flags.killSwitch ? copy.messages.gate.kill : null,
        reviewPreview.zeroSendable ? copy.messages.audience.zero : null,
        channel === "push" && (!flags.pushEnabled || !flags.pushConfigured)
          ? copy.messages.channel.unavailable
          : null,
        channel === "whatsapp_manual" &&
        (!flags.manualEnabled ||
          reviewPreview.manualCapExceeded ||
          manualCapExceeded(reviewPreview.sendable.whatsapp_manual))
          ? copy.messages.manual.tooMany
          : null,
        channel === "whatsapp_cloud" && !flags.cloudEnabled
          ? copy.messages.cloudOff
          : null,
        channel === "whatsapp_cloud" &&
        (!flags.cloudConfigured || !flags.webhookConfigured)
          ? copy.messages.gate.provider
          : null,
        channel === "whatsapp_cloud" && !reviewPreview.gates.ready
          ? copy.messages.gate[
              gateRows(reviewPreview.gates.gates).find((gate) => !gate.ok)?.labelKey ??
                "provider"
            ]
          : null,
        channel === "whatsapp_cloud" && reviewPreview.testRequired && !testsReady
          ? copy.messages.test.required
          : null,
      ].filter((value): value is string => Boolean(value))
    : [copy.messages.review.error];

  const appliedLabel =
    audience.kind === "ids"
      ? audience.label
      : audience.segment === "all"
        ? copy.people.chip.all
        : audience.segment === "visitors"
          ? copy.visitors.title
          : copy.filters.stage.buyer;

  const stepHeader = (step: string, current: number) => (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-headline font-semibold text-foreground">{step}</h2>
      <span className="num text-caption text-muted-foreground">
        <bdi>
          {copy.messages.step.of
            .replace("{current}", String(current))
            .replace("{total}", "4")}
        </bdi>
      </span>
    </div>
  );

  if (mode === "review") {
    const reviewSendable = reviewPreview?.sendable[channel] ?? 0;
    return (
      <div className="space-y-3 pb-28">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-title-2 font-semibold text-foreground">
            {copy.messages.review.title}
          </h1>
          <span className="text-caption text-muted-foreground">
            {copy.messages.state.draft}
          </span>
        </div>

        <section className="space-y-2 rounded-[20px] bg-card px-4 py-3">
          <Row
            label={copy.messages.review.audience.replace("{n}", String(reviewPreview?.selected ?? 0))}
            value={copy.messages.audience.sendable.replace("{n}", String(reviewSendable))}
          />
          <Row
            label={copy.messages.review.exclusions.replace(
              "{n}",
              String(reviewPreview?.selected ? reviewPreview.selected - reviewSendable : 0),
            )}
            value={copy.messages.audience.languageSplit
              .replace("{ar}", String(reviewPreview?.languageSplit.ar ?? 0))
              .replace("{fr}", String(reviewPreview?.languageSplit.fr ?? 0))}
          />
          {reviewDiffLine && reviewDiffLine.changed > 0 ? (
            <p className="text-footnote font-medium text-brand">
              {copy.messages.review.diff.replace("{n}", String(reviewDiffLine.changed))}
              {reviewDiffLine.optedOut > 0
                ? ` · ${copy.messages.review.newOptOuts.replace("{n}", String(reviewDiffLine.optedOut))}`
                : null}
            </p>
          ) : null}
          <Row
            label={copy.messages.step.channel}
            value={
              channel === "push"
                ? copy.messages.channel.push
                : channel === "whatsapp_manual"
                  ? copy.messages.channel.manual
                  : copy.messages.channel.cloud
            }
          />
          {channel === "whatsapp_cloud" && templateId ? (
            <Row
              label={copy.messages.message.template}
              value={copy.messages.review.template
                .replace(
                  "{name}",
                  templates.find((template) => template.templateId === templateId)?.name ?? "",
                )
                .replace("{locale}", locale === "ar" ? "AR" : "FR")}
            />
          ) : null}
          <Row
            label={copy.messages.step.timing}
            value={
              timing === "now"
                ? copy.messages.timing.now
                : copy.messages.review.schedule.replace(
                    "{time}",
                    new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ-u-nu-latn" : "fr-DZ", {
                      timeZone: "Africa/Algiers",
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: false,
                    }).format(new Date(reviewScheduleIso)),
                  )
            }
          />
          <Row
            label={copy.messages.review.cost.replace(
              "{amount}",
              displayCost === null ? "—" : String(displayCost),
            )}
            value={
              displayCost === null
                ? copy.messages.review.costUnknown
                : copy.messages.review.costHint
            }
          />
          <p className="text-footnote text-muted-foreground">
            {copy.messages.review.sender.replace("{name}", flags.senderName)}
          </p>
          {channel === "whatsapp_cloud" ? (
            <p
              className={`text-footnote font-medium ${
                testsReady ? "text-success" : "text-muted-foreground"
              }`}
            >
              {copy.messages.review.test.replace("{status}", testStatusText)}
            </p>
          ) : null}
          <p className="pt-1 text-caption text-muted-foreground">
            {copy.messages.result.deliveryNote}
          </p>
        </section>

        {channel === "whatsapp_cloud" ? (
          <section className="space-y-2 rounded-[20px] bg-card px-4 py-3">
            <h2 className="text-callout font-semibold text-foreground">
              {copy.messages.gate.title}
            </h2>
            {gateRows(reviewPreview?.gates.gates).map((gate) => (
              <div key={gate.id} className="flex items-center justify-between gap-3">
                <span className="text-footnote text-muted-foreground">
                  {copy.messages.gate[gate.labelKey]}
                </span>
                <span
                  className={`text-caption font-semibold ${
                    gate.ok ? "text-success" : "text-destructive"
                  }`}
                >
                  {gate.ok ? copy.messages.plan.state.ready : copy.messages.gate[gate.labelKey]}
                </span>
              </div>
            ))}
          </section>
        ) : null}

        {channel !== "push" ? (
          <section className="space-y-2 rounded-[20px] bg-card px-4 py-3">
            <h2 className="text-callout font-semibold text-foreground">
              {copy.messages.test.title}
            </h2>
            <p className="text-caption text-muted-foreground">{copy.messages.test.hint}</p>
            <div className="flex flex-wrap gap-2">
              {testLocales.map((testLocale) => (
                <button
                  key={testLocale}
                  type="button"
                  onClick={() => runTest(testLocale)}
                  disabled={!draftId || testState[testLocale] === "pending"}
                  className="inline-flex h-11 items-center gap-1.5 rounded-[12px] bg-fill px-3 text-footnote font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
                >
                  {copy.messages.test.cta.replace("{phone}", flags.shopPhone)}
                  <span className="text-caption text-muted-foreground">
                    {testLocale === "ar" ? "AR" : "FR"}
                  </span>
                  {testState[testLocale] === "done" ? (
                    <span className="text-success">✓</span>
                  ) : null}
                </button>
              ))}
            </div>
            {testError ? (
              <p role="alert" className="text-footnote font-medium text-destructive">
                {testError}
              </p>
            ) : null}
          </section>
        ) : null}

        {reviewBlockers.length > 0 ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-[14px] bg-destructive/5 px-3 py-2 text-footnote font-medium text-destructive"
          >
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" strokeWidth={1.8} />
            {copy.messages.review.blocked.replace("{reason}", reviewBlockers[0] ?? "")}
          </p>
        ) : null}

        {actionError ? (
          <p role="alert" className="text-footnote font-medium text-destructive">
            {actionError}
          </p>
        ) : null}

        <div className="sticky bottom-[calc(var(--safe-b)+8px)] z-20 space-y-2 bg-background pt-2">
          <HoldButton
            label={copy.messages.hold.label.replace("{n}", String(reviewSendable))}
            holdLabel={copy.messages.hold.cta}
            onConfirm={holdToSend}
            disabled={reviewBlockers.length > 0 || actionPending || !draftId}
            pending={actionPending}
            testId="composer-hold"
          />
          <p className="text-center text-caption text-muted-foreground">
            {copy.messages.review.holdHint}
          </p>
          <button
            type="button"
            onClick={() => setMode("edit")}
            className="inline-flex h-11 w-full items-center justify-center rounded-[12px] text-footnote font-semibold text-muted-foreground active:bg-overlay-press"
          >
            {copy.messages.review.back}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-28">
      {/* Step 1 — audience */}
      <section className="space-y-3 rounded-[20px] bg-card px-4 py-4">
        {stepHeader(copy.messages.audience.title, 1)}
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: "all" as const, label: copy.people.chip.all },
              { key: "visitors" as const, label: copy.visitors.title },
              { key: "buyers" as const, label: copy.filters.stage.buyer },
            ]
          ).map((option) => {
            const active = audience.kind === "segment" && audience.segment === option.key;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setAudienceError(null);
                  setAudience({ kind: "segment", segment: option.key });
                }}
                className={`inline-flex h-11 items-center rounded-full px-4 text-footnote font-semibold ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-fill text-foreground/70 active:bg-overlay-press"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {segments.length > 0 ? (
          <div className="space-y-1">
            <p className="text-caption font-medium text-muted-foreground">
              {copy.segments.title}
            </p>
            <div className="relative">
              <select
                value=""
                onChange={(event) => selectSavedSegment(event.target.value)}
                disabled={segmentBusy}
                className="h-11 w-full appearance-none rounded-[12px] border border-separator bg-card ps-3 pe-9 text-footnote text-foreground outline-none focus-visible:border-brand"
                aria-label={copy.segments.title}
              >
                <option value="">{copy.segments.title}</option>
                {segments.map((segment) => (
                  <option key={segment.id} value={segment.id}>
                    {segment.name} · {segment.count}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute inset-y-0 end-3 my-auto size-4 text-muted-foreground"
                aria-hidden="true"
                strokeWidth={1.8}
              />
            </div>
            {segmentBusy ? (
              <p className="text-caption text-muted-foreground">
                {copy.messages.audience.recomputing}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 rounded-[12px] bg-fill px-3 py-2">
          <span className="min-w-0 truncate text-footnote font-semibold text-foreground">
            {appliedLabel}
            {audience.kind === "ids" && audience.truncated ? "+" : ""}
          </span>
          <span className="num shrink-0 text-caption text-muted-foreground">
            {copy.messages.audience.selected.replace(
              "{n}",
              String(preview?.selected ?? (audience.kind === "ids" ? audience.ids.length : "—")),
            )}
          </span>
        </div>

        {audienceError ? (
          <p role="alert" className="text-footnote font-medium text-destructive">
            {audienceError}
          </p>
        ) : null}

        {previewLoading ? (
          <p className="text-footnote text-muted-foreground">
            {copy.messages.audience.recomputing}
          </p>
        ) : preview ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <MiniStat
                label={copy.messages.audience.sendable.replace("{n}", "")}
                value={String(preview.sendable[channel] ?? 0)}
              />
              <MiniStat
                label={copy.messages.audience.excluded.replace("{n}", "")}
                value={String(preview.excluded ? preview.selected - (preview.sendable[channel] ?? 0) : 0)}
              />
            </div>
            <p className="text-caption text-muted-foreground">
              {copy.messages.audience.languageSplit
                .replace("{ar}", String(languageSplit.ar))
                .replace("{fr}", String(languageSplit.fr))}
            </p>
            {exclusions.length > 0 ? (
              <div className="space-y-1">
                <p className="text-caption font-semibold text-muted-foreground">
                  {copy.messages.audience.exclusionTitle}
                </p>
                <ul className="space-y-1">
                  {exclusions.map((row) => (
                    <li
                      key={row.key}
                      className="flex items-center justify-between gap-2 text-footnote"
                    >
                      <span className="text-muted-foreground">
                        {copy.messages.exclusion[row.labelKey]}
                      </span>
                      <span className="num font-semibold text-foreground">{row.count}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-caption text-muted-foreground">
                  {copy.messages.audience.exclusionHint}
                </p>
              </div>
            ) : null}
            {preview.zeroSendable ? (
              <div className="rounded-[12px] bg-destructive/5 px-3 py-2">
                <p className="text-footnote font-semibold text-destructive">
                  {copy.messages.audience.zero}
                </p>
                <button
                  type="button"
                  onClick={() => setAudience({ kind: "segment", segment: "all" })}
                  className="mt-1 inline-flex h-11 items-center text-footnote font-semibold text-brand active:bg-overlay-press"
                >
                  {copy.messages.audience.zeroCta}
                </button>
              </div>
            ) : null}
          </div>
        ) : previewState.status === "error" ? (
          <p className="text-footnote text-muted-foreground">{previewState.error}</p>
        ) : null}
      </section>

      {/* Step 2 — message */}
      <section className="space-y-3 rounded-[20px] bg-card px-4 py-4">
        {stepHeader(copy.messages.message.title, 2)}

        {channel === "whatsapp_cloud" ? (
          <div className="space-y-2">
            <div className="relative">
              <select
                value={templateId ?? ""}
                onChange={(event) => setTemplateId(event.target.value || null)}
                className="h-11 w-full appearance-none rounded-[12px] border border-separator bg-card ps-3 pe-9 text-footnote text-foreground outline-none focus-visible:border-brand"
                aria-label={copy.messages.message.template}
              >
                <option value="">{copy.messages.message.template}</option>
                {templates.map((template) => (
                  <option key={template.templateId} value={template.templateId}>
                    {template.name} ·{" "}
                    {template.approvedLocales.length > 0
                      ? template.approvedLocales.join("/").toUpperCase()
                      : copy.templates.status.pending}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute inset-y-0 end-3 my-auto size-4 text-muted-foreground"
                aria-hidden="true"
                strokeWidth={1.8}
              />
            </div>
            {(() => {
              const template = templates.find((item) => item.templateId === templateId);
              if (!template) return null;
              return (
                <div className="rounded-[14px] bg-fill p-3">
                  <p className="text-caption font-semibold text-muted-foreground">
                    {copy.messages.channel.cloud}
                  </p>
                  <p className="mt-1 text-callout whitespace-pre-wrap text-foreground">
                    {locale === "ar" ? template.bodyAr : template.bodyFr}
                  </p>
                  <p className="mt-2 text-caption text-muted-foreground">
                    {copy.messages.message.templateLocked}
                  </p>
                  <p className="mt-1 text-caption text-muted-foreground">
                    {copy.templates.category[template.category]}
                  </p>
                </div>
              );
            })()}
          </div>
        ) : (
          <div className="space-y-3">
            {channel === "push" ? (
              <label className="block space-y-1">
                <span className="text-caption font-medium text-muted-foreground">
                  {copy.messages.message.title} · {copy.messages.message.arabic}
                </span>
                <input
                  value={titleAr}
                  onChange={(event) => setTitleAr(event.target.value)}
                  maxLength={45}
                  dir="rtl"
                  className="h-11 w-full rounded-[12px] border border-separator bg-card px-3 text-body text-foreground outline-none focus-visible:border-brand"
                />
                <span className="block text-caption text-muted-foreground">
                  {titleAr.length}/45
                </span>
              </label>
            ) : null}
            <label className="block space-y-1">
              <span className="text-caption font-medium text-muted-foreground">
                {copy.messages.message.arabic}
              </span>
              <textarea
                value={bodyAr}
                onChange={(event) => setBodyAr(event.target.value)}
                rows={4}
                dir="rtl"
                className="w-full rounded-[12px] border border-separator bg-card p-3 text-body text-foreground outline-none focus-visible:border-brand"
              />
              <span
                className={`block text-caption ${
                  channel === "whatsapp_manual" && tooLongWhatsapp
                    ? "font-medium text-destructive"
                    : "text-muted-foreground"
                }`}
              >
                {channel === "push"
                  ? `${bodyAr.length}/120`
                  : tooLongWhatsapp
                    ? copy.messages.message.tooLongWhatsapp
                    : `${bodyAr.length}/320`}
              </span>
            </label>
            {channel === "push" ? (
              <label className="block space-y-1">
                <span className="text-caption font-medium text-muted-foreground">
                  {copy.messages.message.title} · {copy.messages.message.french}
                </span>
                <input
                  value={titleFr}
                  onChange={(event) => setTitleFr(event.target.value)}
                  maxLength={45}
                  dir="ltr"
                  className="h-11 w-full rounded-[12px] border border-separator bg-card px-3 text-body text-foreground outline-none focus-visible:border-brand"
                />
                <span className="block text-caption text-muted-foreground">
                  {titleFr.length}/45
                </span>
              </label>
            ) : null}
            <label className="block space-y-1">
              <span className="text-caption font-medium text-muted-foreground">
                {copy.messages.message.french}
              </span>
              <textarea
                value={bodyFr}
                onChange={(event) => setBodyFr(event.target.value)}
                rows={4}
                dir="ltr"
                className="w-full rounded-[12px] border border-separator bg-card p-3 text-body text-foreground outline-none focus-visible:border-brand"
              />
              <span
                className={`block text-caption ${
                  channel === "whatsapp_manual" && tooLongWhatsapp
                    ? "font-medium text-destructive"
                    : "text-muted-foreground"
                }`}
              >
                {channel === "push"
                  ? `${bodyFr.length}/120`
                  : tooLongWhatsapp
                    ? copy.messages.message.tooLongWhatsapp
                    : `${bodyFr.length}/320`}
              </span>
            </label>
            <p className="text-caption text-muted-foreground">
              {copy.playbook.default.variables}
            </p>
            <p className="text-caption text-muted-foreground">
              {copy.messages.message.stopLine} {copy.messages.message.stopLineText}
            </p>
          </div>
        )}
      </section>

      {/* Step 3 — channel */}
      <section className="space-y-3 rounded-[20px] bg-card px-4 py-4">
        {stepHeader(copy.messages.channel.title, 3)}
        <div className="space-y-2">
          {(
            [
              { key: "push" as const, label: copy.messages.channel.push, hint: copy.messages.channel.pushHint },
              { key: "whatsapp_manual" as const, label: copy.messages.channel.manual, hint: copy.messages.channel.manualHint },
              { key: "whatsapp_cloud" as const, label: copy.messages.channel.cloud, hint: copy.messages.channel.cloudHint },
            ]
          ).map((option) => {
            const active = channel === option.key;
            const reason = channelReason(option.key);
            const sendable = preview?.sendable[option.key] ?? null;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={active}
                onClick={() => setChannel(option.key)}
                className={`flex min-h-14 w-full items-start gap-3 rounded-[14px] px-3 py-2.5 text-start ${
                  active ? "bg-primary text-primary-foreground" : "bg-fill text-foreground"
                }`}
              >
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-card/60">
                  <MessageSquareText
                    className={`size-4 ${active ? "text-primary" : "text-muted-foreground"}`}
                    aria-hidden="true"
                    strokeWidth={1.8}
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-callout font-semibold">{option.label}</span>
                  <span
                    className={`mt-0.5 block text-caption ${
                      active ? "text-primary-foreground/80" : "text-muted-foreground"
                    }`}
                  >
                    {reason ?? option.hint}
                  </span>
                </span>
                <span className="num shrink-0 text-caption">
                  {sendable === null ? "—" : sendable}
                </span>
              </button>
            );
          })}
        </div>

        {channel === "whatsapp_cloud" ? (
          <div className="space-y-2 rounded-[14px] bg-fill p-3">
            <p className="text-footnote font-semibold text-foreground">
              {copy.messages.gate.title}
            </p>
            {!flags.cloudEnabled ? (
              <p className="text-caption text-muted-foreground">
                {copy.messages.cloudOff} {copy.messages.cloudOffHint}
              </p>
            ) : null}
            {gateRows(preview?.gates.gates).map((gate) => (
              <div key={gate.id} className="flex items-start justify-between gap-2">
                <span className="text-footnote text-muted-foreground">
                  {copy.messages.gate[gate.labelKey]}
                </span>
                {gate.ok ? (
                  <span className="text-caption font-semibold text-success">
                    {copy.messages.plan.state.ready}
                  </span>
                ) : (
                  <span className="text-caption font-semibold text-destructive">
                    {copy.messages.gate.fix[gate.fixKey]}
                  </span>
                )}
              </div>
            ))}
            {!isOwner ? (
              <p className="text-caption text-muted-foreground">
                {copy.messages.gate.managerOnly}
              </p>
            ) : null}
          </div>
        ) : null}

        {channel === "whatsapp_manual" && manualTooMany ? (
          <p className="text-footnote font-medium text-destructive">
            {copy.messages.manual.tooMany}
          </p>
        ) : null}
      </section>

      {/* Step 4 — timing */}
      <section className="space-y-3 rounded-[20px] bg-card px-4 py-4">
        {stepHeader(copy.messages.timing.title, 4)}
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { key: "now" as const, label: copy.messages.timing.now },
              { key: "schedule" as const, label: copy.messages.timing.schedule },
            ]
          ).map((option) => {
            const active = timing === option.key;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={active}
                onClick={() => setTiming(option.key)}
                className={`inline-flex h-12 items-center justify-center rounded-[12px] text-footnote font-semibold ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-fill text-foreground active:bg-overlay-press"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        {timing === "schedule" ? (
          <label className="block space-y-1">
            <span className="text-caption font-medium text-muted-foreground">
              {copy.messages.timing.pick}
            </span>
            <input
              type="datetime-local"
              value={scheduledAtLocal}
              min={nextSlotLocal}
              onChange={(event) => setScheduledAtLocal(event.target.value)}
              className="h-11 w-full rounded-[12px] border border-separator bg-card px-3 text-body text-foreground outline-none focus-visible:border-brand"
            />
          </label>
        ) : null}
        <ul className="space-y-1 text-caption text-muted-foreground">
          <li>{copy.messages.timing.window}</li>
          <li>{copy.messages.timing.quiet}</li>
          <li>{copy.messages.timing.frequency}</li>
          <li>{copy.messages.timing.snap}</li>
        </ul>

        {channel === "whatsapp_cloud" ? (
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-caption font-medium text-muted-foreground">
                {copy.settings.messages.price}
              </span>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={unitPrice || ""}
                onChange={(event) => setUnitPrice(Math.max(0, Number(event.target.value) || 0))}
                className="h-11 w-full rounded-[12px] border border-separator bg-card px-3 text-body text-foreground outline-none focus-visible:border-brand"
              />
              <span className="block text-caption text-muted-foreground">
                {copy.settings.messages.priceHint}
              </span>
            </label>
            <label className="block space-y-1">
              <span className="text-caption font-medium text-muted-foreground">
                {copy.settings.messages.cap}
              </span>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={spendCap ?? ""}
                onChange={(event) =>
                  setSpendCap(event.target.value === "" ? null : Math.max(0, Number(event.target.value) || 0))
                }
                className="h-11 w-full rounded-[12px] border border-separator bg-card px-3 text-body text-foreground outline-none focus-visible:border-brand"
              />
              <span className="block text-caption text-muted-foreground">
                {copy.settings.messages.capHint}
              </span>
            </label>
          </div>
        ) : null}

        <p className="text-footnote font-medium text-foreground">
          {displayCost === null
            ? copy.messages.review.costUnknown
            : copy.messages.review.cost.replace("{amount}", String(displayCost))}
        </p>
        {displayCost === null ? (
          <p className="text-caption text-muted-foreground">
            {copy.messages.review.costHint}
          </p>
        ) : null}
      </section>

      {actionError ? (
        <p role="alert" className="text-footnote font-medium text-destructive">
          {actionError}
        </p>
      ) : null}
      {previewState.status === "error" ? (
        <p className="text-footnote text-muted-foreground">{previewState.error}</p>
      ) : null}

      <div className="sticky bottom-[calc(var(--safe-b)+8px)] z-20 space-y-2 bg-background pt-2">
        <button
          type="button"
          onClick={openReview}
          disabled={!canReview}
          className={buttonVariants({ size: "lg" })}
        >
          <Send className="size-5" aria-hidden="true" strokeWidth={1.9} />
          {copy.messages.review.title}
        </button>
        {!canReview ? (
          <p className="text-center text-caption text-muted-foreground">
            {!isOwner
              ? copy.messages.gate.managerOnly
              : bodyMissing
                ? copy.messages.message.unresolved
                : channelReason(channel) ??
                  (preview?.zeroSendable
                    ? copy.messages.audience.zero
                    : copy.messages.audience.recomputing)}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-footnote text-muted-foreground">{label}</span>
      <span className="max-w-[60%] text-end text-footnote font-medium text-foreground">
        {value}
      </span>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[12px] bg-fill px-3 py-2">
      <p className="num text-number font-semibold text-foreground">{value}</p>
      <p className="text-caption text-muted-foreground">{label}</p>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { Gift, Sparkles } from "lucide-react";

import {
  automationChannelLabel,
  automationReasonLabel,
  automationRunLabel,
  automationSendableTemplate,
  automationStateLabel,
  automationTone,
} from "@/components/owner/messages/automation-presenter";
import { PlaybookCard } from "@/components/owner/messages/playbook-card";
import {
  previewAutomationAction,
  setAutomationEnabledAction,
  testAutomationAction,
  type SerializedAutomationPreview,
} from "@/lib/actions/automations";
import type { Locale } from "@/lib/domain/locales";
import { excludedTotal, exclusionRows } from "@/lib/domain/messages-lane";
import { formatDate, formatTime } from "@/lib/domain/time";
import { getShopCopy } from "@/lib/i18n/v2";

function when(locale: Locale, value: string | null): string | null {
  if (!value) return null;
  return `${formatDate(value, locale, { day: "numeric", month: "short" })} · ${formatTime(
    value,
    locale,
    { hour: "2-digit", minute: "2-digit", hour12: false },
  )}`;
}

function actionErrorLabel(copy: ReturnType<typeof getShopCopy>, code: string | null): string {
  if (code === "forbidden") return copy.messages.gate.managerOnly;
  if (code === "template_not_approved" || code === "test_not_supported") {
    return copy.messages.gate.template;
  }
  return automationReasonLabel(copy, code) ?? copy.automation.error;
}

/**
 * One runnable automation playbook on Messages home (D3 §Automations).
 *
 * Owner **and** manager may enable/pause and test (ADR 0010 matrix; the Server
 * Action re-checks `automations.manage`). The card shows enabled/paused, the
 * next/last run, the server-computed audience and exclusions, the one named
 * blocker, and exactly one primary action: enable when paused, pause when
 * active. Test-to-self is secondary and always goes to the shop's own number;
 * nothing here starts a campaign or sends to a customer.
 */
export function AutomationPlaybookCard({
  locale,
  preview,
}: {
  locale: Locale;
  preview: SerializedAutomationPreview;
}) {
  const copy = getShopCopy(locale);
  const [pending, startTransition] = useTransition();
  // A Server Action result is shown immediately and dropped as soon as the
  // refreshed server prop arrives — no effect, no stale override.
  const [override, setOverride] = useState<{
    source: SerializedAutomationPreview;
    preview: SerializedAutomationPreview;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testState, setTestState] = useState<"idle" | "pending" | "done" | "failed">("idle");
  const [testReason, setTestReason] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const data = override && override.source === preview ? override.preview : preview;
  const active = data.state === "active";
  const stateLabel = automationStateLabel(copy, data.state);
  const tone = automationTone(data.state, data.blockedReason);
  const blocked = automationReasonLabel(copy, data.blockedReason);
  const title =
    data.key === "post_visit_care"
      ? copy.messages.plan.followup
      : copy.messages.plan.winback;
  const hint =
    data.key === "post_visit_care"
      ? copy.messages.plan.followupHint
      : copy.messages.plan.winbackHint;
  const Icon = data.key === "post_visit_care" ? Sparkles : Gift;

  const sendable = data.sendable[data.channel] ?? 0;
  const excluded = excludedTotal(data.excluded);
  const exclusions = exclusionRows(data.excluded);
  const nextRun = when(locale, data.nextRunAt);
  const lastRun = when(locale, data.lastRunAt);
  const lastResult = automationRunLabel(copy, data.recentRuns[0]);

  const meta: Array<string | null> = [
    nextRun ? copy.messages.plan.nextRun.replace("{time}", nextRun) : null,
    lastRun ? copy.messages.plan.lastResult.replace("{result}", lastRun) : null,
    lastResult,
    copy.automation.audience.replace("{n}", String(data.candidates)),
    automationSendableTemplate(copy, data.channel).replace("{n}", String(sendable)),
    excluded > 0 ? copy.messages.audience.excluded.replace("{n}", String(excluded)) : null,
  ];

  const toggle = () => {
    setError(null);
    setTestState("idle");
    setTestReason(null);
    startTransition(async () => {
      const result = await setAutomationEnabledAction({ key: data.key, enabled: !active });
      if (!result.ok) {
        setError(actionErrorLabel(copy, result.error));
        return;
      }
      setOverride({ source: preview, preview: result.preview });
    });
  };

  const runTest = () => {
    setError(null);
    setTestState("pending");
    setTestReason(null);
    startTransition(async () => {
      const result = await testAutomationAction({ key: data.key, locale });
      if (!result.ok) {
        setTestState("failed");
        setTestReason(actionErrorLabel(copy, result.error));
        return;
      }
      setTestState("done");
      if (result.whatsappHref) {
        window.open(result.whatsappHref, "_blank", "noopener,noreferrer");
      }
    });
  };

  const togglePreview = () => {
    if (expanded) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
    setError(null);
    startTransition(async () => {
      const result = await previewAutomationAction({ key: data.key });
      if (!result.ok) {
        setError(copy.messages.review.error);
        return;
      }
      setOverride({ source: preview, preview: result.preview });
    });
  };

  const previewLabel =
    excluded > 0 ? copy.messages.plan.why : copy.messages.audience.title;

  return (
    <PlaybookCard
      icon={Icon}
      title={title}
      state={stateLabel}
      tone={tone}
      hint={hint}
      meta={blocked ? [...meta, copy.automation.blocked.replace("{reason}", blocked)] : meta}
    >
      <div className="mt-2 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {active ? (
            <button
              type="button"
              onClick={toggle}
              disabled={pending}
              className="inline-flex h-11 items-center justify-center rounded-[12px] bg-fill px-4 text-footnote font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
            >
              {copy.messages.plan.pause}
            </button>
          ) : (
            <button
              type="button"
              onClick={toggle}
              disabled={pending}
              className="inline-flex h-11 items-center justify-center rounded-[12px] bg-primary px-4 text-footnote font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
            >
              {copy.messages.plan.enable}
            </button>
          )}
          {data.channel !== "push" ? (
            <button
              type="button"
              onClick={runTest}
              disabled={pending || testState === "pending"}
              className="inline-flex h-11 items-center justify-center rounded-[12px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press disabled:opacity-60"
            >
              {testState === "pending" ? copy.messages.test.pending : copy.messages.plan.test}
            </button>
          ) : null}
          <button
            type="button"
            onClick={togglePreview}
            aria-expanded={expanded}
            disabled={pending}
            className="inline-flex h-11 items-center justify-center rounded-[12px] px-3 text-footnote font-semibold text-muted-foreground active:bg-overlay-press disabled:opacity-60"
          >
            {previewLabel}
          </button>
        </div>

        {expanded ? (
          <div className="space-y-1 rounded-[12px] bg-fill px-3 py-2">
            <p className="text-caption font-semibold text-muted-foreground">
              {copy.messages.audience.exclusionTitle}
            </p>
            {exclusions.length > 0 ? (
              <ul className="space-y-1">
                {exclusions.map((row) => (
                  <li key={row.key} className="flex items-start justify-between gap-2">
                    <span className="min-w-0 text-footnote break-words text-muted-foreground">
                      {copy.messages.exclusion[row.labelKey]}
                    </span>
                    <span className="num shrink-0 text-footnote font-semibold text-foreground">
                      {row.count}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-footnote text-muted-foreground">
                {copy.messages.audience.exclusionHint}
              </p>
            )}
            <p className="text-caption text-muted-foreground">
              {copy.messages.audience.languageSplit
                .replace("{ar}", String(data.languageSplit.ar))
                .replace("{fr}", String(data.languageSplit.fr))}
            </p>
            <p className="text-caption text-muted-foreground">
              {automationChannelLabel(copy, data.channel)}
              {" · "}
              {copy.automation.audience.replace("{n}", String(data.selected))}
            </p>
          </div>
        ) : null}

        {testState === "done" ? (
          <p role="status" className="text-footnote font-medium text-success">
            {copy.messages.test.done}
          </p>
        ) : null}
        {testState === "failed" ? (
          <p role="alert" className="text-footnote font-medium text-destructive">
            {copy.messages.test.failed.replace("{reason}", testReason ?? copy.automation.error)}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-footnote font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </PlaybookCard>
  );
}

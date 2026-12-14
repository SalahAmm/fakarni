"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { sendCloudTestAction } from "@/app/(shop)/shop/(protected)/settings/messages/actions";
import {
  legalTemplateStatusTargets,
  type RecordableTemplateStatus,
  type TemplateRowView,
} from "@/app/(shop)/shop/(protected)/settings/messages/messaging-settings-model";
import { setTemplateStatusAction } from "@/lib/actions/campaigns";
import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

import { StateChip, type StatusTone } from "./rows";
import { TemplateForm } from "./template-form";

const RECORDABLE: RecordableTemplateStatus[] = ["pending", "approved", "rejected"];

function statusTone(status: TemplateRowView["providerStatus"]): StatusTone {
  if (status === "approved") return "ok";
  if (status === "rejected") return "blocked";
  return "muted";
}

/**
 * One locale row of a template pair: recorded provider status, body preview,
 * the owner's edit / record-status / test-to-self controls, and a truthful
 * statement that the review happens on WhatsApp and can take days.
 *
 * No control submits to Meta or approves anything; the Server Actions record
 * what the owner reports and E4 refuses illegal transitions.
 */
export function TemplateRow({
  locale,
  row,
  isOwner,
}: {
  locale: Locale;
  row: TemplateRowView;
  isOwner: boolean;
}) {
  const copy = getShopCopy(locale);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<"saved" | "error" | null>(null);
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [testState, setTestState] = useState<"idle" | "pending" | "done" | "failed">(
    row.tested ? "done" : "idle",
  );
  const [testError, setTestError] = useState<string | null>(null);

  const targets = legalTemplateStatusTargets(row.providerStatus).filter((target) =>
    RECORDABLE.includes(target),
  );

  const recordStatus = (target: RecordableTemplateStatus, reason?: string) => {
    setNotice(null);
    startTransition(async () => {
      const result = await setTemplateStatusAction({
        templateId: row.id,
        status: target,
        rejectionReason: target === "rejected" ? (reason ?? "").trim() : null,
      });
      if (!result.ok) {
        setNotice("error");
        return;
      }
      setRejecting(false);
      setRejectionReason("");
      setNotice("saved");
      router.refresh();
    });
  };

  const runTest = () => {
    setTestState("pending");
    setTestError(null);
    startTransition(async () => {
      const result = await sendCloudTestAction({ templateId: row.id, locale: row.locale });
      setTestState(result.ok ? "done" : "failed");
      if (result.ok) {
        setNotice("saved");
        router.refresh();
      } else {
        setTestError(result.error);
      }
    });
  };

  const testFailureReason =
    testError === "kill_switch"
      ? copy.messages.gate.kill
      : testError === "template_not_approved" || testError === "template_not_found"
        ? copy.messages.gate.template
        : testError
          ? copy.messages.gate.provider
          : copy.settings.messages.error;
  const testFailureLabel = copy.messages.test.failed.replace("{reason}", testFailureReason);

  const statusLabel =
    row.providerStatus === "disabled"
      ? copy.settings.messages.cloudOff
      : copy.templates.status[row.providerStatus];

  const bodyClass =
    "mt-1 whitespace-pre-wrap rounded-[12px] bg-fill px-3 py-2 text-callout text-foreground";

  return (
    <div className="py-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <span className="text-callout font-semibold text-foreground">
          {row.locale === "ar" ? copy.filters.locale.arabic : copy.filters.locale.french}
        </span>
        <StateChip tone={statusTone(row.providerStatus)}>{statusLabel}</StateChip>
      </div>

      <p className="text-caption text-muted-foreground" dir="ltr">
        {row.providerName ?? "—"}
      </p>

      {row.bodyAr ? (
        <div className="mt-2">
          <p className="text-caption text-muted-foreground">{copy.messages.message.arabic}</p>
          <p className={bodyClass} dir="rtl">
            {row.bodyAr}
          </p>
        </div>
      ) : null}
      {row.bodyFr ? (
        <div className="mt-2">
          <p className="text-caption text-muted-foreground">{copy.messages.message.french}</p>
          <p className={bodyClass} dir="ltr">
            {row.bodyFr}
          </p>
        </div>
      ) : null}

      {row.rejectionReason ? (
        <p className="mt-2 text-footnote font-medium text-destructive">
          {copy.templates.rejectionReason.replace("{reason}", row.rejectionReason)}
        </p>
      ) : null}

      <p className="mt-2 text-caption text-muted-foreground">{copy.templates.statusNote}</p>

      {row.channel === "whatsapp_cloud" ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {testState === "done" ? (
            <StateChip tone="ok">{copy.messages.test.done}</StateChip>
          ) : testState === "failed" ? (
            <span role="alert" className="text-footnote font-medium text-destructive">
              {testFailureLabel}
            </span>
          ) : testState === "pending" ? (
            <span role="status" className="text-footnote text-muted-foreground">
              {copy.messages.test.pending}
            </span>
          ) : null}
          {isOwner && row.providerStatus === "approved" && Boolean(row.providerName) ? (
            <button
              type="button"
              onClick={runTest}
              disabled={pending || testState === "pending"}
              className="inline-flex min-h-11 items-center rounded-[12px] bg-fill px-3 text-footnote font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
            >
              {testState === "done" ? copy.messages.test.again : copy.templates.test}
            </button>
          ) : (
            <p className="text-caption text-muted-foreground">{copy.templates.pendingNote}</p>
          )}
        </div>
      ) : null}

      {isOwner ? (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing((value) => !value)}
              className="inline-flex min-h-11 items-center rounded-[12px] bg-fill px-3 text-footnote font-semibold text-foreground active:bg-overlay-press"
            >
              {copy.templates.edit}
            </button>
            {targets.map((target) =>
              target === "rejected" && !rejecting ? (
                <button
                  key={target}
                  type="button"
                  onClick={() => setRejecting(true)}
                  disabled={pending}
                  className="inline-flex min-h-11 items-center rounded-[12px] px-3 text-footnote font-semibold text-destructive active:bg-destructive/10 disabled:opacity-60"
                >
                  {copy.templates.status.rejected}
                </button>
              ) : target !== "rejected" ? (
                <button
                  key={target}
                  type="button"
                  onClick={() => recordStatus(target)}
                  disabled={pending}
                  className="inline-flex min-h-11 items-center rounded-[12px] px-3 text-footnote font-semibold text-brand active:bg-overlay-press disabled:opacity-60"
                >
                  {target === "pending"
                    ? copy.templates.status.pending
                    : copy.templates.status.approved}
                </button>
              ) : null,
            )}
          </div>
          <p className="mt-1 text-caption text-muted-foreground">
            {copy.templates.detail.reviewNote}
          </p>
        </>
      ) : null}

      {rejecting && isOwner ? (
        <div className="mt-2 rounded-[12px] bg-fill px-3 py-2">
          <label
            htmlFor={`template-rejection-${row.id}`}
            className="block text-footnote font-semibold text-foreground"
          >
            {copy.templates.rejectionReason.replace("{reason}", "").trim()}
          </label>
          <input
            id={`template-rejection-${row.id}`}
            value={rejectionReason}
            onChange={(event) => setRejectionReason(event.target.value)}
            maxLength={300}
            className="mt-1 h-12 w-full rounded-[12px] border border-separator bg-background px-3 text-body text-foreground outline-none focus-visible:border-brand"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => recordStatus("rejected", rejectionReason)}
              disabled={pending || rejectionReason.trim().length === 0}
              className="inline-flex min-h-11 items-center rounded-[12px] bg-destructive/10 px-3 text-footnote font-semibold text-destructive disabled:opacity-60"
            >
              {copy.templates.status.rejected}
            </button>
            <button
              type="button"
              onClick={() => {
                setRejecting(false);
                setRejectionReason("");
              }}
              className="inline-flex min-h-11 items-center rounded-[12px] bg-background px-3 text-footnote font-semibold text-foreground active:bg-overlay-press"
            >
              {copy.messages.review.back}
            </button>
          </div>
        </div>
      ) : null}

      {editing && isOwner ? (
        <div className="mt-2 rounded-[12px] bg-fill px-3 py-3">
          <TemplateForm locale={locale} mode="edit" row={row} onDone={() => setEditing(false)} />
        </div>
      ) : null}

      {notice === "saved" ? (
        <p role="status" className="mt-2 text-footnote font-medium text-success-foreground">
          {copy.settings.saved}
        </p>
      ) : notice === "error" ? (
        <p role="alert" className="mt-2 text-footnote font-medium text-destructive">
          {copy.templates.error}
        </p>
      ) : null}
    </div>
  );
}

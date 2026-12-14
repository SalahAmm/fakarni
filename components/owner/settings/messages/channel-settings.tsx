"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BellRing, MessageCircle, MessagesSquare } from "lucide-react";

import { HoldButton } from "@/components/owner/messages/hold-button";
import { saveMessagingSettingsAction } from "@/lib/actions/campaigns";
import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

import { InfoRow, SectionHeading, StateChip } from "./rows";

type ChannelFlag = "pushChannelEnabled" | "whatsappManualEnabled" | "whatsappCloudEnabled";

/**
 * Channel status card (D2 §7 / D3 §Channels): push, manual WhatsApp and official
 * WhatsApp, each with its real server flag and the push device count.
 *
 * The owner flips the flags; a manager sees the same state read-only. Every flip
 * goes through E4's owner-guarded `saveMessagingSettingsAction`, so hiding the
 * control is never the gate. Enabling Cloud requires the same 2-second hold as
 * the kill switch (D2 §11: confirmation is reserved for Cloud/spend enable).
 */
export function ChannelSettings({
  locale,
  isOwner,
  settings,
  pushDevices,
}: {
  locale: Locale;
  isOwner: boolean;
  settings: {
    pushChannelEnabled: boolean;
    whatsappManualEnabled: boolean;
    whatsappCloudEnabled: boolean;
    whatsappCloudConfigured: boolean;
    webhookConfigured: boolean;
  };
  pushDevices: number;
}) {
  const copy = getShopCopy(locale);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [flags, setFlags] = useState({
    push: settings.pushChannelEnabled,
    manual: settings.whatsappManualEnabled,
    cloud: settings.whatsappCloudEnabled,
  });
  const [notice, setNotice] = useState<"saved" | "error" | null>(null);

  const save = (channel: "push" | "manual" | "cloud", next: boolean) => {
    const patch: Partial<Record<ChannelFlag, boolean>> =
      channel === "push"
        ? { pushChannelEnabled: next }
        : channel === "manual"
          ? { whatsappManualEnabled: next }
          : { whatsappCloudEnabled: next };
    setNotice(null);
    startTransition(async () => {
      const result = await saveMessagingSettingsAction(patch);
      if (!result.ok) {
        setNotice("error");
        return;
      }
      setFlags((current) => ({ ...current, [channel]: next }));
      setNotice("saved");
      router.refresh();
    });
  };

  const stateLabel = (enabled: boolean) =>
    enabled ? copy.messages.plan.state.ready : copy.messages.plan.state.paused;

  const toggle = (channel: "push" | "manual", enabled: boolean) => (
    <ToggleSwitch
      label={channel === "push" ? copy.messages.channel.push : copy.messages.channel.manual}
      checked={enabled}
      disabled={!isOwner || pending}
      onChange={() => save(channel, !enabled)}
    />
  );

  const cloudConfigured =
    settings.whatsappCloudConfigured && settings.webhookConfigured;

  return (
    <section
      id="messaging-channels"
      aria-label={copy.messages.channel.title}
      className="rounded-[20px] bg-card px-4 py-4"
    >
      <SectionHeading
        icon={<MessagesSquare />}
        title={copy.messages.channel.title}
        hint={copy.settings.messages.cloudHint}
      />

      <div className="mt-1">
        <InfoRow
          label={
            <span className="flex items-center gap-2">
              <BellRing className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              {copy.messages.channel.push}
            </span>
          }
          value={<StateChip tone={flags.push ? "ok" : "muted"}>{stateLabel(flags.push)}</StateChip>}
          hint={`${copy.messages.channel.pushHint} · ${copy.messages.channel.pushCount.replace(
            "{n}",
            String(pushDevices),
          )}`}
          action={isOwner ? toggle("push", flags.push) : undefined}
        />
        <InfoRow
          label={
            <span className="flex items-center gap-2">
              <MessageCircle className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              {copy.messages.channel.manual}
            </span>
          }
          value={
            <StateChip tone={flags.manual ? "ok" : "muted"}>{stateLabel(flags.manual)}</StateChip>
          }
          hint={copy.messages.channel.manualHint}
          action={isOwner ? toggle("manual", flags.manual) : undefined}
        />
      </div>

      <div className="mt-3 rounded-[16px] bg-fill px-3 py-3">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <span className="text-callout font-semibold text-foreground">
            {copy.messages.channel.cloud}
          </span>
          <StateChip tone={flags.cloud ? "ok" : "muted"}>
            {flags.cloud ? copy.settings.messages.cloudOn : copy.settings.messages.cloudOff}
          </StateChip>
        </div>
        <InfoRow
          label={copy.settings.messages.provider}
          value={
            cloudConfigured
              ? copy.settings.messages.providerConnected
              : copy.settings.messages.providerMissing
          }
          hint={copy.settings.messages.providerHint}
        />
        <p className="text-caption text-muted-foreground">{copy.messages.channel.cloudHint}</p>

        {isOwner ? (
          <div className="mt-2">
            <HoldButton
              testId="cloud-channel-hold"
              label={flags.cloud ? copy.messages.plan.pause : copy.messages.plan.enable}
              holdLabel={copy.messages.hold.cta}
              onConfirm={() => save("cloud", !flags.cloud)}
              pending={pending}
              className={flags.cloud ? "bg-fill text-foreground" : "bg-primary"}
            />
          </div>
        ) : (
          <p className="mt-2 text-footnote font-medium text-muted-foreground">
            {copy.messages.gate.managerOnly}
          </p>
        )}
      </div>

      {notice === "saved" ? (
        <p role="status" className="mt-2 text-footnote font-medium text-success-foreground">
          {copy.settings.saved}
        </p>
      ) : notice === "error" ? (
        <p role="alert" className="mt-2 text-footnote font-medium text-destructive">
          {copy.settings.messages.error}
        </p>
      ) : null}
    </section>
  );
}

function ToggleSwitch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
    >
      <span
        aria-hidden="true"
        className={`relative h-7 w-12 rounded-full transition-colors ${
          checked ? "bg-brand" : "bg-separator"
        }`}
      >
        <span
          className={`absolute top-0.5 size-6 rounded-full bg-card transition-transform ${
            checked ? "start-[1.375rem]" : "start-0.5"
          }`}
        />
      </span>
    </button>
  );
}

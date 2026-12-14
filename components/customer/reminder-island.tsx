"use client";

import { Bell, BellRing } from "lucide-react";
import { useEffect, useState } from "react";

import { useInstall } from "@/components/pwa/install-context";
import { buttonVariants } from "@/components/system/button";
import { Sheet } from "@/components/system/sheet";
import { trackClientEvent } from "@/lib/funnel/client";
import { cn } from "@/lib/utils";

import { ActionRow } from "./action-row";
import {
  disablePush,
  enablePush,
  pushSupported,
  readPushPhase,
  type PushPhase,
} from "./push";

export type ReminderLabels = {
  row: string;
  on: string;
  title: string;
  body: string;
  cta: string;
  enabled: string;
  disable: string;
  ios: string;
  iosCta: string;
  denied: string;
  error: string;
  later: string;
  whatsappLabel: string;
  whatsappHref: string;
};

/**
 * Reminder sheet island.
 *
 * The permission prompt only fires from the primary tap; an iPhone in Safari
 * is told to install first and is never prompted. The enabled state is read
 * from the browser's real push subscription, so a failed or blocked attempt
 * never presents as enabled.
 */
export function ReminderIsland({
  token,
  labels,
}: {
  token: string;
  labels: ReminderLabels;
}) {
  const { platform, ready, openInstall: setInstallOpen } = useInstall();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<PushPhase>("loading");

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const applicationServerKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

    async function detect() {
      if (!pushSupported() || applicationServerKey.length < 20) {
        if (!cancelled) setPhase("unsupported");
        return;
      }
      // iPhone Safari tabs cannot subscribe; the sheet explains installing first.
      if (platform === "ios") {
        if (!cancelled) setPhase("ios-install");
        return;
      }
      // Embedded in-app browsers cannot hold the permission reliably.
      if (platform === "in-app") {
        if (!cancelled) setPhase("unsupported");
        return;
      }
      const next = await readPushPhase();
      if (!cancelled) setPhase(next);
    }

    void detect();
    return () => {
      cancelled = true;
    };
  }, [ready, platform]);

  if (phase === "unsupported") return null;

  const enabled = phase === "enabled";

  const description =
    phase === "ios-install"
      ? labels.ios
      : phase === "denied"
        ? labels.denied
        : phase === "enabled"
          ? labels.enabled
          : phase === "error"
            ? labels.error
            : labels.body;

  async function onEnable() {
    const applicationServerKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
    setPhase("working");
    const result = await enablePush(token, applicationServerKey);
    setPhase(result);
    if (result === "enabled") {
      trackClientEvent("reminder_enabled", {
        token,
        channel: "push",
        platform: platform === "promptable" ? "android" : platform,
      });
      setOpen(false);
    } else if (result === "denied") {
      trackClientEvent("reminder_declined", {
        token,
        channel: "push",
        platform: platform === "promptable" ? "android" : platform,
      });
    }
  }

  async function onDisable() {
    setPhase("working");
    const ok = await disablePush(token);
    setPhase(ok ? "idle" : "error");
    if (ok) {
      trackClientEvent("reminder_declined", {
        token,
        channel: "push",
        platform: platform === "promptable" ? "android" : platform,
      });
    }
  }

  const later = (
    <button
      type="button"
      onClick={() => setOpen(false)}
      className={cn(buttonVariants({ variant: "ghost", size: "default" }), "w-full")}
    >
      {labels.later}
    </button>
  );

  const cta =
    phase === "idle" || phase === "error" ? (
      <button
        type="button"
        onClick={() => void onEnable()}
        className={cn(buttonVariants({ size: "lg" }), "w-full")}
      >
        {phase === "error" ? labels.error : labels.cta}
      </button>
    ) : phase === "working" ? (
      <button
        type="button"
        disabled
        aria-busy="true"
        className={cn(buttonVariants({ size: "lg" }), "w-full")}
      >
        {labels.cta}
      </button>
    ) : phase === "ios-install" ? (
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          setInstallOpen("pass");
        }}
        className={cn(buttonVariants({ size: "lg" }), "w-full")}
      >
        {labels.iosCta}
      </button>
    ) : phase === "denied" ? (
      <a
        href={labels.whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(buttonVariants({ size: "lg" }), "w-full")}
      >
        {labels.whatsappLabel}
      </a>
    ) : enabled ? (
      <button
        type="button"
        onClick={() => void onDisable()}
        className={cn(buttonVariants({ variant: "destructive", size: "lg" }), "w-full")}
      >
        {labels.disable}
      </button>
    ) : null;

  return (
    <>
      <ActionRow
        icon={enabled ? <BellRing aria-hidden="true" /> : <Bell aria-hidden="true" />}
        title={labels.row}
        trailing={enabled ? labels.on : undefined}
        onClick={() => setOpen(true)}
      />
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={labels.title}
        footer={
          <>
            {cta}
            {later}
          </>
        }
      >
        <p className="text-callout leading-6 text-muted-foreground">{description}</p>
      </Sheet>
    </>
  );
}

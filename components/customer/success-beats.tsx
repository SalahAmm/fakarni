"use client";

import { Bell, ChevronRight, Download } from "lucide-react";
import { useState } from "react";

import { useInstall } from "@/components/pwa/install-context";
import { buttonVariants } from "@/components/system/button";
import { setReminderPreferencesAction } from "@/lib/actions/reminders";
import type { Locale } from "@/lib/domain/locales";
import { trackClientEvent } from "@/lib/funnel/client";
import { cn } from "@/lib/utils";

export type SuccessBeatsLabels = {
  installTitle: string;
  installBody: string;
  reminderTitle: string;
  reminderBody: string;
  reminderCta: string;
  reminderEnabled: string;
  reminderError: string;
};

type ReminderState = "idle" | "pending" | "enabled" | "error";

/**
 * The one success block on the pass after `?welcome=1` (D1 §7).
 *
 * Peak intent is the moment after a claim succeeds, so the install offer and —
 * only when the claim did not tick consent — the one-tap WhatsApp reminder
 * opt-in live here. Nothing opens by itself: both the install sheet and the
 * notification permission stay behind the customer's tap, and the 7-day
 * install dismissal is still honoured by the provider.
 */
export function SuccessBeats({
  token,
  locale,
  labels,
  canOfferWhatsappReminder,
}: {
  token: string;
  locale: Locale;
  labels: SuccessBeatsLabels;
  canOfferWhatsappReminder: boolean;
}) {
  const { platform, ready, openInstall, installDismissed } = useInstall();
  const [reminder, setReminder] = useState<ReminderState>("idle");

  const installAvailable =
    ready && platform !== "installed" && !installDismissed;
  const platformForEvent = ready
    ? platform === "promptable"
      ? "android"
      : platform
    : undefined;

  function onInstallTap() {
    trackClientEvent("install_prompt", {
      token,
      trigger: "claim_success",
      platform: platformForEvent,
    });
    openInstall("claim_success");
  }

  async function optIn() {
    setReminder("pending");
    const result = await setReminderPreferencesAction({
      locale,
      token,
      whatsapp: true,
    });
    if (result.ok) {
      setReminder("enabled");
      trackClientEvent("reminder_enabled", {
        token,
        locale,
        channel: "whatsapp",
        platform: platformForEvent,
      });
      return;
    }
    setReminder("error");
    trackClientEvent("reminder_declined", {
      token,
      locale,
      channel: "whatsapp",
      platform: platformForEvent,
    });
  }

  const showInstall = !ready || installAvailable;
  if (!showInstall && !canOfferWhatsappReminder) return null;

  return (
    <section className="overflow-hidden rounded-[20px] bg-card">
      {showInstall ? (
        <button
          type="button"
          onClick={onInstallTap}
          className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-start pressable"
        >
          <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
            <Download className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-body font-semibold text-foreground">
              {labels.installTitle}
            </span>
            <span className="mt-0.5 block text-footnote leading-5 text-muted-foreground">
              {labels.installBody}
            </span>
          </span>
          <ChevronRight
            className="size-4 shrink-0 text-muted-foreground/70 rtl:rotate-180"
            aria-hidden="true"
          />
        </button>
      ) : null}

      {canOfferWhatsappReminder ? (
        <>
          {showInstall ? (
            <div className="mx-4 h-px bg-separator/70" aria-hidden="true" />
          ) : null}
          <div className="flex min-h-16 items-center gap-3 px-4 py-3">
            <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
              <Bell className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-body font-semibold text-foreground">
                {labels.reminderTitle}
              </p>
              <p className="text-footnote leading-5 text-muted-foreground">
                {reminder === "enabled"
                  ? labels.reminderEnabled
                  : labels.reminderBody}
              </p>
            </div>
            {reminder === "enabled" ? null : (
              <button
                type="button"
                onClick={() => void optIn()}
                disabled={reminder === "pending"}
                aria-busy={reminder === "pending"}
                className={cn(
                  buttonVariants({ variant: "secondary", size: "sm" }),
                  "shrink-0",
                )}
              >
                {reminder === "error" ? labels.reminderError : labels.reminderCta}
              </button>
            )}
          </div>
        </>
      ) : null}

      <div className="sr-only" aria-live="polite">
        {reminder === "enabled" ? labels.reminderEnabled : null}
      </div>
    </section>
  );
}

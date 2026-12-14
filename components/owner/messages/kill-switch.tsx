"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { OctagonAlert } from "lucide-react";

import { HoldButton } from "@/components/owner/messages/hold-button";
import { saveMessagingSettingsAction } from "@/lib/actions/campaigns";
import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

/**
 * The owner-only kill switch (ADR 0009, D3 §Kill switch).
 *
 * A manager sees the state read-only («خاص المالك»); the Server Action itself is
 * owner-guarded, so hiding the control is a convenience, never the gate.
 */
export function KillSwitchCard({
  locale,
  killSwitch,
  isOwner,
}: {
  locale: Locale;
  killSwitch: boolean;
  isOwner: boolean;
}) {
  const copy = getShopCopy(locale);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);

  const next = !killSwitch;
  const toggle = () => {
    setError(false);
    startTransition(async () => {
      const result = await saveMessagingSettingsAction({ messagingKillSwitch: next });
      if (!result.ok) {
        setError(true);
        return;
      }
      router.refresh();
    });
  };

  return (
    <section
      aria-label={copy.messages.kill.title}
      className="rounded-[20px] bg-card px-4 py-3"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full ${
            killSwitch ? "bg-destructive/10 text-destructive" : "bg-success-soft text-success"
          }`}
        >
          <OctagonAlert className="size-4" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-callout font-semibold text-foreground break-words">
            {killSwitch ? copy.messages.kill.on : copy.messages.kill.title}
          </p>
          <p className="mt-0.5 text-footnote text-muted-foreground break-words">
            {killSwitch ? copy.messages.kill.resume : copy.messages.kill.confirm}
          </p>
          <p className="mt-1 text-caption text-muted-foreground break-words">
            {copy.messages.kill.hint}
          </p>
        </div>
      </div>

      {isOwner ? (
        <div className="mt-3">
          <HoldButton
            label={killSwitch ? copy.messages.kill.resume : copy.messages.kill.title}
            holdLabel={
              killSwitch ? copy.messages.kill.resumeHold : copy.messages.kill.hold
            }
            onConfirm={toggle}
            pending={pending}
            className={killSwitch ? "bg-primary" : "bg-destructive text-white"}
            testId="kill-switch-hold"
          />
          {error ? (
            <p role="alert" className="mt-2 text-footnote font-medium text-destructive">
              {copy.messages.action.error}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-2 text-footnote font-medium text-muted-foreground">
          {copy.messages.gate.managerOnly}
        </p>
      )}
    </section>
  );
}

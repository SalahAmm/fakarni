"use client";

import { Download } from "lucide-react";

import { useInstall } from "@/components/pwa/install-context";
import { trackClientEvent } from "@/lib/funnel/client";

import { ActionRow } from "./action-row";

/**
 * One install row on the pass. It only opens the single install sheet; the
 * auto-open-on-second-view deferral was removed in D1 §7 so install never
 * prompts by itself. `?welcome=1` is the trigger that surfaces the success
 * block, and the 7-day dismissal still wins inside the provider.
 */
export function InstallRow({ token, label }: { token: string; label: string }) {
  const { platform, ready, openInstall, installDismissed } = useInstall();

  if (!ready || platform === "installed" || installDismissed) return null;

  return (
    <ActionRow
      icon={<Download aria-hidden="true" />}
      title={label}
      onClick={() => {
        trackClientEvent("install_prompt", {
          token,
          trigger: "pass",
          platform: platform === "promptable" ? "android" : platform,
        });
        openInstall("pass");
      }}
    />
  );
}

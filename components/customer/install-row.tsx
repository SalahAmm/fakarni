"use client";

import { Download } from "lucide-react";
import { useEffect } from "react";

import { useInstall } from "@/components/pwa/install-context";

import { ActionRow } from "./action-row";

/**
 * One install row on the pass. It counts the view and opens the single install
 * sheet on the second view, once per seven-day dismissal. The sheet itself is
 * lazily loaded by the provider.
 */
export function InstallRow({ token, label }: { token: string; label: string }) {
  const { platform, ready, setOpen, markCardView } = useInstall();

  useEffect(() => {
    if (!ready) return;
    if (markCardView(token)) setOpen(true);
  }, [ready, token, markCardView, setOpen]);

  if (!ready || platform === "installed") return null;

  return (
    <ActionRow
      icon={<Download aria-hidden="true" />}
      title={label}
      onClick={() => setOpen(true)}
    />
  );
}

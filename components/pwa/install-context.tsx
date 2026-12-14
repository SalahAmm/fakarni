"use client";

import { createContext, useContext } from "react";

import type { InstallPlatform } from "@/lib/install/platform";
import type { Locale } from "@/lib/domain/locales";

export type InstallContextValue = {
  locale: Locale;
  platform: InstallPlatform;
  /** False until the browser-only platform detection has run. */
  ready: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
  /**
   * Counts a pass view for this token. Returns true when this view is the
   * second one and the sheet should open by itself (once, unless dismissed in
   * the last 7 days).
   */
  markCardView: (token: string) => boolean;
  /** Records the 7-day dismissal and closes the sheet. */
  dismiss: () => void;
};

export const InstallContext = createContext<InstallContextValue | null>(null);

export function useInstall(): InstallContextValue {
  const context = useContext(InstallContext);
  if (!context) throw new Error("useInstall must be used inside InstallProvider");
  return context;
}

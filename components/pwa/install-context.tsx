"use client";

import { createContext, useContext } from "react";

import type { InstallPlatform } from "@/lib/install/platform";
import type { Locale } from "@/lib/domain/locales";
import type { InstallTrigger } from "./install-provider";

export type InstallContextValue = {
  locale: Locale;
  /** The pass card token, used for first-party install attribution. */
  token?: string;
  platform: InstallPlatform;
  /** False until the browser-only platform detection has run. */
  ready: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Opens the sheet and remembers which surface offered it. */
  openInstall: (trigger?: InstallTrigger) => void;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
  /** True while a 7-day dismissal (or a real install) suppresses the offer. */
  installDismissed: boolean;
  /** Records the 7-day dismissal and closes the sheet. */
  dismiss: () => void;
};

export const InstallContext = createContext<InstallContextValue | null>(null);

export function useInstall(): InstallContextValue {
  const context = useContext(InstallContext);
  if (!context) throw new Error("useInstall must be used inside InstallProvider");
  return context;
}

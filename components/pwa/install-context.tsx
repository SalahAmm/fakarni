"use client";

import { createContext, useContext } from "react";

import type { InstallPlatform } from "@/lib/install/platform";
import type { Locale } from "@/lib/domain/locales";

export type InstallContextValue = {
  locale: Locale;
  platform: InstallPlatform;
  open: boolean;
  dismissed: boolean;
  setOpen: (open: boolean) => void;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
  dismiss: () => void;
};

export const InstallContext = createContext<InstallContextValue | null>(null);

export function useInstall(): InstallContextValue {
  const context = useContext(InstallContext);
  if (!context) throw new Error("useInstall must be used inside InstallProvider");
  return context;
}

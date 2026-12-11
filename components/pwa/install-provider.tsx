"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { InstallContext } from "@/components/pwa/install-context";
import { InstallSheet } from "@/components/pwa/install-sheet";
import {
  detectInstallPlatform,
  type BeforeInstallPromptEvent,
  type InstallPlatform,
} from "@/lib/install/platform";
import type { Locale } from "@/lib/domain/locales";

const DISMISS_KEY = "fakarni_install_dismissed_at";
const DISMISS_DAYS = 7;

export function InstallProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<InstallPlatform>("unsupported");
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Platform detection is browser-only; this runs once after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlatform(detectInstallPlatform(false));
    try {
      const raw = window.localStorage.getItem(DISMISS_KEY);
      if (raw) {
        const age = Date.now() - Number(raw);
        if (Number.isFinite(age) && age < DISMISS_DAYS * 24 * 60 * 60 * 1000) {
          setDismissed(true);
        }
      }
    } catch {
      // ignore
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      const prompt = event as BeforeInstallPromptEvent;
      setPromptEvent(prompt);
      setPlatform(detectInstallPlatform(true));
    };
    const onInstalled = () => {
      setPlatform("installed");
      setOpen(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!promptEvent) return "unavailable" as const;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") {
      setPlatform("installed");
      setOpen(false);
      return "accepted" as const;
    }
    return "dismissed" as const;
  }, [promptEvent]);

  const dismiss = useCallback(() => {
    setDismissed(true);
    setOpen(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo(
    () => ({
      locale,
      platform,
      open,
      dismissed,
      setOpen,
      promptInstall,
      dismiss,
    }),
    [locale, platform, open, dismissed, promptInstall, dismiss],
  );

  return (
    <InstallContext.Provider value={value}>
      {children}
      <InstallSheet />
    </InstallContext.Provider>
  );
}

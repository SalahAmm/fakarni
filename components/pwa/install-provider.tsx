"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { InstallContext } from "@/components/pwa/install-context";
import {
  detectInstallPlatform,
  type BeforeInstallPromptEvent,
  type InstallPlatform,
} from "@/lib/install/platform";
import type { Locale } from "@/lib/domain/locales";

const InstallSheet = dynamic(
  () => import("@/components/pwa/install-sheet").then((module) => module.InstallSheet),
  { ssr: false },
);

const DISMISS_KEY = "fakarni_install_dismissed_at";
const VIEW_KEY = "fakarni_pass_views";
const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * One install surface for the whole app.
 *
 * The provider itself carries no copy, so the claim route pays only for the
 * small state machine; the sheet (and the copy dictionary it renders) is
 * loaded on the first open. The sheet auto-opens once, on the second view of a
 * pass, and stays away for 7 days after a dismissal.
 */
export function InstallProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [platform, setPlatform] = useState<InstallPlatform>("unsupported");
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // Browser-only detection: the server cannot know the install platform, so
    // the first render is deliberately "unsupported"/not-ready and this effect
    // reconciles it after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlatform(detectInstallPlatform(false));
    setReady(true);

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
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
    }
    return choice.outcome;
  }, [promptEvent]);

  const dismiss = useCallback(() => {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Only the in-memory close matters.
    }
    setOpen(false);
  }, []);

  const markCardView = useCallback(
    (token: string) => {
      if (!ready || platform === "installed") return false;
      try {
        const dismissedAt = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
        if (
          Number.isFinite(dismissedAt) &&
          dismissedAt > 0 &&
          Date.now() - dismissedAt < DISMISS_MS
        ) {
          return false;
        }
        const key = `${VIEW_KEY}:${token}`;
        const views = Number(window.localStorage.getItem(key) ?? 0) + 1;
        window.localStorage.setItem(key, String(views));
        return views === 2;
      } catch {
        return false;
      }
    },
    [ready, platform],
  );

  const value = useMemo(
    () => ({
      locale,
      platform,
      ready,
      open,
      setOpen,
      promptInstall,
      markCardView,
      dismiss,
    }),
    [locale, platform, ready, open, promptInstall, markCardView, dismiss],
  );

  return (
    <InstallContext.Provider value={value}>
      {children}
      {open ? <InstallSheet /> : null}
    </InstallContext.Provider>
  );
}

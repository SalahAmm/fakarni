"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { InstallContext } from "@/components/pwa/install-context";
import { detectInstallPlatform, type BeforeInstallPromptEvent, type InstallPlatform } from "@/lib/install/platform";
import type { Locale } from "@/lib/domain/locales";

const InstallSheet = dynamic(
  () => import("@/components/pwa/install-sheet").then((module) => module.InstallSheet),
  { ssr: false },
);

const DISMISS_KEY = "fakarni_install_dismissed_at";
const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

export type InstallTrigger = "claim_success" | "pass";

function reportPlatform(platform: InstallPlatform): "ios" | "android" | "desktop" | "in-app" {
  if (platform === "ios") return "ios";
  if (platform === "in-app") return "in-app";
  if (platform === "promptable") return "android";
  return "desktop";
}

/**
 * One install surface for the whole app.
 *
 * The provider itself carries no copy, so the claim route pays only for the
 * small state machine; the sheet (and the copy dictionary it renders) is
 * loaded on the first open. Install never prompts by itself since D1 §7: the
 * `?welcome=1` success block is the trigger that opens this sheet on tap, and
 * a 7-day dismissal still wins.
 *
 * Once the app is really installed (`appinstalled` or an accepted prompt) the
 * provider reports it to the first-party `/api/install/report` route with the
 * card token and the surface that offered it — never to a third party.
 */
export function InstallProvider({
  locale,
  token,
  children,
}: {
  locale: Locale;
  token?: string;
  children: ReactNode;
}) {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [platform, setPlatform] = useState<InstallPlatform>("unsupported");
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [installDismissed, setInstallDismissed] = useState(false);
  const triggerRef = useRef<InstallTrigger>("pass");
  const reportedRef = useRef(false);

  const reportInstall = useCallback(
    (nextPlatform: InstallPlatform) => {
      if (!token || reportedRef.current) return;
      reportedRef.current = true;
      try {
        void fetch("/api/install/report", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            token,
            platform: reportPlatform(nextPlatform),
            trigger: triggerRef.current,
          }),
          keepalive: true,
          credentials: "same-origin",
        }).catch(() => undefined);
      } catch {
        // Attribution must never break the pass.
      }
    },
    [token],
  );

  useEffect(() => {
    // The 7-day dismissal still wins over the `?welcome=1` trigger.
    try {
      const dismissedAt = Number(
        window.localStorage.getItem(DISMISS_KEY) ?? 0,
      );
      if (
        Number.isFinite(dismissedAt) &&
        dismissedAt > 0 &&
        Date.now() - dismissedAt < DISMISS_MS
      ) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setInstallDismissed(true);
      }
    } catch {
      // A blocked localStorage only means no dismissal is remembered.
    }
  }, []);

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
      reportInstall(detectInstallPlatform(false));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [reportInstall]);

  const promptInstall = useCallback(async () => {
    if (!promptEvent) return "unavailable" as const;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") {
      setPlatform("installed");
      setOpen(false);
      reportInstall("promptable");
    }
    return choice.outcome;
  }, [promptEvent, reportInstall]);

  const openInstall = useCallback((trigger: InstallTrigger = "pass") => {
    triggerRef.current = trigger;
    setOpen(true);
  }, []);

  const dismiss = useCallback(() => {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Only the in-memory close matters.
    }
    setInstallDismissed(true);
    setOpen(false);
  }, []);

  const value = useMemo(
    () => ({
      locale,
      token,
      platform,
      ready,
      open,
      setOpen,
      openInstall,
      promptInstall,
      dismiss,
      installDismissed,
    }),
    [
      locale,
      token,
      platform,
      ready,
      open,
      openInstall,
      promptInstall,
      dismiss,
      installDismissed,
    ],
  );

  return (
    <InstallContext.Provider value={value}>
      {children}
      {open ? <InstallSheet /> : null}
    </InstallContext.Provider>
  );
}

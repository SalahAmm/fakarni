"use client";

/* eslint-disable react-hooks/set-state-in-effect -- PWA capability detection requires browser-only state after mount. */

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallGuide({
  locale,
  copy,
}: {
  locale: "ar" | "fr";
  copy: {
    installTitle: string;
    installBody: string;
    installCta: string;
    close: string;
  };
}) {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone) return;
    try {
      if (window.localStorage.getItem("fakarni_install_dismissed") === "1") return;
    } catch {
      // ignore
    }
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
    setIos(isIos);
    if (isIos) {
      setVisible(true);
      return;
    }
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const dismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem("fakarni_install_dismissed", "1");
    } catch {
      // ignore
    }
  };

  const install = async () => {
    if (!promptEvent) return;
    await promptEvent.prompt();
    await promptEvent.userChoice;
    dismiss();
  };

  if (!visible) return null;

  return (
    <div className="rounded-2xl border border-gold/30 bg-[#fff8eb] p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Download className="size-4 text-brand" aria-hidden="true" />
          {copy.installTitle}
        </p>
        <button
          type="button"
          onClick={dismiss}
          aria-label={copy.close}
          className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{copy.installBody}</p>
      {ios ? (
        <p className="mt-2 text-xs font-medium text-foreground/80">
          {locale === "ar"
            ? "Safari → مشاركة → «إضافة إلى الشاشة الرئيسية»"
            : "Safari → Partager → « Sur l’écran d’accueil »"}
        </p>
      ) : (
        <button
          type="button"
          onClick={install}
          className="mt-3 inline-flex h-10 items-center rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground"
        >
          {copy.installCta}
        </button>
      )}
    </div>
  );
}

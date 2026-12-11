"use client";

import { Download, X } from "lucide-react";

import { useInstall } from "@/components/pwa/install-context";
import { getInstallCopy } from "@/lib/i18n/install";

export function InstallCard() {
  const { locale, platform, dismissed, setOpen, promptInstall, dismiss } = useInstall();
  const copy = getInstallCopy(locale);

  if (platform === "installed" || dismissed) return null;

  const cta =
    platform === "promptable"
      ? copy.cardInstall
      : platform === "ios"
        ? copy.cardIos
        : platform === "in-app"
          ? copy.cardInApp
          : copy.cardUnsupported;

  const action = () => {
    if (platform === "promptable") {
      void promptInstall();
      return;
    }
    setOpen(true);
  };

  return (
    <section className="overflow-hidden border border-border bg-card">
      <div className="h-[3px] w-full bg-thread" />
      <div className="flex items-start gap-3 p-4">
        <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-night p-1.5">
          <img
            src="/brand/plaque.webp"
            width={640}
            height={224}
            alt=""
            className="h-8 w-12 object-contain"
            loading="lazy"
            decoding="async"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold leading-4 text-thread">{copy.cardEyebrow}</p>
          <h2 className="mt-0.5 text-[18px] font-semibold leading-6 text-foreground">{copy.cardTitle}</h2>
          <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{copy.cardBody}</p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={action}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 bg-tape px-3 text-[13px] font-semibold text-primary-foreground active:bg-tape/90"
            >
              <Download className="size-4" aria-hidden="true" />
              {cta}
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="inline-flex size-12 items-center justify-center border border-border text-muted-foreground active:bg-muted"
              aria-label={copy.cardLater}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function InstallTopBarButton() {
  const { locale, platform, setOpen } = useInstall();
  const copy = getInstallCopy(locale);
  if (platform === "installed") return null;
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="inline-flex h-11 items-center gap-1.5 border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground active:bg-muted"
      aria-label={copy.topbar}
    >
      <Download className="size-4" aria-hidden="true" />
      <span>{copy.topbar}</span>
    </button>
  );
}

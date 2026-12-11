"use client";

import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Check, Copy, MoreVertical, PlusSquare, Share, X } from "lucide-react";

import { useInstall } from "@/components/pwa/install-context";
import { getInstallCopy } from "@/lib/i18n/install";

export function InstallSheet() {
  const { locale, platform, open, setOpen, promptInstall, dismiss } = useInstall();
  const copy = getInstallCopy(locale);
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const install = async () => {
    const result = await promptInstall();
    if (result === "accepted") setOpen(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[60] bg-night/60 backdrop-blur-[2px]" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-[61] mx-auto max-h-[88dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[16px] border border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-foreground shadow-[0_-8px_30px_rgba(15,27,42,0.18)] outline-none">
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-border" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-[22px] font-semibold leading-[30px] text-foreground">
                {copy.sheetTitle}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-[13px] leading-5 text-muted-foreground">
                {copy.sheetBody}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label={copy.close}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-none text-muted-foreground active:bg-muted"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </div>

          {platform === "promptable" ? (
            <button
              type="button"
              onClick={install}
              className="mt-5 inline-flex h-14 w-full items-center justify-center rounded-none bg-tape text-base font-semibold text-primary-foreground active:bg-tape/90"
            >
              {copy.cardInstall}
            </button>
          ) : null}

          {platform === "ios" ? (
            <ol className="mt-5 space-y-3">
              <li className="flex items-center gap-3 border border-border p-3">
                <span className="flex size-10 shrink-0 items-center justify-center bg-muted text-tape"><Share className="size-5" aria-hidden="true" /></span>
                <span className="text-[13px] leading-5 text-foreground">{copy.step1}</span>
              </li>
              <li className="flex items-center gap-3 border border-border p-3">
                <span className="flex size-10 shrink-0 items-center justify-center bg-muted text-tape"><PlusSquare className="size-5" aria-hidden="true" /></span>
                <span className="text-[13px] leading-5 text-foreground">{copy.step2}</span>
              </li>
              <li className="flex items-center gap-3 border border-border p-3">
                <span className="flex size-10 shrink-0 items-center justify-center bg-muted text-tape"><Check className="size-5" aria-hidden="true" /></span>
                <span className="text-[13px] leading-5 text-foreground">{copy.step3}</span>
              </li>
            </ol>
          ) : null}

          {platform === "in-app" ? (
            <div className="mt-5 space-y-3">
              <p className="border-s-2 border-thread bg-thread/10 px-3 py-2 text-[13px] leading-5 text-foreground">
                {copy.inAppBody}
              </p>
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex h-14 w-full items-center justify-center gap-2 bg-tape text-sm font-semibold text-primary-foreground"
              >
                {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                {copied ? copy.copied : copy.copyLink}
              </button>
            </div>
          ) : null}

          {platform === "desktop" || platform === "unsupported" ? (
            <div className="mt-5 space-y-3">
              <p className="border-s-2 border-thread bg-thread/10 px-3 py-2 text-[13px] leading-5 text-foreground">
                {platform === "desktop" ? copy.desktopBody : copy.unsupportedBody}
              </p>
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex h-12 w-full items-center justify-center gap-2 border border-tape text-sm font-semibold text-tape"
              >
                {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                {copied ? copy.copied : copy.copyLink}
              </button>
              <p className="flex items-center gap-2 text-[12px] leading-5 text-muted-foreground">
                <MoreVertical className="size-4 shrink-0" aria-hidden="true" />
                {copy.androidFallback}
              </p>
            </div>
          ) : null}

          <div className="mt-4 border-t border-border pt-3">
            <p className="text-[12px] font-semibold text-foreground">{copy.whyTitle}</p>
            <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{copy.whyBody}</p>
          </div>

          <button
            type="button"
            onClick={dismiss}
            className="mt-3 inline-flex h-11 w-full items-center justify-center text-[13px] font-medium text-muted-foreground active:bg-muted"
          >
            {copy.cardLater}
          </button>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

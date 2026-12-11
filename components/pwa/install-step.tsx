"use client";

import { useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";

import { useInstall } from "@/components/pwa/install-context";
import { getInstallCopy } from "@/lib/i18n/install";

export function InstallStep({ autoOpen = false }: { autoOpen?: boolean }) {
  const { locale, platform, dismissed, promptInstall, setOpen, dismiss } = useInstall();
  const copy = getInstallCopy(locale);
  const [closed, setClosed] = useState(false);
  const [staffOpen, setStaffOpen] = useState(false);

  if (!autoOpen || closed || dismissed || platform === "installed") return null;

  const primary = async () => {
    if (platform === "promptable") {
      const result = await promptInstall();
      if (result === "accepted") setClosed(true);
      return;
    }
    setOpen(true);
  };

  const skip = () => {
    setClosed(true);
    dismiss();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-step-title"
      className="fixed inset-0 z-[70] flex min-h-dvh flex-col bg-night px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(1.5rem+env(safe-area-inset-top))] text-primary-foreground"
    >
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-semibold tracking-[0.08em] text-thread">{copy.stepEyebrow}</p>
        <button
          type="button"
          onClick={skip}
          aria-label={copy.stepNotNow}
          className="inline-flex size-11 items-center justify-center text-primary-foreground/70 active:bg-white/10"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-1 flex-col justify-center py-8">
        <div className="mx-auto mb-6 flex w-full max-w-[280px] flex-col items-center border border-thread/40 bg-white/5 p-5 text-center">
          <div className="flex size-16 items-center justify-center rounded-[14px] bg-night ring-1 ring-thread/50">
            <img src="/brand/plaque.webp" width={640} height={224} alt="" className="h-8 w-12 object-contain" />
          </div>
          <p className="mt-3 text-[13px] font-semibold text-primary-foreground">MyLife VIP</p>
          <p className="mt-1 text-[11px] text-primary-foreground/55">{copy.cardEyebrow}</p>
        </div>

        <h1 id="install-step-title" className="text-center text-[30px] font-semibold leading-[40px] text-primary-foreground">
          {copy.stepTitle}
        </h1>
        <p className="mx-auto mt-3 max-w-[310px] text-center text-[15px] leading-6 text-primary-foreground/75">
          {copy.stepBody}
        </p>

        <div className="mx-auto mt-6 grid w-full max-w-[320px] grid-cols-3 gap-2 text-center">
          <div className="border border-white/10 p-2">
            <Smartphone className="mx-auto size-5 text-thread" aria-hidden="true" />
            <p className="mt-1 text-[11px] leading-4 text-primary-foreground/70">{copy.benefit1}</p>
          </div>
          <div className="border border-white/10 p-2">
            <Download className="mx-auto size-5 text-thread" aria-hidden="true" />
            <p className="mt-1 text-[11px] leading-4 text-primary-foreground/70">{copy.benefit2}</p>
          </div>
          <div className="border border-white/10 p-2">
            <Share className="mx-auto size-5 text-thread" aria-hidden="true" />
            <p className="mt-1 text-[11px] leading-4 text-primary-foreground/70">{copy.benefit3}</p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <button
          type="button"
          onClick={primary}
          className="inline-flex h-14 w-full items-center justify-center gap-2 bg-primary-foreground text-[16px] font-semibold text-night active:opacity-90"
        >
          <Download className="size-5" aria-hidden="true" />
          {platform === "promptable" ? copy.stepAndroid : platform === "ios" ? copy.stepIos : platform === "in-app" ? copy.stepInApp : copy.stepAndroid}
        </button>
        <button
          type="button"
          onClick={() => setStaffOpen((value) => !value)}
          className="inline-flex h-11 w-full items-center justify-center text-[13px] font-semibold text-thread active:bg-white/5"
        >
          {copy.stepStaff}
        </button>
        {staffOpen ? (
          <p className="border border-thread/30 bg-white/5 px-3 py-2 text-[12px] leading-5 text-primary-foreground/75">
            {copy.stepStaffBody}
          </p>
        ) : null}
        <button
          type="button"
          onClick={skip}
          className="inline-flex h-12 w-full items-center justify-center text-[14px] font-medium text-primary-foreground/60 active:bg-white/5"
        >
          {copy.stepNotNow}
        </button>
      </div>
    </div>
  );
}

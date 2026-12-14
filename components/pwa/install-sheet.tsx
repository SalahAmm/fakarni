"use client";

import { Check, Copy, PlusSquare, Share, Smartphone } from "lucide-react";
import { useState } from "react";

import { useInstall } from "@/components/pwa/install-context";
import { buttonVariants } from "@/components/system/button";
import { Sheet } from "@/components/system/sheet";
import { getCopy } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";

/**
 * The single install sheet.
 *
 * Copy is imported in this lazily-loaded chunk, not in the provider, so the
 * claim route never pays for the install surface. iOS shows the three Safari
 * steps; Android uses the native prompt; an in-app browser (WhatsApp/Instagram)
 * and desktop get the copy-link path.
 */
export function InstallSheet() {
  const { locale, platform, open, setOpen, promptInstall, dismiss } = useInstall();
  const copy = getCopy(locale).install;
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  async function install() {
    const result = await promptInstall();
    if (result === "accepted") setOpen(false);
  }

  const why = (
    <div className="mt-4 rounded-[14px] bg-surface-sunken px-3.5 py-3">
      <p className="text-footnote font-semibold text-foreground">{copy.why}</p>
      <p className="mt-0.5 text-footnote leading-5 text-muted-foreground">
        {copy.whyBody}
      </p>
    </div>
  );

  const later = (
    <button
      type="button"
      onClick={dismiss}
      className={cn(buttonVariants({ variant: "ghost", size: "default" }), "w-full")}
    >
      {copy.later}
    </button>
  );

  const copyButton = (
    <button
      type="button"
      onClick={() => void copyLink()}
      className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "w-full")}
    >
      {copied ? (
        <Check aria-hidden="true" />
      ) : (
        <Copy aria-hidden="true" />
      )}
      {copied ? copy.copied : copy.copyLink}
    </button>
  );

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) dismiss();
      }}
      title={copy.title}
      description={copy.body}
      footer={
        <>
          {platform === "promptable" ? (
            <button
              type="button"
              onClick={() => void install()}
              className={cn(buttonVariants({ size: "lg" }), "w-full")}
            >
              {copy.android}
            </button>
          ) : null}
          {later}
        </>
      }
    >
      {platform === "ios" ? (
        <ol className="space-y-2">
          {[
            { key: copy.ios1, icon: <Share aria-hidden="true" /> },
            { key: copy.ios2, icon: <PlusSquare aria-hidden="true" /> },
            { key: copy.ios3, icon: <Smartphone aria-hidden="true" /> },
          ].map((step, index) => (
            <li
              key={step.key}
              className="flex items-center gap-3 rounded-[14px] bg-surface-sunken px-3.5 py-3"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-brand [&_svg]:size-5">
                {step.icon}
              </span>
              <span className="min-w-0 flex-1 text-callout leading-6 text-foreground">
                <span className="num me-1.5 text-footnote font-semibold text-muted-foreground">
                  {index + 1}
                </span>
                {step.key}
              </span>
            </li>
          ))}
        </ol>
      ) : null}

      {platform === "in-app" || platform === "desktop" || platform === "unsupported" ? (
        <div className="space-y-3">
          <p className="text-callout leading-6 text-muted-foreground">
            {copy.inApp}
          </p>
          {copyButton}
        </div>
      ) : null}

      {why}
    </Sheet>
  );
}

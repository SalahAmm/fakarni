"use client";

import { useEffect, useState } from "react";
import { Check, Copy, MessageCircle, Share2 } from "lucide-react";

import { logoutCustomerAction } from "@/lib/actions/claim";
import type { Locale } from "@/lib/domain/locales";
import { referralShareText, whatsappHref, whatsappShareHref } from "@/lib/domain/whatsapp";
import { publicSecondaryButtonClass } from "@/lib/ui/public-styles";

function useRegisterCard(code: string, token: string) {
  useEffect(() => {
    try {
      window.localStorage.setItem("fakarni_card_code", code);
      window.localStorage.setItem("fakarni_card_token", token);
    } catch {
      // Storage can be blocked in private mode; the card itself still works.
    }
    if ("caches" in window) {
      caches
        .open("fakarni-v1-cards")
        .then((cache) => cache.add(window.location.href))
        .catch(() => undefined);
    }
  }, [code, token]);
}

export function CardActions({
  locale,
  token,
  referralCode,
  referralUrl,
  shopName,
  shopPhone,
  shopWhatsApp,
  copy,
}: {
  locale: Locale;
  token: string;
  referralCode: string;
  referralUrl: string;
  shopName: string;
  shopPhone: string;
  shopWhatsApp: string;
  copy: {
    referral: string;
    referralHint: string;
    shareWhatsapp: string;
    shopWhatsapp: string;
    copyCode: string;
    copied: string;
    clearDevice: string;
    clearDeviceConfirm: string;
    logout: string;
  };
}) {
  useRegisterCard(referralCode, token);
  const [copied, setCopied] = useState(false);

  const shareText = referralShareText({
    locale,
    shopName,
    code: referralCode,
    url: referralUrl,
  });

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="text-sm font-semibold text-foreground">{copy.referral}</p>
        <div className="mt-2 flex items-center gap-2">
          <code className="flex-1 rounded-lg border border-border bg-muted px-3 py-2 text-base font-bold tracking-[0.18em] text-foreground">
            {referralCode}
          </code>
          <button
            type="button"
            onClick={() => copyText(referralCode)}
            className="inline-flex size-11 items-center justify-center rounded-xl border border-border bg-background text-foreground transition-colors hover:bg-accent"
            aria-label={copy.copyCode}
          >
            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          </button>
        </div>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{copy.referralHint}</p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <a
          href={whatsappShareHref(shareText)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground transition-colors hover:bg-brand/90"
        >
          <Share2 className="size-4" aria-hidden="true" />
          {copy.shareWhatsapp}
        </a>
        <a
          href={whatsappHref(shopPhone, `${shopName} — ${copy.shopWhatsapp}`)}
          target="_blank"
          rel="noopener noreferrer"
          className={publicSecondaryButtonClass}
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          {copy.shopWhatsapp}
        </a>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">
        {shopWhatsApp}
      </p>

      <form
        action={logoutCustomerAction}
        onSubmit={(event) => {
          if (!window.confirm(copy.clearDeviceConfirm)) {
            event.preventDefault();
            return;
          }
          try {
            window.localStorage.removeItem("fakarni_card_code");
            window.localStorage.removeItem("fakarni_card_token");
          } catch {
            // ignore
          }
          if ("caches" in window) {
            void caches.delete("fakarni-v1-cards");
          }
        }}
      >
        <input type="hidden" name="locale" value={locale} />
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-lg px-2 text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          {copy.clearDevice}
        </button>
      </form>
    </div>
  );
}

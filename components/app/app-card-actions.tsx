"use client";

import { useEffect, useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";

import { logoutCustomerAction } from "@/lib/actions/claim";
import type { Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getOwnerCopy } from "@/lib/i18n/owner";

export function AppCardActions({
  locale,
  token,
  shopPhone,
  cardUrl,
}: {
  locale: Locale;
  token: string;
  shopPhone: string;
  cardUrl: string;
}) {
  const copy = getOwnerCopy(locale);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem("fakarni_card_token", token);
    } catch {
      // ignore
    }
  }, [token]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(cardUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-2">
      <a
        href={whatsappHref(shopPhone, `${copy.card.title} · ${token}`)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-none border border-tape bg-transparent text-[15px] font-semibold text-tape active:bg-tape/5"
      >
        <MessageCircle className="size-5" aria-hidden="true" strokeWidth={1.7} />
        {copy.card.shopWhatsapp}
      </a>
      <button
        type="button"
        onClick={copyLink}
        className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-none text-[13px] font-semibold text-muted-foreground active:bg-muted"
      >
        {copied ? <Check className="size-4 text-success" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
        {copied ? copy.card.copied : copy.card.copyLink}
      </button>
      <form
        action={logoutCustomerAction}
        onSubmit={(event) => {
          if (!window.confirm(copy.card.clearConfirm)) {
            event.preventDefault();
            return;
          }
          try {
            window.localStorage.removeItem("fakarni_card_token");
          } catch {
            // ignore
          }
          if ("caches" in window) void caches.delete("fakarni-v1-cards");
        }}
      >
        <input type="hidden" name="locale" value={locale} />
        <button type="submit" className="mx-auto block h-10 px-2 text-[13px] leading-5 text-stamp underline decoration-1 underline-offset-2">
          {copy.card.clear}
        </button>
      </form>
    </div>
  );
}

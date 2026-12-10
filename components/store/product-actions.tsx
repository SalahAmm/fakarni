"use client";

/* eslint-disable react-hooks/set-state-in-effect -- The saved card code is browser-only. */

import { useEffect, useMemo, useState } from "react";

import type { Locale } from "@/lib/domain/locales";
import { formatDzd } from "@/lib/domain/money";
import { productInquiryText, whatsappHref } from "@/lib/domain/whatsapp";

type Variant = {
  id: string;
  label: string;
  priceDa: number | null;
};

export function ProductActions({
  locale,
  publicId,
  productName,
  shopName,
  shopPhone,
  variants,
  dict,
}: {
  locale: Locale;
  publicId: string;
  productName: string;
  shopName: string;
  shopPhone: string;
  variants: Variant[];
  dict: {
    chooseSize: string;
    customSize: string;
    customSizeCta: string;
    askWhatsapp: string;
    claimVip: string;
    claimBody: string;
    priceOnRequest: string;
    whatsapp: string;
  };
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    variants[0]?.id ?? null,
  );
  const [cardCode, setCardCode] = useState<string | null>(null);

  useEffect(() => {
    try {
      setCardCode(window.localStorage.getItem("fakarni_card_code"));
    } catch {
      setCardCode(null);
    }
  }, []);

  const selected = useMemo(
    () => variants.find((variant) => variant.id === selectedId) ?? null,
    [selectedId, variants],
  );

  const priceLabel = selected?.priceDa
    ? formatDzd(selected.priceDa, locale)
    : dict.priceOnRequest;

  const inquiry = productInquiryText({
    locale,
    shopName,
    productName,
    variantLabel: selected?.label,
    priceLabel: selected?.priceDa ? priceLabel : null,
    cardCode,
  });

  const customInquiry = productInquiryText({
    locale,
    shopName,
    productName: `${productName} — ${dict.customSize}`,
    variantLabel: dict.customSize,
    priceLabel: null,
    cardCode,
  });

  return (
    <div className="space-y-5">
      {variants.length > 0 ? (
        <div>
          <p className="mb-2 text-sm font-semibold text-foreground">{dict.chooseSize}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label={dict.chooseSize}>
            {variants.map((variant) => {
              const active = variant.id === selectedId;
              return (
                <button
                  key={variant.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedId(variant.id)}
                  className={`inline-flex h-11 min-w-20 items-center justify-center rounded-xl border px-3 text-sm font-semibold transition-colors ${
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:bg-accent"
                  }`}
                >
                  <span dir="ltr">{variant.label}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-2xl font-bold tabular text-primary" dir="ltr">
            {priceLabel}
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          {dict.priceOnRequest}
        </div>
      )}

      <div className="space-y-2.5">
        <a
          href={whatsappHref(shopPhone, inquiry)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
        >
          {dict.askWhatsapp}
        </a>
        <a
          href={`/${locale}/claim?p=${encodeURIComponent(publicId)}`}
          className="inline-flex h-12 w-full items-center justify-center rounded-xl border border-brand/30 bg-brand/5 px-5 text-sm font-semibold text-brand transition-colors hover:bg-brand/10"
        >
          {dict.claimVip}
        </a>
        <p className="text-xs leading-5 text-muted-foreground">{dict.claimBody}</p>
        <a
          href={whatsappHref(shopPhone, customInquiry)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
        >
          {dict.customSizeCta}
        </a>
      </div>
    </div>
  );
}

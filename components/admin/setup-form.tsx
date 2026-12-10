"use client";

import { useActionState } from "react";

import { setupAction, type SetupState } from "@/lib/actions/setup";
import type { Locale } from "@/lib/domain/locales";
import {
  publicErrorClass,
  publicHelpClass,
  publicInputClass,
  publicLabelClass,
  publicPrimaryButtonClass,
  publicSecondaryButtonClass,
} from "@/lib/ui/public-styles";

export type SetupDefaults = {
  shopNameAr: string;
  shopNameFr: string;
  addressAr: string;
  addressFr: string;
  wilaya: string;
  phoneE164: string;
  whatsappE164: string;
  mapUrl: string;
  proofRating: string;
  proofCustomers: number;
  deliveryNoteAr: string;
  deliveryNoteFr: string;
  depositNoteAr: string;
  depositNoteFr: string;
  offerTitleAr: string;
  offerTitleFr: string;
  offerSubtitleAr: string;
  offerSubtitleFr: string;
  offerTermsAr: string;
  offerTermsFr: string;
  giftNameAr: string;
  giftNameFr: string;
  voucherHours: number;
  pointsPer100Da: number;
  referralPoints: number;
  quietStart: number;
  quietEnd: number;
};

export type SetupCopy = {
  title: string;
  subtitle: string;
  step1: string;
  step2: string;
  step3: string;
  shopNameAr: string;
  shopNameFr: string;
  addressAr: string;
  addressFr: string;
  wilaya: string;
  phone: string;
  whatsapp: string;
  mapUrl: string;
  proofRating: string;
  proofCustomers: string;
  deliveryNoteAr: string;
  deliveryNoteFr: string;
  depositNoteAr: string;
  depositNoteFr: string;
  offerTitleAr: string;
  offerTitleFr: string;
  offerSubtitleAr: string;
  offerSubtitleFr: string;
  offerTermsAr: string;
  offerTermsFr: string;
  giftNameAr: string;
  giftNameFr: string;
  voucherHours: string;
  pointsRate: string;
  referralPoints: string;
  quietStart: string;
  quietEnd: string;
  pin: string;
  newPin: string;
  confirmPin: string;
  pinHint: string;
  confirmPledge: string;
  importCatalog: string;
  importHint: string;
  finish: string;
  finishing: string;
  errors: Record<string, string>;
};

function FieldError({ code, copy }: { code?: string; copy: SetupCopy }) {
  if (!code) return null;
  return (
    <p className="mt-1 text-xs font-medium text-destructive-foreground" role="alert">
      {copy.errors[code] ?? code}
    </p>
  );
}

export function SetupForm({
  locale,
  setupKey,
  defaults,
  copy,
}: {
  locale: Locale;
  setupKey: string | null;
  defaults: SetupDefaults;
  copy: SetupCopy;
}) {
  const [state, action, pending] = useActionState<SetupState, FormData>(setupAction, {});
  const topError = state.error ? copy.errors[state.error] ?? state.error : null;
  const err = (key: string) => state.fieldErrors?.[key];

  return (
    <form action={action} className="space-y-8">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="setupKey" value={setupKey ?? ""} />

      {topError ? (
        <p className={publicErrorClass} role="alert">
          {topError}
        </p>
      ) : null}

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-lg font-bold text-foreground">{copy.step1}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{copy.shopNameAr} · {copy.phone}</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className={publicLabelClass} htmlFor="setup-shop-ar">{copy.shopNameAr}</label>
            <input id="setup-shop-ar" name="shopNameAr" defaultValue={defaults.shopNameAr} required className={publicInputClass} />
            <FieldError code={err("shopNameAr")} copy={copy} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-shop-fr">{copy.shopNameFr}</label>
            <input id="setup-shop-fr" name="shopNameFr" defaultValue={defaults.shopNameFr} required className={publicInputClass} />
            <FieldError code={err("shopNameFr")} copy={copy} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-address-ar">{copy.addressAr}</label>
            <input id="setup-address-ar" name="addressAr" defaultValue={defaults.addressAr} required className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-address-fr">{copy.addressFr}</label>
            <input id="setup-address-fr" name="addressFr" defaultValue={defaults.addressFr} required className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-wilaya">{copy.wilaya}</label>
            <input id="setup-wilaya" name="wilaya" defaultValue={defaults.wilaya} required className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-phone">{copy.phone}</label>
            <input id="setup-phone" name="phone" defaultValue={defaults.phoneE164} required dir="ltr" inputMode="tel" className={`${publicInputClass} text-left`} />
            <FieldError code={err("phone")} copy={copy} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-whatsapp">{copy.whatsapp}</label>
            <input id="setup-whatsapp" name="whatsapp" defaultValue={defaults.whatsappE164} required dir="ltr" inputMode="tel" className={`${publicInputClass} text-left`} />
            <FieldError code={err("whatsapp")} copy={copy} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-map">{copy.mapUrl}</label>
            <input id="setup-map" name="mapUrl" defaultValue={defaults.mapUrl} dir="ltr" className={`${publicInputClass} text-left`} />
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className={publicLabelClass} htmlFor="setup-pin">{copy.newPin}</label>
            <input id="setup-pin" name="pin" required type="password" inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6} autoComplete="new-password" dir="ltr" className={`${publicInputClass} text-center tracking-[0.35em]`} />
            <FieldError code={err("pin")} copy={copy} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-pin-confirm">{copy.confirmPin}</label>
            <input id="setup-pin-confirm" name="pinConfirm" required type="password" inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6} autoComplete="new-password" dir="ltr" className={`${publicInputClass} text-center tracking-[0.35em]`} />
            <FieldError code={err("pinConfirm")} copy={copy} />
          </div>
        </div>
        <p className={publicHelpClass}>{copy.pinHint}</p>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-lg font-bold text-foreground">{copy.step2}</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className={publicLabelClass} htmlFor="setup-offer-ar">{copy.offerTitleAr}</label>
            <input id="setup-offer-ar" name="offerTitleAr" defaultValue={defaults.offerTitleAr} required className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-offer-fr">{copy.offerTitleFr}</label>
            <input id="setup-offer-fr" name="offerTitleFr" defaultValue={defaults.offerTitleFr} required className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-sub-ar">{copy.offerSubtitleAr}</label>
            <input id="setup-sub-ar" name="offerSubtitleAr" defaultValue={defaults.offerSubtitleAr} required className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-sub-fr">{copy.offerSubtitleFr}</label>
            <input id="setup-sub-fr" name="offerSubtitleFr" defaultValue={defaults.offerSubtitleFr} required className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-gift-ar">{copy.giftNameAr}</label>
            <input id="setup-gift-ar" name="giftNameAr" defaultValue={defaults.giftNameAr} required className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-gift-fr">{copy.giftNameFr}</label>
            <input id="setup-gift-fr" name="giftNameFr" defaultValue={defaults.giftNameFr} required className={publicInputClass} />
          </div>
          <div className="sm:col-span-2">
            <label className={publicLabelClass} htmlFor="setup-terms-ar">{copy.offerTermsAr}</label>
            <textarea id="setup-terms-ar" name="offerTermsAr" defaultValue={defaults.offerTermsAr} required rows={3} className={`${publicInputClass} h-auto py-3`} />
          </div>
          <div className="sm:col-span-2">
            <label className={publicLabelClass} htmlFor="setup-terms-fr">{copy.offerTermsFr}</label>
            <textarea id="setup-terms-fr" name="offerTermsFr" defaultValue={defaults.offerTermsFr} required rows={3} className={`${publicInputClass} h-auto py-3`} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-hours">{copy.voucherHours}</label>
            <input id="setup-hours" name="voucherHours" type="number" min={1} max={168} defaultValue={defaults.voucherHours} className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-points">{copy.pointsRate}</label>
            <input id="setup-points" name="pointsPer100Da" type="number" min={0} max={100} defaultValue={defaults.pointsPer100Da} className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-referral">{copy.referralPoints}</label>
            <input id="setup-referral" name="referralPoints" type="number" min={0} max={100000} defaultValue={defaults.referralPoints} className={publicInputClass} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={publicLabelClass} htmlFor="setup-quiet-start">{copy.quietStart}</label>
              <input id="setup-quiet-start" name="quietStart" type="number" min={0} max={23} defaultValue={defaults.quietStart} className={publicInputClass} />
            </div>
            <div>
              <label className={publicLabelClass} htmlFor="setup-quiet-end">{copy.quietEnd}</label>
              <input id="setup-quiet-end" name="quietEnd" type="number" min={0} max={23} defaultValue={defaults.quietEnd} className={publicInputClass} />
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-lg font-bold text-foreground">{copy.step3}</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className={publicLabelClass} htmlFor="setup-rating">{copy.proofRating}</label>
            <input id="setup-rating" name="proofRating" defaultValue={defaults.proofRating} dir="ltr" className={`${publicInputClass} text-left`} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-customers">{copy.proofCustomers}</label>
            <input id="setup-customers" name="proofCustomers" type="number" min={0} defaultValue={defaults.proofCustomers} dir="ltr" className={`${publicInputClass} text-left`} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-delivery-ar">{copy.deliveryNoteAr}</label>
            <input id="setup-delivery-ar" name="deliveryNoteAr" defaultValue={defaults.deliveryNoteAr} className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-delivery-fr">{copy.deliveryNoteFr}</label>
            <input id="setup-delivery-fr" name="deliveryNoteFr" defaultValue={defaults.deliveryNoteFr} className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-deposit-ar">{copy.depositNoteAr}</label>
            <input id="setup-deposit-ar" name="depositNoteAr" defaultValue={defaults.depositNoteAr} className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="setup-deposit-fr">{copy.depositNoteFr}</label>
            <input id="setup-deposit-fr" name="depositNoteFr" defaultValue={defaults.depositNoteFr} className={publicInputClass} />
          </div>
        </div>
        <label className="mt-5 flex items-start gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm leading-6 text-foreground/85">
          <input type="checkbox" name="proofConfirmed" className="mt-1 size-5 shrink-0 accent-primary" />
          <span>{copy.confirmPledge}</span>
        </label>
        <label className="mt-3 flex items-start gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm leading-6 text-foreground/85">
          <input type="checkbox" name="importCatalog" defaultChecked className="mt-1 size-5 shrink-0 accent-primary" />
          <span>
            <span className="block font-medium">{copy.importCatalog}</span>
            <span className="block text-xs text-muted-foreground">{copy.importHint}</span>
          </span>
        </label>
      </section>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <button type="submit" disabled={pending} className={publicPrimaryButtonClass}>
          {pending ? copy.finishing : copy.finish}
        </button>
        <span className="text-xs text-muted-foreground">{copy.subtitle}</span>
      </div>
    </form>
  );
}

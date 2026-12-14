"use client";

import { useActionState, useState } from "react";

import { setupAction, type SetupState } from "@/lib/actions/setup";
import type { Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

const inputClass =
  "h-12 w-full rounded-none border border-input bg-card px-3 text-base text-foreground outline-none focus:border-tape focus:ring-2 focus:ring-tape/20";

export type SetupValues = {
  shopNameAr: string;
  shopNameFr: string;
  addressAr: string;
  addressFr: string;
  wilaya: string;
  phone: string;
  whatsapp: string;
  offerTitleAr: string;
  offerTitleFr: string;
  offerSubtitleAr: string;
  offerSubtitleFr: string;
  offerTermsAr: string;
  offerTermsFr: string;
  giftNameAr: string;
  giftNameFr: string;
  voucherHours: string;
};

export function AppSetupForm({
  locale,
  setupKey,
  values,
}: {
  locale: Locale;
  setupKey: string | null;
  values: SetupValues;
}) {
  const copy = getOwnerCopy(locale);
  const errors = copy.errors as Record<string, string>;
  const [step, setStep] = useState<1 | 2>(1);
  const [state, action, pending] = useActionState<SetupState, FormData>(setupAction, {});
  const error = state.error ? errors[state.error] ?? state.error : null;

  return (
    <form
      action={action}
      onSubmit={() => {
        try {
          window.sessionStorage.setItem("fakarni_admin_unlocked", "1");
        } catch {
          // ignore
        }
      }}
      className="space-y-4"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="setupKey" value={setupKey ?? ""} />

      <div className="flex items-center gap-2">
        <span className={`h-1 flex-1 rounded-full ${step === 1 ? "bg-primary" : "bg-primary/30"}`} />
        <span className={`h-1 flex-1 rounded-full ${step === 2 ? "bg-primary" : "bg-border"}`} />
      </div>

      {error ? (
        <p className="rounded-none border-s-2 border-stamp bg-stamp/5 px-3 py-2 text-sm text-destructive-foreground" role="alert">
          {error}
        </p>
      ) : null}

      <section className={step === 1 ? "space-y-3 rounded-[4px] border border-border bg-card p-4" : "hidden"}>
          <div>
            <h2 className="text-[20px] font-semibold leading-[30px] text-foreground">{copy.setup.step1}</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{copy.setup.shopHint}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.setup.ownerName}</span>
              <input name="ownerName" required minLength={2} maxLength={80} autoComplete="name" className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.shopNameAr}</span>
              <input name="shopNameAr" defaultValue={values.shopNameAr} required className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.shopNameFr}</span>
              <input name="shopNameFr" defaultValue={values.shopNameFr} required className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.addressAr}</span>
              <input name="addressAr" defaultValue={values.addressAr} required className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.addressFr}</span>
              <input name="addressFr" defaultValue={values.addressFr} required className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.wilaya}</span>
              <input name="wilaya" defaultValue={values.wilaya} required className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.phone}</span>
              <input name="phone" defaultValue={values.phone} required dir="ltr" inputMode="tel" className={`${inputClass} text-left`} />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.whatsapp}</span>
              <input name="whatsapp" defaultValue={values.whatsapp} required dir="ltr" inputMode="tel" className={`${inputClass} text-left`} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.pinNew}</span>
              <input name="pin" required type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} dir="ltr" className={`${inputClass} text-center tracking-[0.3em]`} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.pinConfirm}</span>
              <input name="pinConfirm" required type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} dir="ltr" className={`${inputClass} text-center tracking-[0.3em]`} />
            </label>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">{copy.setup.pinHint}</p>
          <button type="button" onClick={() => setStep(2)} className="inline-flex h-12 w-full items-center justify-center rounded-none bg-tape text-sm font-semibold text-primary-foreground active:scale-[0.99]">
            {copy.common.save}
          </button>
        </section>
        <section className={step === 2 ? "space-y-3 rounded-[4px] border border-border bg-card p-4" : "hidden"}>
          <h2 className="text-[20px] font-semibold leading-[30px] text-foreground">{copy.setup.step2}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.offerTitleAr}</span>
              <input name="offerTitleAr" defaultValue={values.offerTitleAr} required className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.offerTitleFr}</span>
              <input name="offerTitleFr" defaultValue={values.offerTitleFr} required className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.offerSubtitleAr}</span>
              <input name="offerSubtitleAr" defaultValue={values.offerSubtitleAr} required className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.offerSubtitleFr}</span>
              <input name="offerSubtitleFr" defaultValue={values.offerSubtitleFr} required className={inputClass} />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.offerTermsAr}</span>
              <textarea name="offerTermsAr" defaultValue={values.offerTermsAr} required rows={3} className={`${inputClass} h-auto py-2`} />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.offerTermsFr}</span>
              <textarea name="offerTermsFr" defaultValue={values.offerTermsFr} required rows={3} className={`${inputClass} h-auto py-2`} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.giftNameAr}</span>
              <input name="giftNameAr" defaultValue={values.giftNameAr} required className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.giftNameFr}</span>
              <input name="giftNameFr" defaultValue={values.giftNameFr} required className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.hours}</span>
              <input name="voucherHours" type="number" min={1} max={168} defaultValue={values.voucherHours} className={inputClass} />
            </label>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setStep(1)} className="inline-flex h-12 flex-1 items-center justify-center rounded-none border border-border bg-background text-sm font-semibold text-foreground active:bg-secondary">
              {copy.common.back}
            </button>
            <button type="submit" disabled={pending} className="inline-flex h-12 flex-[2] items-center justify-center rounded-none bg-tape text-sm font-semibold text-primary-foreground active:scale-[0.99] disabled:opacity-60">
              {pending ? copy.setup.finishing : copy.setup.finish}
            </button>
          </div>
        </section>
    </form>
  );
}

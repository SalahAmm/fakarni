"use client";

import { useActionState } from "react";

import { saveSettingsAction, type SettingsState } from "@/lib/actions/settings";
import type { Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";
import { publicPrimaryButtonClass } from "@/lib/ui/public-styles";

const inputClass =
  "h-14 w-full rounded-[14px] border border-input/40 bg-muted px-4 text-base text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:bg-card focus:ring-2 focus:ring-ring/25";

export function AppSettingsForm({
  locale,
  values,
}: {
  locale: Locale;
  values: {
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
    giftStock: string;
    promiseEnabled: boolean;
    openTime: string;
    closeTime: string;
    promiseSlotHour: string;
    promiseReminderMinutes: string;
  };
}) {
  const copy = getOwnerCopy(locale);
  const errors = copy.errors as Record<string, string>;
  const [state, action, pending] = useActionState<SettingsState, FormData>(
    saveSettingsAction,
    {},
  );
  const error = state.error ? errors[state.error] ?? state.error : null;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      {error ? <p className="rounded-[14px] border border-stamp/30 bg-stamp/5 px-3.5 py-2.5 text-sm text-destructive-foreground">{error}</p> : null}
      {state.success ? <p className="rounded-[14px] border border-success/40 bg-success/5 px-3.5 py-2.5 text-sm text-success-foreground">{copy.settings.saved}</p> : null}

      <section className="space-y-3 sheet-shadow rounded-[20px] border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">{copy.settings.shopSection}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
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
        </div>
      </section>

      <section className="space-y-3 sheet-shadow rounded-[20px] border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">{copy.settings.offerSection}</h2>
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
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.giftStock}</span>
            <input name="giftStock" type="number" min={0} max={100000} defaultValue={values.giftStock} className={inputClass} />
          </label>
        </div>
      </section>

      <section className="space-y-3 sheet-shadow rounded-[20px] border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">{copy.settings.promiseSection}</h2>
        <label className="flex items-center gap-3 text-[13px] font-semibold text-foreground">
          <input type="checkbox" name="promiseEnabled" defaultChecked={values.promiseEnabled} className="size-6 shrink-0 accent-primary" />
          {copy.settings.promiseEnabled}
        </label>
        <p className="text-[11px] leading-5 text-muted-foreground">{copy.settings.promiseHint}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.openTime}</span>
            <input name="openTime" type="time" defaultValue={values.openTime} required className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.closeTime}</span>
            <input name="closeTime" type="time" defaultValue={values.closeTime} required className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.promiseSlotHour}</span>
            <input name="promiseSlotHour" type="number" min={0} max={23} defaultValue={values.promiseSlotHour} className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-foreground">{copy.settings.promiseReminderMinutes}</span>
            <input name="promiseReminderMinutes" type="number" min={5} max={1440} defaultValue={values.promiseReminderMinutes} className={inputClass} />
          </label>
        </div>
      </section>

      <button type="submit" disabled={pending} className={publicPrimaryButtonClass}>
        {pending ? copy.common.loading : copy.settings.save}
      </button>
    </form>
  );
}

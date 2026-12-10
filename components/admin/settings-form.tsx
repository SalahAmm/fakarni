"use client";

import { useActionState } from "react";

import { saveSettingsAction, type SettingsState } from "@/lib/actions/settings";
import { DEFAULT_TEMPLATES, type TemplateKey } from "@/lib/domain/templates";
import type { Dictionary } from "@/lib/i18n";
import {
  publicErrorClass,
  publicHelpClass,
  publicInputClass,
  publicLabelClass,
  publicPrimaryButtonClass,
  publicSecondaryButtonClass,
} from "@/lib/ui/public-styles";

export type SettingsValues = {
  shopNameAr: string;
  shopNameFr: string;
  addressAr: string;
  addressFr: string;
  wilaya: string;
  phoneE164: string;
  whatsappE164: string;
  mapUrl: string;
  proofRating: string;
  proofCustomers: string;
  proofConfirmed: boolean;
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
  offerBulletsAr: string;
  offerBulletsFr: string;
  giftNameAr: string;
  giftNameFr: string;
  giftValue: string;
  voucherHours: string;
  pointsPer100Da: string;
  referralPoints: string;
  birthdayOfferAr: string;
  birthdayOfferFr: string;
  quietStart: string;
  quietEnd: string;
  templates: Record<string, { ar: string; fr: string }>;
};

const TEMPLATE_LABELS: Array<{ key: TemplateKey; ar: string; fr: string }> = [
  { key: "nudge", ar: "تذكير الزائر المتردد", fr: "Rappel visiteur hésitant" },
  { key: "expiry", ar: "تذكير انتهاء الهدية", fr: "Rappel expiration cadeau" },
  { key: "care", ar: "عناية بعد 6 أشهر", fr: "Entretien après 6 mois" },
  { key: "birthday", ar: "عيد الميلاد", fr: "Anniversaire" },
  { key: "referral", ar: "دعوة صاحب", fr: "Invitation parrainage" },
  { key: "reward", ar: "مكافأة الإحالة", fr: "Récompense parrainage" },
];

function Field({
  label,
  name,
  value,
  error,
  dir,
  type = "text",
  rows,
}: {
  label: string;
  name: string;
  value: string;
  error?: string;
  dir?: "ltr" | "rtl";
  type?: string;
  rows?: number;
}) {
  return (
    <div>
      <label className={publicLabelClass} htmlFor={`settings-${name}`}>{label}</label>
      {rows ? (
        <textarea
          id={`settings-${name}`}
          name={name}
          defaultValue={value}
          rows={rows}
          dir={dir}
          className={`${publicInputClass} h-auto py-2`}
        />
      ) : (
        <input
          id={`settings-${name}`}
          name={name}
          defaultValue={value}
          type={type}
          dir={dir}
          className={`${publicInputClass} ${dir === "ltr" ? "text-left" : ""}`}
        />
      )}
      {error ? <p className="mt-1 text-xs font-medium text-destructive-foreground">{error}</p> : null}
    </div>
  );
}

export function SettingsForm({
  locale,
  values,
  dict,
}: {
  locale: "ar" | "fr";
  values: SettingsValues;
  dict: SettingsPageDict;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveSettingsAction, {});
  const errors = dict.errors as Record<string, string>;
  const error = state.error ? errors[state.error] ?? state.error : null;
  const copy = dict.admin.settings;

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="locale" value={locale} />
      {state.success ? (
        <p className="rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm text-success-foreground">
          {copy.saved}
        </p>
      ) : null}
      {error ? <p className={publicErrorClass}>{error}</p> : null}

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-bold text-foreground">{copy.shopSection}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label={copy.shopNameAr} name="shopNameAr" value={values.shopNameAr} error={errors[state.fieldErrors?.shopNameAr ?? ""]} />
          <Field label={copy.shopNameFr} name="shopNameFr" value={values.shopNameFr} error={errors[state.fieldErrors?.shopNameFr ?? ""]} />
          <Field label={copy.addressAr} name="addressAr" value={values.addressAr} />
          <Field label={copy.addressFr} name="addressFr" value={values.addressFr} />
          <Field label={copy.wilaya} name="wilaya" value={values.wilaya} />
          <Field label={copy.phone} name="phone" value={values.phoneE164} error={errors[state.fieldErrors?.phone ?? ""]} dir="ltr" />
          <Field label={copy.whatsapp} name="whatsapp" value={values.whatsappE164} error={errors[state.fieldErrors?.whatsapp ?? ""]} dir="ltr" />
          <Field label={copy.mapUrl} name="mapUrl" value={values.mapUrl} dir="ltr" />
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-bold text-foreground">{copy.claimsSection}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label={copy.proofRating} name="proofRating" value={values.proofRating} dir="ltr" />
          <Field label={copy.proofCustomers} name="proofCustomers" value={values.proofCustomers} dir="ltr" type="number" />
          <Field label={copy.deliveryNoteAr} name="deliveryNoteAr" value={values.deliveryNoteAr} />
          <Field label={copy.deliveryNoteFr} name="deliveryNoteFr" value={values.deliveryNoteFr} />
          <Field label={copy.depositNoteAr} name="depositNoteAr" value={values.depositNoteAr} />
          <Field label={copy.depositNoteFr} name="depositNoteFr" value={values.depositNoteFr} />
        </div>
        <label className="mt-4 flex items-start gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm leading-6 text-foreground/85">
          <input type="checkbox" name="proofConfirmed" defaultChecked={values.proofConfirmed} className="mt-1 size-5 shrink-0 accent-primary" />
          <span>{copy.proofConfirmed}</span>
        </label>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-bold text-foreground">{copy.offerSection}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label={copy.offerTitleAr} name="offerTitleAr" value={values.offerTitleAr} />
          <Field label={copy.offerTitleFr} name="offerTitleFr" value={values.offerTitleFr} />
          <Field label={copy.offerSubtitleAr} name="offerSubtitleAr" value={values.offerSubtitleAr} />
          <Field label={copy.offerSubtitleFr} name="offerSubtitleFr" value={values.offerSubtitleFr} />
          <Field label={copy.offerTermsAr} name="offerTermsAr" value={values.offerTermsAr} rows={3} />
          <Field label={copy.offerTermsFr} name="offerTermsFr" value={values.offerTermsFr} rows={3} />
          <Field label={`${copy.offerSection} (AR bullets)`} name="offerBulletsAr" value={values.offerBulletsAr} rows={4} />
          <Field label={`${copy.offerSection} (FR bullets)`} name="offerBulletsFr" value={values.offerBulletsFr} rows={4} />
          <Field label={copy.giftNameAr} name="giftNameAr" value={values.giftNameAr} />
          <Field label={copy.giftNameFr} name="giftNameFr" value={values.giftNameFr} />
          <Field label={copy.giftValue} name="giftValue" value={values.giftValue} dir="ltr" />
          <Field label={copy.voucherHours} name="voucherHours" value={values.voucherHours} type="number" />
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-bold text-foreground">{copy.loyaltySection}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label={copy.pointsRate} name="pointsPer100Da" value={values.pointsPer100Da} type="number" />
          <Field label={copy.referralPoints} name="referralPoints" value={values.referralPoints} type="number" />
          <Field label={copy.birthdayOfferAr} name="birthdayOfferAr" value={values.birthdayOfferAr} />
          <Field label={copy.birthdayOfferFr} name="birthdayOfferFr" value={values.birthdayOfferFr} />
          <Field label={copy.quietStart} name="quietStart" value={values.quietStart} type="number" />
          <Field label={copy.quietEnd} name="quietEnd" value={values.quietEnd} type="number" />
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-bold text-foreground">{copy.quietSection}</h2>
        <p className={publicHelpClass}>{"{name} {shop} {product} {expiry} {points} {code} {days}"}</p>
        <div className="mt-4 space-y-4">
          {TEMPLATE_LABELS.map((template) => (
            <div key={template.key} className="grid gap-3 sm:grid-cols-2">
              <Field
                label={`${template.ar} — AR`}
                name={`tpl${template.key.charAt(0).toUpperCase()}${template.key.slice(1)}Ar`}
                value={values.templates[template.key]?.ar ?? DEFAULT_TEMPLATES[template.key].ar}
                rows={2}
              />
              <Field
                label={`${template.fr} — FR`}
                name={`tpl${template.key.charAt(0).toUpperCase()}${template.key.slice(1)}Fr`}
                value={values.templates[template.key]?.fr ?? DEFAULT_TEMPLATES[template.key].fr}
                rows={2}
              />
            </div>
          ))}
        </div>
      </section>

      <button type="submit" disabled={pending} className={publicPrimaryButtonClass}>
        {pending ? dict.common.loading : copy.save}
      </button>
    </form>
  );
}

export type SettingsPageDict = Dictionary;

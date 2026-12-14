"use client";

import { useActionState, useRef, useState } from "react";

import { useUnsavedChangesGuard } from "@/components/owner/settings-form";
import { saveGiftSettingsAction, type SettingsState } from "@/lib/actions/settings";
import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

export type GiftSettingsValues = {
  giftNameAr: string;
  giftNameFr: string;
  offerTitleAr: string;
  offerTitleFr: string;
  offerSubtitleAr: string;
  offerSubtitleFr: string;
  offerTermsAr: string;
  offerTermsFr: string;
};

const GIFT_FIELDS = [
  "giftNameAr",
  "giftNameFr",
  "offerTitleAr",
  "offerTitleFr",
  "offerSubtitleAr",
  "offerSubtitleFr",
  "offerTermsAr",
  "offerTermsFr",
] as const;

type GiftField = (typeof GIFT_FIELDS)[number];

/** Fields shown in the AR/FR tab: per-language labels live in the copy deck. */
const TAB_FIELDS: Record<"ar" | "fr", GiftField[]> = {
  ar: ["giftNameAr", "offerTitleAr", "offerSubtitleAr", "offerTermsAr"],
  fr: ["giftNameFr", "offerTitleFr", "offerSubtitleFr", "offerTermsFr"],
};

const inputClass =
  "mt-1 h-12 w-full rounded-[12px] border border-separator bg-background px-3 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-brand";

const textareaClass =
  "mt-1 w-full rounded-[12px] border border-separator bg-background px-3 py-2 text-body text-foreground outline-none focus-visible:border-brand";

/**
 * Gift & claim section (D2 §7): AR/FR tabs, a live claim preview from the
 * current input, one public-copy confirmation before saving and a 30 s
 * «رجّع اللي كان» that restores the values that were live before the save.
 *
 * Only the visible section's fields are submitted; the Shop section and the
 * promise config are never carried as hidden inputs.
 */
export function GiftSettingsForm({
  locale,
  values,
}: {
  locale: Locale;
  values: GiftSettingsValues;
}) {
  const copy = getShopCopy(locale);
  const [state, formAction, pending] = useActionState<SettingsState, FormData>(
    saveGiftSettingsAction,
    {},
  );
  const [draft, setDraft] = useState<GiftSettingsValues>(values);
  const [tab, setTab] = useState<"ar" | "fr">(locale);
  const [ack, setAck] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previous, setPrevious] = useState<GiftSettingsValues | null>(null);
  const [revertVisible, setRevertVisible] = useState(false);
  const revertingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  const dirty = GIFT_FIELDS.some((field) => draft[field] !== values[field]);
  useUnsavedChangesGuard(dirty, copy.settings.unsaved);

  const labelFor: Record<GiftField, string> = {
    giftNameAr: copy.settings.gift.name,
    giftNameFr: copy.settings.gift.name,
    offerTitleAr: copy.settings.gift.offerTitle,
    offerTitleFr: copy.settings.gift.offerTitle,
    offerSubtitleAr: copy.settings.gift.subtitle,
    offerSubtitleFr: copy.settings.gift.subtitle,
    offerTermsAr: copy.settings.gift.terms,
    offerTermsFr: copy.settings.gift.terms,
  };

  const update = (field: GiftField, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setAck(false);
  };

  const revert = () => {
    if (!previous) return;
    setDraft(previous);
    setAck(true);
    setRevertVisible(false);
    revertingRef.current = true;
    window.requestAnimationFrame(() => formRef.current?.requestSubmit());
  };

  return (
    <form
      ref={formRef}
      action={formAction}
      className="space-y-3"
      onSubmit={(event) => {
        if (dirty && !ack) {
          event.preventDefault();
          setConfirmOpen(true);
          return;
        }
        if (revertingRef.current) {
          revertingRef.current = false;
          return;
        }
        if (dirty) {
          // Snapshot what was live before this save, for the 30 s revert.
          setPrevious(values);
          setRevertVisible(true);
          window.setTimeout(() => setRevertVisible(false), 30_000);
        }
      }}
    >
      <input type="hidden" name="locale" value={locale} />

      <div className="flex gap-2" role="tablist" aria-label={copy.settings.gift.preview}>
        {(["ar", "fr"] as const).map((language) => (
          <button
            key={language}
            type="button"
            role="tab"
            aria-selected={tab === language}
            onClick={() => setTab(language)}
            className={
              tab === language
                ? "inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-footnote font-semibold text-primary-foreground"
                : "inline-flex min-h-11 items-center rounded-full bg-fill px-4 text-footnote font-semibold text-foreground active:bg-overlay-press"
            }
          >
            {language === "ar" ? copy.settings.gift.arabic : copy.settings.gift.french}
          </button>
        ))}
      </div>

      {(["ar", "fr"] as const).map((language) => (
        <div
          key={language}
          role="tabpanel"
          className={tab === language ? "space-y-3" : "hidden"}
          dir={language === "ar" ? "rtl" : "ltr"}
        >
          {TAB_FIELDS[language].map((field) => {
            const isTextarea = field.startsWith("offerSubtitle") || field.startsWith("offerTerms");
            return (
              <div key={field}>
                <label
                  htmlFor={`gift-${field}`}
                  className="block text-footnote font-semibold text-foreground"
                >
                  {labelFor[field]}
                </label>
                {isTextarea ? (
                  <textarea
                    id={`gift-${field}`}
                    name={field}
                    value={draft[field]}
                    rows={3}
                    className={textareaClass}
                    onChange={(event) => update(field, event.currentTarget.value)}
                  />
                ) : (
                  <input
                    id={`gift-${field}`}
                    name={field}
                    value={draft[field]}
                    autoComplete="off"
                    className={inputClass}
                    onChange={(event) => update(field, event.currentTarget.value)}
                  />
                )}
              </div>
            );
          })}
        </div>
      ))}

      <section
        aria-label={copy.settings.gift.preview}
        className="rounded-[16px] bg-brand-soft px-4 py-3"
      >
        <p className="text-caption font-semibold text-brand-soft-foreground/80">
          {copy.settings.gift.preview}
        </p>
        <p className="mt-1 text-headline font-semibold text-brand-soft-foreground">
          {tab === "ar" ? draft.giftNameAr : draft.giftNameFr}
        </p>
        <p className="mt-1 text-callout font-medium text-brand-soft-foreground">
          {tab === "ar" ? draft.offerTitleAr : draft.offerTitleFr}
        </p>
        <p className="mt-1 text-footnote text-brand-soft-foreground/80">
          {tab === "ar" ? draft.offerSubtitleAr : draft.offerSubtitleFr}
        </p>
        <p className="mt-1 text-caption text-brand-soft-foreground/80">
          {tab === "ar" ? draft.offerTermsAr : draft.offerTermsFr}
        </p>
      </section>
      <p className="text-caption text-muted-foreground">{copy.settings.gift.publicNote}</p>

      {confirmOpen ? (
        <div className="rounded-[14px] bg-fill p-3">
          <p className="text-callout font-medium text-foreground">
            {copy.settings.gift.publicConfirm}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setAck(true);
                setConfirmOpen(false);
                window.requestAnimationFrame(() => formRef.current?.requestSubmit());
              }}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] bg-primary text-footnote font-semibold text-primary-foreground active:bg-primary-pressed"
            >
              {copy.settings.gift.publicConfirmAck}
            </button>
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] bg-card text-footnote font-semibold text-foreground active:bg-overlay-press"
            >
              {copy.settings.cancel}
            </button>
          </div>
        </div>
      ) : null}

      {dirty ? (
        <p role="status" className="text-footnote font-medium text-muted-foreground">
          {copy.settings.unsaved}
        </p>
      ) : null}
      {state.error ? (
        <p className="text-footnote font-medium text-destructive" role="alert">
          {copy.settings.gift.error}
        </p>
      ) : state.success ? (
        <p className="text-footnote font-medium text-success-foreground" role="status">
          {copy.settings.saved}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-12 w-full items-center justify-center rounded-[14px] bg-primary text-callout font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
      >
        {copy.settings.save}
      </button>

      {revertVisible && previous ? (
        <button
          type="button"
          onClick={revert}
          disabled={pending}
          className="inline-flex h-11 w-full items-center justify-center rounded-[12px] bg-fill text-footnote font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
        >
          {copy.settings.gift.revert}
        </button>
      ) : null}
    </form>
  );
}

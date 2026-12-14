"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";

import type { SettingsState } from "@/lib/actions/settings";
import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

export type ShopSettingsField = {
  name: string;
  label: string;
  value: string;
  type?: "text" | "tel" | "textarea";
  dir?: "ltr" | "rtl";
  /** Bilingual pair hint: language code shown next to the label. */
  lang?: string;
  hint?: string;
  inputMode?: "tel" | "url" | "text";
};

export type SettingsSectionAction = (
  state: SettingsState,
  formData: FormData,
) => Promise<SettingsState>;

const inputClass =
  "mt-1 h-12 w-full rounded-[12px] border border-separator bg-background px-3 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-brand";

const textareaClass =
  "mt-1 w-full rounded-[12px] border border-separator bg-background px-3 py-2 text-body text-foreground outline-none focus-visible:border-brand";

/**
 * Dirty guard shared by every Settings section (D2 §7): the copy is the
 * existing «عندك تبديل ما تحفظش» line, a reload/close asks the browser, and an
 * in-app link asks once before leaving the form.
 */
export function useUnsavedChangesGuard(dirty: boolean, message: string): void {
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank") return;
      if (!window.confirm(message)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, message]);
}

function Field({
  field,
  idPrefix,
  onDirty,
  onInput,
}: {
  field: ShopSettingsField;
  idPrefix: string;
  onDirty: () => void;
  onInput?: (name: string, value: string) => void;
}) {
  const id = `${idPrefix}-${field.name}`;
  const handle = (value: string) => {
    onDirty();
    onInput?.(field.name, value);
  };
  return (
    <div>
      <label htmlFor={id} className="block text-footnote font-semibold text-foreground">
        {field.label}
        {field.lang ? (
          <span className="ms-1.5 text-caption font-medium text-muted-foreground">
            {field.lang}
          </span>
        ) : null}
      </label>
      {field.type === "textarea" ? (
        <textarea
          id={id}
          name={field.name}
          defaultValue={field.value}
          dir={field.dir}
          rows={3}
          className={textareaClass}
          onInput={(event) => handle(event.currentTarget.value)}
        />
      ) : (
        <input
          id={id}
          name={field.name}
          type={field.type ?? "text"}
          inputMode={field.inputMode ?? (field.type === "tel" ? "tel" : undefined)}
          dir={field.dir}
          defaultValue={field.value}
          autoComplete="off"
          className={inputClass}
          onInput={(event) => handle(event.currentTarget.value)}
        />
      )}
      {field.hint ? (
        <p className="mt-1 text-caption text-muted-foreground">{field.hint}</p>
      ) : null}
    </div>
  );
}

/**
 * One Settings section = one small form + one Server Action (D2 §7).
 *
 * Only the visible fields are submitted, so saving this section cannot reset the
 * fields another section owns.
 */
export function SettingsSectionForm({
  locale,
  idPrefix,
  fields,
  action,
  children,
}: {
  locale: Locale;
  idPrefix: string;
  fields: ShopSettingsField[];
  action: SettingsSectionAction;
  children?: ReactNode;
}) {
  const copy = getShopCopy(locale);
  const [state, formAction, pending] = useActionState<SettingsState, FormData>(
    action,
    {},
  );
  const [dirty, setDirty] = useState(false);
  useUnsavedChangesGuard(dirty, copy.settings.unsaved);

  return (
    <form
      action={formAction}
      className="space-y-3"
      onSubmit={() => {
        // The browser only fires onSubmit for a valid form; a failed server
        // action still renders its error and keeps every value in place.
        setDirty(false);
      }}
    >
      <input type="hidden" name="locale" value={locale} />
      {fields.map((field) => (
        <Field
          key={field.name}
          field={field}
          idPrefix={idPrefix}
          onDirty={() => setDirty(true)}
        />
      ))}
      {children}
      {dirty ? (
        <p role="status" className="text-footnote font-medium text-muted-foreground">
          {copy.settings.unsaved}
        </p>
      ) : null}
      {state.error ? (
        <p className="text-footnote font-medium text-destructive" role="alert">
          {copy.settings.error}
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
    </form>
  );
}

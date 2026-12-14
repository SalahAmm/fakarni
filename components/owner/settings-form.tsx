"use client";

import { useActionState } from "react";

import { saveSettingsAction, type SettingsState } from "@/lib/actions/settings";
import type { Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

export type SettingsFieldConfig = {
  name: string;
  label: string;
  value: string;
  type?: "text" | "tel" | "textarea";
  dir?: "ltr" | "rtl";
  /** Bilingual pair hint: language code shown next to the label. */
  lang?: string;
};

function Field({
  field,
  idPrefix,
}: {
  field: SettingsFieldConfig;
  idPrefix: string;
}) {
  const id = `${idPrefix}-${field.name}`;
  const inputClass =
    "mt-1 h-12 w-full rounded-[12px] border border-separator bg-background px-3 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-brand";

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-footnote font-semibold text-foreground"
      >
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
          className="mt-1 w-full rounded-[12px] border border-separator bg-background px-3 py-2 text-body text-foreground outline-none focus-visible:border-brand"
        />
      ) : (
        <input
          id={id}
          name={field.name}
          type={field.type ?? "text"}
          inputMode={field.type === "tel" ? "tel" : undefined}
          dir={field.dir}
          defaultValue={field.value}
          autoComplete="off"
          className={inputClass}
        />
      )}
    </div>
  );
}

/**
 * One settings group as its own small form.
 *
 * `saveSettingsAction` validates and writes every settings field at once, so a
 * group only shows its own fields and carries the untouched values as hidden
 * inputs: saving «المتجر» never resets the gift copy or the promise config.
 */
export function SettingsGroupForm({
  locale,
  idPrefix,
  fields,
  hidden,
}: {
  locale: Locale;
  idPrefix: string;
  fields: SettingsFieldConfig[];
  hidden: Record<string, string>;
}) {
  const copy = getCopy(locale);
  const [state, action, pending] = useActionState<SettingsState, FormData>(
    saveSettingsAction,
    {},
  );

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="locale" value={locale} />
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {fields.map((field) => (
        <Field key={field.name} field={field} idPrefix={idPrefix} />
      ))}
      {state.error ? (
        <p className="text-footnote font-medium text-destructive" role="alert">
          {copy.settings.error}
        </p>
      ) : state.success ? (
        <p className="text-footnote font-medium text-success" role="status">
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

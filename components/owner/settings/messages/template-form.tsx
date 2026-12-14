"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { upsertTemplateAction } from "@/lib/actions/campaigns";
import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

import {
  parseTemplateVariables,
  slugifyTemplateName,
  type TemplateRowView,
} from "@/app/(shop)/shop/(protected)/settings/messages/messaging-settings-model";

import { StateChip } from "./rows";

const fieldClass =
  "mt-1 h-12 w-full rounded-[12px] border border-separator bg-background px-3 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-brand";
const textareaClass =
  "mt-1 w-full rounded-[12px] border border-separator bg-background px-3 py-2 text-body text-foreground outline-none focus-visible:border-brand";

type Channel = "push" | "whatsapp_manual" | "whatsapp_cloud";

/** Fields every template row carries; the create form adds the identity ones. */
type BodyFields = {
  bodyAr: string;
  bodyFr: string;
  variables: string;
};

function parseBodyFields(form: HTMLFormElement): BodyFields {
  const data = new FormData(form);
  return {
    bodyAr: String(data.get("bodyAr") ?? "").trim(),
    bodyFr: String(data.get("bodyFr") ?? "").trim(),
    variables: String(data.get("variables") ?? ""),
  };
}

/**
 * Create / edit one template (E4 `upsertTemplateAction`).
 *
 * The app only records Meta's review state: creating a template stores it as a
 * `draft`, editing a body invalidates an approved body back to `draft` (E4's
 * upsert does that in SQL), and no control claims to submit or approve.
 */
export function TemplateForm({
  mode,
  locale,
  row,
  onDone,
  onCancel,
}: {
  mode: "create" | "edit";
  locale: Locale;
  row?: TemplateRowView;
  onDone?: () => void;
  onCancel?: () => void;
}) {
  const copy = getShopCopy(locale);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<"idle" | "saved" | "required" | "error">("idle");

  const defaults = {
    providerName: row?.providerName ?? "",
    channel: (row?.channel ?? "whatsapp_cloud") as Channel,
    category: row?.category ?? "marketing",
    locale: row?.locale ?? (locale as "ar" | "fr"),
    bodyAr: row?.bodyAr ?? "",
    bodyFr: row?.bodyFr ?? "",
    variables: row?.variables.join(", ") ?? "",
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = parseBodyFields(form);
    const parsedVariables = parseTemplateVariables(body.variables);
    const providerName = String(data.get("providerName") ?? "").trim();
    const name = mode === "create" ? slugifyTemplateName(providerName) : (row?.name ?? "");

    if (!name || parsedVariables.error || !body.bodyAr || !body.bodyFr) {
      setState("required");
      return;
    }

    setState("idle");
    startTransition(async () => {
      const result = await upsertTemplateAction({
        id: row?.id ?? null,
        name,
        channel: mode === "create" ? defaults.channel : (row?.channel ?? defaults.channel),
        category:
          mode === "create" ? (String(data.get("category")) as "utility" | "marketing") : defaults.category,
        locale: mode === "create" ? (String(data.get("locale")) as "ar" | "fr") : defaults.locale,
        bodyAr: body.bodyAr,
        bodyFr: body.bodyFr,
        variables: parsedVariables.variables,
        providerName: providerName || null,
      });
      if (!result.ok) {
        setState("error");
        return;
      }
      setState("saved");
      formRef.current?.reset();
      router.refresh();
      onDone?.();
    });
  };

  const status =
    state === "saved"
      ? copy.settings.saved
      : state === "required"
        ? copy.settings.gift.required
        : state === "error"
          ? copy.templates.error
          : null;

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-3">
      {mode === "create" ? (
        <>
          <div>
            <label htmlFor="template-provider-name" className="block text-footnote font-semibold text-foreground">
              {copy.templates.providerName}
            </label>
            <input
              id="template-provider-name"
              name="providerName"
              dir="ltr"
              autoComplete="off"
              required
              maxLength={128}
              defaultValue={defaults.providerName}
              className={fieldClass}
            />
            <p className="mt-1 text-caption text-muted-foreground">
              {copy.templates.providerNameLocked}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3">
            <div>
              <label htmlFor="template-channel" className="block text-footnote font-semibold text-foreground">
                {copy.templates.channel}
              </label>
              <select
                id="template-channel"
                name="channel"
                defaultValue={defaults.channel}
                className={fieldClass}
              >
                <option value="whatsapp_cloud">{copy.messages.channel.cloud}</option>
                <option value="whatsapp_manual">{copy.messages.channel.manual}</option>
                <option value="push">{copy.messages.channel.push}</option>
              </select>
            </div>
            <div>
              <label htmlFor="template-category" className="block text-footnote font-semibold text-foreground">
                {`${copy.templates.category.marketing} / ${copy.templates.category.utility}`}
              </label>
              <select
                id="template-category"
                name="category"
                defaultValue={defaults.category}
                className={fieldClass}
              >
                <option value="marketing">{copy.templates.category.marketing}</option>
                <option value="utility">{copy.templates.category.utility}</option>
              </select>
              <p className="mt-1 text-caption text-muted-foreground">
                {copy.templates.categoryNote}
              </p>
            </div>
            <div>
              <label htmlFor="template-locale" className="block text-footnote font-semibold text-foreground">
                {copy.filters.field.locale}
              </label>
              <select
                id="template-locale"
                name="locale"
                defaultValue={defaults.locale}
                className={fieldClass}
              >
                <option value="ar">{copy.filters.locale.arabic}</option>
                <option value="fr">{copy.filters.locale.french}</option>
              </select>
            </div>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-[12px] bg-fill px-3 py-2">
          <span className="min-w-0 truncate text-footnote font-semibold text-foreground" dir="ltr">
            {row?.name}
          </span>
          <StateChip tone="muted">{copy.templates.pair}</StateChip>
        </div>
      )}

      <div>
        <span className="block text-footnote font-semibold text-foreground">{copy.templates.body}</span>
        <label htmlFor="template-body-ar" className="mt-2 block text-caption text-muted-foreground">
          {copy.messages.message.arabic}
        </label>
        <textarea
          id="template-body-ar"
          name="bodyAr"
          dir="rtl"
          rows={3}
          required
          maxLength={1024}
          defaultValue={defaults.bodyAr}
          className={textareaClass}
        />
        <label htmlFor="template-body-fr" className="mt-2 block text-caption text-muted-foreground">
          {copy.messages.message.french}
        </label>
        <textarea
          id="template-body-fr"
          name="bodyFr"
          dir="ltr"
          rows={3}
          required
          maxLength={1024}
          defaultValue={defaults.bodyFr}
          className={textareaClass}
        />
      </div>

      <div>
        <label htmlFor="template-variables" className="block text-footnote font-semibold text-foreground">
          {copy.templates.variables}
        </label>
        <input
          id="template-variables"
          name="variables"
          dir="ltr"
          autoComplete="off"
          defaultValue={defaults.variables}
          className={fieldClass}
        />
        <p className="mt-1 text-caption text-muted-foreground">
          {copy.playbook.default.variables}
        </p>
      </div>

      {mode === "edit" ? (
        <p className="text-caption text-muted-foreground">{copy.templates.editHint}</p>
      ) : null}

      {status ? (
        <p
          role={state === "saved" ? "status" : "alert"}
          className={
            state === "saved"
              ? "text-footnote font-medium text-success-foreground"
              : "text-footnote font-medium text-destructive"
          }
        >
          {status}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 items-center justify-center rounded-[14px] bg-primary px-4 text-callout font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
        >
          {mode === "create" ? copy.templates.add : copy.settings.save}
        </button>
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-11 items-center justify-center rounded-[14px] bg-fill px-4 text-callout font-semibold text-foreground active:bg-overlay-press"
          >
            {copy.messages.review.back}
          </button>
        ) : null}
      </div>
    </form>
  );
}

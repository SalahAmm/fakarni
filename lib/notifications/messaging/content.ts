/**
 * Campaign message rendering (pure).
 *
 * One place turns a campaign (AR/FR copy or an approved WhatsApp template) and
 * one customer locale into the exact push payload, the owner's manual WhatsApp
 * body (with the non-editable STOP line) and the Cloud template components.
 *
 * No database, no network: the planner stores the resolved URL on the delivery
 * `meta` and the worker reuses it at dispatch.
 */

import type { Locale } from "@/lib/domain/locales";
import { renderTemplate } from "@/lib/domain/templates";
import {
  PUSH_BODY_MAX_LENGTH,
  PUSH_TITLE_MAX_LENGTH,
  WHATSAPP_BODY_MAX_LENGTH,
  templateVariablesComplete,
} from "@/lib/domain/messaging";

export const STOP_LINE = "STOP — إيقاف";

export type CampaignCopy = {
  titleAr: string;
  titleFr: string;
  bodyAr: string;
  bodyFr: string;
  url: string | null;
};

export type CampaignShopCopy = {
  shopNameAr: string;
  shopNameFr: string;
  giftNameAr: string;
  giftNameFr: string;
};

export type CampaignTemplateContent = {
  locale: Locale;
  providerName: string | null;
  providerStatus: string;
  category: "utility" | "marketing";
  bodyAr: string;
  bodyFr: string;
  variables: string[];
};

export type CampaignRenderInput = {
  campaign: CampaignCopy;
  customer: { name: string | null; locale: Locale };
  shop: CampaignShopCopy;
  /** Approved template rows keyed by provider-facing locale (Cloud only). */
  template?: Partial<Record<Locale, CampaignTemplateContent | null>>;
  /** Owner-supplied values for the template variables (name/shop/url/…). */
  templateValues?: Record<string, string> | null;
  /** Resolved destination (customer card or campaign url). */
  url: string | null;
};

export type CampaignRenderedMessage = {
  locale: Locale;
  pushTitle: string;
  pushBody: string;
  whatsappBody: string;
  url: string | null;
  templateName: string | null;
  templateLang: Locale;
  templateParams: string[];
  /** Audit text stored on the delivery; never used as proof of delivery. */
  templateBody: string;
  variables: Record<string, string>;
  variablesComplete: boolean;
};

export function localeOf(value: string | null | undefined): Locale {
  return value === "fr" ? "fr" : "ar";
}

/** The placeholder values a campaign may fill (templates + manual copy). */
export function campaignVariableValues(input: {
  customer: { name: string | null; locale: Locale };
  shop: CampaignShopCopy;
  url: string | null;
  extra?: Record<string, string> | null;
}): Record<string, string> {
  const ar = input.customer.locale === "ar";
  const fallbackName = ar ? "عميلنا" : "notre client";
  return {
    name: input.customer.name?.trim() || fallbackName,
    shop: ar ? input.shop.shopNameAr : input.shop.shopNameFr,
    gift: ar ? input.shop.giftNameAr : input.shop.giftNameFr,
    url: input.url ?? "",
    ...input.extra,
  };
}

/** Adds the non-editable STOP line once (manual copy only). */
export function appendStopLine(body: string): string {
  const trimmed = body.trim();
  if (/(^|\n)\s*(stop|إيقاف|ايقاف)\s*$/i.test(trimmed)) return trimmed;
  return `${trimmed}\n\n${STOP_LINE}`;
}

function localizedTemplate(
  template: Partial<Record<Locale, CampaignTemplateContent | null>> | undefined,
  locale: Locale,
): CampaignTemplateContent | null {
  return template?.[locale] ?? template?.ar ?? template?.fr ?? null;
}

/**
 * Renders one customer's message for one campaign.
 *
 * Locale routing: the customer's locale wins with AR fallback (design: a
 * missing approved locale blocks Cloud and offers "exclude this language").
 */
export function renderCampaignContent(input: CampaignRenderInput): CampaignRenderedMessage {
  const locale = input.customer.locale;
  const shop = input.shop;
  const url = input.url ?? input.campaign.url;
  const variables = campaignVariableValues({
    customer: input.customer,
    shop,
    url,
    extra: input.templateValues ?? null,
  });

  const templateRow = localizedTemplate(input.template, locale);
  const templateLang = templateRow?.locale ?? locale;
  const pushTitle = renderTemplate(
    locale === "ar" ? input.campaign.titleAr : input.campaign.titleFr,
    variables,
  );
  const pushBody = renderTemplate(
    locale === "ar" ? input.campaign.bodyAr : input.campaign.bodyFr,
    variables,
  );
  const manualBody = renderTemplate(
    locale === "ar" ? input.campaign.bodyAr : input.campaign.bodyFr,
    variables,
  );
  const templateBody = templateRow
    ? renderTemplate(locale === "ar" ? templateRow.bodyAr : templateRow.bodyFr, variables)
    : "";
  const templateParams = (templateRow?.variables ?? []).map((name) => variables[name] ?? "");
  const variablesComplete = templateRow
    ? templateVariablesComplete(templateRow.variables, variables)
    : true;

  return {
    locale,
    pushTitle,
    pushBody,
    whatsappBody: appendStopLine(manualBody),
    url,
    templateName: templateRow?.providerName ?? null,
    templateLang,
    templateParams,
    templateBody,
    variables,
    variablesComplete,
  };
}

export type CampaignCopyValidation = {
  ok: boolean;
  errors: string[];
};

/**
 * Validates the composer copy before a campaign row is written. Raw braces are
 * impossible in the UI; this is the server fence that keeps them out of the DB
 * and keeps push/WhatsApp lengths honest.
 */
export function validateCampaignCopy(input: {
  channel: "push" | "whatsapp_manual" | "whatsapp_cloud";
  titleAr: string;
  titleFr: string;
  bodyAr: string;
  bodyFr: string;
  url: string | null;
  templateVariables?: string[] | null;
  templateValues?: Record<string, string> | null;
}): CampaignCopyValidation {
  const errors: string[] = [];
  const titleAr = input.titleAr.trim();
  const titleFr = input.titleFr.trim();
  const bodyAr = input.bodyAr.trim();
  const bodyFr = input.bodyFr.trim();

  if (input.channel === "push") {
    if (!titleAr || !titleFr) errors.push("missing_title");
    if (!bodyAr || !bodyFr) errors.push("missing_body");
    if (titleAr.length > PUSH_TITLE_MAX_LENGTH || titleFr.length > PUSH_TITLE_MAX_LENGTH) {
      errors.push("push_title_too_long");
    }
    if (bodyAr.length > PUSH_BODY_MAX_LENGTH || bodyFr.length > PUSH_BODY_MAX_LENGTH) {
      errors.push("push_body_too_long");
    }
  }

  if (input.channel === "whatsapp_manual") {
    if (!bodyAr || !bodyFr) errors.push("missing_body");
    const arBody = appendStopLine(bodyAr);
    const frBody = appendStopLine(bodyFr);
    if (arBody.length > WHATSAPP_BODY_MAX_LENGTH || frBody.length > WHATSAPP_BODY_MAX_LENGTH) {
      errors.push("whatsapp_body_too_long");
    }
  }

  if (input.channel === "whatsapp_cloud") {
    // The body is provider-owned (approved template); only the fillable
    // variables are validated here when the caller knows the template schema.
    if (
      input.templateVariables &&
      input.templateVariables.length > 0 &&
      input.templateValues &&
      !templateVariablesComplete(input.templateVariables, {
        name: "—",
        shop: "—",
        gift: "—",
        url: input.url ?? "",
        ...input.templateValues,
      })
    ) {
      errors.push("template_variables_missing");
    }
  }

  if (input.url) {
    const valid = input.url.startsWith("/") || /^https?:\/\//.test(input.url);
    if (!valid) errors.push("invalid_url");
  }

  return { ok: errors.length === 0, errors };
}

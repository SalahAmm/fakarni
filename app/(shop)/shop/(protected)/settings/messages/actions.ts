"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { requireStaff } from "@/lib/auth/guard";
import { auditLog } from "@/lib/db/schema";
import { getWriteDb } from "@/lib/db/write";
import type { Locale } from "@/lib/domain/locales";
import {
  getWhatsAppWebhookSecrets,
  isWhatsAppCloudConfigured,
} from "@/lib/notifications/channels/whatsapp-cloud";
import { renderCampaignContent } from "@/lib/notifications/messaging/content";
import { getTemplateRecord } from "@/lib/notifications/messaging/templates";
import { createGraphWhatsAppProvider } from "@/lib/notifications/providers/whatsapp-cloud";

/**
 * Test-to-self for one approved WhatsApp Cloud template row (D3 §Review,
 * ADR 0009).
 *
 * The test sends one real template message to the shop's own WhatsApp number:
 * - it creates no campaign and no `message_deliveries` row, so every counter,
 *   attribution and exclusion stays untouched;
 * - it is owner-only (Cloud is owner-level) and refused by the kill switch;
 * - the honest result is `accepted` + provider id, never "delivered";
 * - it records `campaign.test` with `{templateId, locale, ok}` in `audit_log`,
 *   which is exactly the row E4's first-Cloud-send test gate reads.
 *
 * When the provider env is not configured (local/dev/QA), the action returns
 * `provider_not_configured` without any network call: nothing is faked.
 */

export type CloudTestResult =
  | { ok: true; providerStatus: string; providerMessageId: string }
  | { ok: false; error: string };

const inputSchema = z.object({
  templateId: z.string().uuid(),
  locale: z.enum(["ar", "fr"]),
});

export async function sendCloudTestAction(input: unknown): Promise<CloudTestResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  // Owner-only: the UI hides the button for managers, this guard is the gate.
  const { staff, settings } = await requireStaff("owner");

  if (settings.messagingKillSwitch) return { ok: false, error: "kill_switch" };
  if (!settings.whatsappCloudEnabled) return { ok: false, error: "provider_disabled" };
  if (!isWhatsAppCloudConfigured()) return { ok: false, error: "provider_not_configured" };
  if (!getWhatsAppWebhookSecrets().appSecret) return { ok: false, error: "webhook_not_configured" };

  const template = await getTemplateRecord(parsed.data.templateId);
  if (!template || template.channel !== "whatsapp_cloud") {
    return { ok: false, error: "template_not_found" };
  }
  if (template.providerStatus !== "approved" || !template.providerName?.trim()) {
    return { ok: false, error: "template_not_approved" };
  }

  // The row's provider-facing locale is the language Meta reviewed; the test
  // gate is per template + locale, so the audit records exactly this one.
  const locale: Locale = template.locale === "fr" ? "fr" : "ar";
  const ar = locale === "ar";
  const shopName = ar ? settings.shopNameAr : settings.shopNameFr;
  const giftName = ar ? settings.giftNameAr : settings.giftNameFr;
  const values: Record<string, string> = {
    name: shopName,
    shop: shopName,
    gift: giftName,
    url: "",
  };
  for (const variable of template.variables) {
    if (!values[variable]) values[variable] = "—";
  }

  const templateContent = {
    locale,
    providerName: template.providerName,
    providerStatus: template.providerStatus,
    category: template.category,
    bodyAr: template.bodyAr,
    bodyFr: template.bodyFr,
    variables: template.variables,
  } as const;

  const rendered = renderCampaignContent({
    campaign: { titleAr: "", titleFr: "", bodyAr: "", bodyFr: "", url: null },
    customer: { name: settings.shopNameAr, locale },
    shop: {
      shopNameAr: settings.shopNameAr,
      shopNameFr: settings.shopNameFr,
      giftNameAr: settings.giftNameAr,
      giftNameFr: settings.giftNameFr,
    },
    template: locale === "ar" ? { ar: templateContent } : { fr: templateContent },
    templateValues: values,
    url: null,
  });

  const provider = createGraphWhatsAppProvider();
  const result = await provider.send({
    phoneE164: settings.whatsappE164,
    templateName: template.providerName.trim(),
    templateLang: rendered.templateLang,
    templateParams: rendered.templateParams.map((value) => value.trim() || "—"),
    bodyText: rendered.templateBody,
  });

  try {
    await getWriteDb()
      .insert(auditLog)
      .values({
        action: "campaign.test",
        entity: "template",
        entityId: template.id,
        actorStaffId: staff.id,
        meta: {
          templateId: template.id,
          locale,
          ok: result.accepted,
          providerStatus: result.providerStatus,
          providerMessageId: result.providerMessageId,
          actor: staff.name,
          scope: "settings_test",
        },
      });
  } catch (error) {
    // The test result is what the owner asked for; a failed audit row must not
    // hide it, but it is logged for ops.
    console.error("messaging_test_audit_failed", error);
  }

  if (!result.accepted || !result.providerMessageId) {
    return { ok: false, error: result.error ?? "test_send_failed" };
  }

  refresh();
  return {
    ok: true,
    providerStatus: result.providerStatus,
    providerMessageId: result.providerMessageId,
  };
}

import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Server-side fences of the Messaging Settings test-to-self action (E16).
 *
 * The action is the only new mutation on the settings screen. These tests use
 * the provider seam E4 ships for fakes: no network call is made, nothing is
 * written except the single `audit_log` row, and the tests pin the guard order
 * (owner → kill switch → provider env → webhook → approved template) and the
 * honest `campaign.test` audit shape the first-Cloud-send gate reads.
 */

const mocks = vi.hoisted(() => ({
  requireStaff: vi.fn(),
  isWhatsAppCloudConfigured: vi.fn(),
  getWhatsAppWebhookSecrets: vi.fn(),
  getTemplateRecord: vi.fn(),
  createGraphWhatsAppProvider: vi.fn(),
  insert: vi.fn(),
  values: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/lib/auth/guard", () => ({ requireStaff: mocks.requireStaff }));
vi.mock("@/lib/notifications/channels/whatsapp-cloud", () => ({
  isWhatsAppCloudConfigured: mocks.isWhatsAppCloudConfigured,
  getWhatsAppWebhookSecrets: mocks.getWhatsAppWebhookSecrets,
}));
vi.mock("@/lib/notifications/messaging/templates", () => ({
  getTemplateRecord: mocks.getTemplateRecord,
}));
vi.mock("@/lib/notifications/providers/whatsapp-cloud", () => ({
  createGraphWhatsAppProvider: mocks.createGraphWhatsAppProvider,
}));
vi.mock("@/lib/db/write", () => ({
  getWriteDb: () => ({ insert: mocks.insert }),
}));
vi.mock("@/lib/db/schema", () => ({ auditLog: {} }));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));

import { sendCloudTestAction } from "@/app/(shop)/shop/(protected)/settings/messages/actions";

const TEMPLATE_ID = "3f1f0d0a-5b25-4e0e-9d3a-1f2a3b4c5d6e";

const approvedTemplate = {
  id: TEMPLATE_ID,
  name: "post_visit_care",
  channel: "whatsapp_cloud",
  category: "marketing",
  locale: "ar",
  bodyAr: "سلام {name}، شكراً على زيارتك.",
  bodyFr: "Merci pour votre visite {name}.",
  variables: ["name"],
  providerName: "post_visit_care",
  providerStatus: "approved",
  rejectionReason: null,
  createdById: null,
  createdAt: new Date("2026-12-01T10:00:00Z"),
  updatedAt: new Date("2026-12-01T10:00:00Z"),
};

const settingsRow = {
  whatsappE164: "+213550668793",
  whatsappCloudEnabled: true,
  messagingKillSwitch: false,
  shopNameAr: "ماي لايف",
  shopNameFr: "My Life",
  giftNameAr: "الهدية",
  giftNameFr: "Le cadeau",
};

function staffContext(settings: Partial<typeof settingsRow> = {}) {
  return {
    staff: { id: "staff-1", name: "المالك", role: "owner" },
    settings: { ...settingsRow, ...settings },
    session: { kind: "legacy" as const },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.values.mockResolvedValue(undefined);
  mocks.insert.mockReturnValue({ values: mocks.values });
  mocks.getWhatsAppWebhookSecrets.mockReturnValue({
    appSecret: "secret",
    verifyToken: "verify",
  });
  mocks.isWhatsAppCloudConfigured.mockReturnValue(true);
  mocks.createGraphWhatsAppProvider.mockReturnValue({
    id: "whatsapp_cloud",
    send: vi.fn().mockResolvedValue({
      accepted: true,
      retryable: false,
      providerMessageId: "wamid.TEST",
      providerStatus: "accepted",
    }),
  });
});

describe("sendCloudTestAction fences", () => {
  it("rejects non-owner staff through the guard before anything else", async () => {
    const forbidden = new Error("forbidden");
    mocks.requireStaff.mockRejectedValueOnce(forbidden);
    await expect(sendCloudTestAction({ templateId: TEMPLATE_ID, locale: "ar" })).rejects.toBe(
      forbidden,
    );
    expect(mocks.requireStaff).toHaveBeenCalledWith("owner");
    expect(mocks.createGraphWhatsAppProvider).not.toHaveBeenCalled();
  });

  it("rejects malformed input", async () => {
    mocks.requireStaff.mockResolvedValue(staffContext());
    await expect(sendCloudTestAction({ templateId: "nope", locale: "ar" })).resolves.toEqual({
      ok: false,
      error: "invalid",
    });
  });

  it("is blocked by the owner kill switch", async () => {
    mocks.requireStaff.mockResolvedValue(staffContext({ messagingKillSwitch: true }));
    await expect(sendCloudTestAction({ templateId: TEMPLATE_ID, locale: "ar" })).resolves.toEqual({
      ok: false,
      error: "kill_switch",
    });
    expect(mocks.createGraphWhatsAppProvider).not.toHaveBeenCalled();
  });

  it("refuses when the Cloud channel flag is off", async () => {
    mocks.requireStaff.mockResolvedValue(staffContext({ whatsappCloudEnabled: false }));
    await expect(sendCloudTestAction({ templateId: TEMPLATE_ID, locale: "ar" })).resolves.toEqual({
      ok: false,
      error: "provider_disabled",
    });
  });

  it("refuses without the provider credentials and without the webhook secret", async () => {
    mocks.requireStaff.mockResolvedValue(staffContext());
    mocks.isWhatsAppCloudConfigured.mockReturnValue(false);
    await expect(sendCloudTestAction({ templateId: TEMPLATE_ID, locale: "ar" })).resolves.toEqual({
      ok: false,
      error: "provider_not_configured",
    });

    mocks.isWhatsAppCloudConfigured.mockReturnValue(true);
    mocks.getWhatsAppWebhookSecrets.mockReturnValue({ appSecret: null, verifyToken: null });
    await expect(sendCloudTestAction({ templateId: TEMPLATE_ID, locale: "ar" })).resolves.toEqual({
      ok: false,
      error: "webhook_not_configured",
    });
    expect(mocks.createGraphWhatsAppProvider).not.toHaveBeenCalled();
  });

  it("refuses a missing template and a non-cloud or unapproved one", async () => {
    mocks.requireStaff.mockResolvedValue(staffContext());

    mocks.getTemplateRecord.mockResolvedValueOnce(null);
    await expect(sendCloudTestAction({ templateId: TEMPLATE_ID, locale: "ar" })).resolves.toEqual({
      ok: false,
      error: "template_not_found",
    });

    mocks.getTemplateRecord.mockResolvedValueOnce({ ...approvedTemplate, channel: "push" });
    await expect(sendCloudTestAction({ templateId: TEMPLATE_ID, locale: "ar" })).resolves.toEqual({
      ok: false,
      error: "template_not_found",
    });

    mocks.getTemplateRecord.mockResolvedValueOnce({
      ...approvedTemplate,
      providerStatus: "pending",
    });
    await expect(sendCloudTestAction({ templateId: TEMPLATE_ID, locale: "ar" })).resolves.toEqual({
      ok: false,
      error: "template_not_approved",
    });

    mocks.getTemplateRecord.mockResolvedValueOnce({ ...approvedTemplate, providerName: null });
    await expect(sendCloudTestAction({ templateId: TEMPLATE_ID, locale: "ar" })).resolves.toEqual({
      ok: false,
      error: "template_not_approved",
    });
    expect(mocks.createGraphWhatsAppProvider).not.toHaveBeenCalled();
  });

  it("sends one provider test, writes one campaign.test audit row, and creates no campaign/delivery", async () => {
    mocks.requireStaff.mockResolvedValue(staffContext());
    mocks.getTemplateRecord.mockResolvedValue(approvedTemplate);
    const send = vi.fn().mockResolvedValue({
      accepted: true,
      retryable: false,
      providerMessageId: "wamid.TEST",
      providerStatus: "accepted",
    });
    mocks.createGraphWhatsAppProvider.mockReturnValue({ id: "whatsapp_cloud", send });

    const result = await sendCloudTestAction({ templateId: TEMPLATE_ID, locale: "ar" });

    expect(result).toEqual({
      ok: true,
      providerStatus: "accepted",
      providerMessageId: "wamid.TEST",
    });
    expect(send).toHaveBeenCalledTimes(1);
    const message = send.mock.calls[0]?.[0] as {
      phoneE164: string;
      templateName: string;
      templateLang: string;
      templateParams: string[];
    };
    expect(message.phoneE164).toBe(settingsRow.whatsappE164);
    expect(message.templateName).toBe("post_visit_care");
    expect(message.templateLang).toBe("ar");
    expect(message.templateParams).toEqual(["ماي لايف"]);

    // One write only: the audit row. No campaign or delivery insert exists.
    expect(mocks.insert).toHaveBeenCalledTimes(1);
    const audit = mocks.values.mock.calls[0]?.[0] as {
      action: string;
      entity: string;
      entityId: string;
      actorStaffId: string;
      meta: Record<string, unknown>;
    };
    expect(audit.action).toBe("campaign.test");
    expect(audit.entity).toBe("template");
    expect(audit.entityId).toBe(TEMPLATE_ID);
    expect(audit.actorStaffId).toBe("staff-1");
    expect(audit.meta).toMatchObject({
      templateId: TEMPLATE_ID,
      locale: "ar",
      ok: true,
      providerMessageId: "wamid.TEST",
    });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("records a failed provider answer as an audited false test, never as delivered", async () => {
    mocks.requireStaff.mockResolvedValue(staffContext());
    mocks.getTemplateRecord.mockResolvedValue(approvedTemplate);
    mocks.createGraphWhatsAppProvider.mockReturnValue({
      id: "whatsapp_cloud",
      send: vi.fn().mockResolvedValue({
        accepted: false,
        retryable: false,
        providerMessageId: null,
        providerStatus: "rejected",
        error: "template_rejected",
      }),
    });

    const result = await sendCloudTestAction({ templateId: TEMPLATE_ID, locale: "ar" });

    expect(result).toEqual({ ok: false, error: "template_rejected" });
    expect(mocks.values).toHaveBeenCalledTimes(1);
    const audit = mocks.values.mock.calls[0]?.[0] as { meta: Record<string, unknown> };
    expect(audit.meta.ok).toBe(false);
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

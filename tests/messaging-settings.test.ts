import { describe, expect, it } from "vitest";

import {
  aggregateTemplateStatus,
  cloudGateState,
  legalTemplateStatusTargets,
  parseTemplateVariables,
  slugifyTemplateName,
} from "@/app/(shop)/shop/(protected)/settings/messages/messaging-settings-model";

/**
 * Pure contracts behind Messaging Settings (E16).
 *
 * The screen mirrors—never replaces—E4's server rules: these tests pin the
 * provider-name key shape, the variable limits and the legal provider-status
 * transitions so a UI change cannot quietly offer an action the engine rejects,
 * and they pin the four-gate readiness summary so a missing precondition is
 * never presented as ready.
 */

describe("template name key", () => {
  it("slugifies a human provider name into Meta's lowercase_underscore shape", () => {
    expect(slugifyTemplateName("Order Updates V2")).toBe("order_updates_v2");
    expect(slugifyTemplateName("post-visit.care")).toBe("post_visit_care");
    expect(slugifyTemplateName("  __Win Back__ ")).toBe("win_back");
  });

  it("strips accents instead of dropping the letter", () => {
    expect(slugifyTemplateName("Café Rappel")).toBe("cafe_rappel");
  });

  it("returns an empty key when nothing latin remains", () => {
    expect(slugifyTemplateName("تذكير")).toBe("");
    expect(slugifyTemplateName("!!!")).toBe("");
  });

  it("caps the key at E4's 64-character limit", () => {
    expect(slugifyTemplateName("a".repeat(10) + " " + "b".repeat(80))).toHaveLength(64);
  });
});

describe("template variables field", () => {
  it("splits on commas, Arabic commas and whitespace", () => {
    expect(parseTemplateVariables("name، shop, gift time").variables).toEqual([
      "name",
      "shop",
      "gift",
      "time",
    ]);
  });

  it("strips braces and dedupes", () => {
    expect(parseTemplateVariables("{name}, {shop}, name").variables).toEqual(["name", "shop"]);
  });

  it("returns no error for an empty field", () => {
    expect(parseTemplateVariables("   ")).toEqual({ variables: [], error: null });
  });

  it("mirrors E4's 20-variable limit", () => {
    const input = Array.from({ length: 21 }, (_, index) => `v${index}`).join(",");
    const parsed = parseTemplateVariables(input);
    expect(parsed.error).toBe("too_many");
    expect(parsed.variables).toHaveLength(20);
  });

  it("mirrors E4's 32-character limit per variable", () => {
    const parsed = parseTemplateVariables(`name, ${"x".repeat(33)}`);
    expect(parsed.error).toBe("too_long");
  });
});

describe("provider status recording", () => {
  it("offers only the transitions E4 accepts, never draft or the current status", () => {
    expect(legalTemplateStatusTargets("draft")).toEqual(["pending", "disabled"]);
    expect(legalTemplateStatusTargets("pending")).toEqual(["approved", "rejected", "disabled"]);
    expect(legalTemplateStatusTargets("approved")).toEqual(["disabled"]);
    expect(legalTemplateStatusTargets("rejected")).toEqual(["pending", "disabled"]);
    expect(legalTemplateStatusTargets("disabled")).toEqual(["pending", "disabled"]);
  });
});

describe("pair status in the library header", () => {
  it("never claims approved while a locale is still in review", () => {
    expect(aggregateTemplateStatus(["approved", "pending"])).toBe("pending");
    expect(aggregateTemplateStatus(["approved", "rejected"])).toBe("rejected");
    expect(aggregateTemplateStatus(["approved", "draft"])).toBe("draft");
  });

  it("is approved only when every present row is approved", () => {
    expect(aggregateTemplateStatus(["approved", "approved"])).toBe("approved");
    expect(aggregateTemplateStatus(["approved", undefined])).toBe("approved");
  });

  it("handles an empty pair and disabled rows", () => {
    expect(aggregateTemplateStatus([undefined, undefined])).toBe("draft");
    expect(aggregateTemplateStatus(["disabled", undefined])).toBe("disabled");
  });
});

describe("cloud gate readiness summary", () => {
  const ready = {
    whatsappCloudEnabled: true,
    whatsappCloudConfigured: true,
    webhookConfigured: true,
    approvedTemplates: 1,
    marketingConsented: 12,
    spendCapConfigured: true,
  };

  it("is ready only when all four gates are satisfied", () => {
    expect(cloudGateState(ready)).toEqual({
      provider: true,
      template: true,
      consent: true,
      spend: true,
    });
  });

  it("blocks the provider gate when the flag, credentials or webhook are missing", () => {
    expect(cloudGateState({ ...ready, whatsappCloudEnabled: false }).provider).toBe(false);
    expect(cloudGateState({ ...ready, whatsappCloudConfigured: false }).provider).toBe(false);
    expect(cloudGateState({ ...ready, webhookConfigured: false }).provider).toBe(false);
  });

  it("blocks template and consent gates on zero counts", () => {
    expect(cloudGateState({ ...ready, approvedTemplates: 0 }).template).toBe(false);
    expect(cloudGateState({ ...ready, marketingConsented: 0 }).consent).toBe(false);
  });

  it("never reports the spend gate green without a configured cap", () => {
    expect(cloudGateState({ ...ready, spendCapConfigured: false }).spend).toBe(false);
  });
});

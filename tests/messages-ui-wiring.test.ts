import { describe, expect, it } from "vitest";

import {
  automationChannelLabel,
  automationReasonLabel,
  automationRunLabel,
  automationSendableTemplate,
  automationStateLabel,
  automationTone,
} from "@/components/owner/messages/automation-presenter";
import {
  seededSegmentLabel,
  segmentOptionName,
} from "@/components/owner/messages/segment-labels";
import { getShopCopy } from "@/lib/i18n/v2";

// E24 contract for the Messages playbook cards (D3 §Automations, DESIGN-QA
// P1-3): every machine word the automations engine can hand the UI has one
// approved AR/FR owner label, and no seeded segment ever shows its internal
// camelCase key.

const ar = getShopCopy("ar");
const fr = getShopCopy("fr");
const copies = [ar, fr] as const;

const RAW_CODE = /^[a-z]+[A-Z]\d*$|^[a-z_]+$/;

describe("messages playbook automation labels", () => {
  it("labels every automation state with an owner word, never the raw state", () => {
    for (const state of ["active", "paused", "missing", "engine"]) {
      for (const copy of copies) {
        const label = automationStateLabel(copy, state);
        expect(label.length).toBeGreaterThan(0);
        expect(label).not.toBe(state);
        expect(label).not.toMatch(RAW_CODE);
      }
    }
    expect(automationStateLabel(ar, "active")).toBe(ar.automation.state.on);
    expect(automationStateLabel(fr, "active")).toBe(fr.automation.state.on);
    expect(automationStateLabel(ar, "paused")).toBe(ar.automation.state.off);
    expect(automationStateLabel(ar, "missing")).toBe(ar.messages.plan.state.needsSetup);
    expect(automationStateLabel(ar, "engine")).toBe(ar.messages.plan.state.engine);
  });

  it("keeps a blocked active playbook out of the green state", () => {
    expect(automationTone("active", null)).toBe("ready");
    expect(automationTone("active", "kill_switch")).toBe("blocked");
    expect(automationTone("active", "zero_sendable")).toBe("blocked");
    expect(automationTone("paused", "paused")).toBe("muted");
    expect(automationTone("missing", "not_configured")).toBe("muted");
    expect(automationTone("paused", null)).toBe("muted");
  });

  it("maps every named engine blocker to approved copy in AR and FR", () => {
    const reasons = [
      "kill_switch",
      "whatsapp_disabled",
      "push_disabled",
      "push_not_configured",
      "manual_too_many",
      "test_required",
      "zero_sendable",
      "not_configured",
      "paused",
      "manual_only",
      "settings_missing",
      "consent_scope_unsupported",
      "marketing_consent_missing",
      "provider_disabled",
      "provider_not_configured",
      "webhook_not_configured",
      "template_missing",
      "template_not_approved",
      "template_variables_missing",
      "template_category_mismatch",
      "spend_cap_unset",
      "spend_cap_exceeded",
      "cost_unknown",
    ];
    for (const reason of reasons) {
      for (const copy of copies) {
        const label = automationReasonLabel(copy, reason);
        expect(label, reason).toBeTruthy();
        expect(label, reason).not.toBe(reason);
        expect(label, reason).not.toMatch(RAW_CODE);
      }
    }
    expect(automationReasonLabel(ar, null)).toBeNull();
    expect(automationReasonLabel(ar, "some_unknown_code")).toBeNull();
  });

  it("translates a run status honestly and never says delivered", () => {
    for (const copy of copies) {
      for (const status of ["completed", "failed", "cancelled", "skipped", "running"]) {
        const label = automationRunLabel(copy, { status });
        expect(label, status).toBeTruthy();
        expect(label, status).not.toContain(copy.messages.status.delivered);
      }
      expect(automationRunLabel(copy, null)).toBeNull();
    }
    expect(automationRunLabel(ar, { status: "completed" })).toBe(
      ar.automation.lastResult.replace("{result}", ar.messages.state.completed),
    );
    expect(automationRunLabel(ar, { status: "skipped" })).toBe(
      ar.automation.lastResult.replace("{result}", ar.messages.status.skipped),
    );
  });

  it("labels the channel and its sendable count template", () => {
    for (const copy of copies) {
      expect(automationChannelLabel(copy, "whatsapp_manual")).toBe(
        copy.messages.channel.manual,
      );
      expect(automationChannelLabel(copy, "whatsapp_cloud")).toBe(
        copy.messages.channel.cloud,
      );
      expect(automationChannelLabel(copy, "push")).toBe(copy.messages.channel.push);
      expect(automationChannelLabel(copy, "unknown")).toBe(copy.messages.channel.manual);
      expect(automationSendableTemplate(copy, "push")).toBe(
        copy.messages.channel.pushCount,
      );
      expect(automationSendableTemplate(copy, "whatsapp_cloud")).toBe(
        copy.messages.channel.cloudCount,
      );
      expect(automationSendableTemplate(copy, "whatsapp_manual")).toBe(
        copy.messages.channel.manualCount,
      );
    }
  });
});

describe("seeded segment labels in the Messages composer", () => {
  const seeded: Array<[string, keyof typeof ar.segments.seeded | "promisesToday"]> = [
    ["expiring12", "expiring12"],
    ["notContacted24", "notContacted24"],
    ["returnedNotBought", "returnedNotBought"],
    ["consentedWhatsapp", "consentedWhatsapp"],
    ["bought", "bought"],
    ["new", "new"],
    ["promisesToday", "promisesToday"],
  ];

  it("maps every seeded key to the approved deck label, never the key", () => {
    for (const [key, labelKey] of seeded) {
      for (const copy of copies) {
        const label = seededSegmentLabel(copy, key);
        const expected =
          labelKey === "promisesToday"
            ? copy.today.counter.promises
            : copy.segments.seeded[labelKey];
        expect(label, `${key}`).toBe(expected);
        expect(label, `${key}`).not.toBe(key);
        expect(label, `${key}`).not.toMatch(RAW_CODE);
      }
    }
    expect(seededSegmentLabel(ar, null)).toBeNull();
    expect(seededSegmentLabel(ar, "notASeededKey")).toBeNull();
  });

  it("keeps saved segment names and falls back to the authored name", () => {
    expect(
      segmentOptionName(ar, { name: "زبائن الجمعة", seeded: false, key: null }),
    ).toBe("زبائن الجمعة");
    expect(
      segmentOptionName(fr, { name: "Clients VIP", seeded: false, key: null }),
    ).toBe("Clients VIP");
    expect(
      segmentOptionName(ar, { name: "custom_internal", seeded: true, key: "unknown" }),
    ).toBe("custom_internal");
  });

  it("wins over the stored key for every seeded row", () => {
    for (const [key] of seeded) {
      // The engine stores the key as the row name; the option must not show it.
      const option = segmentOptionName(ar, { name: key, seeded: true, key });
      expect(option).not.toBe(key);
      expect(option.length).toBeGreaterThan(0);
    }
  });
});

import { describe, expect, it } from "vitest";

import {
  campaignStateLabelKey,
  countersLine,
  deliveryStatusLabelKey,
  excludedTotal,
  exclusionRows,
  fromAlgiersInputValue,
  gateRows,
  isStalled,
  manualCapExceeded,
  nextMessagesPrimary,
  progressLine,
  reviewDiff,
  summarizeDeliveryBuckets,
  toAlgiersInputValue,
} from "@/lib/domain/messages-lane";
import { getShopCopy } from "@/lib/i18n/v2";

const copy = getShopCopy("ar");

describe("honest delivery vocabulary (D3 §Delivery honesty)", () => {
  it("never calls a provider-accepted Cloud row delivered", () => {
    expect(deliveryStatusLabelKey("sent")).toBe("accepted");
    expect(deliveryStatusLabelKey("sent", { channel: "whatsapp_cloud" })).toBe("accepted");
    expect(deliveryStatusLabelKey("delivered")).toBe("delivered");
    expect(deliveryStatusLabelKey("read")).toBe("delivered");
  });

  it("gives a manual owner confirmation its own word", () => {
    expect(
      deliveryStatusLabelKey("sent", {
        channel: "whatsapp_manual",
        providerStatus: "owner_confirmed",
      }),
    ).toBe("manualConfirmed");
  });

  it("labels push as handed to the service, never as reach", () => {
    const label = deliveryStatusLabelKey("sent", { channel: "push" });
    expect(label).toBe("pushSent");
    expect(copy.messages.status[label]).toBe("تبعث");
  });

  it("keeps failed / skipped / unknown states named", () => {
    expect(deliveryStatusLabelKey("failed")).toBe("failed");
    expect(deliveryStatusLabelKey("skipped")).toBe("skipped");
    expect(deliveryStatusLabelKey("legacy_weird_state")).toBe("unconfirmed");
    expect(deliveryStatusLabelKey("queued")).toBe("queued");
    expect(deliveryStatusLabelKey("claimed")).toBe("queued");
  });
});

describe("delivery counters", () => {
  it("sums buckets and keeps delivered inside accepted", () => {
    const counters = summarizeDeliveryBuckets([
      { status: "queued", count: 4 },
      { status: "claimed", count: 1 },
      { status: "sent", count: 10 },
      { status: "delivered", count: 6 },
      { status: "read", count: 2 },
      { status: "failed", count: 3 },
      { status: "skipped", count: 5 },
    ]);
    expect(counters.total).toBe(31);
    expect(counters.queued).toBe(5);
    expect(counters.accepted).toBe(10);
    expect(counters.delivered).toBe(8);
    expect(counters.failed).toBe(3);
    expect(counters.skipped).toBe(5);
    expect(counters.unconfirmed).toBe(2);
    expect(counters.done).toBe(26);
  });

  it("keeps unconfirmed at zero when a webhook confirmed everything", () => {
    const counters = summarizeDeliveryBuckets([
      { status: "sent", count: 5 },
      { status: "delivered", count: 5 },
    ]);
    expect(counters.unconfirmed).toBe(0);
  });

  it("renders the approved counters line with every placeholder filled", () => {
    const line = countersLine(copy.messages.live.counters, {
      queued: 1,
      accepted: 2,
      delivered: 3,
      failed: 4,
      skipped: 5,
    });
    expect(line).not.toContain("{");
    expect(line).toContain("1");
    expect(line).toContain("5");
    expect(progressLine(copy.messages.live.progress, 7, 12)).toBe("7/12");
  });
});

describe("Messages home primary", () => {
  it("follows the deterministic rule order", () => {
    expect(nextMessagesPrimary({ pendingManual: 2, drafts: 1, scheduledToday: 1 })).toBe(
      "pendingManual",
    );
    expect(nextMessagesPrimary({ pendingManual: 0, drafts: 3, scheduledToday: 1 })).toBe(
      "continueDraft",
    );
    expect(nextMessagesPrimary({ pendingManual: 0, drafts: 0, scheduledToday: 1 })).toBe(
      "viewScheduled",
    );
    expect(nextMessagesPrimary({ pendingManual: 0, drafts: 0, scheduledToday: 0 })).toBe("start");
  });
});

describe("stalled worker", () => {
  const now = new Date("2026-12-14T12:00:00Z");

  it("flags a sending campaign with no worker touch for 15 minutes", () => {
    expect(isStalled("sending", "2026-12-14T11:40:00Z", now)).toBe(true);
    expect(isStalled("sending", "2026-12-14T11:50:00Z", now)).toBe(false);
    expect(isStalled("sending", null, now)).toBe(true);
  });

  it("never fakes a stall on a campaign that is not sending", () => {
    expect(isStalled("scheduled", null, now)).toBe(false);
    expect(isStalled("completed", "2020-01-01T00:00:00Z", now)).toBe(false);
  });
});

describe("audience exclusions", () => {
  it("orders buckets like the server classifier and merges consent channels", () => {
    const rows = exclusionRows({
      no_marketing_push_consent: 2,
      no_marketing_whatsapp_consent: 3,
      deleted: 1,
      frequency_cap: 4,
    });
    expect(rows.map((row) => row.labelKey)).toEqual([
      "deleted",
      "noConsent",
      "frequency",
    ]);
    expect(rows[1]?.count).toBe(5);
    expect(excludedTotal({ deleted: 1, frequency_cap: 4, ignored: undefined })).toBe(5);
  });

  it("hides zero buckets instead of showing a wall of zeros", () => {
    expect(exclusionRows({ deleted: 0, test: 0 })).toEqual([]);
  });
});

describe("manual cap and Cloud gates", () => {
  it("offers manual only up to 20 recipients", () => {
    expect(manualCapExceeded(0)).toBe(false);
    expect(manualCapExceeded(20)).toBe(false);
    expect(manualCapExceeded(21)).toBe(true);
  });

  it("always names the four Cloud gates in order", () => {
    const rows = gateRows([
      { id: "spend", ok: true, reason: null },
      { id: "provider", ok: false, reason: "provider_disabled" },
      { id: "unknown", ok: true, reason: null },
    ]);
    expect(rows.map((row) => row.id)).toEqual(["provider", "template", "consent", "spend"]);
    expect(rows.find((row) => row.id === "provider")?.ok).toBe(false);
    expect(rows.find((row) => row.id === "template")?.ok).toBe(false);
    expect(rows.find((row) => row.id === "spend")?.ok).toBe(true);
  });
});

describe("review recompute diff", () => {
  it("counts changed and opted-out recipients between draft and review", () => {
    expect(reviewDiff({ selected: 34, sendable: 34 }, { selected: 32, sendable: 32 })).toEqual({
      changed: 2,
      optedOut: 2,
    });
    expect(reviewDiff({ selected: 34, sendable: 34 }, { selected: 34, sendable: 34 })).toEqual({
      changed: 0,
      optedOut: 0,
    });
  });
});

describe("schedule picker stays in Algiers wall time", () => {
  it("round-trips a UTC instant through the datetime-local value", () => {
    const instant = "2026-12-15T08:30:00.000Z";
    expect(toAlgiersInputValue(instant)).toBe("2026-12-15T09:30");
    expect(fromAlgiersInputValue("2026-12-15T09:30")).toBe(instant);
  });

  it("returns null for a value the owner did not pick in the expected format", () => {
    expect(fromAlgiersInputValue("")).toBeNull();
    expect(fromAlgiersInputValue("2026-12-15")).toBeNull();
  });
});

describe("campaign state labels", () => {
  it("maps every known state to its approved label", () => {
    for (const state of [
      "draft",
      "scheduled",
      "sending",
      "paused",
      "completed",
      "cancelled",
      "failed",
    ] as const) {
      expect(copy.messages.state[campaignStateLabelKey(state)]).toBeTruthy();
    }
  });

  it("falls back to draft for an unknown legacy state instead of a raw code", () => {
    expect(campaignStateLabelKey("legacy")).toBe("draft");
  });
});

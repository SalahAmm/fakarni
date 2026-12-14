import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

// `lib/db/queries/segments.ts` is server-only; the filter codec is pure and is
// exactly what this contract must round-trip against the E11 composer.
vi.mock("server-only", () => ({}));

import {
  MESSAGE_COMPOSE_PATH,
  buildComposerHref,
  canHandoff,
  readAudienceSnapshot,
} from "@/components/owner/people/handoff";
import {
  MAX_BULK_BATCH,
  decodeFilter,
  encodeFilter,
  type AudienceSnapshot,
  type FilterGroup,
} from "@/lib/db/queries/segments";

/**
 * E18 — People → Messages handoff contract (D2 §4, D3 §Composer, 07 §Bulk
 * actions). The bulk «رسالة» action is a *handoff*, never a send: it opens the
 * composer with the same audience contract the composer accepts (`f` = the whole
 * AST, `ids` = an explicit selection) after showing the selected/excluded/
 * sendable preview.
 */

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";

const snapshot: AudienceSnapshot = {
  version: 1,
  kind: "filter",
  channel: "whatsapp_manual",
  campaignId: null,
  selected: 12,
  excluded: 5,
  sendable: 7,
  batchCap: 20,
  buckets: {
    noConsent: 3,
    optedOut: 1,
    noDevice: 0,
    alreadyReceived: 0,
    frequencyCapped: 1,
  },
  generatedAt: "2026-12-14T08:00:00.000Z",
};

describe("People → Messages handoff URL", () => {
  it("hands the whole AST to the composer (?f=), not the loaded rows", () => {
    const filter: FilterGroup = {
      match: "all",
      rules: [
        { field: "search", op: "matches", value: "أحمد" },
        { field: "gift", op: "is", value: "expiring" },
      ],
    };
    const encoded = encodeFilter(filter);
    const result = buildComposerHref(
      { kind: "filter", encodedFilter: encoded },
      MAX_BULK_BATCH,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.href).toBe(`${MESSAGE_COMPOSE_PATH}?f=${encoded}`);
    const url = new URL(result.href, "http://shop.local");
    expect(url.pathname).toBe("/shop/messages/new");
    expect(url.searchParams.get("f")).toBe(encoded);
    // The composer decodes the same AST; the search qualifier the People page
    // AND-ed into the effective filter must survive the handoff.
    expect(decodeFilter(url.searchParams.get("f"))).toEqual(filter);
  });

  it("hands an explicit selection as ids the composer can split", () => {
    const result = buildComposerHref(
      { kind: "ids", ids: [UUID_A, UUID_B] },
      MAX_BULK_BATCH,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.href).toBe(`${MESSAGE_COMPOSE_PATH}?ids=${UUID_A},${UUID_B}`);
    const url = new URL(result.href, "http://shop.local");
    expect(url.searchParams.get("ids")?.split(",")).toEqual([UUID_A, UUID_B]);
  });

  it("de-duplicates ids and drops non-uuid values instead of trusting them", () => {
    const result = buildComposerHref(
      { kind: "ids", ids: [UUID_A, UUID_A, "not-an-id", `  ${UUID_B}  `] },
      MAX_BULK_BATCH,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.href).toBe(`${MESSAGE_COMPOSE_PATH}?ids=${UUID_A},${UUID_B}`);
  });

  it("refuses an empty or malformed audience", () => {
    expect(buildComposerHref({ kind: "ids", ids: [] }, MAX_BULK_BATCH)).toEqual({
      ok: false,
      reason: "nothing_selected",
    });
    expect(buildComposerHref({ kind: "ids", ids: ["nope"] }, MAX_BULK_BATCH)).toEqual({
      ok: false,
      reason: "nothing_selected",
    });
    expect(
      buildComposerHref({ kind: "filter", encodedFilter: "" }, MAX_BULK_BATCH),
    ).toEqual({ ok: false, reason: "nothing_selected" });
    expect(
      buildComposerHref({ kind: "filter", encodedFilter: "has spaces" }, MAX_BULK_BATCH),
    ).toEqual({ ok: false, reason: "nothing_selected" });
  });

  it("refuses an over-cap id list instead of silently truncating the audience", () => {
    const ids = Array.from(
      { length: 21 },
      (_, index) => `${String(index).padStart(8, "0")}-0000-4000-8000-000000000000`,
    );
    expect(buildComposerHref({ kind: "ids", ids }, 20)).toEqual({
      ok: false,
      reason: "batch_too_large",
    });
    expect(buildComposerHref({ kind: "ids", ids: ids.slice(0, 20) }, 20).ok).toBe(true);
  });
});

describe("People audience preview bridge", () => {
  it("reads the frozen snapshot E5 attaches to a zero-sendable refusal", () => {
    expect(readAudienceSnapshot({ snapshot })).toEqual(snapshot);
    expect(readAudienceSnapshot(undefined)).toBeNull();
    expect(readAudienceSnapshot({})).toBeNull();
    expect(readAudienceSnapshot({ snapshot: { ...snapshot, selected: "12" } })).toBeNull();
    expect(
      readAudienceSnapshot({
        snapshot: { ...snapshot, buckets: { ...snapshot.buckets, noDevice: null } },
      }),
    ).toBeNull();
  });

  it("never hands a zero-selected audience to the composer (would widen to «الكل»)", () => {
    expect(canHandoff(null)).toBe(true);
    expect(canHandoff({ ...snapshot, selected: 0, sendable: 0, excluded: 0 })).toBe(false);
    expect(canHandoff(snapshot)).toBe(true);
  });
});

describe("People surface never sends", () => {
  const read = (relative: string) => readFileSync(path.join(process.cwd(), relative), "utf8");

  it("imports no campaign send/mutation action in the People island or page", () => {
    const sources = [
      read("components/owner/people/people-shell.tsx"),
      read("app/(shop)/shop/(protected)/people/page.tsx"),
    ].join("\n");
    for (const forbidden of [
      "createCampaignAction",
      "sendCampaignNowAction",
      "scheduleCampaignAction",
      "testSendAction",
    ]) {
      expect(sources, forbidden).not.toContain(forbidden);
    }
  });

  it("the People page encodes the effective filter server-side for ?f=", () => {
    const source = read("app/(shop)/shop/(protected)/people/page.tsx");
    expect(source).toContain("encodeFilter(filter)");
    expect(source).toContain("buildComposerHref");
    expect(source).toContain("initialPerson");
  });
});

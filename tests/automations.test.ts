import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { assertIntegrationDatabaseAvailable } from "./support/integration-db";

// Pure domain + runner contract for the v2.1 automations lane (task-26).
// The database half lives in the `automation runner on the isolated test
// database` suite below and skips cleanly when no isolated test DB is present.
vi.mock("server-only", () => ({}));

import {
  AUTOMATION_EVALUATION_MINUTES,
  AUTOMATION_PLAYBOOKS,
  AUTOMATION_PLAYBOOK_KEYS,
  POST_VISIT_DELAY_MINUTES,
  automationChannelBlockedReason,
  automationDelayInstant,
  automationMessageCopy,
  automationSettingsFromConfig,
  isAutomationEligible,
  isAutomationPlaybookKey,
  nextAutomationEvaluationAt,
  playbookFromKind,
  playbookOf,
  previewAutomation,
  runDueAutomations,
  setAutomationEnabled,
  summarizeAutomationPreview,
  testAutomationSend,
  type AutomationChannelSnapshot,
  type AutomationPreviewInput,
  type AutomationPreviewRun,
  type AutomationRecord,
} from "@/lib/notifications/messaging/automations";
import type { AudienceSummary } from "@/lib/domain/messaging";
import type { MessagingGateResult } from "@/lib/domain/messaging";

import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

import { Client } from "pg";
import { inArray, sql } from "drizzle-orm";

import { closeWriteDb, getWriteDb } from "@/lib/db/write";
import { getReadDb } from "@/lib/db/read";
import {
  auditLog,
  automationRuns,
  automations,
  campaigns,
  customers,
  messageDeliveries,
  outcomes,
  settings,
  vouchers,
} from "@/lib/db/schema";

const algiers = (iso: string): Date => new Date(iso);

const settingsSnapshot = (
  overrides: Partial<AutomationChannelSnapshot> = {},
): AutomationChannelSnapshot => ({
  killSwitch: false,
  pushEnabled: true,
  pushConfigured: true,
  whatsappManualEnabled: true,
  whatsappCloudEnabled: false,
  whatsappCloudConfigured: false,
  webhookConfigured: false,
  ...overrides,
});

const gates = (overrides: Partial<MessagingGateResult> = {}): MessagingGateResult => ({
  ready: true,
  gates: [],
  blockers: [],
  costKnown: true,
  ...overrides,
});

const summary = (overrides: Partial<AudienceSummary> = {}): AudienceSummary => ({
  selected: 4,
  sendable: { push: 0, whatsapp_manual: 3, whatsapp_cloud: 3 },
  excluded: { no_marketing_whatsapp_consent: 1 },
  perChannel: {
    push: { sendable: 0, excluded: {} },
    whatsapp_manual: { sendable: 3, excluded: {} },
    whatsapp_cloud: { sendable: 3, excluded: {} },
  },
  languageSplit: { ar: 2, fr: 1 },
  ...overrides,
});

const automationRow = (overrides: Partial<AutomationRecord> = {}): AutomationRecord => ({
  id: "11111111-1111-4111-8111-111111111111",
  name: "E15TEST followup",
  kind: "post_visit_care",
  status: "active",
  consentScope: "marketing",
  channel: "whatsapp_manual",
  templateId: null,
  delayMinutes: POST_VISIT_DELAY_MINUTES,
  config: {},
  lastRunAt: null,
  nextRunAt: algiers("2026-12-14T12:15:00+01:00"),
  createdById: null,
  createdAt: algiers("2026-12-01T10:00:00+01:00"),
  updatedAt: algiers("2026-12-01T10:00:00+01:00"),
  ...overrides,
});

function previewInput(overrides: Partial<AutomationPreviewInput> = {}): AutomationPreviewInput {
  return {
    playbook: AUTOMATION_PLAYBOOKS.post_visit_care,
    automation: automationRow(),
    now: algiers("2026-12-14T12:00:00+01:00"),
    settingsReady: true,
    snapshot: settingsSnapshot(),
    candidates: 4,
    summary: summary(),
    gates: gates(),
    cost: { known: true, amountDa: 0 },
    recentRuns: [],
    ...overrides,
  };
}

const recentRun = (overrides: Partial<AutomationPreviewRun> = {}): AutomationPreviewRun => ({
  id: "22222222-2222-4222-8222-222222222222",
  status: "completed",
  triggerSource: "schedule",
  isTest: false,
  startedAt: algiers("2026-12-13T12:00:00+01:00"),
  finishedAt: algiers("2026-12-13T12:05:00+01:00"),
  total: 3,
  sent: 2,
  failed: 0,
  skipped: 1,
  error: null,
  ...overrides,
});

// ── Playbook catalog ───────────────────────────────────────────────────────

describe("automation playbooks", () => {
  it("ships the four playbooks from D3, in an explicit order", () => {
    expect([...AUTOMATION_PLAYBOOK_KEYS]).toEqual([
      "reminder",
      "post_visit_care",
      "win_back",
      "news",
    ]);
    expect(Object.keys(AUTOMATION_PLAYBOOKS).sort()).toEqual(
      [...AUTOMATION_PLAYBOOK_KEYS].sort(),
    );
  });

  it("keeps the 48h reminder engine read-only and out of the runner", () => {
    const reminder = AUTOMATION_PLAYBOOKS.reminder;
    expect(reminder.readOnly).toBe(true);
    expect(reminder.autoRunnable).toBe(false);
    expect(reminder.kind).toBeNull();
    expect(reminder.trigger).toBe("engine");
    expect(reminder.requiresMarketingConsent).toBe(false);
  });

  it("defines post-visit care as one marketing message after a gift is used", () => {
    const playbook = AUTOMATION_PLAYBOOKS.post_visit_care;
    expect(playbook.kind).toBe("post_visit_care");
    expect(playbook.trigger).toBe("gift_used");
    expect(playbook.defaultChannel).toBe("whatsapp_manual");
    expect(playbook.defaultDelayMinutes).toBe(1440);
    expect(playbook.fixedDelay).toBe(true);
    expect(playbook.requiresMarketingConsent).toBe(true);
    expect(playbook.oneAttemptPerCycle).toBe(true);
    expect(playbook.autoRunnable).toBe(true);
    expect(playbook.readOnly).toBe(false);
    expect(playbook.defaultEnabled).toBe(false);
  });

  it("defines win-back as one attempt after expiry with no delay", () => {
    const playbook = AUTOMATION_PLAYBOOKS.win_back;
    expect(playbook.kind).toBe("win_back");
    expect(playbook.trigger).toBe("expired");
    expect(playbook.defaultDelayMinutes).toBe(0);
    expect(playbook.oneAttemptPerCycle).toBe(true);
    expect(playbook.requiresMarketingConsent).toBe(true);
    expect(playbook.defaultEnabled).toBe(false);
  });

  it("defines news as a marketing-consent playbook that never auto-runs", () => {
    const playbook = AUTOMATION_PLAYBOOKS.news;
    expect(playbook.kind).toBe("news");
    expect(playbook.trigger).toBe("manual");
    expect(playbook.requiresMarketingConsent).toBe(true);
    expect(playbook.autoRunnable).toBe(false);
    expect(playbook.defaultEnabled).toBe(false);
    expect(playbook.readOnly).toBe(false);
  });

  it("resolves keys and schema kinds, and refuses unknown ones", () => {
    expect(isAutomationPlaybookKey("win_back")).toBe(true);
    expect(isAutomationPlaybookKey("custom")).toBe(false);
    expect(playbookOf("post_visit_care")?.key).toBe("post_visit_care");
    expect(playbookOf("nope")).toBeNull();
    expect(playbookFromKind("win_back")?.key).toBe("win_back");
    expect(playbookFromKind("custom")).toBeNull();
    expect(playbookFromKind("reminder")).toBeNull();
  });
});

// ── Evaluation schedule ────────────────────────────────────────────────────

describe("automation evaluation schedule", () => {
  it("checks every 15 minutes while the shop send window is open", () => {
    expect(nextAutomationEvaluationAt(algiers("2026-12-14T12:00:00+01:00")).toISOString()).toBe(
      algiers("2026-12-14T12:15:00+01:00").toISOString(),
    );
    expect(nextAutomationEvaluationAt(algiers("2026-12-14T18:44:00+01:00")).toISOString()).toBe(
      algiers("2026-12-14T18:59:00+01:00").toISOString(),
    );
    expect(AUTOMATION_EVALUATION_MINUTES).toBe(15);
  });

  it("snaps to the next 09:00 opening instead of sending outside the window", () => {
    // 18:45 + 15 = 19:00, which is already outside 09:00–19:00.
    expect(nextAutomationEvaluationAt(algiers("2026-12-14T18:45:00+01:00")).toISOString()).toBe(
      algiers("2026-12-15T09:00:00+01:00").toISOString(),
    );
    expect(nextAutomationEvaluationAt(algiers("2026-12-14T22:00:00+01:00")).toISOString()).toBe(
      algiers("2026-12-15T09:00:00+01:00").toISOString(),
    );
    expect(nextAutomationEvaluationAt(algiers("2026-12-14T08:00:00+01:00")).toISOString()).toBe(
      algiers("2026-12-14T09:00:00+01:00").toISOString(),
    );
  });
});

describe("automation eligibility", () => {
  const now = algiers("2026-12-14T12:00:00+01:00");

  it("applies the playbook delay to the trigger instant", () => {
    expect(
      automationDelayInstant(algiers("2026-12-13T10:00:00+01:00"), 1440).toISOString(),
    ).toBe(algiers("2026-12-14T10:00:00+01:00").toISOString());
    expect(automationDelayInstant(algiers("2026-12-14T11:00:00+01:00"), 0).toISOString()).toBe(
      algiers("2026-12-14T11:00:00+01:00").toISOString(),
    );
  });

  it("is eligible once the due instant has passed", () => {
    expect(
      isAutomationEligible({
        triggerAt: algiers("2026-12-13T10:00:00+01:00"),
        delayMinutes: 1440,
        now,
        lastRunAt: null,
      }),
    ).toBe(true);
  });

  it("is not eligible before the due instant", () => {
    expect(
      isAutomationEligible({
        triggerAt: algiers("2026-12-14T10:00:00+01:00"),
        delayMinutes: 1440,
        now,
        lastRunAt: null,
      }),
    ).toBe(false);
  });

  it("consumes each trigger once: a later watermark excludes it", () => {
    // Due at 10:00; the runner already evaluated at 11:00.
    expect(
      isAutomationEligible({
        triggerAt: algiers("2026-12-13T10:00:00+01:00"),
        delayMinutes: 1440,
        now,
        lastRunAt: algiers("2026-12-14T11:00:00+01:00"),
      }),
    ).toBe(false);
    // A new event due after the watermark stays eligible.
    expect(
      isAutomationEligible({
        triggerAt: algiers("2026-12-14T11:00:00+01:00"),
        delayMinutes: 0,
        now,
        lastRunAt: algiers("2026-12-14T10:00:00+01:00"),
      }),
    ).toBe(true);
  });

  it("bounds the first evaluation with the playbook lookback window", () => {
    expect(
      isAutomationEligible({
        triggerAt: algiers("2026-12-01T10:00:00+01:00"),
        delayMinutes: 0,
        now,
        lastRunAt: null,
        lookbackDays: 7,
      }),
    ).toBe(false);
    expect(
      isAutomationEligible({
        triggerAt: algiers("2026-12-10T10:00:00+01:00"),
        delayMinutes: 0,
        now,
        lastRunAt: null,
        lookbackDays: 7,
      }),
    ).toBe(true);
  });

  it("treats a due instant equal to the watermark as consumed", () => {
    expect(
      isAutomationEligible({
        triggerAt: algiers("2026-12-14T11:00:00+01:00"),
        delayMinutes: 0,
        now,
        lastRunAt: algiers("2026-12-14T11:00:00+01:00"),
      }),
    ).toBe(false);
  });
});

// ── Channel readiness (quiet hours, caps, consent, kill switch) ────────────

describe("automation channel readiness", () => {
  it("refuses every channel while the kill switch is on", () => {
    expect(
      automationChannelBlockedReason({
        channel: "whatsapp_manual",
        snapshot: settingsSnapshot({ killSwitch: true }),
        sendable: 3,
        consentScope: "marketing",
      }),
    ).toBe("kill_switch");
  });

  it("explains manual WhatsApp caps and disabled channels", () => {
    expect(
      automationChannelBlockedReason({
        channel: "whatsapp_manual",
        snapshot: settingsSnapshot(),
        sendable: 3,
        consentScope: "marketing",
      }),
    ).toBeNull();
    expect(
      automationChannelBlockedReason({
        channel: "whatsapp_manual",
        snapshot: settingsSnapshot({ whatsappManualEnabled: false }),
        sendable: 3,
        consentScope: "marketing",
      }),
    ).toBe("whatsapp_disabled");
    expect(
      automationChannelBlockedReason({
        channel: "whatsapp_manual",
        snapshot: settingsSnapshot(),
        sendable: 21,
        consentScope: "marketing",
      }),
    ).toBe("manual_too_many");
  });

  it("checks push configuration", () => {
    expect(
      automationChannelBlockedReason({
        channel: "push",
        snapshot: settingsSnapshot({ pushEnabled: false }),
        sendable: 3,
        consentScope: "marketing",
      }),
    ).toBe("push_disabled");
    expect(
      automationChannelBlockedReason({
        channel: "push",
        snapshot: settingsSnapshot({ pushConfigured: false }),
        sendable: 3,
        consentScope: "marketing",
      }),
    ).toBe("push_not_configured");
    expect(
      automationChannelBlockedReason({
        channel: "push",
        snapshot: settingsSnapshot(),
        sendable: 3,
        consentScope: "marketing",
      }),
    ).toBeNull();
  });

  it("carries the first failed Cloud gate and the mandatory test-to-self", () => {
    const blocked = gates({
      ready: false,
      blockers: ["outside_send_window"],
      gates: [
        { id: "provider", ok: false, reason: "provider_disabled" },
        { id: "template", ok: true, reason: null },
      ],
    });
    expect(
      automationChannelBlockedReason({
        channel: "whatsapp_cloud",
        snapshot: settingsSnapshot(),
        sendable: 3,
        consentScope: "marketing",
        gates: blocked,
      }),
    ).toBe("outside_send_window");
    expect(
      automationChannelBlockedReason({
        channel: "whatsapp_cloud",
        snapshot: settingsSnapshot({ whatsappCloudEnabled: true }),
        sendable: 3,
        consentScope: "marketing",
        gates: gates({ ready: true }),
        testRequired: true,
      }),
    ).toBe("test_required");
    expect(
      automationChannelBlockedReason({
        channel: "whatsapp_cloud",
        snapshot: settingsSnapshot({ whatsappCloudEnabled: true }),
        sendable: 3,
        consentScope: "marketing",
        gates: gates(),
      }),
    ).toBeNull();
  });

  it("refuses a transactional-consent automation (reminders are engine-owned)", () => {
    expect(
      automationChannelBlockedReason({
        channel: "whatsapp_manual",
        snapshot: settingsSnapshot(),
        sendable: 3,
        consentScope: "transactional",
      }),
    ).toBe("consent_scope_unsupported");
  });
});

// ── Preview assembly ───────────────────────────────────────────────────────

describe("automation preview", () => {
  it("returns the server-computed buckets, next/last run and gates", () => {
    const preview = summarizeAutomationPreview(previewInput());

    expect(preview.state).toBe("active");
    expect(preview.runnable).toBe(true);
    expect(preview.blockedReason).toBeNull();
    expect(preview.candidates).toBe(4);
    expect(preview.selected).toBe(4);
    expect(preview.excluded).toEqual({ no_marketing_whatsapp_consent: 1 });
    expect(preview.sendable.whatsapp_manual).toBe(3);
    expect(preview.languageSplit).toEqual({ ar: 2, fr: 1 });
    expect(preview.nextRunAt?.toISOString()).toBe(
      algiers("2026-12-14T12:15:00+01:00").toISOString(),
    );
    expect(preview.lastRunAt).toBeNull();
    expect(preview.gates?.ready).toBe(true);
    expect(preview.cost).toEqual({ known: true, amountDa: 0 });
  });

  it("marks a playbook without a row as not configured", () => {
    const preview = summarizeAutomationPreview(
      previewInput({ automation: null, candidates: 0, summary: null }),
    );
    expect(preview.state).toBe("missing");
    expect(preview.blockedReason).toBe("not_configured");
    expect(preview.nextRunAt).toBeNull();
  });

  it("shows paused as a state, not a channel error", () => {
    const preview = summarizeAutomationPreview(
      previewInput({ automation: automationRow({ status: "paused", nextRunAt: null }) }),
    );
    expect(preview.state).toBe("paused");
    expect(preview.blockedReason).toBe("paused");
    expect(preview.nextRunAt).toBeNull();
  });

  it("refuses news as manual-only even when a row exists", () => {
    const preview = summarizeAutomationPreview(
      previewInput({
        playbook: AUTOMATION_PLAYBOOKS.news,
        automation: automationRow({ kind: "news", channel: "whatsapp_manual" }),
      }),
    );
    expect(preview.runnable).toBe(false);
    expect(preview.blockedReason).toBe("manual_only");
  });

  it("names the kill switch before any audience/cap detail", () => {
    const preview = summarizeAutomationPreview(
      previewInput({ snapshot: settingsSnapshot({ killSwitch: true }) }),
    );
    expect(preview.blockedReason).toBe("kill_switch");
  });

  it("refuses zero sendable with the bucket breakdown intact", () => {
    const preview = summarizeAutomationPreview(
      previewInput({
        summary: summary({
          selected: 2,
          sendable: { push: 0, whatsapp_manual: 0, whatsapp_cloud: 0 },
          excluded: { no_marketing_whatsapp_consent: 2 },
        }),
      }),
    );
    expect(preview.blockedReason).toBe("zero_sendable");
    expect(preview.excluded.no_marketing_whatsapp_consent).toBe(2);
  });

  it("exposes the last runs for the owner detail card", () => {
    const preview = summarizeAutomationPreview(
      previewInput({ recentRuns: [recentRun()] }),
    );
    expect(preview.recentRuns).toHaveLength(1);
    expect(preview.recentRuns[0]?.status).toBe("completed");
  });
});

// ── Message copy from the approved playbook deck ───────────────────────────

describe("automation message copy", () => {
  it("uses the approved AR/FR playbook defaults and plan titles", () => {
    const copy = automationMessageCopy(AUTOMATION_PLAYBOOKS.post_visit_care, {});
    expect(copy.titleAr).toBe("متابعة بعد الزيارة");
    expect(copy.titleFr).toBe("Suivi après visite");
    expect(copy.bodyAr).toContain("شكراً على زيارتك");
    expect(copy.bodyFr).toContain("merci pour votre visite");
    expect(copy.url).toBeNull();
  });

  it("uses the win-back and news defaults", () => {
    expect(
      automationMessageCopy(AUTOMATION_PLAYBOOKS.win_back, {}).bodyAr,
    ).toContain("فاتت مدة الهدية");
    expect(automationMessageCopy(AUTOMATION_PLAYBOOKS.news, {}).bodyFr).toContain(
      "du nouveau chez",
    );
  });

  it("lets the stored config override copy, url and template values", () => {
    const copy = automationMessageCopy(AUTOMATION_PLAYBOOKS.win_back, {
      titleAr: "رجوع",
      titleFr: "Retour",
      bodyAr: "سلام {name}",
      bodyFr: "Bonjour {name}",
      url: "/ar/claim",
      templateValues: { code: "X1" },
    });
    expect(copy.titleAr).toBe("رجوع");
    expect(copy.titleFr).toBe("Retour");
    expect(copy.bodyAr).toBe("سلام {name}");
    expect(copy.bodyFr).toBe("Bonjour {name}");
    expect(copy.url).toBe("/ar/claim");
    expect(copy.templateValues).toEqual({ code: "X1" });
  });

  it("clamps cost/spend config to honest integers", () => {
    expect(automationSettingsFromConfig({})).toEqual({
      costEstimate: 0,
      spendCapDa: null,
      templateValues: null,
    });
    expect(
      automationSettingsFromConfig({
        costEstimate: -5,
        spendCapDa: 1200,
        templateValues: { shop: "x" },
      }),
    ).toEqual({ costEstimate: 0, spendCapDa: 1200, templateValues: { shop: "x" } });
    expect(automationSettingsFromConfig({ costEstimate: 12.9 }).costEstimate).toBe(12);
  });
});

// ---------------------------------------------------------------------------
// Database integration: the runner on the isolated test database
// ---------------------------------------------------------------------------
// Mirrors tests/staff-db.test.ts: only an isolated test/e2e/ci database is
// accepted (TEST_DATABASE_URL / E2E_DATABASE_URL / .env.test), the suite skips
// cleanly without one, every row it creates is prefixed E15TEST and deleted in
// afterEach, and no provider is ever called (the runner only plans deliveries).
// ---------------------------------------------------------------------------

function readDotEnvTest(): Record<string, string> {
  if (!existsSync(".env.test")) return {};
  const values: Record<string, string> = {};
  for (const line of readFileSync(".env.test", "utf8").split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.+)$/.exec(line.trim());
    if (match?.[1] && match[2]) values[match[1]] = match[2];
  }
  return values;
}

const fileEnv = readDotEnvTest();

function resolveTestDatabaseUrl(): string | null {
  const candidates = [
    process.env.E2E_DATABASE_URL,
    process.env.TEST_DATABASE_URL,
    fileEnv.TEST_DATABASE_URL,
    fileEnv.E2E_DATABASE_URL,
  ];
  const url = candidates.find((candidate) => candidate && candidate.length > 0);
  if (!url) return null;
  return /test|e2e|ci/i.test(url) ? url : null;
}

const databaseUrl = resolveTestDatabaseUrl();
let testDatabaseAvailable = false;
if (databaseUrl) {
  const probe = new Client({ connectionString: databaseUrl, statement_timeout: 10_000 });
  try {
    await probe.connect();
    const result = await probe.query<{ schema: boolean }>(
      `SELECT to_regclass('public.automations') IS NOT NULL
          AND to_regclass('public.automation_runs') IS NOT NULL
          AND to_regclass('public.message_deliveries') IS NOT NULL
          AND to_regclass('public.campaigns') IS NOT NULL
          AND to_regclass('public.customers') IS NOT NULL
          AND to_regclass('public.vouchers') IS NOT NULL
          AND to_regclass('public.settings') IS NOT NULL AS schema`,
    );
    testDatabaseAvailable = result.rows[0]?.schema === true;
  } catch {
    testDatabaseAvailable = false;
  } finally {
    await probe.end().catch(() => undefined);
  }
}

assertIntegrationDatabaseAvailable(
  "automation runner on the isolated test database",
  testDatabaseAvailable,
);
const dbSuite = testDatabaseAvailable ? describe : describe.skip;

type CampaignRow = Record<string, unknown>;

dbSuite("automation runner on the isolated test database", { timeout: 30000 }, () => {
  // A fixed instant well before the seeded fixtures: the shared test DB may hold
  // cards/vouchers from other suites, and a past watermark keeps them out of the
  // candidate window without touching anyone else's rows.
  const NOW = new Date("2026-11-15T12:00:00+01:00");
  const NIGHT = new Date("2026-11-15T22:00:00+01:00");
  const later = (minutes: number): Date => new Date(NOW.getTime() + minutes * 60_000);
  const phoneBase = 10_000_000 + Math.floor(Math.random() * 80_000_000);
  let phoneCounter = 0;

  const created = {
    automations: [] as string[],
    customers: [] as string[],
    campaigns: [] as string[],
  };
  let client: Client;

  const phone = (): string => `+2135${String(phoneBase + phoneCounter++).slice(-8)}`;

  async function insertCustomer(
    options: {
      marketing?: boolean;
      isTest?: boolean;
      deletedAt?: Date | null;
    } = {},
  ): Promise<{ id: string; phone: string }> {
    const customerPhone = phone();
    const inserted = await getWriteDb()
      .insert(customers)
      .values({
        publicToken: `E15TEST${randomUUID().replace(/-/g, "").slice(0, 20)}`,
        phone: customerPhone,
        referralCode: `E15${randomUUID().replace(/-/g, "").slice(0, 10)}`,
        name: "E15TEST customer",
        locale: "ar",
        marketingWhatsappOptIn: options.marketing ?? true,
        marketingPushOptIn: false,
        marketingConsentAt:
          options.marketing === false ? null : new Date("2026-11-01T10:00:00+01:00"),
        marketingConsentSource: options.marketing === false ? null : "counter",
        isTest: options.isTest ?? false,
        deletedAt: options.deletedAt ?? null,
      })
      .returning({ id: customers.id });
    const id = inserted[0]?.id;
    if (!id) throw new Error("customer_not_inserted");
    created.customers.push(id);
    return { id, phone: customerPhone };
  }

  async function insertUsedVoucher(customerId: string, usedAt: Date): Promise<string> {
    const issuedAt = new Date(usedAt.getTime() - 60 * 60 * 1000);
    const expiresAt = new Date(usedAt.getTime() + 47 * 60 * 60 * 1000);
    const inserted = await getWriteDb()
      .insert(vouchers)
      .values({
        code: `E15TEST${randomUUID().replace(/-/g, "").slice(0, 16)}`,
        customerId,
        kind: "visitor",
        titleAr: "هدية",
        titleFr: "Cadeau",
        descriptionAr: "—",
        descriptionFr: "—",
        issuedAt,
        expiresAt,
        usedAt,
      })
      .returning({ id: vouchers.id });
    const id = inserted[0]?.id;
    if (!id) throw new Error("voucher_not_inserted");
    return id;
  }

  async function insertExpiredVoucher(customerId: string, expiresAt: Date): Promise<string> {
    const issuedAt = new Date(expiresAt.getTime() - 48 * 60 * 60 * 1000);
    const inserted = await getWriteDb()
      .insert(vouchers)
      .values({
        code: `E15TEST${randomUUID().replace(/-/g, "").slice(0, 16)}`,
        customerId,
        kind: "visitor",
        titleAr: "هدية",
        titleFr: "Cadeau",
        descriptionAr: "—",
        descriptionFr: "—",
        issuedAt,
        expiresAt,
        usedAt: null,
      })
      .returning({ id: vouchers.id });
    const id = inserted[0]?.id;
    if (!id) throw new Error("voucher_not_inserted");
    return id;
  }

  async function insertAutomation(
    kind: "post_visit_care" | "win_back",
    options: {
      status?: string;
      channel?: "push" | "whatsapp_manual" | "whatsapp_cloud";
      delayMinutes?: number;
      nextRunAt?: Date | null;
      lastRunAt?: Date | null;
    } = {},
  ): Promise<string> {
    const inserted = await getWriteDb()
      .insert(automations)
      .values({
        name: `E15TEST ${kind} ${randomUUID().replace(/-/g, "").slice(0, 8)}`,
        kind,
        status: options.status ?? "active",
        consentScope: "marketing",
        channel: options.channel ?? "whatsapp_manual",
        delayMinutes: options.delayMinutes ?? (kind === "post_visit_care" ? 1440 : 0),
        config: {},
        nextRunAt: options.nextRunAt === undefined ? NOW : options.nextRunAt,
        lastRunAt: options.lastRunAt ?? null,
      })
      .returning({ id: automations.id });
    const id = inserted[0]?.id;
    if (!id) throw new Error("automation_not_inserted");
    created.automations.push(id);
    return id;
  }

  async function enablePlaybook(
    key: "post_visit_care" | "win_back",
  ): Promise<{ id: string; result: Awaited<ReturnType<typeof setAutomationEnabled>> }> {
    const result = await setAutomationEnabled(key, true, { now: NOW });
    if (!result.ok) throw new Error(`enable_failed:${result.error}`);
    created.automations.push(result.automation.id);
    return { id: result.automation.id, result };
  }

  async function automationCampaigns(automationId: string): Promise<CampaignRow[]> {
    const result = await getReadDb().execute(sql`
      SELECT id, type, status, channel, total, audience
      FROM campaigns
      WHERE audience->'automation'->>'automationId' = ${automationId}
      ORDER BY created_at ASC
    `);
    return result.rows as CampaignRow[];
  }

  async function deliveriesFor(campaignId: string): Promise<Record<string, unknown>[]> {
    const result = await getReadDb().execute(sql`
      SELECT customer_id, channel, status, phone, meta, idempotency_key, automation_run_id
      FROM message_deliveries
      WHERE campaign_id = ${campaignId}::uuid
      ORDER BY created_at ASC
    `);
    return result.rows as Record<string, unknown>[];
  }

  async function runsFor(automationId: string): Promise<Record<string, unknown>[]> {
    const result = await getReadDb().execute(sql`
      SELECT id, status, total, sent, failed, skipped, error, trigger_source
      FROM automation_runs
      WHERE automation_id = ${automationId}::uuid
      ORDER BY started_at ASC
    `);
    return result.rows as Record<string, unknown>[];
  }

  async function automationRow(automationId: string): Promise<Record<string, unknown>> {
    const result = await getReadDb().execute(sql`
      SELECT status, last_run_at, next_run_at, delay_minutes
      FROM automations WHERE id = ${automationId}::uuid LIMIT 1
    `);
    return (result.rows[0] ?? {}) as Record<string, unknown>;
  }

  async function insertPriorMarketingDelivery(
    customerId: string,
    customerPhone: string,
    sentAt: Date,
  ): Promise<void> {
    const inserted = await getWriteDb()
      .insert(campaigns)
      .values({
        titleAr: "E15TEST سابق",
        titleFr: "E15TEST précédent",
        bodyAr: "سابق",
        bodyFr: "précédent",
        segment: "all",
        status: "completed",
        channel: "whatsapp_manual",
        type: "campaign",
      })
      .returning({ id: campaigns.id });
    const campaignId = inserted[0]?.id;
    if (!campaignId) throw new Error("campaign_not_inserted");
    created.campaigns.push(campaignId);
    await getWriteDb()
      .insert(messageDeliveries)
      .values({
        campaignId,
        customerId,
        channel: "whatsapp_manual",
        phone: customerPhone,
        status: "sent",
        sentAt,
        idempotencyKey: `E15TEST:${randomUUID()}`,
        meta: { manual: true },
      });
  }

  async function cleanupFixtures(): Promise<void> {
    const db = getWriteDb();
    if (created.automations.length > 0) {
      for (const id of created.automations) {
        await db.execute(sql`
          DELETE FROM campaigns WHERE audience->'automation'->>'automationId' = ${id}
        `);
      }
      await db.delete(automationRuns).where(inArray(automationRuns.automationId, created.automations));
      await db.delete(automations).where(inArray(automations.id, created.automations));
      await db.delete(auditLog).where(inArray(auditLog.entityId, created.automations));
    }
    if (created.campaigns.length > 0) {
      await db.delete(campaigns).where(inArray(campaigns.id, created.campaigns));
    }
    if (created.customers.length > 0) {
      await db.delete(customers).where(inArray(customers.id, created.customers));
    }
    created.automations.length = 0;
    created.customers.length = 0;
    created.campaigns.length = 0;
  }

  beforeAll(async () => {
    if (!databaseUrl) throw new Error("test database unavailable");
    process.env.DATABASE_URL = databaseUrl;
    process.env.SESSION_SECRET =
      fileEnv.SESSION_SECRET ?? "E15-test-session-secret-0123456789abcdef";
    client = new Client({ connectionString: databaseUrl, statement_timeout: 20_000 });
    await client.connect();

    // Leftovers from an interrupted earlier run of this suite.
    const staleAutomations = await client.query<{ id: string }>(
      `SELECT id FROM automations WHERE name LIKE 'E15TEST%'`,
    );
    for (const row of staleAutomations.rows) {
      await client.query(
        `DELETE FROM message_deliveries WHERE automation_run_id IN
           (SELECT id FROM automation_runs WHERE automation_id = $1)`,
        [row.id],
      );
      await client.query(
        `DELETE FROM campaigns WHERE audience->'automation'->>'automationId' = $1`,
        [row.id],
      );
      await client.query(`DELETE FROM automation_runs WHERE automation_id = $1`, [row.id]);
      await client.query(`DELETE FROM automations WHERE id = $1`, [row.id]);
    }
    await client.query(`DELETE FROM customers WHERE name LIKE 'E15TEST%'`);
  });

  afterEach(async () => {
    await cleanupFixtures();
  });

  afterAll(async () => {
    await closeWriteDb();
    await client.end().catch(() => undefined);
  });

  it("creates one playbook row on first enable and pauses it cleanly", async () => {
    const first = await setAutomationEnabled("post_visit_care", true, { now: NOW });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    created.automations.push(first.automation.id);
    expect(first.created).toBe(true);
    expect(first.automation.status).toBe("active");
    expect(first.automation.nextRunAt?.toISOString()).toBe(
      new Date("2026-11-15T12:15:00+01:00").toISOString(),
    );

    const second = await setAutomationEnabled("post_visit_care", true, { now: NOW });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.created).toBe(false);
    expect(second.automation.id).toBe(first.automation.id);

    const paused = await setAutomationEnabled("post_visit_care", false, { now: NOW });
    expect(paused.ok).toBe(true);
    if (!paused.ok) return;
    expect(paused.automation.status).toBe("paused");
    expect(paused.automation.nextRunAt).toBeNull();

    await expect(setAutomationEnabled("reminder", true)).resolves.toMatchObject({
      ok: false,
      error: "read_only",
    });
    await expect(setAutomationEnabled("news", true)).resolves.toMatchObject({
      ok: false,
      error: "manual_only",
    });
  });

  it("previews eligible/consented counts and writes no rows", async () => {
    const { id } = await enablePlaybook("post_visit_care");
    const usedAt = new Date(NOW.getTime() - 25 * 60 * 60 * 1000);

    const consented = await insertCustomer();
    await insertUsedVoucher(consented.id, usedAt);
    const noConsent = await insertCustomer({ marketing: false });
    await insertUsedVoucher(noConsent.id, usedAt);
    const testCustomer = await insertCustomer({ isTest: true });
    await insertUsedVoucher(testCustomer.id, usedAt);
    const deleted = await insertCustomer({ deletedAt: new Date(NOW.getTime() - 86_400_000) });
    await insertUsedVoucher(deleted.id, usedAt);
    const notDueYet = await insertCustomer();
    await insertUsedVoucher(notDueYet.id, new Date(NOW.getTime() - 60 * 60 * 1000));

    const preview = await previewAutomation("post_visit_care", { now: NOW });
    expect(preview).not.toBeNull();
    if (!preview) return;
    expect(preview.candidates).toBe(4);
    expect(preview.sendable.whatsapp_manual).toBe(1);
    expect(preview.excluded.deleted).toBe(1);
    expect(preview.excluded.test).toBe(1);
    expect(preview.excluded.no_marketing_whatsapp_consent).toBe(1);
    expect(preview.blockedReason).toBeNull();
    expect(preview.nextRunAt?.toISOString()).toBe(
      new Date("2026-11-15T12:15:00+01:00").toISOString(),
    );

    // Preview is read-only: no campaign, delivery or run row.
    expect(await automationCampaigns(id)).toHaveLength(0);
    expect(await runsFor(id)).toHaveLength(0);
  });

  it("plans one manual campaign, consumes the event, and never duplicates it", async () => {
    const id = await insertAutomation("post_visit_care");
    const customer = await insertCustomer();
    await insertUsedVoucher(customer.id, new Date(NOW.getTime() - 25 * 60 * 60 * 1000));

    const tick = await runDueAutomations(NOW);
    expect(tick.ok).toBe(true);

    const campaignRows = await automationCampaigns(id);
    expect(campaignRows).toHaveLength(1);
    const campaign = campaignRows[0]!;
    expect(campaign.type).toBe("automation");
    expect(campaign.status).toBe("sending");
    expect(campaign.channel).toBe("whatsapp_manual");
    expect(Number(campaign.total)).toBe(1);

    const deliveries = await deliveriesFor(String(campaign.id));
    expect(deliveries).toHaveLength(1);
    const delivery = deliveries[0]!;
    expect(delivery.customer_id).toBe(customer.id);
    expect(delivery.status).toBe("queued");
    expect(String(delivery.phone)).toBe(customer.phone);
    expect(String(delivery.automation_run_id)).not.toBe("");
    const meta = delivery.meta as Record<string, unknown>;
    expect(String(meta.href)).toMatch(/^https:\/\/wa\.me\//);
    expect(String(meta.bodyText)).toContain("STOP");

    const runs = await runsFor(id);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.status).toBe("running");
    expect(Number(runs[0]?.total)).toBe(1);

    const row = await automationRow(id);
    expect(new Date(String(row.last_run_at)).toISOString()).toBe(NOW.toISOString());
    expect(new Date(String(row.next_run_at)).toISOString()).toBe(later(15).toISOString());

    // The same tick again (duplicated cron) and the next evaluation both no-op.
    await runDueAutomations(later(1));
    expect(await automationCampaigns(id)).toHaveLength(1);
    await runDueAutomations(later(16));
    expect(await automationCampaigns(id)).toHaveLength(1);
    expect(await runsFor(id)).toHaveLength(1);
  });

  it("excludes frequency-capped/consent/test/deleted customers and records the skip", async () => {
    const automationId = await insertAutomation("win_back");
    const expiredAt = new Date(NOW.getTime() - 60 * 60 * 1000);

    const capped = await insertCustomer();
    await insertExpiredVoucher(capped.id, expiredAt);
    await insertPriorMarketingDelivery(
      capped.id,
      capped.phone,
      new Date(NOW.getTime() - 2 * 24 * 60 * 60 * 1000),
    );
    const noConsent = await insertCustomer({ marketing: false });
    await insertExpiredVoucher(noConsent.id, expiredAt);
    const testCustomer = await insertCustomer({ isTest: true });
    await insertExpiredVoucher(testCustomer.id, expiredAt);
    const deleted = await insertCustomer({ deletedAt: new Date(NOW.getTime() - 3_600_000) });
    await insertExpiredVoucher(deleted.id, expiredAt);
    const sendable = await insertCustomer();
    await insertExpiredVoucher(sendable.id, expiredAt);

    await runDueAutomations(NOW);

    const campaignRows = await automationCampaigns(automationId);
    expect(campaignRows).toHaveLength(1);
    const deliveries = await deliveriesFor(String(campaignRows[0]!.id));
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]?.customer_id).toBe(sendable.id);

    const runs = await runsFor(automationId);
    expect(runs).toHaveLength(1);
    expect(Number(runs[0]?.total)).toBe(1);
    // capped + no marketing consent + test + deleted are all skipped buckets.
    expect(Number(runs[0]?.skipped)).toBe(4);
  });

  it("win-back skips customers who already came back or were recorded", async () => {
    const automationId = await insertAutomation("win_back");
    const expiredAt = new Date(NOW.getTime() - 60 * 60 * 1000);

    const returned = await insertCustomer();
    const returnedVoucher = await insertExpiredVoucher(returned.id, expiredAt);
    await getWriteDb()
      .insert(outcomes)
      .values({
        customerId: returned.id,
        voucherId: returnedVoucher,
        kind: "returned",
        createdAt: new Date(expiredAt.getTime() + 10 * 60 * 1000),
      });

    const bought = await insertCustomer();
    await insertExpiredVoucher(bought.id, expiredAt);
    await getWriteDb()
      .insert(outcomes)
      .values({
        customerId: bought.id,
        kind: "bought",
        createdAt: new Date(expiredAt.getTime() + 20 * 60 * 1000),
      });

    const eligible = await insertCustomer();
    await insertExpiredVoucher(eligible.id, expiredAt);

    await runDueAutomations(NOW);

    const campaignRows = await automationCampaigns(automationId);
    expect(campaignRows).toHaveLength(1);
    const deliveries = await deliveriesFor(String(campaignRows[0]!.id));
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]?.customer_id).toBe(eligible.id);
  });

  it("defers outside the send window and stops on the kill switch", async () => {
    const automationId = await insertAutomation("win_back", { nextRunAt: NIGHT });
    await insertCustomer();
    const nightTick = await runDueAutomations(NIGHT);
    expect(nightTick.deferred).toBe(1);
    expect(await automationCampaigns(automationId)).toHaveLength(0);

    await getWriteDb().update(automations).set({ nextRunAt: NOW }).where(
      inArray(automations.id, [automationId]),
    );
    await getWriteDb().update(settings).set({ messagingKillSwitch: true }).where(
      inArray(settings.id, [1]),
    );
    try {
      const blocked = await runDueAutomations(NOW);
      expect(blocked.blocked).toBeGreaterThanOrEqual(1);
      expect(await automationCampaigns(automationId)).toHaveLength(0);
    } finally {
      await getWriteDb().update(settings).set({ messagingKillSwitch: false }).where(
        inArray(settings.id, [1]),
      );
    }
  });

  it("never evaluates a paused playbook", async () => {
    const automationId = await insertAutomation("win_back", { status: "paused" });
    await insertCustomer();
    await runDueAutomations(NOW);
    expect(await automationCampaigns(automationId)).toHaveLength(0);
    expect(await runsFor(automationId)).toHaveLength(0);
  });

  it("keeps a duplicated concurrent cron tick to one run and one delivery", async () => {
    const automationId = await insertAutomation("post_visit_care");
    const usedAt = new Date(NOW.getTime() - 25 * 60 * 60 * 1000);
    const firstCustomer = await insertCustomer();
    await insertUsedVoucher(firstCustomer.id, usedAt);
    const secondCustomer = await insertCustomer();
    await insertUsedVoucher(secondCustomer.id, usedAt);

    const [first, second] = await Promise.all([
      runDueAutomations(NOW),
      runDueAutomations(NOW),
    ]);
    expect(first.ok && second.ok).toBe(true);

    const campaignRows = await automationCampaigns(automationId);
    expect(campaignRows).toHaveLength(1);
    const deliveries = await deliveriesFor(String(campaignRows[0]!.id));
    // Two trigger events (one per customer), one delivery each, never doubled.
    expect(deliveries).toHaveLength(2);
    expect(await runsFor(automationId)).toHaveLength(1);
  });

  it("test-to-self renders a manual task without creating campaign rows", async () => {
    const automationId = await insertAutomation("win_back", { status: "active" });
    const result = await testAutomationSend("win_back", { now: NOW });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.whatsappHref).toMatch(/^https:\/\/wa\.me\//);
    expect(result.providerStatus).toBe("owner_pending");
    expect(result.locale).toBe("ar");
    expect(await automationCampaigns(automationId)).toHaveLength(0);
    expect(await runsFor(automationId)).toHaveLength(0);
  });
});

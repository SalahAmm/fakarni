import "server-only";

import { sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { getWriteDb } from "@/lib/db/write";
import { shopPath } from "@/lib/domain/urls";
import { isQuietHour, localHour, localDateKey } from "@/lib/domain/time";
import { sendPush } from "@/lib/push/webpush";
import type { FinishedCampaign } from "@/lib/notifications/messaging/worker";

/**
 * Owner/staff notifications (ADR 0009 §Owner notifications).
 *
 * Targets `staff_push_subscriptions` only (never a customer device), respects
 * quiet 21:00–09:00 (the manual digest goes out at 09:00), shows counts and a
 * lane word only — never a customer name or phone — and clicks stay inside the
 * shop app. Delivery is never claimed: push acceptance is the ceiling.
 */

export type StaffNotifyKind =
  "manual_digest" | "campaign_completed" | "campaign_failed" | "campaign_blocked" | "kill_switch";

export type StaffPushSender = typeof sendPush;

export type StaffNotifyDeps = {
  sendPushImpl?: StaffPushSender;
  now?: Date;
};

export type StaffNotifyResult = {
  sent: number;
  skipped:
    | "quiet_hours"
    | "no_staff_subscriptions"
    | "push_not_configured"
    | "deduped"
    | "nothing_to_send"
    | null;
};

type LocalizedText = { ar: string; fr: string };

const COPY = {
  digestTitle: { ar: "عندك مهمة واتساب يدوية", fr: "Tâches WhatsApp manuelles" },
  digestBody: {
    ar: "واحدة واحدة. حلّ الرسائل وكمّل المتابعة.",
    fr: "Une par une. Ouvrez Messages pour continuer.",
  },
  completedTitle: { ar: "حملة كملت", fr: "Campagne terminée" },
  completedBody: {
    ar: "مقبول {sent}، فشل {failed}، من {total}.",
    fr: "Acceptés {sent}, échecs {failed}, sur {total}.",
  },
  failedTitle: { ar: "حملة ما كملتش", fr: "Campagne interrompue" },
  blockedTitle: { ar: "حملة ما بداتش", fr: "Campagne bloquée" },
  blockedBody: { ar: "السبب: {reason}.", fr: "Raison : {reason}." },
  killOnTitle: { ar: "الرسائل موقوفة", fr: "Envois arrêtés" },
  killOnBody: { ar: "كلشي الجاي توقف.", fr: "Tout ce qui suit est arrêté." },
  killOffTitle: { ar: "الرسائل رجعت", fr: "Envois réactivés" },
  killOffBody: { ar: "تنجم تبعث من جديد.", fr: "Vous pouvez reprendre les envois." },
} satisfies Record<string, LocalizedText>;

/** Short owner-facing reason labels for the block notification. */
export const BLOCK_REASON_COPY: Record<string, LocalizedText> = {
  provider_disabled: { ar: "واتساب الرسمي ماشي مفعّل", fr: "WhatsApp Cloud désactivé" },
  provider_not_configured: { ar: "إعداد واتساب ناقص", fr: "Configuration WhatsApp incomplète" },
  webhook_not_configured: { ar: "تأكيد التوصيل ناقص", fr: "Confirmation de livraison absente" },
  template_missing: { ar: "ما كانش قالب", fr: "Aucun modèle" },
  template_not_approved: { ar: "القالب ماشي مقبول", fr: "Modèle non approuvé" },
  template_variables_missing: { ar: "متغيرات القالب ناقصة", fr: "Variables du modèle manquantes" },
  template_category_mismatch: { ar: "فئة القالب ماشي مناسبة", fr: "Catégorie du modèle inadaptée" },
  marketing_consent_missing: { ar: "بلا رضا الخبار", fr: "Sans accord nouveautés" },
  spend_cap_unset: { ar: "سقف الصرف ماشي محدّد", fr: "Plafond de dépense non défini" },
  cost_unknown: { ar: "التقدير ماشي معروف", fr: "Coût non connu" },
  spend_cap_exceeded: { ar: "وصلنا سقف الصرف", fr: "Plafond de dépense atteint" },
  manual_too_many: { ar: "فوق 20، لازم واتساب رسمي", fr: "Au-delà de 20, WhatsApp Cloud requis" },
  zero_sendable: { ar: "ما كان حتى واحد يوصل", fr: "Aucun destinataire joignable" },
  daily_cap: { ar: "وصلنا سقف اليوم", fr: "Plafond quotidien atteint" },
};

function render(
  text: LocalizedText,
  locale: "ar" | "fr",
  values: Record<string, string | number> = {},
): string {
  const template = text[locale];
  return template.replace(/\{([a-z_]+)\}/g, (match, key: string) =>
    values[key] === undefined ? match : String(values[key]),
  );
}

type StaffTarget = {
  staffId: string;
  subscriptionId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  locale: "ar" | "fr";
};

async function loadStaffTargets(): Promise<StaffTarget[]> {
  const result = await getReadDb().execute(sql`
    SELECT s.id AS staff_id, s.locale, p.id AS subscription_id, p.endpoint, p.p256dh, p.auth
    FROM staff_push_subscriptions p
    JOIN staff s ON s.id = p.staff_id
    WHERE p.revoked_at IS NULL
      AND s.active = true
      AND s.deleted_at IS NULL
  `);
  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    staffId: String(row.staff_id),
    subscriptionId: String(row.subscription_id),
    endpoint: String(row.endpoint),
    p256dh: String(row.p256dh),
    auth: String(row.auth),
    locale: row.locale === "fr" ? "fr" : "ar",
  }));
}

async function alreadyNotified(key: string): Promise<boolean> {
  const result = await getReadDb().execute(sql`
    SELECT 1 FROM events
    WHERE type = 'staff_notification' AND meta->>'key' = ${key}
    LIMIT 1
  `);
  return result.rows.length > 0;
}

async function recordNotified(key: string, kind: StaffNotifyKind): Promise<void> {
  await getWriteDb().execute(sql`
    INSERT INTO events (type, meta) VALUES ('staff_notification', ${JSON.stringify({
      key,
      kind,
    })}::jsonb)
  `);
}

/**
 * Sends one owner notification to every active staff device.
 *
 * Quiet hours are a hard block (skip, never defer into a fake send); the
 * dedupe key makes a repeated cron tick unable to notify twice.
 */
export async function sendStaffNotification(
  input: {
    kind: StaffNotifyKind;
    title: LocalizedText;
    body: LocalizedText;
    url: string;
    /** Stable key for once-only notifications (completion/digest/kill). */
    dedupeKey?: string | null;
    /** 09:00 digest is allowed by construction; other callers stay quiet. */
    ignoreQuietHours?: boolean;
    values?: Record<string, string | number>;
  },
  deps: StaffNotifyDeps = {},
): Promise<StaffNotifyResult> {
  const now = deps.now ?? new Date();
  if (input.dedupeKey && (await alreadyNotified(input.dedupeKey))) {
    return { sent: 0, skipped: "deduped" };
  }

  const quiet = await quietHours();
  if (!input.ignoreQuietHours && isQuietHour(now, quiet.start, quiet.end)) {
    return { sent: 0, skipped: "quiet_hours" };
  }

  const targets = await loadStaffTargets();
  if (targets.length === 0) return { sent: 0, skipped: "no_staff_subscriptions" };

  const sendImpl = deps.sendPushImpl ?? sendPush;

  let sent = 0;
  for (const target of targets) {
    const result = await sendImpl(
      { endpoint: target.endpoint, p256dh: target.p256dh, auth: target.auth },
      {
        title: render(input.title, target.locale, input.values),
        body: render(input.body, target.locale, input.values),
        url: input.url,
        tag: `fakarni-staff-${input.kind}`,
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-72.png",
      },
    );
    if (result.ok) {
      sent += 1;
      await getWriteDb().execute(sql`
        UPDATE staff_push_subscriptions SET last_success_at = now(), failure_count = 0
        WHERE id = ${target.subscriptionId}::uuid
      `);
      continue;
    }
    if (result.gone) {
      await getWriteDb().execute(sql`
        DELETE FROM staff_push_subscriptions WHERE id = ${target.subscriptionId}::uuid
      `);
      continue;
    }
    await getWriteDb().execute(sql`
      UPDATE staff_push_subscriptions
      SET last_failure_at = now(), failure_count = failure_count + 1
      WHERE id = ${target.subscriptionId}::uuid
    `);
  }

  if (sent > 0 && input.dedupeKey) {
    await recordNotified(input.dedupeKey, input.kind);
  }
  return { sent, skipped: sent > 0 ? null : "push_not_configured" };
}

async function quietHours(): Promise<{ start: number; end: number }> {
  const result = await getReadDb().execute(sql`
    SELECT quiet_start, quiet_end FROM settings WHERE id = 1
  `);
  const row = (result.rows[0] ?? {}) as Record<string, unknown>;
  const start = Number(row.quiet_start ?? 21);
  const end = Number(row.quiet_end ?? 9);
  return { start: Number.isFinite(start) ? start : 21, end: Number.isFinite(end) ? end : 9 };
}

/**
 * The 09:00 manual-queue digest: only when at least one manual task is waiting.
 * Deduped per Algiers day so a retried cron tick cannot double-notify.
 */
export async function maybeSendManualQueueDigest(
  options: { now?: Date; force?: boolean } = {},
  deps: StaffNotifyDeps = {},
): Promise<StaffNotifyResult> {
  const now = options.now ?? new Date();
  const hour = localHour(now);
  if (!options.force && hour !== 9) return { sent: 0, skipped: "nothing_to_send" };

  const result = await getReadDb().execute(sql`
    SELECT count(*)::int AS pending
    FROM message_deliveries d
    JOIN campaigns c ON c.id = d.campaign_id
    WHERE d.channel = 'whatsapp_manual'
      AND d.status IN ('queued', 'claimed')
      AND c.status = 'sending'
  `);
  const pending = Number((result.rows[0] as Record<string, unknown> | undefined)?.pending ?? 0);
  if (pending <= 0) return { sent: 0, skipped: "nothing_to_send" };

  return sendStaffNotification(
    {
      kind: "manual_digest",
      title: COPY.digestTitle,
      body: COPY.digestBody,
      url: shopPath("messages"),
      dedupeKey: `digest:${localDateKey(now)}`,
      ignoreQuietHours: false,
      values: { n: pending },
    },
    { ...deps, now },
  );
}

/** Campaign finished: counts only, no names or phones on the lock screen. */
export async function notifyCampaignFinished(
  finished: FinishedCampaign[],
  options: { now?: Date } = {},
  deps: StaffNotifyDeps = {},
): Promise<StaffNotifyResult> {
  if (finished.length === 0) return { sent: 0, skipped: "nothing_to_send" };
  const first = finished[0]!;
  const totals = finished.reduce(
    (sum, campaign) => ({
      sent: sum.sent + campaign.sent,
      failed: sum.failed + campaign.failed,
      total: sum.total + campaign.total,
    }),
    { sent: 0, failed: 0, total: 0 },
  );
  const extra = finished.length > 1 ? ` +${finished.length - 1}` : "";
  return sendStaffNotification(
    {
      kind: "campaign_completed",
      title: { ...COPY.completedTitle, ar: `${COPY.completedTitle.ar}: ${first.titleAr}${extra}` },
      body: COPY.completedBody,
      url: shopPath(`messages/${first.campaignId}`),
      dedupeKey: `campaign-completed:${first.campaignId}`,
      values: totals,
    },
    { ...deps, now: options.now },
  );
}

/** A scheduled campaign stopped before its window by a blocking gate. */
export async function notifyCampaignBlocked(
  input: {
    campaignId: string;
    titleAr: string;
    titleFr: string;
    reason: string;
    now?: Date;
  },
  deps: StaffNotifyDeps = {},
): Promise<StaffNotifyResult> {
  const reason = BLOCK_REASON_COPY[input.reason];
  const reasonText = reason ?? {
    ar: input.reason,
    fr: input.reason,
  };
  return sendStaffNotification(
    {
      kind: "campaign_blocked",
      title: { ...COPY.blockedTitle, ar: `${COPY.blockedTitle.ar}: ${input.titleAr}` },
      body: {
        ar: render(COPY.blockedBody, "ar", { reason: reasonText.ar }),
        fr: render(COPY.blockedBody, "fr", { reason: reasonText.fr }),
      },
      url: shopPath(`messages/${input.campaignId}`),
      dedupeKey: `campaign-blocked:${input.campaignId}:${input.reason}`,
      values: { reason: reasonText.ar },
    },
    { ...deps, now: input.now },
  );
}

/** Kill switch flip is owner-critical: still quiet at night, no names. */
export async function notifyKillSwitchFlip(
  enabled: boolean,
  options: { now?: Date } = {},
  deps: StaffNotifyDeps = {},
): Promise<StaffNotifyResult> {
  const now = options.now ?? new Date();
  return sendStaffNotification(
    {
      kind: "kill_switch",
      title: enabled ? COPY.killOnTitle : COPY.killOffTitle,
      body: enabled ? COPY.killOnBody : COPY.killOffBody,
      url: shopPath("messages"),
      dedupeKey: `kill-switch:${enabled ? "on" : "off"}:${localDateKey(now)}`,
    },
    { ...deps, now },
  );
}

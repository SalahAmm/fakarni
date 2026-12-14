import "server-only";

import type { ReminderChannelId, ReminderKind } from "@/lib/domain/reminders";

/**
 * One channel send attempt, as the engine sees it.
 *
 * The result is deliberately narrower than a delivery: `sent` means the
 * provider (or the push service) accepted the message; `queued` means an owner
 * task exists but nothing has reached the customer; `skipped` means the channel
 * refused the work for a gate reason; `failed` means the attempt errored and
 * may be retried when `retryable` is true.
 */
export type ChannelSendResult = {
  status: "sent" | "queued" | "skipped" | "failed";
  /** Only meaningful for failures: whether the engine may retry. */
  retryable?: boolean;
  /** Push: the `notifications` row. */
  notificationId?: string | null;
  /** WhatsApp: the `whatsapp_outbox` row. */
  outboxId?: string | null;
  providerMessageId?: string | null;
  providerStatus?: string | null;
  providerStatusAt?: Date | null;
  /** Short machine reason for skipped/failed, stored on the delivery. */
  reason?: string | null;
  /** Provider error text, stored on the delivery. */
  error?: string | null;
  meta?: Record<string, unknown>;
};

export type ChannelBaseInput = {
  planId: string;
  planSubjectKey: string;
  kind: ReminderKind;
  customerId: string;
};

export type PushChannelInput = ChannelBaseInput & {
  titleAr: string;
  titleFr: string;
  bodyAr: string;
  bodyFr: string;
  url: string;
};

export type ManualWhatsappInput = ChannelBaseInput & {
  bodyText: string;
  /** Consent snapshot written with the outbox row. */
  consentAt: Date;
  consentVersion: number;
  templateLang: "ar" | "fr";
  meta?: Record<string, unknown>;
};

export type CloudWhatsappInput = ChannelBaseInput & {
  phoneE164: string;
  bodyText: string;
  templateName: string;
  templateLang: "ar" | "fr";
  templateParams: string[];
  consentAt: Date;
  consentVersion: number;
  meta?: Record<string, unknown>;
};

export type PushChannel = {
  id: "push";
  send(input: PushChannelInput): Promise<ChannelSendResult>;
};

export type ManualWhatsappChannel = {
  id: "whatsapp_manual";
  send(input: ManualWhatsappInput): Promise<ChannelSendResult>;
};

export type CloudWhatsappChannel = {
  id: "whatsapp_cloud";
  send(input: CloudWhatsappInput): Promise<ChannelSendResult>;
};

export type ReminderChannelRegistry = {
  push: PushChannel;
  whatsapp_manual: ManualWhatsappChannel;
  whatsapp_cloud: CloudWhatsappChannel;
};

export type AnyReminderChannel =
  | PushChannel
  | ManualWhatsappChannel
  | CloudWhatsappChannel;

export type ChannelId = ReminderChannelId;

/** The outbox idempotency key for one plan + mode. Stable forever. */
export function outboxIdempotencyKey(planId: string, mode: "manual" | "cloud"): string {
  return `wa:${planId}:${mode}`;
}

/** The `notifications.subject_key` for the push copy of one plan. */
export function pushNotificationSubjectKey(planSubjectKey: string): string {
  return `push:${planSubjectKey}`;
}

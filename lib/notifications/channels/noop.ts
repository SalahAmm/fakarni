import "server-only";

import type {
  CloudWhatsappChannel,
  CloudWhatsappInput,
  ChannelSendResult,
  ManualWhatsappChannel,
  ManualWhatsappInput,
  PushChannel,
  PushChannelInput,
  AnyReminderChannel,
} from "@/lib/notifications/channels/types";

/**
 * A channel with its gate closed.
 *
 * It keeps the registry shape total so the engine never branches on
 * `undefined`, and it reports the honest reason instead of silently doing
 * nothing.
 */
export type NoopChannel = AnyReminderChannel & { reason: string };

function skipped(reason: string): ChannelSendResult {
  return { status: "skipped", reason };
}

export function createNoopPushChannel(reason: string): PushChannel & { reason: string } {
  return {
    id: "push",
    reason,
    async send(_input: PushChannelInput): Promise<ChannelSendResult> {
      void _input;
      return skipped(reason);
    },
  };
}

export function createNoopManualWhatsappChannel(
  reason: string,
): ManualWhatsappChannel & { reason: string } {
  return {
    id: "whatsapp_manual",
    reason,
    async send(_input: ManualWhatsappInput): Promise<ChannelSendResult> {
      void _input;
      return skipped(reason);
    },
  };
}

export function createNoopCloudWhatsappChannel(
  reason: string,
): CloudWhatsappChannel & { reason: string } {
  return {
    id: "whatsapp_cloud",
    reason,
    async send(_input: CloudWhatsappInput): Promise<ChannelSendResult> {
      void _input;
      return skipped(reason);
    },
  };
}

/** Back-compat alias used by the registry. */
export type { NoopChannel as ReminderNoopChannel };

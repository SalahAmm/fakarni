/**
 * Messaging provider interfaces (ADR 0009).
 *
 * The messaging engine talks to providers through these narrow ports so tests
 * can inject fakes: no real push, Graph API or WhatsApp send ever runs in the
 * unit suite. The reminder engine keeps its own `channels/` adapters; these
 * ports are the v2.1 campaign lane's seam.
 */

export type PushTarget = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type PushMessage = {
  title: string;
  body: string;
  url: string;
  tag: string;
  icon?: string;
  badge?: string;
};

export type PushSendResult = {
  ok: boolean;
  gone: boolean;
  /** The push service accepted; this is not "displayed" and never "delivered". */
  statusCode?: number;
  error?: string;
};

export type PushProvider = {
  id: "push";
  send(target: PushTarget, message: PushMessage): Promise<PushSendResult>;
};

export type CloudMessage = {
  phoneE164: string;
  templateName: string;
  templateLang: "ar" | "fr";
  templateParams: string[];
  /** Stored for audit only; the template is what Meta actually renders. */
  bodyText: string;
};

export type CloudSendResult = {
  /** 2xx + provider id = accepted, never delivered. */
  accepted: boolean;
  retryable: boolean;
  providerMessageId: string | null;
  providerStatus: string;
  httpStatus?: number;
  error?: string;
};

export type WhatsAppCloudProvider = {
  id: "whatsapp_cloud";
  send(message: CloudMessage): Promise<CloudSendResult>;
};

/**
 * Manual WhatsApp is not a send channel: it only creates an owner task.
 * The owner opens the prefilled link and confirms; no cloud call is made and
 * the engine never marks it sent on its own.
 */
export type ManualTaskInput = {
  phoneE164: string;
  bodyText: string;
  templateLang: "ar" | "fr";
  templateParams: string[];
};

export type ManualTask = ManualTaskInput & { href: string };

export type ManualTaskResult = { queued: true; task: ManualTask };

export type ManualTaskProvider = {
  id: "whatsapp_manual";
  createTask(input: ManualTaskInput): Promise<ManualTaskResult>;
};

/** The provider set the worker drains with. Manual stays out of the worker. */
export type MessagingProviders = {
  push: PushProvider;
  whatsappCloud: WhatsAppCloudProvider;
};

export type MessagingProviderRegistry = MessagingProviders & {
  manual: ManualTaskProvider;
};

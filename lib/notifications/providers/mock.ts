/**
 * Deterministic mock providers for the messaging tests.
 *
 * No real send is ever attempted: push calls are recorded and answered from a
 * script, Cloud calls likewise. Defaults are a healthy provider so a test only
 * scripts the failures it cares about.
 */

import type { Locale } from "@/lib/domain/locales";
import type {
  CloudMessage,
  CloudSendResult,
  MessagingProviderRegistry,
  PushMessage,
  PushProvider,
  PushSendResult,
  PushTarget,
  WhatsAppCloudProvider,
} from "@/lib/notifications/providers/types";
import { createManualTaskProvider } from "@/lib/notifications/providers/manual";

export type PushCall = { target: PushTarget; message: PushMessage };
export type CloudCall = { message: CloudMessage };

export type MockPushProvider = PushProvider & {
  calls: PushCall[];
  script(next: PushSendResult[]): void;
};

export type MockCloudProvider = WhatsAppCloudProvider & {
  calls: CloudCall[];
  script(next: CloudSendResult[]): void;
};

export function createMockPushProvider(script: PushSendResult[] = []): MockPushProvider {
  const queued = [...script];
  const calls: PushCall[] = [];
  return {
    id: "push",
    calls,
    script(next) {
      queued.push(...next);
    },
    async send(target, message) {
      calls.push({ target, message });
      return queued.shift() ?? { ok: true, gone: false, statusCode: 201 };
    },
  };
}

export function createMockCloudProvider(script: CloudSendResult[] = []): MockCloudProvider {
  const queued = [...script];
  const calls: CloudCall[] = [];
  let counter = 0;
  return {
    id: "whatsapp_cloud",
    calls,
    script(next) {
      queued.push(...next);
    },
    async send(message) {
      calls.push({ message });
      const next = queued.shift();
      if (next) return next;
      counter += 1;
      return {
        accepted: true,
        retryable: false,
        providerMessageId: `wamid.mock-${counter}`,
        providerStatus: "accepted",
        httpStatus: 200,
      };
    },
  };
}

export type MockProviders = MessagingProviderRegistry & {
  push: MockPushProvider;
  whatsappCloud: MockCloudProvider;
};

export function createMockProviders(
  options: {
    push?: PushSendResult[];
    cloud?: CloudSendResult[];
    locale?: Locale;
  } = {},
): MockProviders {
  void options.locale;
  return {
    push: createMockPushProvider(options.push),
    whatsappCloud: createMockCloudProvider(options.cloud),
    manual: createManualTaskProvider(),
  };
}

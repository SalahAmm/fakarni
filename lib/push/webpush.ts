import "server-only";

import webpush from "web-push";

import { getVapidConfig } from "@/lib/env";

let configured = false;

function configure(): boolean {
  if (configured) return true;
  const vapid = getVapidConfig();
  if (!vapid) return false;
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  configured = true;
  return true;
}

export type PushTarget = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type PushPayload = {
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
  statusCode?: number;
  error?: string;
};

/** A push service that does not answer cannot hold the cron open. */
export const PUSH_TIMEOUT_MS = 5_000;

class PushTimeoutError extends Error {
  constructor() {
    super("push_timeout");
    this.name = "PushTimeoutError";
  }
}

/**
 * A hard 5-second cap.
 *
 * `web-push` has its own socket `timeout` option, which covers the common
 * slow-network case; the AbortSignal race guarantees the promise settles even
 * when the request stalls before the socket timeout is armed. The losing
 * promise gets a `.catch` so its later rejection cannot surface as an
 * unhandled rejection.
 */
function timeoutSignal(): { promise: Promise<never>; signal: AbortSignal } {
  const signal = AbortSignal.timeout(PUSH_TIMEOUT_MS);
  const promise = new Promise<never>((_resolve, reject) => {
    if (signal.aborted) {
      reject(new PushTimeoutError());
      return;
    }
    signal.addEventListener("abort", () => reject(new PushTimeoutError()), { once: true });
  });
  promise.catch(() => undefined);
  return { promise, signal };
}

export async function sendPush(
  target: PushTarget,
  payload: PushPayload,
): Promise<PushSendResult> {
  if (!configure()) {
    return { ok: false, gone: false, error: "vapid_not_configured" };
  }
  const { promise: timedOut } = timeoutSignal();
  try {
    const response = await Promise.race([
      webpush.sendNotification(
        {
          endpoint: target.endpoint,
          keys: { p256dh: target.p256dh, auth: target.auth },
        },
        JSON.stringify(payload),
        { TTL: 60 * 60 * 24, urgency: "normal", timeout: PUSH_TIMEOUT_MS },
      ),
      timedOut,
    ]);
    return { ok: true, gone: false, statusCode: response.statusCode };
  } catch (error) {
    if (error instanceof PushTimeoutError) {
      return { ok: false, gone: false, error: "push_timeout" };
    }
    const candidate = error as { statusCode?: number; message?: string };
    const statusCode = candidate.statusCode;
    return {
      ok: false,
      gone: statusCode === 404 || statusCode === 410,
      statusCode,
      error: candidate.message ?? "push_failed",
    };
  }
}

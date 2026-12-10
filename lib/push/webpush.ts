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

export async function sendPush(
  target: PushTarget,
  payload: PushPayload,
): Promise<PushSendResult> {
  if (!configure()) {
    return { ok: false, gone: false, error: "vapid_not_configured" };
  }
  try {
    const response = await webpush.sendNotification(
      {
        endpoint: target.endpoint,
        keys: { p256dh: target.p256dh, auth: target.auth },
      },
      JSON.stringify(payload),
      { TTL: 60 * 60 * 24, urgency: "normal" },
    );
    return { ok: true, gone: false, statusCode: response.statusCode };
  } catch (error) {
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

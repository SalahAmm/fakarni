/**
 * Client-side funnel beacons (D1 §10).
 *
 * The island owns the pre-navigation events (`claim_start`, `claim_submit`) and
 * the install/reminder moments; every one is optional. This helper never throws
 * and never blocks the customer path: `sendBeacon` first, `fetch(keepalive)`
 * fallback. No PII, no third party, and a disabled funnel is a no-op here (the
 * route also rejects beacons when `FUNNEL_DISABLED=1`).
 */

export type ClientFunnelEvent =
  | "claim_start"
  | "claim_submit"
  | "install_prompt"
  | "reminder_enabled"
  | "reminder_declined";

export type ClientFunnelPayload = {
  token?: string;
  attemptId?: string;
  locale?: "ar" | "fr";
  source?: "qr" | "poster" | "counter";
  variant?: "a" | "b";
  field?: "phone" | "name";
  hasName?: boolean;
  durationMs?: number;
  trigger?: "claim_success" | "pass";
  platform?: "ios" | "android" | "desktop" | "in-app" | "installed" | "unsupported";
  channel?: "push" | "whatsapp";
};

export function trackClientEvent(
  event: ClientFunnelEvent,
  payload: ClientFunnelPayload = {},
): void {
  if (typeof window === "undefined") return;
  if (process.env.NEXT_PUBLIC_FUNNEL_DISABLED === "1") return;

  let body: string;
  try {
    body = JSON.stringify({ event, ...payload });
  } catch {
    return;
  }

  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const sent = navigator.sendBeacon(
        "/api/funnel",
        new Blob([body], { type: "application/json" }),
      );
      if (sent) return;
    }
    void fetch("/api/funnel", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
      credentials: "same-origin",
    }).catch(() => undefined);
  } catch {
    // Analytics must never break the claim.
  }
}

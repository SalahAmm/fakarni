/**
 * Web Push helpers for the pass reminder island.
 *
 * No copy lives here. The consent prompt is only ever requested from the
 * primary tap inside the sheet; nothing is requested on mount.
 */

export type PushPhase =
  | "loading"
  | "unsupported"
  | "ios-install"
  | "idle"
  | "working"
  | "enabled"
  | "denied"
  | "error";

export function pushSupported(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  return (
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

/** Converts the URL-safe VAPID key to the bytes `pushManager.subscribe` needs. */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(normalized);
  const output = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index);
  }
  return output;
}

/**
 * The service worker is only registered in production; in development the
 * ready promise never settles, so it races a timeout instead of hanging.
 */
export async function activeServiceWorker(
  timeoutMs = 8000,
): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const ready = navigator.serviceWorker.ready;
  const timeout = new Promise<null>((resolve) => {
    window.setTimeout(() => resolve(null), timeoutMs);
  });
  return Promise.race([ready, timeout]);
}

export async function readPushPhase(): Promise<"denied" | "enabled" | "idle"> {
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "idle";
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  return subscription ? "enabled" : "idle";
}

/**
 * Requests permission inside the caller's tap, subscribes, and hands the
 * subscription to the server. A granted permission without a stored
 * subscription never renders as enabled.
 */
export async function enablePush(
  token: string,
  applicationServerKey: string,
): Promise<"enabled" | "denied" | "idle" | "error"> {
  try {
    const permission = await Notification.requestPermission();
    if (permission === "denied") return "denied";
    // "default" means the prompt was dismissed: stay off, show no error.
    if (permission !== "granted") return "idle";

    const registration = await activeServiceWorker();
    if (!registration) return "error";

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(applicationServerKey),
      });
    }

    const response = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        token,
        consent: true,
        subscription: subscription.toJSON(),
      }),
    });
    return response.ok ? "enabled" : "error";
  } catch {
    return "error";
  }
}

export async function disablePush(token: string): Promise<boolean> {
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return true;
    try {
      await fetch("/api/push/unsubscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, endpoint: subscription.endpoint }),
      });
    } catch {
      // The browser-side unsubscribe below is the part the customer can see.
    }
    return await subscription.unsubscribe();
  } catch {
    return false;
  }
}

"use client";

/* eslint-disable react-hooks/set-state-in-effect -- Push/install capability detection is browser-only. */

import { useEffect, useState } from "react";
import { Bell, BellOff, Check } from "lucide-react";

export type PushCopy = {
  pushTitle: string;
  pushBody: string;
  pushCta: string;
  pushEnabled: string;
  pushBlocked: string;
  pushDeniedHelp: string;
  iosTitle: string;
  iosBody: string;
  iosStep1: string;
  iosStep2: string;
  iosStep3: string;
};

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let index = 0; index < rawData.length; index += 1) {
    output[index] = rawData.charCodeAt(index);
  }
  return output;
}

export function PushOptIn({
  token,
  vapidPublicKey,
  copy,
}: {
  token: string;
  vapidPublicKey: string;
  copy: PushCopy;
}) {
  const [state, setState] = useState<
    "loading" | "supported" | "enabled" | "unsupported" | "ios-install" | "denied" | "error"
  >("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!vapidPublicKey) {
      setState("unsupported");
      return;
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setState("unsupported");
      return;
    }
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (isIos && !isStandalone) {
      setState("ios-install");
      return;
    }
    if (Notification.permission === "denied") {
      setState("denied");
      return;
    }
    void navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => setState(subscription ? "enabled" : "supported"))
      .catch(() => setState("supported"));
  }, [vapidPublicKey]);

  const subscribe = async () => {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "supported");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as unknown as BufferSource,
      });
      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, subscription: subscription.toJSON() }),
      });
      setState(response.ok ? "enabled" : "error");
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  };

  const unsubscribe = async () => {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await fetch("/api/push/unsubscribe", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token, endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setState("supported");
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  };

  if (state === "loading" || state === "unsupported") return null;

  if (state === "ios-install") {
    return (
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Bell className="size-4 text-brand" aria-hidden="true" />
          {copy.iosTitle}
        </p>
        <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{copy.iosBody}</p>
        <ol className="mt-3 space-y-2 text-xs leading-5 text-foreground/80">
          <li>1. {copy.iosStep1}</li>
          <li>2. {copy.iosStep2}</li>
          <li>3. {copy.iosStep3}</li>
        </ol>
      </div>
    );
  }

  if (state === "denied") {
    return (
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <BellOff className="size-4 text-muted-foreground" aria-hidden="true" />
          {copy.pushBlocked}
        </p>
        <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{copy.pushDeniedHelp}</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
        {state === "enabled" ? (
          <Check className="size-4 text-success" aria-hidden="true" />
        ) : (
          <Bell className="size-4 text-brand" aria-hidden="true" />
        )}
        {state === "enabled" ? copy.pushEnabled : copy.pushTitle}
      </p>
      <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{copy.pushBody}</p>
      <button
        type="button"
        disabled={busy}
        onClick={state === "enabled" ? unsubscribe : subscribe}
        className="mt-3 inline-flex h-10 items-center justify-center rounded-xl border border-border bg-background px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent disabled:opacity-60"
      >
        {state === "enabled" ? copy.pushEnabled : busy ? "…" : copy.pushCta}
      </button>
      {state === "error" ? (
        <p className="mt-2 text-xs text-destructive-foreground">{copy.pushDeniedHelp}</p>
      ) : null}
    </div>
  );
}

"use client";

import { Bell, BellOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import type { Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

type PushState = "checking" | "unsupported" | "ios-install" | "prompt" | "enabled" | "denied" | "error";

function urlBase64ToUint8Array(base64: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(normalized);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output.buffer as ArrayBuffer;
}

function isIOS(): boolean {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Push opt-in for the 48h expiry + promise reminders. Permission is requested
 * only inside the tap. On iOS the button is replaced by the Add-to-Home-Screen
 * instruction because Web Push needs the installed PWA there.
 */
export function PushOptIn({
  token,
  locale,
  vapidPublicKey,
}: {
  token: string;
  locale: Locale;
  vapidPublicKey?: string;
}) {
  const copy = getOwnerCopy(locale).card;
  const [state, setState] = useState<PushState>("checking");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        if (!cancelled) setState("unsupported");
        return;
      }
      if (!vapidPublicKey) {
        if (!cancelled) setState("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setState("denied");
        return;
      }
      try {
        const registration = await navigator.serviceWorker.ready;
        const existing = await registration.pushManager.getSubscription();
        if (cancelled) return;
        if (existing) {
          setState("enabled");
        } else if (isIOS() && !isStandalone()) {
          setState("ios-install");
        } else {
          setState("prompt");
        }
      } catch {
        if (!cancelled) setState("unsupported");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vapidPublicKey]);

  const subscribe = useCallback(async () => {
    if (!vapidPublicKey || busy) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "prompt");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, subscription }),
      });
      if (!response.ok) throw new Error("subscribe_failed");
      setState("enabled");
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  }, [token, vapidPublicKey, busy]);

  const unsubscribe = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await fetch("/api/push/unsubscribe", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token, endpoint: subscription.endpoint }),
        }).catch(() => undefined);
        await subscription.unsubscribe();
      }
      setState("prompt");
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  }, [token, busy]);

  if (state === "checking" || state === "unsupported") return null;

  return (
    <section className="rounded-[20px] border border-border bg-card p-5 sheet-shadow" aria-label={copy.pushTitle}>
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
          <Bell className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold leading-6 text-foreground">{copy.pushTitle}</h2>
          <p className="mt-0.5 text-[13px] leading-6 text-muted-foreground">
            {state === "ios-install" ? copy.iosBody : copy.pushBody}
          </p>
          {state === "denied" ? (
            <p className="mt-2 text-[12px] leading-5 text-stamp">
              {copy.pushBlocked}
            </p>
          ) : null}
          {state === "error" ? (
            <p className="mt-2 text-[12px] leading-5 text-stamp" role="alert">
              {copy.pushError}
            </p>
          ) : null}
          <div className="mt-3">
            {state === "prompt" || state === "error" ? (
              <button
                type="button"
                onClick={subscribe}
                disabled={busy}
                className="pressable inline-flex h-12 items-center justify-center rounded-full bg-primary px-5 text-[15px] font-semibold text-primary-foreground disabled:opacity-60"
              >
                {copy.pushCta}
              </button>
            ) : state === "enabled" ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[13px] font-semibold leading-5 text-success-foreground">{copy.pushEnabled}</span>
                <button
                  type="button"
                  onClick={unsubscribe}
                  disabled={busy}
                  className={cn(
                    "pressable inline-flex h-11 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-[13px] font-semibold text-foreground",
                    "disabled:opacity-60",
                  )}
                >
                  <BellOff className="size-4" aria-hidden="true" />
                  {copy.pushDisable}
                </button>
              </div>
            ) : state === "ios-install" ? (
              <p className="text-[12px] font-semibold leading-5 text-primary">{copy.iosTitle}</p>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

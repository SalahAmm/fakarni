"use client";

import { useEffect, useRef, useTransition } from "react";

import { lockAdminAction } from "@/lib/actions/auth";

const HIDDEN_LOCK_MS = 5 * 60 * 1000;
const IDLE_LOCK_MS = 15 * 60 * 1000;

/**
 * Locks the owner app after five minutes in the background or fifteen minutes
 * without input. The server action clears the HttpOnly session and redirects to
 * the PIN screen; no client-side bypass is possible.
 */
export function AdminAutoLock() {
  const [pending, startTransition] = useTransition();
  const hiddenAt = useRef<number | null>(null);
  const lastActivity = useRef<number>(0);
  const locking = useRef(false);

  useEffect(() => {
    lastActivity.current = Date.now();
    const lock = () => {
      if (locking.current || pending) return;
      locking.current = true;
      try {
        window.sessionStorage.removeItem("fakarni_admin_unlocked");
      } catch {
        // ignore
      }
      startTransition(async () => {
        await lockAdminAction();
      });
    };

    try {
      const unlocked = window.sessionStorage.getItem("fakarni_admin_unlocked");
      if (unlocked !== "1" && navigator.onLine) {
        lock();
        return;
      }
    } catch {
      // sessionStorage unavailable; fall through to timers
    }

    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt.current = Date.now();
      } else {
        if (hiddenAt.current && Date.now() - hiddenAt.current >= HIDDEN_LOCK_MS) {
          lock();
        }
        hiddenAt.current = null;
        lastActivity.current = Date.now();
      }
    };

    const onActivity = () => {
      lastActivity.current = Date.now();
    };

    const timer = window.setInterval(() => {
      if (document.hidden) {
        if (hiddenAt.current && Date.now() - hiddenAt.current >= HIDDEN_LOCK_MS) lock();
        return;
      }
      if (Date.now() - lastActivity.current >= IDLE_LOCK_MS) lock();
    }, 30_000);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerdown", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
    };
  }, [pending]);

  return null;
}

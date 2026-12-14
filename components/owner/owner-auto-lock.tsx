"use client";

import { useEffect, useRef, useTransition } from "react";

import { lockAdminAction } from "@/lib/actions/auth";

const HIDDEN_LOCK_MS = 5 * 60 * 1000;
const IDLE_LOCK_MS = 15 * 60 * 1000;
const LOCK_REASON_KEY = "fakarni_lock_reason";

/**
 * Locks the owner app after five minutes in the background or fifteen minutes
 * without input. The server action clears the HttpOnly session and redirects to
 * the PIN screen; a client-side bypass is impossible. The reason is kept in
 * sessionStorage (never a secret) so the lock screen can say why it locked.
 */
export function OwnerAutoLock() {
  const [pending, startTransition] = useTransition();
  const hiddenAt = useRef<number | null>(null);
  const lastActivity = useRef(0);
  const locking = useRef(false);

  useEffect(() => {
    lastActivity.current = Date.now();
    const lock = (reason: "background" | "idle") => {
      if (locking.current || pending) return;
      locking.current = true;
      try {
        window.sessionStorage.removeItem("fakarni_admin_unlocked");
        window.sessionStorage.setItem(LOCK_REASON_KEY, reason);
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
        lock("background");
        return;
      }
    } catch {
      // sessionStorage unavailable; fall through to timers
    }

    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt.current = Date.now();
        return;
      }
      if (hiddenAt.current && Date.now() - hiddenAt.current >= HIDDEN_LOCK_MS) {
        lock("background");
      }
      hiddenAt.current = null;
      lastActivity.current = Date.now();
    };

    const onActivity = () => {
      lastActivity.current = Date.now();
    };

    const timer = window.setInterval(() => {
      if (document.hidden) {
        if (hiddenAt.current && Date.now() - hiddenAt.current >= HIDDEN_LOCK_MS) {
          lock("background");
        }
        return;
      }
      if (Date.now() - lastActivity.current >= IDLE_LOCK_MS) lock("idle");
    }, 30_000);

    // A page hidden in the bfcache and restored later must re-check its age.
    const onPageShow = () => {
      lastActivity.current = Date.now();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerdown", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity);
    window.addEventListener("pageshow", onPageShow);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [pending]);

  return null;
}

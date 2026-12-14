"use client";

import { useEffect, useRef, useTransition } from "react";

import { lockAdminAction } from "@/lib/actions/auth";

const HIDDEN_LOCK_MS = 5 * 60 * 1000;
const IDLE_LOCK_MS = 15 * 60 * 1000;
const LOCK_REASON_KEY = "fakarni_lock_reason";
const UNLOCKED_KEY = "fakarni_admin_unlocked";
const HANDOFF_KEY = "fakarni_handoff_until";
const HANDOFF_MAX_MS = 30 * 60 * 1000;

/**
 * Auto-lock policy helpers shared with the WhatsApp handoff (ADR 0010).
 *
 * A pending handoff (owner opened WhatsApp to send a manual message and has not
 * confirmed yet) suspends the *automatic* lock for at most 30 minutes, so the
 * owner does not come back to a PIN wall mid-task. «قفل للعميل» is a manual
 * Server Action and is never suspended.
 */
function handoffUntil(): number {
  try {
    const raw = window.sessionStorage.getItem(HANDOFF_KEY);
    const until = Number(raw ?? 0);
    if (!Number.isFinite(until) || until <= Date.now()) {
      if (raw) window.sessionStorage.removeItem(HANDOFF_KEY);
      return 0;
    }
    // Never trust a stored marker beyond the 30-minute ceiling.
    return Math.min(until, Date.now() + HANDOFF_MAX_MS);
  } catch {
    return 0;
  }
}

function handoffPending(): boolean {
  return handoffUntil() > 0;
}

/**
 * Locks the owner app after five minutes in the background or fifteen minutes
 * without input. The server action clears the HttpOnly session and redirects to
 * the PIN screen; a client-side bypass is impossible. The reason is kept in
 * sessionStorage (never a secret) so the lock screen can say why it locked.
 *
 * A tab that opens without the one-shot `fakarni_admin_unlocked` marker (for
 * example right after an invite join, or a fresh tab) is *not* force-locked:
 * the HttpOnly `fakarni_shop` cookie is already authenticated and the timers
 * below still apply. Only the automatic timers and the manual lock action can
 * lock the console.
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
      if (handoffPending()) return;
      locking.current = true;
      try {
        window.sessionStorage.removeItem(UNLOCKED_KEY);
        window.sessionStorage.removeItem(HANDOFF_KEY);
        window.sessionStorage.setItem(LOCK_REASON_KEY, reason);
      } catch {
        // ignore
      }
      startTransition(async () => {
        await lockAdminAction();
      });
    };

    try {
      // Fresh tab or invite join: acknowledge the session instead of forcing a
      // lock, then let the hidden/idle timers protect the counter.
      if (window.sessionStorage.getItem(UNLOCKED_KEY) !== "1") {
        window.sessionStorage.setItem(UNLOCKED_KEY, "1");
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

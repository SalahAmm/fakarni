"use client";

import { LockKeyhole } from "lucide-react";

import { logoutAction } from "@/lib/actions/auth";
import type { Locale } from "@/lib/domain/locales";

export function AdminLockButton({
  locale,
  label,
}: {
  locale: Locale;
  label: string;
}) {
  return (
    <form
      action={logoutAction}
      onSubmit={() => {
        try {
          window.sessionStorage.removeItem("fakarni_admin_unlocked");
        } catch {
          // ignore
        }
        navigator.serviceWorker?.controller?.postMessage("CLEAR_ADMIN");
      }}
    >
      <input type="hidden" name="locale" value={locale} />
      <button
        type="submit"
        className="inline-flex size-11 items-center justify-center text-primary-foreground/70 active:bg-white/10"
        aria-label={label}
        title={label}
      >
        <LockKeyhole className="size-5" aria-hidden="true" strokeWidth={1.7} />
      </button>
    </form>
  );
}

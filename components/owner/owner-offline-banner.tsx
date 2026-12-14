"use client";

import { useEffect, useState } from "react";

import type { Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

/** One line, one text: writes stay disabled until the network is back. */
export function OwnerOfflineBanner({ locale }: { locale: Locale }) {
  const copy = getCopy(locale);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="border-b border-warning/25 bg-warning-soft px-4 py-2 text-center text-footnote font-medium text-warning"
    >
      {copy.common.offline}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";

export function OfflineBanner({ locale = "ar" }: { locale?: "ar" | "fr" }) {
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
      className="sticky top-0 z-50 border-b border-stamp/30 bg-stamp/10 px-4 py-2 text-center text-[12px] font-semibold leading-5 text-stamp"
    >
      {locale === "fr"
        ? "Hors ligne — la dernière version enregistrée s’affiche."
        : "أنت بلا شبكة — آخر نسخة محفوظة تظهر."}
    </div>
  );
}

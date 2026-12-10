"use client";

import { useEffect, useState } from "react";

import type { Locale } from "@/lib/domain/locales";
import { remainingHoursLabel } from "@/lib/domain/time";

export function Countdown({
  expiresAt,
  locale,
  prefix,
  initialLabel,
}: {
  expiresAt: string;
  locale: Locale;
  prefix: string;
  initialLabel: string;
}) {
  const [label, setLabel] = useState(initialLabel);

  useEffect(() => {
    const update = () => setLabel(remainingHoursLabel(expiresAt, locale));
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [expiresAt, locale]);

  return (
    <span className="tabular" aria-live="polite">
      {prefix} {label}
    </span>
  );
}

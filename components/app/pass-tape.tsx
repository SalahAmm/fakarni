"use client";

import { useEffect, useState } from "react";

import type { Locale } from "@/lib/domain/locales";

export function PassTape({
  expiresAt,
  hours,
  locale,
  initialLabel,
}: {
  expiresAt: string;
  hours: number;
  locale: Locale;
  initialLabel: string;
}) {
  const target = new Date(expiresAt).getTime();
  const total = Math.max(1, hours) * 60 * 60 * 1000;
  const [now, setNow] = useState<number>(() => Date.now());
  const [label, setLabel] = useState(initialLabel);

  useEffect(() => {
    const tick = () => {
      const current = Date.now();
      setNow(current);
      const remaining = target - current;
      if (remaining <= 0) {
        setLabel(locale === "ar" ? "انتهت" : "Expiré");
      } else if (remaining < 60 * 60 * 1000) {
        setLabel(locale === "ar" ? "باقي أقل من ساعة" : "Moins d’une heure");
      } else {
        const h = Math.ceil(remaining / (60 * 60 * 1000));
        setLabel(locale === "ar" ? `باقي ${h} ساعة` : `Reste ${h} h`);
      }
    };
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, [locale, target]);

  const remaining = Math.max(0, target - now);
  const ratio = Math.min(1, remaining / total);
  const percent = ratio * 100;
  const expired = remaining <= 0;

  return (
    <div className="border-t border-foreground/15 px-3 pb-2 pt-3">
      <div className="relative h-16">
        <div className="absolute inset-x-0 top-2 h-px bg-foreground/15" />
        <div className="absolute inset-x-0 top-2 flex h-4 justify-between">
          {Array.from({ length: 25 }).map((_, index) => (
            <span
              key={index}
              className={`w-px bg-foreground/35 ${index % 4 === 0 ? "h-3.5" : "h-1.5"}`}
            />
          ))}
        </div>
        <span
          className="absolute top-1 h-6 w-0.5 bg-stamp transition-[inset-inline-start] duration-500"
          style={{ insetInlineStart: `${100 - percent}%` }}
          aria-hidden="true"
        />
        <div className="absolute inset-x-0 top-9 flex justify-between text-[10px] font-semibold leading-4 text-muted-foreground">
          <bdi>{hours}</bdi>
          <bdi>0</bdi>
        </div>
        <p
          className={`absolute inset-x-0 bottom-0 text-center text-[15px] font-semibold leading-[22px] tabular ${expired ? "text-stamp" : "text-foreground"}`}
        >
          <bdi>{label}</bdi>
        </p>
      </div>
    </div>
  );
}

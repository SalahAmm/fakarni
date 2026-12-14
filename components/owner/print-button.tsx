"use client";

import { Printer } from "lucide-react";

export function PrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print inline-flex h-11 shrink-0 items-center gap-2 rounded-[14px] bg-primary px-4 text-callout font-semibold text-primary-foreground active:bg-primary-pressed"
    >
      <Printer className="size-4" aria-hidden="true" strokeWidth={1.8} />
      {label}
    </button>
  );
}

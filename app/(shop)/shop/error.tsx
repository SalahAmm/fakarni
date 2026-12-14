"use client";

import { Lock, RotateCcw } from "lucide-react";

/**
 * Shop-wide error boundary for the shop root segment (ADR 0008).
 *
 * It renders inside `app/(shop)/shop/layout.tsx`, so it must not render
 * `<html>`/`<body>`; `app/global-error.tsx` is the document-level fallback.
 * The shop is Arabic-first; the owner-language copy switch lands with the
 * language toggle follow-up. No stack/digest is ever rendered.
 */
export default function ShopSegmentError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  void error;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <div className="flex size-14 items-center justify-center rounded-[20px] bg-brand-soft text-brand-soft-foreground">
        <Lock className="size-6" aria-hidden="true" strokeWidth={1.8} />
      </div>
      <h1 className="mt-4 text-title-1 font-semibold text-foreground text-balance">
        صار خطأ غير متوقع
      </h1>
      <p className="mt-1 max-w-[30ch] text-callout text-muted-foreground text-pretty">
        عاود المحاولة. إذا تكرر، قفل التطبيق وافتحو من جديد.
      </p>
      <button
        type="button"
        onClick={retry}
        className="mt-5 inline-flex h-14 min-w-44 items-center justify-center gap-2 rounded-[14px] bg-primary px-5 text-body font-semibold text-primary-foreground active:bg-primary-pressed"
      >
        <RotateCcw className="size-5" aria-hidden="true" />
        عاود
      </button>
    </main>
  );
}

"use client";

import { RotateCcw } from "lucide-react";

import { RootDocument } from "@/components/system/root-document";

/**
 * Document-level error boundary for both applications (ADR 0008).
 *
 * Next only supports one `global-error` at the root of `app`, and with two
 * root layouts (`(customer)` and `(shop)`) it is the only boundary that can
 * catch an error thrown by either root layout. It replaces the root layout, so
 * it owns `<html>`/`<body>` through the shared `RootDocument`; the copy is the
 * Arabic customer-safe fallback because the boundary cannot know which app it
 * replaced. No stack/digest is ever rendered.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  void error;
  return (
    <RootDocument lang="ar" dir="rtl">
      <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
        <h1 className="text-title-1 font-semibold text-foreground text-balance">
          صار خطأ غير متوقع
        </h1>
        <p className="mt-1 max-w-[30ch] text-callout text-muted-foreground text-pretty">
          عاود المحاولة من فضلك.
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
    </RootDocument>
  );
}

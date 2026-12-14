import Link from "next/link";

import { RootDocument } from "@/components/system/root-document";
import { getCopy } from "@/lib/i18n/v2";

/**
 * Global 404 for unmatched URLs (the multi-root-layout case — ADR 0008).
 *
 * `global-not-found` bypasses both root layouts, so it renders the full
 * document itself (via `RootDocument`, which carries fonts/theme/globals) and
 * points to the customer app only; no console or staff URL is ever offered.
 */
export default function GlobalNotFound() {
  const copy = getCopy("ar");
  return (
    <RootDocument lang="ar" dir="rtl">
      <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
        <h1 className="text-title-1 font-semibold text-foreground text-balance">
          {copy.error.notFound}
        </h1>
        <p className="mt-1 max-w-[30ch] text-callout text-muted-foreground text-pretty">
          {copy.error.offline}
        </p>
        <Link
          href="/ar/claim"
          className="mt-5 inline-flex h-14 min-w-44 items-center justify-center rounded-[14px] bg-primary px-5 text-body font-semibold text-primary-foreground active:bg-primary-pressed"
        >
          {copy.error.home}
        </Link>
        <Link
          href="/ar/recover"
          className="mt-2 inline-flex h-11 items-center px-3 text-footnote font-semibold text-brand"
        >
          {copy.recover.title}
        </Link>
      </main>
    </RootDocument>
  );
}

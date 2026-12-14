import type { Metadata } from "next";
import Link from "next/link";
import { Database, Download, Trash2 } from "lucide-react";

import { requireStaffPage } from "@/lib/auth/guard";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { robots: { index: false } };

/**
 * Data section (D2 §7): export, privacy and the delete path. Export and delete
 * are NOT removed here — delete stays soft, owner-only and undoable on the People
 * side; export is the same CSV route the v2 settings page used.
 *
 * TODO(E5): when `/shop/people` lands in this branch, point the delete row at
 * `/shop/people` (the visitor sheet owns the 30 s undo) instead of `/shop/visitors`.
 */
export default async function SettingsDataPage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  await requireStaffPage("owner");

  return (
    <div className="space-y-3">
      <h1 className="sr-only">{copy.settings.hub.data}</h1>
      <p className="px-1 pt-1 text-footnote text-muted-foreground">
        {copy.settings.hub.dataHint}
      </p>

      <section className="rounded-[20px] bg-card px-4 py-4">
        {/* The export route returns a CSV attachment; a plain anchor is correct. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/api/export/contacts"
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-primary text-callout font-semibold text-primary-foreground active:bg-primary-pressed"
        >
          <Download className="size-4" aria-hidden="true" strokeWidth={1.8} />
          {copy.settings.data.export}
        </a>
        <p className="mt-2 text-caption text-muted-foreground">
          {copy.settings.data.exportHint}
        </p>
      </section>

      <section className="rounded-[20px] bg-card px-4 py-4">
        <h2 className="flex items-center gap-2 text-headline font-semibold text-foreground">
          <Trash2 className="size-4 text-muted-foreground" aria-hidden="true" strokeWidth={1.8} />
          {copy.settings.data.delete}
        </h2>
        <p className="mt-1 text-footnote text-muted-foreground">
          {copy.settings.data.deleteHint}
        </p>
        <Link
          href="/shop/visitors"
          className="mt-2 inline-flex min-h-11 items-center text-footnote font-semibold text-brand active:bg-overlay-press"
        >
          {copy.today.emptyPeople}
        </Link>
      </section>

      <section className="rounded-[20px] bg-card px-4 py-4">
        <h2 className="flex items-center gap-2 text-headline font-semibold text-foreground">
          <Database className="size-4 text-muted-foreground" aria-hidden="true" strokeWidth={1.8} />
          {copy.settings.data.privacy}
        </h2>
        <Link
          href={`/${locale}/privacy`}
          className="mt-2 inline-flex min-h-11 items-center text-footnote font-semibold text-brand active:bg-overlay-press"
        >
          {copy.settings.data.privacy}
        </Link>
      </section>
    </div>
  );
}

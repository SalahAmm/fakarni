import type { Metadata } from "next";

import { NewVisitorForm } from "@/components/owner/new-visitor-form";
import { PageTitle } from "@/components/system/stat-tile";
import { requireAdmin } from "@/lib/auth/guard";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { title: "Nouveau visiteur", robots: { index: false } };

export default async function NewVisitorPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getCopy(locale);
  await requireAdmin(locale);

  return (
    <div className="space-y-3">
      <PageTitle title={copy.new.title} subtitle={copy.new.hint} />
      <section className="rounded-[20px] bg-card p-4">
        <NewVisitorForm locale={locale} />
      </section>
    </div>
  );
}

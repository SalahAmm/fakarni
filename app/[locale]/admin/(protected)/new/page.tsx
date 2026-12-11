import type { Metadata } from "next";
import Link from "next/link";

import { NewVisitorForm } from "@/components/admin/new-visitor-form";
import { requireAdmin } from "@/lib/auth/guard";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

export const metadata: Metadata = { title: "Nouveau visiteur", robots: { index: false } };

export default async function NewVisitorPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  await requireAdmin(locale);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold leading-[30px] text-foreground">
            {locale === "ar" ? "زائر جديد" : "Nouveau visiteur"}
          </h1>
          <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
            {locale === "ar"
              ? "الاسم ورقم الهاتف فقط. البطاقة تولّد تلقائياً."
              : "Nom et téléphone. La carte est créée automatiquement."}
          </p>
        </div>
        <Link href={`/${locale}/admin`} className="inline-flex h-10 items-center rounded-none border border-border px-3 text-[13px] font-semibold text-foreground active:bg-muted">
          {copy.common.back}
        </Link>
      </div>
      <div className="rounded-[4px] border border-border bg-card p-4">
        <NewVisitorForm locale={locale} />
      </div>
    </div>
  );
}

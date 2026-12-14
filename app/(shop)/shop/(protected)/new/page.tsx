import type { Metadata } from "next";

import { NewVisitorForm } from "@/components/owner/new-visitor-form";
import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import { getShopLocale } from "@/lib/shop/locale";
import { getCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { title: "Nouveau visiteur", robots: { index: false } };

export default async function NewVisitorPage() {
  const locale = await getShopLocale();
  const copy = getCopy(locale);
  await requireStaffPage("counter");

  return (
    <div className="space-y-3">
      <PageTitle title={copy.new.title} subtitle={copy.new.hint} />
      <section className="rounded-[20px] bg-card p-4">
        <NewVisitorForm locale={locale} />
      </section>
    </div>
  );
}

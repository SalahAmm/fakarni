import type { Metadata } from "next";

import { NewVisitorForm } from "@/components/owner/new-visitor-form";
import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import { getShopLocale } from "@/lib/shop/locale";
import { getCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { title: "Nouveau visiteur", robots: { index: false } };

/**
 * Staff-assisted claim — manager+ (D2 §1 «/shop/new … manager+», D5 §9; the
 * counter's only add path is Scan → not found → «زيد زائر»). The guard is the
 * server authority; More also hides the entry below manager.
 */
export default async function NewVisitorPage() {
  await requireStaffPage("manager");
  const locale = await getShopLocale();
  const copy = getCopy(locale);

  return (
    <div className="space-y-3">
      <PageTitle title={copy.new.title} subtitle={copy.new.hint} />
      <section className="bg-card rounded-[20px] p-4">
        <NewVisitorForm locale={locale} />
      </section>
    </div>
  );
}

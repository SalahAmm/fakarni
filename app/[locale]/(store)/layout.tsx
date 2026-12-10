import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { StoreFooter } from "@/components/store/store-footer";
import { StoreHeader } from "@/components/store/store-header";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getDictionary } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function StoreLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const settings = await getPublicSettings();
  if (!settings) {
    redirect(`/${locale}/setup`);
  }
  const dict = getDictionary(locale);

  return (
    <div className="flex min-h-dvh flex-col">
      <StoreHeader settings={settings} locale={locale} dict={dict} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <StoreFooter settings={settings} locale={locale} dict={dict} />
    </div>
  );
}

import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { AppTopBar } from "@/components/app/app-top-bar";
import { OfflineBanner } from "@/components/pwa/offline-banner";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getDictionary } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const settings = await getPublicSettings();
  if (!settings) redirect(`/${locale}/setup`);
  const dict = getDictionary(locale);

  return (
    <div className="app-shell flex min-h-dvh flex-col bg-background">
      <AppTopBar
        settings={settings}
        locale={locale}
        labels={{ arabic: dict.common.arabic, french: dict.common.french }}
      />
      <OfflineBanner locale={locale} />
      <main className="mx-auto w-full max-w-[480px] flex-1 px-4 py-5">{children}</main>
    </div>
  );
}

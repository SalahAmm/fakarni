import type { Metadata } from "next";
import Link from "next/link";

import { InstallCard } from "@/components/pwa/install-card";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getInstallCopy } from "@/lib/i18n/install";

export const metadata: Metadata = {
  title: "Installer l’application · تثبيت البطاقة",
  robots: { index: false, follow: false },
};

export default async function InstallPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getInstallCopy(locale);
  return (
    <div className="app-shell min-h-dvh bg-background px-4 py-6">
      <div className="mx-auto w-full max-w-[480px] space-y-4">
        <p className="text-[11px] font-semibold leading-4 text-muted-foreground">
          {locale === "ar" ? "MyLife VIP" : "MyLife VIP"}
        </p>
        <h1 className="text-[28px] font-semibold leading-9 text-foreground">
          {copy.sheetTitle}
        </h1>
        <p className="text-[13px] leading-5 text-muted-foreground">{copy.sheetBody}</p>
        <InstallCard />
        <Link href={`/${locale}/claim`} className="inline-flex h-12 items-center text-[13px] font-semibold text-tape">
          {locale === "ar" ? "رجوع للبطاقة" : "Retour à la carte"}
        </Link>
      </div>
    </div>
  );
}

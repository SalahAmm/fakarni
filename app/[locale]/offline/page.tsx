import type { Metadata } from "next";
import Link from "next/link";

import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Hors ligne",
  robots: { index: false, follow: false },
};

export default async function OfflinePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  return (
    <div className="container-page flex min-h-[60dvh] flex-col items-center justify-center py-16 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">
        {dict.brand.name}
      </p>
      <h1 className="mt-3 text-3xl font-bold text-foreground">
        {locale === "ar" ? "أنت بلا شبكة" : "Vous êtes hors ligne"}
      </h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
        {locale === "ar"
          ? "بطاقتك المحفوظة تخدم من الشاشة الرئيسية. إذا تحتاج حاجة، جرّب مرة أخرى كي ترجع الشبكة."
          : "Votre carte enregistrée reste accessible depuis l’écran d’accueil. Réessayez dès que la connexion revient."}
      </p>
      <Link
        href={`/${locale}`}
        className="mt-6 inline-flex h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
      >
        {dict.card.backHome}
      </Link>
    </div>
  );
}

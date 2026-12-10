import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/admin/login-form";
import { getValidAdminSettings } from "@/lib/auth/guard";
import { getSettingsRow } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Connexion équipe",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  const settings = await getSettingsRow();
  if (!settings) redirect(`/${locale}/setup`);

  const valid = await getValidAdminSettings();
  if (valid) redirect(`/${locale}/admin`);

  return (
    <div className="container-page flex min-h-dvh items-center justify-center py-12">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">
          {locale === "ar" ? settings.shopNameAr : settings.shopNameFr}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
          {dict.admin.loginTitle}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{dict.admin.loginSubtitle}</p>
        <div className="mt-6">
          <LoginForm
            locale={locale}
            copy={{
              pin: dict.admin.pin,
              pinPlaceholder: dict.admin.pinPlaceholder,
              login: dict.admin.login,
              loggingIn: dict.admin.loggingIn,
              errors: dict.errors,
            }}
          />
        </div>
        <p className="mt-6 text-center text-sm">
          <Link href={`/${locale}`} className="font-medium text-muted-foreground hover:text-foreground">
            {dict.card.backHome}
          </Link>
        </p>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { AppLoginForm } from "@/components/admin/app-login-form";
import { safeAdminNext } from "@/lib/auth/next";
import { getValidAdminSettings } from "@/lib/auth/guard";
import { getSettingsRow } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: "Espace équipe",
    // Owner-app manifest so the brother's install comes from the login page.
    manifest: `/${locale}/admin/manifest.webmanifest`,
    robots: { index: false, follow: false },
  };
}

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  const settings = await getSettingsRow();
  if (!settings) redirect(`/${locale}/setup`);

  const { next: nextParam } = await searchParams;
  const requestHeaders = await headers();
  const referer = requestHeaders.get("referer");
  let refererPath: string | null = null;
  if (referer) {
    try {
      refererPath = new URL(referer).pathname;
    } catch {
      refererPath = null;
    }
  }
  const next = safeAdminNext(nextParam ?? refererPath, locale);

  const valid = await getValidAdminSettings();
  if (valid) redirect(next);

  return (
    <div className="app-shell min-h-dvh bg-background px-4 py-8 text-foreground">
      <div className="mx-auto flex min-h-[calc(100dvh-4rem)] w-full max-w-[480px] flex-col justify-center">
        <p className="text-[12px] font-semibold leading-5 text-muted-foreground">
          {locale === "ar" ? settings.shopNameAr : settings.shopNameFr}
        </p>
        <h1 className="mt-1 text-[26px] font-semibold leading-9 text-foreground">{copy.login.title}</h1>
        <p className="mt-1 text-[13px] leading-6 text-muted-foreground">{copy.login.subtitle}</p>
        <div className="sheet-shadow mt-5 rounded-[26px] border border-border bg-card p-5">
          <AppLoginForm locale={locale} next={next} />
        </div>
        <Link
          href={`/${locale}/claim`}
          className="mt-5 text-center text-[13px] leading-5 font-semibold text-primary"
        >
          {copy.login.next}
        </Link>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Toaster } from "sonner";

import { AdminAutoLock } from "@/components/admin/admin-auto-lock";
import { QueryProvider } from "@/components/admin/query-provider";
import { AdminBottomNav } from "@/components/admin/admin-bottom-nav";
import { AdminLockButton } from "@/components/admin/admin-lock-button";
import { OfflineBanner } from "@/components/pwa/offline-banner";
import { requireAdmin } from "@/lib/auth/guard";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    // Owner-app manifest: installing from any admin page installs المحل.
    manifest: `/${locale}/admin/manifest.webmanifest`,
    robots: { index: false, follow: false },
  };
}

export default async function AdminProtectedLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const settings = await requireAdmin(locale);
  const copy = getOwnerCopy(locale);

  return (
    <QueryProvider>
    <div className="flex min-h-dvh flex-col bg-chalk pt-[env(safe-area-inset-top)] pb-[calc(5rem+env(safe-area-inset-bottom)+1.5rem)] print:block print:min-h-0 print:bg-white print:p-0">
      <Toaster
        position="bottom-center"
        offset={96}
        toastOptions={{
          style: {
            background: "var(--card)",
            border: "1px solid var(--border)",
            color: "var(--foreground)",
          },
        }}
      />
      <AdminAutoLock />
      <header className="border-b border-white/10 bg-night text-primary-foreground print:hidden">
        <div className="mx-auto flex h-14 w-full max-w-[480px] items-center justify-between gap-3 px-4">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold leading-4 text-primary-foreground/55">
              {copy.teamAccess}
            </p>
            <p className="truncate text-[15px] font-semibold leading-5 text-primary-foreground">
              {locale === "ar" ? settings.shopNameAr : settings.shopNameFr}
            </p>
          </div>
          <div className="flex items-center gap-0.5">
            <Link
              href={`/${locale}/claim`}
              className="inline-flex h-11 items-center px-2 text-[12px] font-medium text-primary-foreground/65 active:bg-white/10"
            >
              {copy.common.back}
            </Link>
            <AdminLockButton locale={locale} label={copy.login.lock} />
          </div>
        </div>
      </header>
      <div className="print:hidden">
        <OfflineBanner locale={locale} />
      </div>
      <main className="mx-auto w-full max-w-[480px] flex-1 px-4 py-4 print:max-w-none print:p-0">
        {children}
      </main>
      <AdminBottomNav locale={locale} />
    </div>
    </QueryProvider>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { LockKeyhole } from "lucide-react";

import { AdminNav } from "@/components/admin/admin-nav";
import { AdminProviders } from "@/components/admin/admin-providers";
import { logoutAction } from "@/lib/actions/auth";
import { requireAdmin } from "@/lib/auth/guard";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getDictionary } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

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
  const dict = getDictionary(locale);

  return (
    <AdminProviders>
      <div className="flex min-h-dvh flex-col bg-background">
        <header className="border-b border-border bg-card">
          <div className="container-page py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">
                  {dict.brand.name}
                </p>
                <p className="truncate text-base font-bold text-foreground">
                  {locale === "ar" ? settings.shopNameAr : settings.shopNameFr}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/${locale}`}
                  className="hidden h-9 items-center rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent sm:inline-flex"
                >
                  {dict.card.backHome}
                </Link>
                <form action={logoutAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <button
                    type="submit"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent"
                  >
                    <LockKeyhole className="size-3.5" aria-hidden="true" />
                    {dict.admin.lock}
                  </button>
                </form>
              </div>
            </div>
            <div className="mt-3">
              <AdminNav
                locale={locale}
                labels={{
                  dashboard: dict.admin.nav.dashboard,
                  scan: dict.admin.nav.scan,
                  customers: dict.admin.nav.customers,
                  followups: dict.admin.nav.followups,
                  catalog: dict.admin.nav.catalog,
                  broadcast: dict.admin.nav.broadcast,
                  posters: dict.admin.nav.posters,
                  settings: dict.admin.nav.settings,
                }}
              />
            </div>
          </div>
        </header>
        <main className="container-page flex-1 py-5 sm:py-7">{children}</main>
      </div>
    </AdminProviders>
  );
}

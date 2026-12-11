import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { LockKeyhole } from "lucide-react";

import { AdminBottomNav } from "@/components/admin/admin-bottom-nav";
import { logoutAction } from "@/lib/actions/auth";
import { requireAdmin } from "@/lib/auth/guard";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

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
  const copy = getOwnerCopy(locale);

  return (
      <div className="app-shell flex min-h-dvh flex-col bg-chalk pb-20">
        <header className="border-b border-foreground/15 bg-chalk">
          <div className="mx-auto flex h-14 w-full max-w-[480px] items-center justify-between gap-3 px-4">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold leading-4 text-muted-foreground">
                {copy.teamAccess}
              </p>
              <p className="truncate text-[15px] font-semibold leading-5 text-foreground">
                {locale === "ar" ? settings.shopNameAr : settings.shopNameFr}
              </p>
            </div>
            <div className="flex items-center gap-0.5">
              <Link
                href={`/${locale}/claim`}
                className="inline-flex h-11 items-center px-2 text-[12px] font-medium text-muted-foreground active:bg-muted"
              >
                {copy.common.back}
              </Link>
              <form action={logoutAction}>
                <input type="hidden" name="locale" value={locale} />
                <button
                  type="submit"
                  className="inline-flex size-11 items-center justify-center text-foreground/70 active:bg-muted"
                  aria-label={copy.login.lock}
                  title={copy.login.lock}
                >
                  <LockKeyhole className="size-5" aria-hidden="true" strokeWidth={1.7} />
                </button>
              </form>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[480px] flex-1 px-4 py-4">{children}</main>
        <AdminBottomNav locale={locale} />
      </div>
  );
}

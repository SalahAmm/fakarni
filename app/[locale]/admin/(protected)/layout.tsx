import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DirectionProvider } from "@base-ui/react/direction-provider";

import { TabBar } from "@/components/system/tab-bar";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { OwnerAutoLock } from "@/components/owner/owner-auto-lock";
import { OwnerNav } from "@/components/owner/owner-nav";
import { OwnerOfflineBanner } from "@/components/owner/owner-offline-banner";
import { requireAdmin } from "@/lib/auth/guard";
import { defaultLocale, dirFor, isLocale, type Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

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
  const copy = getCopy(locale);
  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;

  return (
    <DirectionProvider direction={dirFor(locale)}>
      <TooltipProvider>
        <Toaster>
        <div className="min-h-dvh bg-background print:min-h-0 print:bg-white">
          <ServiceWorkerRegister />
          <OwnerAutoLock />
          <OwnerNav locale={locale} shopName={shopName} />
          <div className="print:hidden">
            <OwnerOfflineBanner locale={locale} />
          </div>
          <main className="screen-tabs print:max-w-none print:px-0 print:pt-0 print:pb-0">
            {children}
          </main>
          <TabBar
            locale={locale}
            labels={{
              label: shopName,
              today: copy.today.title,
              queue: copy.queue.title,
              scan: copy.scan.title,
              visitors: copy.visitors.title,
            }}
          />
        </div>
      </Toaster>
    </TooltipProvider>
    </DirectionProvider>
  );
}

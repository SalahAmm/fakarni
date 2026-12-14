import type { Metadata } from "next";
import type { ReactNode } from "react";

import { TabBar } from "@/components/system/tab-bar";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { OwnerAutoLock } from "@/components/owner/owner-auto-lock";
import { OwnerNav } from "@/components/owner/owner-nav";
import { OwnerOfflineBanner } from "@/components/owner/owner-offline-banner";
import { requireStaffPage } from "@/lib/auth/guard";
import { isStaffRole } from "@/lib/auth/roles";
import { getShopLocale } from "@/lib/shop/locale";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Authenticated shop console shell for `/shop` and its pushed screens.
 *
 * The document, direction provider and shop service worker live in the shop
 * root layout (`app/(shop)/shop/layout.tsx`); this layout only adds the
 * console chrome after the guard accepts the shop session.
 *
 * `main` uses `.screen` (safe-area bottom only): the tab bar renders its own
 * reserved lane on the four tab roots, and pushed screens carry the back bar
 * from `OwnerNav` instead — no fixed bar can cover a screen's last row.
 */
export default async function ShopProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const locale = await getShopLocale();
  // Any active staff member may open the console shell; each page/action below
  // enforces its own minimum role (`requireStaffPage(role)` / `requireStaff`).
  const { settings, staff } = await requireStaffPage();
  const role = isStaffRole(staff.role) ? staff.role : "counter";
  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;

  return (
    <TooltipProvider>
      <Toaster>
        <div className="min-h-dvh bg-background print:min-h-0 print:bg-white">
          <OwnerAutoLock />
          <OwnerNav locale={locale} shopName={shopName} role={role} />
          <div className="print:hidden">
            <OwnerOfflineBanner locale={locale} />
          </div>
          <main className="screen print:max-w-none print:px-0 print:pt-0 print:pb-0">
            {children}
          </main>
          <TabBar locale={locale} role={role} />
        </div>
      </Toaster>
    </TooltipProvider>
  );
}

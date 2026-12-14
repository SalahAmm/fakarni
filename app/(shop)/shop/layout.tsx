import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { DirectionProvider } from "@base-ui/react/direction-provider";

import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { RootDocument } from "@/components/system/root-document";
import { dirFor } from "@/lib/domain/locales";
import { getAppUrl } from "@/lib/env";
import { getShopLocale } from "@/lib/shop/locale";

export const dynamic = "force-dynamic";

const SHOP_APP_NAME = "المحل — ماي لايف";

export const metadata: Metadata = {
  metadataBase: new URL(getAppUrl()),
  title: {
    default: SHOP_APP_NAME,
    template: `%s | ${SHOP_APP_NAME}`,
  },
  description: "لوحة المحل — MyLife.",
  applicationName: SHOP_APP_NAME,
  manifest: "/shop.webmanifest",
  robots: { index: false, follow: false },
  appleWebApp: {
    capable: true,
    title: SHOP_APP_NAME,
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/shop/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/shop/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/shop/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1428A1" },
    { media: "(prefers-color-scheme: dark)", color: "#1428A1" },
  ],
  colorScheme: "light dark",
};

/**
 * Root layout of the shop app (`المحل — ماي لايف`) — ADR 0008.
 *
 * The owner language is a shop preference cookie (Arabic default), so this
 * layout is dynamic; it owns the shop manifest, the shop service worker scope
 * and the direction provider, and it never mounts the customer install
 * provider.
 */
export default async function ShopRootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const locale = await getShopLocale();
  const dir = dirFor(locale);

  return (
    <RootDocument lang={locale} dir={dir}>
      <DirectionProvider direction={dir}>
        <ServiceWorkerRegister src="/shop/sw.js" scope="/shop" />
        {children}
      </DirectionProvider>
    </RootDocument>
  );
}

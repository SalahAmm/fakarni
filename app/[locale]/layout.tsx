import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Noto_Kufi_Arabic } from "next/font/google";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { InstallProvider } from "@/components/pwa/install-provider";
import { defaultLocale, dirFor, isLocale, locales, type Locale } from "@/lib/domain/locales";
import { getAppUrl } from "@/lib/env";
import { getDictionary } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import "../globals.css";

const plex = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "600"],
  display: "swap",
  variable: "--font-plex",
  preload: true,
});

const kufi = Noto_Kufi_Arabic({
  subsets: ["arabic"],
  weight: ["500", "600"],
  display: "swap",
  variable: "--font-kufi",
  // Preloaded: headings swap late otherwise and shift the claim form (CLS).
  preload: true,
});

export function generateStaticParams(): Array<{ locale: Locale }> {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  const appUrl = getAppUrl();
  return {
    metadataBase: new URL(appUrl),
    title: {
      default: `${dict.brand.name} — ${dict.brand.fallbackShop}`,
      template: `%s | ${dict.brand.name}`,
    },
    description: dict.home.subtitle,
    applicationName: dict.brand.name,
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: dict.brand.name,
    },
    formatDetection: { telephone: false },
    icons: {
      icon: [
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
    openGraph: {
      type: "website",
      locale: locale === "ar" ? "ar_DZ" : "fr_DZ",
      siteName: dict.brand.name,
      title: `${dict.brand.name} — ${dict.home.title}`,
      description: dict.home.subtitle,
      url: `${appUrl}/${locale}`,
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1428a1" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0b0e" },
  ],
  colorScheme: "light dark",
};

export default async function RootLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  if (!isLocale(rawLocale)) notFound();
  const locale = rawLocale;
  return (
    <html
      lang={locale}
      dir={dirFor(locale)}
      className={cn("h-full", plex.variable, kufi.variable)}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <ServiceWorkerRegister />
        <InstallProvider locale={locale}>{children}</InstallProvider>
      </body>
    </html>
  );
}

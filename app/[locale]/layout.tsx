import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ThemeScript } from "@/components/system/theme-script";
import { defaultLocale, dirFor, isLocale, locales, type Locale } from "@/lib/domain/locales";
import { getAppUrl } from "@/lib/env";
import { getDictionary } from "@/lib/i18n";
import { getCopy } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";

import { arabic, latin } from "../fonts";
import "../globals.css";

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
  const copy = getCopy(locale);
  const appUrl = getAppUrl();
  return {
    metadataBase: new URL(appUrl),
    title: {
      default: `${dict.brand.name} — ${dict.brand.fallbackShop}`,
      template: `%s | ${dict.brand.name}`,
    },
    description: copy.claim.sub,
    applicationName: dict.brand.name,
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      title: dict.brand.name,
      statusBarStyle: "black-translucent",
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
      title: `${dict.brand.name} — ${copy.claim.h1}`,
      description: copy.claim.sub,
      url: `${appUrl}/${locale}`,
    },
  };
}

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
  const dir = dirFor(locale);

  return (
    <html
      lang={locale}
      dir={dir}
      suppressHydrationWarning
      className={cn("h-full", latin.variable, arabic.variable)}
    >
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-dvh flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}

import type { ReactNode } from "react";

import { arabic, latin } from "@/app/fonts";
import { ThemeScript } from "@/components/system/theme-script";
import { cn } from "@/lib/utils";

import "@/app/globals.css";

/**
 * The one document shell shared by the two applications.
 *
 * `MyLife VIP` (`app/(customer)/[locale]/layout.tsx`) and `المحل — ماي لايف`
 * (`app/(shop)/shop/layout.tsx`) are two root layouts under one deployment
 * (ADR 0008). Everything that makes a Fakarni document — fonts, theme, globals,
 * the — lives here so the two roots cannot drift; each root only decides
 * `lang`, `dir` and its own metadata/manifest.
 *
 * Rendered by `global-error` too, so it must stay a plain component: no
 * cookies, no DB, no `server-only` imports. It is allowed inside a Client
 * Component (the global error boundary) as well as a Server Component.
 */
export function RootDocument({
  lang,
  dir,
  children,
}: {
  lang: string;
  dir: "rtl" | "ltr";
  children: ReactNode;
}) {
  return (
    <html
      lang={lang}
      dir={dir}
      suppressHydrationWarning
      className={cn("h-full", latin.variable, arabic.variable)}
    >
      {/* eslint-disable-next-line @next/next/no-head-element -- the theme script must run before first paint */}
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-dvh flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}

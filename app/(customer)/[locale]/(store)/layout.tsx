import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale } from "@/lib/domain/locales";

export const dynamic = "force-dynamic";

export default async function StoreLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const settings = await getPublicSettings();
  if (!settings) redirect(`/${locale}/setup`);

  return <div className="min-h-dvh bg-background">{children}</div>;
}

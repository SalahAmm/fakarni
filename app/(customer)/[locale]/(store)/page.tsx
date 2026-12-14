import { redirect } from "next/navigation";

import { defaultLocale, isLocale } from "@/lib/domain/locales";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  redirect(`/${locale}/claim`);
}

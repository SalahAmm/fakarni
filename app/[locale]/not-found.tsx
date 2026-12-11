"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function LocaleNotFound() {
  const pathname = usePathname() || "/ar";
  const isFrench = pathname.startsWith("/fr");
  const locale = isFrench ? "fr" : "ar";
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-4 py-12 text-center">
      <p className="text-[11px] font-semibold leading-4 text-muted-foreground">MyLife VIP</p>
      <h1 className="mt-1 text-[22px] font-semibold leading-[30px] text-foreground">
        {isFrench ? "Page introuvable" : "الصفحة ما كانتش"}
      </h1>
      <p className="mt-1 max-w-sm text-[13px] leading-5 text-muted-foreground">
        {isFrench
          ? "Cette page n’existe pas. Retournez à votre carte ou prenez-en une nouvelle."
          : "هذه الصفحة ما كانتش. ارجع لبطاقتك أو خذ بطاقة جديدة."}
      </p>
      <Link
        href={`/${locale}/claim`}
        className="mt-4 inline-flex h-12 items-center rounded-none bg-tape px-4 text-[13px] font-semibold text-primary-foreground"
      >
        {isFrench ? "Carte VIP" : "بطاقة VIP"}
      </Link>
    </div>
  );
}

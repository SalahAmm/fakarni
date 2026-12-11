"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function LocaleError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const pathname = usePathname() || "/ar";
  const isFrench = pathname.startsWith("/fr");
  const isAdmin = pathname.includes("/admin");
  const locale = isFrench ? "fr" : "ar";
  const target = isAdmin ? `/${locale}/admin` : `/${locale}/claim`;

  return (
    <div className="app-shell flex min-h-dvh items-center justify-center bg-chalk px-4">
      <div className="w-full max-w-sm rounded-[4px] border border-border bg-card p-5 text-center">
        <p className="text-[11px] font-semibold leading-4 text-muted-foreground">
          {isFrench ? "MyLife VIP" : "ماي لايف VIP"}
        </p>
        <h1 className="mt-1 text-[22px] font-semibold leading-[30px] text-foreground">
          {isFrench ? "La page n’a pas pu se charger" : "تعذّر تحميل الصفحة"}
        </h1>
        <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
          {isFrench
            ? "Vérifiez votre connexion, puis réessayez."
            : "تأكد من اتصالك بالإنترنت، ثم عاود المحاولة."}
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-12 items-center justify-center rounded-none bg-tape px-4 text-[13px] font-semibold text-primary-foreground"
          >
            {isFrench ? "Réessayer" : "عاود المحاولة"}
          </button>
          <Link
            href={target}
            className="inline-flex h-11 items-center justify-center rounded-none text-[12px] font-semibold text-tape"
          >
            {isAdmin
              ? isFrench
                ? "Retour à l’espace équipe"
                : "رجوع إلى لوحة المتجر"
              : isFrench
                ? "Retour à la carte"
                : "رجوع إلى البطاقة"}
          </Link>
        </div>
      </div>
    </div>
  );
}

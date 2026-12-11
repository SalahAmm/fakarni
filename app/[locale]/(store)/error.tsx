"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";

/**
 * Route-level error boundary for the customer surface: claim, card and the
 * other screens under `/[locale]`. It renders *inside* the store layout, so the
 * app top bar (brand, language switch) stays available while the content is
 * replaced.
 *
 * Next.js passes `error`, `reset` and (since 16.3) `retry`. `retry()` refreshes
 * the router data before clearing the boundary, which is what recovery from a
 * backend failure needs; `reset()` is kept as the fallback for older runtimes.
 * The thrown value (stack, digest) is deliberately never rendered.
 */
type RouteErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
  retry?: () => void;
};

const copy = {
  ar: {
    title: "تعذر تحميل البطاقة",
    body: "ما قدرناش نقراو بطاقتك من خدمة المتجر. المشكل مؤقت في الاتصال، ماشي في معلوماتك. عاود المحاولة؛ إذا بقى نفس المشكل، عاود من بعد دقيقة.",
    retry: "عاود المحاولة",
    claimLink: "خذ بطاقتك",
  },
  fr: {
    title: "Impossible de charger la carte",
    body: "Votre carte n’a pas pu être chargée depuis le serveur. Le problème est temporaire et vient de la connexion, pas de vos informations. Réessayez ; si cela persiste, réessayez dans une minute.",
    retry: "Réessayer",
    claimLink: "Prendre ma carte",
  },
} satisfies Record<Locale, Record<string, string>>;

export default function StoreRouteError({ reset, retry }: RouteErrorProps) {
  const pathname = usePathname() ?? "";
  const segment = pathname.split("/")[1] ?? "";
  const locale: Locale = isLocale(segment) ? segment : defaultLocale;
  const t = copy[locale];
  const recover = retry ?? reset;

  return (
    <div className="flex min-h-[60dvh] flex-col justify-center bg-chalk">
      <section
        role="alert"
        aria-labelledby="store-route-error-title"
        className="overflow-hidden rounded-[4px] border border-border bg-card text-foreground"
      >
        <div className="h-[3px] w-full bg-tape" aria-hidden="true" />
        <div className="px-5 pb-3 pt-4">
          <h1
            id="store-route-error-title"
            className="text-[20px] font-semibold leading-[30px] text-foreground"
          >
            {t.title}
          </h1>
          <p className="mt-1.5 text-[13px] leading-5 text-muted-foreground">
            {t.body}
          </p>
          <button
            type="button"
            onClick={recover}
            className="mt-4 inline-flex h-14 w-full items-center justify-center rounded-[4px] bg-tape px-4 text-[15px] font-semibold text-primary-foreground active:bg-tape/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t.retry}
          </button>
          <div className="mt-2 flex flex-wrap items-center gap-x-5 border-t border-dashed border-foreground/30">
            <Link
              href={`/${locale}/claim`}
              className="inline-flex h-11 items-center text-[13px] font-semibold text-tape active:bg-muted"
            >
              {t.claimLink}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

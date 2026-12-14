"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TriangleAlert } from "lucide-react";

import { defaultLocale, type Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

/**
 * Route-level error boundary for every owner screen under bare `/shop`.
 *
 * It renders inside the protected layout, so the sign plate and the tab bar
 * keep working while only the content is replaced. The thrown value (stack,
 * digest) is deliberately never rendered.
 *
 * The shop copy language is a server-read cookie; client error boundaries
 * cannot await it, so this boundary uses the Arabic default until the owner
 * language toggle exposes a client-readable copy (ADR 0008 follow-up).
 */
type RouteErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
  retry?: () => void;
};

export default function ShopRouteError({ reset, retry }: RouteErrorProps) {
  const pathname = usePathname() ?? "";
  const locale: Locale = defaultLocale;
  const copy = getCopy(locale);
  const onToday = pathname === "/shop" || pathname === "/shop/";
  const recover = retry ?? reset;

  return (
    <div className="flex min-h-[60dvh] flex-col justify-center">
      <section
        role="alert"
        aria-labelledby="shop-route-error-title"
        className="rounded-[20px] bg-card px-5 py-6 text-center"
      >
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <TriangleAlert className="size-7" aria-hidden="true" strokeWidth={1.8} />
        </span>
        <h1
          id="shop-route-error-title"
          className="mt-3 text-headline font-semibold text-foreground text-balance"
        >
          {copy.error.generic}
        </h1>
        <button
          type="button"
          onClick={recover}
          className="mt-5 inline-flex h-14 w-full items-center justify-center rounded-[14px] bg-primary px-4 text-body font-semibold text-primary-foreground active:bg-primary-pressed"
        >
          {copy.error.retry}
        </button>
        {onToday ? null : (
          <Link
            href="/shop"
            className="mt-1 inline-flex h-11 items-center text-footnote font-semibold text-brand active:bg-overlay-press"
          >
            {copy.today.title}
          </Link>
        )}
      </section>
    </div>
  );
}

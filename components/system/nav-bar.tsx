import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export const navActionClass =
  "inline-flex size-11 items-center justify-center rounded-full text-chrome-fg/90 active:bg-white/10";

export function NavBar({
  title,
  backHref,
  backLabel,
  actions,
  className,
}: {
  title: ReactNode;
  backHref?: string;
  backLabel?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 bg-chrome-top text-chrome-fg print:hidden",
        "pt-[var(--safe-t)]",
        className,
      )}
    >
      <div className="mx-auto flex h-[52px] w-full max-w-[440px] items-center gap-1 px-2">
        {backHref ? (
          <Link
            href={backHref}
            aria-label={backLabel}
            className={cn(navActionClass, "shrink-0")}
          >
            <ChevronLeft className="size-6 rtl:rotate-180" aria-hidden="true" />
          </Link>
        ) : (
          <span className="size-2 shrink-0" aria-hidden="true" />
        )}
        <p className="min-w-0 flex-1 truncate px-1 text-headline font-semibold text-chrome-fg">
          {title}
        </p>
        <div className="flex shrink-0 items-center gap-0.5">{actions}</div>
      </div>
    </header>
  );
}

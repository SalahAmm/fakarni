"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { TriangleAlert } from "lucide-react";

import { buttonVariants } from "@/components/system/button";
import { cn } from "@/lib/utils";

export function ErrorSurface({
  title,
  body,
  retryLabel,
  primaryHref,
  primaryLabel,
  secondaryHref,
  secondaryLabel,
  className,
}: {
  title: string;
  body?: string;
  retryLabel?: string;
  primaryHref: string;
  primaryLabel: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  className?: string;
}) {
  const router = useRouter();

  return (
    <main
      className={cn(
        "screen-no-header flex min-h-dvh flex-col items-center justify-center text-center",
        className,
      )}
    >
      <div className="flex size-16 items-center justify-center rounded-full bg-warning-soft text-warning">
        <TriangleAlert className="size-7" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-title-2 font-semibold text-foreground text-balance">
        {title}
      </h1>
      {body ? (
        <p className="mt-1 max-w-[34ch] text-callout text-muted-foreground text-pretty">
          {body}
        </p>
      ) : null}
      <div className="mt-6 flex w-full max-w-xs flex-col gap-2">
        {retryLabel ? (
          <button
            type="button"
            onClick={() => router.refresh()}
            className={buttonVariants({ variant: "primary", size: "lg" })}
          >
            {retryLabel}
          </button>
        ) : null}
        <Link
          href={primaryHref}
          className={buttonVariants({ variant: "primary", size: "lg" })}
        >
          {primaryLabel}
        </Link>
        {secondaryHref && secondaryLabel ? (
          <Link
            href={secondaryHref}
            className={buttonVariants({ variant: "secondary", size: "default" })}
          >
            {secondaryLabel}
          </Link>
        ) : null}
      </div>
    </main>
  );
}

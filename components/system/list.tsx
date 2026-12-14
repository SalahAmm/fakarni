import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function ListGroup({
  children,
  label,
  className,
}: {
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <section className={cn("overflow-hidden rounded-[20px] bg-card", className)}>
      {label ? (
        <p className="px-4 pt-3 pb-1 text-footnote font-semibold text-muted-foreground">
          {label}
        </p>
      ) : null}
      <div className="divide-y divide-separator/70">{children}</div>
    </section>
  );
}

export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  href,
  showChevron = Boolean(href),
  destructive = false,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  href?: string;
  showChevron?: boolean;
  destructive?: boolean;
  className?: string;
}) {
  const content = (
    <>
      {leading ? (
        <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-5">
          {leading}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 text-start">
        <span
          className={cn(
            "block truncate text-body font-semibold",
            destructive ? "text-destructive" : "text-foreground",
          )}
        >
          {title}
        </span>
        {subtitle ? (
          <span className="mt-0.5 block truncate text-footnote text-muted-foreground">
            {subtitle}
          </span>
        ) : null}
      </span>
      {trailing ? (
        <span className="shrink-0 text-footnote text-muted-foreground">
          {trailing}
        </span>
      ) : null}
      {showChevron ? (
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground/70 rtl:rotate-180"
          aria-hidden="true"
        />
      ) : null}
    </>
  );

  const classes = cn(
    "flex min-h-16 w-full items-center gap-3 px-4 py-2 pressable",
    className,
  );

  if (href) {
    return (
      <Link href={href} className={classes}>
        {content}
      </Link>
    );
  }

  return <div className={classes}>{content}</div>;
}

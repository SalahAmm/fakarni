"use client";

import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Pressable 64px list row for client islands (the Server-Component `ListRow`
 * renders a div/link, which cannot open a sheet). Matches `ListRow` geometry
 * and uses logical properties only.
 */
export function ActionRow({
  icon,
  title,
  trailing,
  onClick,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  trailing?: ReactNode;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex min-h-16 w-full items-center gap-3 px-4 py-2 pressable text-start",
        className,
      )}
    >
      {icon ? (
        <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-5">
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate text-body font-semibold text-foreground">
        {title}
      </span>
      {trailing ? (
        <span className="shrink-0 text-footnote text-muted-foreground">
          {trailing}
        </span>
      ) : null}
      <ChevronRight
        className="size-4 shrink-0 text-muted-foreground/70 rtl:rotate-180"
        aria-hidden="true"
      />
    </button>
  );
}

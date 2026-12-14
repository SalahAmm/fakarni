import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function StatStrip({
  cells,
}: {
  cells: Array<{ value: ReactNode; label: string }>;
}) {
  return (
    <div className="grid grid-cols-3 overflow-hidden rounded-[20px] bg-card">
      {cells.map((cell, index) => (
        <div
          key={cell.label}
          className={cn(
            "px-2 py-3 text-center",
            index > 0 && "border-s border-separator",
          )}
        >
          <p className="num text-number font-semibold text-foreground">
            {cell.value}
          </p>
          <p className="mt-0.5 text-caption leading-4 text-muted-foreground">
            {cell.label}
          </p>
        </div>
      ))}
    </div>
  );
}

export function PageTitle({
  title,
  subtitle,
  actions,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-end justify-between gap-3 pt-1 pb-4",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="text-title-1 font-semibold text-foreground text-balance">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-0.5 text-footnote text-muted-foreground">
            {subtitle}
          </p>
        ) : null}
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </div>
  );
}

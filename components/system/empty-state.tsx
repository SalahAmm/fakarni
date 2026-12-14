import type { ReactNode } from "react";

export function EmptyState({
  icon,
  title,
  body,
  primary,
  secondary,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  primary?: ReactNode;
  secondary?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon ? (
        <div className="flex size-16 items-center justify-center rounded-full bg-brand-soft text-brand-soft-foreground [&_svg]:size-7">
          {icon}
        </div>
      ) : null}
      <h2 className="mt-4 text-headline font-semibold text-foreground text-balance">
        {title}
      </h2>
      {body ? (
        <p className="mt-1 max-w-[32ch] text-callout text-muted-foreground text-pretty">
          {body}
        </p>
      ) : null}
      {primary || secondary ? (
        <div className="mt-5 flex w-full max-w-xs flex-col gap-2">
          {primary}
          {secondary}
        </div>
      ) : null}
    </div>
  );
}

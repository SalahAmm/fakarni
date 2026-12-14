import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Small server-rendered primitives shared by the Messaging Settings cards.
 *
 * They are intentionally dumb: the copy is passed in by the page so no string
 * lives in a component and no client bundle is added by a settings row.
 */

export type StatusTone = "ok" | "blocked" | "muted" | "brand";

const TONE_CLASS: Record<StatusTone, string> = {
  ok: "bg-success-soft text-success",
  blocked: "bg-destructive/10 text-destructive",
  muted: "bg-fill text-muted-foreground",
  brand: "bg-brand-soft text-brand",
};

export function StateChip({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: StatusTone;
}) {
  return (
    <span
      className={cn(
        "inline-flex min-h-6 max-w-[16rem] shrink-0 items-center rounded-full px-2 py-0.5 text-caption font-semibold",
        TONE_CLASS[tone],
      )}
    >
      {children}
    </span>
  );
}

export function SectionHeading({
  icon,
  title,
  hint,
}: {
  icon?: ReactNode;
  title: string;
  hint?: string;
}) {
  return (
    <div className="mb-1">
      <h2 className="flex items-center gap-2 text-headline font-semibold text-foreground">
        {icon ? (
          <span aria-hidden="true" className="text-muted-foreground [&_svg]:size-4">
            {icon}
          </span>
        ) : null}
        {title}
      </h2>
      {hint ? <p className="mt-0.5 text-caption text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function InfoRow({
  label,
  value,
  hint,
  action,
}: {
  label: ReactNode;
  value?: ReactNode;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="border-t border-separator/60 py-2 first:border-t-0">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className="min-w-0 text-callout text-foreground">{label}</span>
        {value ? <span className="shrink-0 text-end">{value}</span> : null}
      </div>
      {hint ? <p className="text-caption text-muted-foreground">{hint}</p> : null}
      {action ? <div className="mt-1.5">{action}</div> : null}
    </div>
  );
}

/** One inline "one fix action" link per Cloud gate (44px target). */
export function FixAction({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="inline-flex min-h-11 items-center text-footnote font-semibold text-brand active:bg-overlay-press"
    >
      {label}
    </a>
  );
}

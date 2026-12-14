import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type PlaybookTone = "ready" | "muted" | "blocked";

/**
 * One Messages playbook card shell (D3 §Messages home).
 *
 * The same anatomy for the read-only reminder, the runnable automations and the
 * manual-only news card: icon, title, one-word state, one readiness line, the
 * meta lines and the card's own actions. Long Arabic labels and a 200 % root
 * font size wrap instead of pushing the row wider than the viewport
 * (DESIGN-QA §3.1).
 */
export function PlaybookCard({
  icon: Icon,
  title,
  state,
  tone,
  hint,
  meta,
  children,
}: {
  icon: LucideIcon;
  title: string;
  state: string;
  tone: PlaybookTone;
  hint: string;
  meta?: Array<string | null | undefined>;
  children?: ReactNode;
}) {
  const lines = (meta ?? []).filter((line): line is string => Boolean(line));
  return (
    <article className="rounded-[20px] bg-card px-4 py-3">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand"
        >
          <Icon className="size-5" strokeWidth={1.8} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
            <h3 className="min-w-0 flex-1 text-callout font-semibold break-words text-foreground">
              {title}
            </h3>
            <span
              className={cn(
                "shrink-0 rounded-full px-2 py-0.5 text-caption font-semibold",
                tone === "ready"
                  ? "bg-success-soft text-success"
                  : tone === "blocked"
                    ? "bg-destructive/10 text-destructive"
                    : "bg-fill text-muted-foreground",
              )}
            >
              {state}
            </span>
          </div>
          <p className="mt-0.5 text-footnote text-muted-foreground">{hint}</p>
          {lines.length > 0 ? (
            <ul className="mt-1 space-y-0.5">
              {lines.map((line) => (
                <li
                  key={line}
                  className="text-caption break-words text-muted-foreground"
                >
                  {line}
                </li>
              ))}
            </ul>
          ) : null}
          {children}
        </div>
      </div>
    </article>
  );
}

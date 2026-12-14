import Link from "next/link";
import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * One onboarding step row (D2 §13 `OnboardingCard` contract: title, one-line
 * why, action, auto check, «دوز» skip). It is a plain list item — onboarding is
 * never a modal, never blocks the loop, and every step is reachable/resumable.
 */
export function OnboardingStepCard({
  step,
  title,
  why,
  done,
  current,
  skip,
  children,
}: {
  step: number;
  title: string;
  why: string;
  done: boolean;
  current: boolean;
  skip: { href: string; label: string } | null;
  children: ReactNode;
}) {
  return (
    <li
      id={`step-${step}`}
      className={cn(
        "bg-card scroll-mt-24 rounded-[20px] p-4",
        current && !done && "ring-primary/30 ring-1",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "text-footnote flex size-8 shrink-0 items-center justify-center rounded-full font-semibold",
            done ? "bg-success-soft text-success-foreground" : "bg-fill text-muted-foreground",
          )}
        >
          {done ? <Check className="size-4" strokeWidth={2.4} /> : step}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-headline text-foreground font-semibold">{title}</h2>
          <p className="text-callout text-muted-foreground mt-0.5">{why}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div>
        </div>
      </div>
      {!done && skip ? (
        <Link
          href={skip.href}
          className="text-footnote text-muted-foreground active:bg-overlay-press mt-1 inline-flex h-11 items-center rounded-[10px] px-1 font-medium"
        >
          {skip.label}
        </Link>
      ) : null}
    </li>
  );
}

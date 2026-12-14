import Link from "next/link";

import { Num } from "@/components/system/num";

export type HomeCounterItem = {
  href: string;
  label: string;
  count: number;
  ariaLabel: string;
};

/**
 * Home's three counters (D2 §3): each one is a `<Link>` to the real filtered
 * list, a zero count still navigates, and every tile carries one aria-label.
 * They replace the v2 dead stat strip.
 */
export function HomeCounters({ items }: { items: HomeCounterItem[] }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-label={item.ariaLabel}
          className="flex min-h-16 flex-col items-center justify-center rounded-[16px] bg-card px-2 py-3 text-center transition-colors active:bg-overlay-press"
        >
          <span className="text-number font-semibold text-foreground">
            <Num>{item.count}</Num>
          </span>
          <span className="mt-0.5 text-caption leading-4 text-muted-foreground">
            {item.label}
          </span>
        </Link>
      ))}
    </div>
  );
}

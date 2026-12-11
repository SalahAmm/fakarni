import Link from "next/link";

export type FilterChip = {
  key: string;
  label: string;
  href: string;
  active: boolean;
  count?: number;
};

/**
 * URL-addressable filter chips. Links (not buttons) so the state is shareable,
 * the back button works and there is no client JS on the owner list screens.
 * 44px tall targets, horizontally scrollable on 320px without a visible bar.
 */
export function VisitorFilterChips({
  label,
  chips,
}: {
  label: string;
  chips: FilterChip[];
}) {
  return (
    <nav aria-label={label} className="-mx-4 min-w-0">
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-0.5">
        {chips.map((chip) => (
          <Link
            key={chip.key}
            href={chip.href}
            aria-current={chip.active ? "true" : undefined}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 border px-3 text-[12px] font-semibold leading-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              chip.active
                ? "border-tape bg-tape text-primary-foreground"
                : "border-foreground/20 bg-card text-foreground/80 active:bg-muted"
            }`}
          >
            {chip.label}
            {typeof chip.count === "number" ? (
              <bdi
                className={`tabular text-[11px] ${
                  chip.active ? "text-primary-foreground/80" : "text-muted-foreground"
                }`}
              >
                {chip.count}
              </bdi>
            ) : null}
          </Link>
        ))}
      </div>
    </nav>
  );
}

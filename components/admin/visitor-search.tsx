import Link from "next/link";
import { Search, X } from "lucide-react";

/**
 * Server-rendered search field for the owner screens. It is a plain GET form so
 * the list, filters and back button stay URL-addressable with zero client JS.
 */
export function VisitorSearch({
  action,
  id,
  defaultValue,
  label,
  placeholder,
  submitLabel,
  clearHref,
  clearLabel,
  hidden,
}: {
  action: string;
  id: string;
  defaultValue: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  clearHref?: string;
  clearLabel: string;
  hidden?: Record<string, string | undefined>;
}) {
  const hiddenEntries = Object.entries(hidden ?? {}).filter(
    (entry): entry is [string, string] => Boolean(entry[1]),
  );

  return (
    <form method="get" action={action} role="search" className="flex items-stretch gap-1.5">
      {hiddenEntries.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="relative min-w-0 flex-1">
        <Search
          className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground"
          aria-hidden="true"
          strokeWidth={1.8}
        />
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <input
          id={id}
          name="q"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          defaultValue={defaultValue}
          placeholder={placeholder}
          className="h-12 w-full border border-foreground/20 bg-card px-3 ps-9 text-[15px] leading-6 text-foreground placeholder:text-muted-foreground/80 focus-visible:border-tape focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-tape/30"
        />
      </div>
      <button
        type="submit"
        className="inline-flex h-12 shrink-0 items-center justify-center border border-tape bg-tape px-3 text-[12px] font-semibold text-primary-foreground active:bg-tape/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {submitLabel}
      </button>
      {clearHref ? (
        <Link
          href={clearHref}
          aria-label={clearLabel}
          title={clearLabel}
          className="inline-flex size-12 shrink-0 items-center justify-center border border-foreground/20 bg-card text-muted-foreground active:bg-muted"
        >
          <X className="size-4" aria-hidden="true" strokeWidth={1.8} />
        </Link>
      ) : null}
    </form>
  );
}

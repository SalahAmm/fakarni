import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Inline bidi-isolated number/phone/time for RTL prose.
 *
 * `<bdi dir="ltr">` isolates the run without changing the text alignment of
 * the surrounding paragraph. Rendering `dir="ltr"` on a *block* span flips
 * `text-align: start` to the left inside an RTL row — that is how owner
 * phones ended up stranded at the far left under right-aligned names.
 * The parent keeps its own alignment; only the digits stay LTR.
 *
 * Use this for every phone, clock, date fragment and count that sits inside
 * Arabic (or French) sentence flow. Never wrap a whole block in it.
 */
export function Num({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <bdi dir="ltr" className={cn("num", className)}>
      {children}
    </bdi>
  );
}

/**
 * Bidi-isolated closed range: quiet hours, opening hours, expiry windows.
 *
 * A neutral separator between two LTR runs inside RTL text is reordered by
 * the bidi algorithm, so "21:00–09:00" visually reads "09:00–21:00" and the
 * owner reads the opposite window. Isolating the whole range keeps its
 * written order.
 */
export function TimeRange({
  start,
  end,
  separator = "–",
  className,
}: {
  start: string;
  end: string;
  separator?: string;
  className?: string;
}) {
  return (
    <Num className={className}>
      {start}
      {separator}
      {end}
    </Num>
  );
}

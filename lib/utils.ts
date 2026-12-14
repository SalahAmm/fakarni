import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * Tailwind-merge does not know the design system's custom `text-*` sizes, so by
 * default it treats `text-body` as a text color and drops the real color next
 * to it (`text-primary-foreground`). Registering the custom sizes keeps the
 * font size and the color as separate properties, which matters for every
 * filled button, list row, and sheet title in light and dark mode.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "display",
            "title-1",
            "title-2",
            "headline",
            "body",
            "callout",
            "footnote",
            "caption",
            "number",
            "number-lg",
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

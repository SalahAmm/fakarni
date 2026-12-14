import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/**
 * Pocket button — shadcn API without a Radix dependency (Base UI is used for
 * overlays; buttons stay native elements for form semantics).
 * Sizes follow the native touch floor: 44 / 56 / 64.
 */
export const buttonVariants = cva(
  "pressable inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-[15px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90 active:bg-primary/80",
        secondary: "border border-border bg-card text-foreground hover:bg-muted active:bg-muted",
        ghost: "text-primary hover:bg-accent active:bg-accent",
        destructive: "bg-destructive text-white hover:bg-destructive/90 active:bg-destructive/80",
        gift: "bg-thread text-white hover:opacity-90 active:opacity-80",
      },
      size: {
        sm: "h-11 px-4 text-sm",
        default: "h-14 px-6 text-base",
        lg: "h-16 px-8 text-base",
        icon: "size-11 rounded-full",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

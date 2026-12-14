import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-transparent px-4 text-callout font-semibold whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground active:bg-primary-pressed",
        secondary: "bg-fill text-foreground active:bg-overlay-press",
        outline: "border-separator bg-card text-foreground active:bg-overlay-press",
        ghost: "text-primary active:bg-overlay-press",
        destructive: "bg-destructive/10 text-destructive active:bg-destructive/20",
        plate: "text-chrome-fg/90 active:bg-white/10",
      },
      size: {
        default: "h-11 px-4",
        lg: "h-14 w-full text-body",
        sm: "h-11 px-3 text-footnote",
        icon: "size-11 min-h-11 p-0",
        "icon-sm": "size-11 min-h-11 p-0",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

export type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

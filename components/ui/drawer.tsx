"use client";

import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/**
 * Pocket bottom sheet on Base UI Drawer: edge-to-edge mobile sheet with
 * grabber, backdrop click + Escape close, focus trap and scroll lock built
 * in. Controlled via `open` / `onOpenChange`.
 */
export const Drawer = DrawerPrimitive.Root;
export const DrawerTrigger = DrawerPrimitive.Trigger;
export const DrawerClose = DrawerPrimitive.Close;
export const DrawerTitle = DrawerPrimitive.Title;
export const DrawerDescription = DrawerPrimitive.Description;

export function DrawerContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DrawerPrimitive.Popup>) {
  return (
    <DrawerPrimitive.Portal>
      <DrawerPrimitive.Backdrop className="fixed inset-0 z-50 bg-night/45" />
      <DrawerPrimitive.Popup
        className={cn(
          "sheet-shadow fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-[480px] rounded-t-[26px] border border-border bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] outline-none",
          className,
        )}
        {...props}
      >
        <div className="grabber mx-auto mb-3" aria-hidden="true" />
        {children}
      </DrawerPrimitive.Popup>
    </DrawerPrimitive.Portal>
  );
}

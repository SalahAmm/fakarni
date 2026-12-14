"use client";

import type { ReactNode } from "react";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
  snapPoints,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  snapPoints?: number[];
}) {
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      showSwipeHandle
      snapPoints={snapPoints}
    >
      <DrawerContent
        className={cn(
          "rounded-t-[34px] border-separator bg-card",
          className,
        )}
      >
        <DrawerHeader className="items-start px-5 pt-1 pb-0 text-start">
          <DrawerTitle className="text-title-2 font-semibold text-foreground">
            {title}
          </DrawerTitle>
          {description ? (
            <DrawerDescription className="mt-1 text-footnote leading-5 text-muted-foreground">
              {description}
            </DrawerDescription>
          ) : null}
        </DrawerHeader>
        <div className="native-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {children}
        </div>
        {footer ? (
          <DrawerFooter className="border-t border-separator px-5 pt-3 pb-[calc(1rem+var(--safe-b))]">
            {footer}
          </DrawerFooter>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}

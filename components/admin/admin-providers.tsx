"use client";

import type { ReactNode } from "react";

import { AnchoredToastProvider, ToastProvider } from "@/components/ui/toast";

export function AdminProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider position="bottom-right">
      <AnchoredToastProvider>{children}</AnchoredToastProvider>
    </ToastProvider>
  );
}

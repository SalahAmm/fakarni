"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, ListChecks, ScanLine, Users } from "lucide-react";

import { cn } from "@/lib/utils";

type TabKey = "today" | "queue" | "scan" | "visitors";

const TABS: Array<{
  key: TabKey;
  href: string;
  icon: typeof CalendarDays;
}> = [
  { key: "today", href: "/admin", icon: CalendarDays },
  { key: "queue", href: "/admin/queue", icon: ListChecks },
  { key: "scan", href: "/admin/scan", icon: ScanLine },
  { key: "visitors", href: "/admin/visitors", icon: Users },
];

export type TabBarLabels = Record<TabKey, string> & { label: string };

export function TabBar({
  locale,
  labels,
}: {
  locale: string;
  labels: TabBarLabels;
}) {
  const pathname = usePathname();
  // Pushed screens own the screen; the tab bar belongs to the four roots.
  if (/\/(settings|poster|new)(\/|$)/.test(pathname)) return null;

  const isActive = (href: string) => {
    const base = `/${locale}${href}`;
    if (href === "/admin") return pathname === base;
    return pathname === base || pathname.startsWith(`${base}/`);
  };

  return (
    <nav
      aria-label={labels.label}
      className="fixed inset-x-0 bottom-0 z-40 pb-[var(--safe-b)] print:hidden"
    >
      <div className="mx-auto w-full max-w-[440px] px-3 pb-2">
        <div className="chrome-blur flex h-[49px] items-stretch justify-around overflow-hidden rounded-[26px] border border-separator/60">
          {TABS.map((tab) => {
            const active = isActive(tab.href);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.key}
                href={`/${locale}${tab.href}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] transition-colors",
                  active ? "text-brand" : "text-muted-foreground active:bg-overlay-press",
                )}
              >
                <Icon
                  className="size-6"
                  aria-hidden="true"
                  strokeWidth={active ? 2 : 1.75}
                />
                <span className="text-[11px] leading-3 font-medium">
                  {labels[tab.key]}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

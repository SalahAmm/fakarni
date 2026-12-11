"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, ScanLine, Settings } from "lucide-react";

import type { Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

export function AdminBottomNav({ locale }: { locale: Locale }) {
  const copy = getOwnerCopy(locale);
  const pathname = usePathname() || "";
  const base = `/${locale}/admin`;
  const items = [
    { href: base, label: copy.today.title, icon: CalendarCheck, exact: true },
    { href: `${base}/scan`, label: copy.scan.title, icon: ScanLine, exact: false, scan: true },
    { href: `${base}/settings`, label: copy.settings.title, icon: Settings, exact: false },
  ];

  return (
    <nav
      aria-label={copy.teamAccess}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-rail/50 bg-card pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid h-16 w-full max-w-[480px] grid-cols-3">
        {items.map((item) => {
          const active = item.exact
            ? pathname === item.href || pathname === `${item.href}/`
            : pathname.startsWith(item.href);
          const Icon = item.icon;
          if (item.scan) {
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                aria-label={item.label}
                className="flex items-center justify-center"
              >
                <span className="flex size-14 items-center justify-center rounded-[12px] bg-tape text-primary-foreground">
                  <Icon className="size-6" aria-hidden="true" strokeWidth={1.8} />
                </span>
              </Link>
            );
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 text-[12px] font-semibold leading-4 ${
                active ? "text-tape" : "text-muted-foreground"
              }`}
            >
              {active ? <span className="absolute inset-x-5 top-0 h-0.5 bg-tape" aria-hidden="true" /> : null}
              <Icon className="size-6" aria-hidden="true" strokeWidth={active ? 2 : 1.7} />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

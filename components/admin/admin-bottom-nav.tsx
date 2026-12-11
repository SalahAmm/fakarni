"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCheck,
  CalendarClock,
  ScanLine,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  center?: boolean;
};

/**
 * Five-slot owner bottom navigation: Today · Promises · Scan (center 56px key)
 * · Visitors · Settings. Labels are Arabic-first with French parity; every slot
 * is a 72px-high tap target and the center key is 56px.
 */
export function AdminBottomNav({ locale }: { locale: Locale }) {
  const copy = getOwnerCopy(locale);
  const pathname = usePathname() || "";
  const base = `/${locale}/admin`;
  const items: NavItem[] = [
    { href: base, label: copy.today.title, icon: CalendarCheck, exact: true },
    {
      href: `${base}/promises`,
      label: locale === "ar" ? "الوعود" : "Promesses",
      icon: CalendarClock,
    },
    { href: `${base}/scan`, label: copy.scan.title, icon: ScanLine, center: true },
    {
      href: `${base}/visitors`,
      label: locale === "ar" ? "الزوار" : "Visiteurs",
      icon: Users,
    },
    { href: `${base}/settings`, label: copy.settings.title, icon: Settings },
  ];

  const isActive = (item: NavItem) => {
    if (item.exact) {
      return pathname === item.href || pathname === `${item.href}/`;
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  return (
    <nav
      aria-label={copy.teamAccess}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-rail/50 bg-card pb-[env(safe-area-inset-bottom)] print:hidden"
    >
      <div className="mx-auto grid h-[72px] w-full max-w-[480px] grid-cols-5">
        {items.map((item) => {
          const active = isActive(item);
          const Icon = item.icon;

          if (item.center) {
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className="flex flex-col items-center justify-center gap-0.5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
              >
                <span
                  className={`flex size-14 items-center justify-center rounded-[14px] bg-tape text-primary-foreground shadow-[0_2px_0_rgba(20,40,161,0.35)] transition-transform active:scale-[0.97] ${
                    active ? "ring-2 ring-tape/30 ring-offset-2 ring-offset-card" : ""
                  }`}
                >
                  <Icon className="size-6" aria-hidden="true" strokeWidth={1.8} />
                </span>
                <span className="text-[10px] font-semibold leading-3 text-tape">
                  {item.label}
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
              className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold leading-4 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring ${
                active ? "text-tape" : "text-muted-foreground"
              }`}
            >
              {active ? (
                <span
                  className="absolute inset-x-4 top-0 h-0.5 bg-tape"
                  aria-hidden="true"
                />
              ) : null}
              <Icon
                className="size-[22px]"
                aria-hidden="true"
                strokeWidth={active ? 2 : 1.7}
              />
              <span className="max-w-full truncate px-0.5">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

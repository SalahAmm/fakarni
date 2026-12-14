"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Menu, MessageCircle, ScanLine, Users } from "lucide-react";

import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";

type StaffRole = "owner" | "manager" | "counter";

/**
 * D2 IA: Home · People · [Scan FAB] · Messages · More.
 *
 * Scan is an action, never a tab. The Messages tab is role-gated (owner and
 * manager; the counter never sees it) and the server guard still refuses a
 * counter who types the URL. Labels live in the shop copy bundle (AR ≤9 chars).
 *
 * The People tab points at E5's `/shop/people`; the older `/shop/visitors`
 * route stays a valid deep link and keeps the tab highlighted.
 * TODO(E9/a11y): switch to icon-only labels when text scale ≥150% (needs a
 * container query or measured font size; the <360px case is handled here).
 */
const PEOPLE_HREF = "/shop/people";

const PUSHED_SCREEN = /^\/shop\/(scan|settings|poster|new)(\/|$)/;

type TabSlot =
  | {
      kind: "link";
      key: "home" | "people" | "messages" | "more";
      href: string;
      label: string;
      icon: typeof House;
    }
  | { kind: "scan" };

export function TabBar({ locale, role }: { locale: Locale; role: StaffRole }) {
  const copy = getShopCopy(locale);
  const pathname = usePathname() || "";

  // The scan modal and the old pushed screens own the viewport; the tab bar
  // belongs to the tabs and their pushed screens (D2 §1).
  if (PUSHED_SCREEN.test(pathname)) return null;

  const slots: TabSlot[] = [
    { kind: "link", key: "home", href: "/shop", label: copy.shop.tab.home, icon: House },
    {
      kind: "link",
      key: "people",
      href: PEOPLE_HREF,
      label: copy.shop.tab.people,
      icon: Users,
    },
    { kind: "scan" },
    ...(role === "counter"
      ? []
      : [
          {
            kind: "link" as const,
            key: "messages" as const,
            href: "/shop/messages",
            label: copy.shop.tab.messages,
            icon: MessageCircle,
          },
        ]),
    { kind: "link", key: "more", href: "/shop/more", label: copy.shop.tab.more, icon: Menu },
  ];

  const isActive = (href: string) => {
    if (href === "/shop") return pathname === href;
    if (href === PEOPLE_HREF) {
      return (
        pathname === href ||
        pathname.startsWith(`${href}/`) ||
        pathname === "/shop/visitors" ||
        pathname.startsWith("/shop/visitors/")
      );
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <nav
      aria-label={copy.shop.aria.tabs}
      className="fixed inset-x-0 bottom-0 z-40 pb-[var(--safe-b)] print:hidden"
    >
      <div className="mx-auto w-full max-w-[440px] px-3 pb-2">
        <div className="chrome-blur flex h-16 items-stretch rounded-[26px] border border-separator/60">
          {slots.map((slot) => {
            if (slot.kind === "scan") {
              return (
                <div
                  key="scan"
                  className="relative flex w-16 shrink-0 items-center justify-center"
                >
                  <Link
                    href="/shop/scan"
                    aria-label={copy.shop.scan.open}
                    className="absolute top-0 z-10 flex size-14 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg active:bg-primary-pressed focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <ScanLine className="size-6" aria-hidden="true" strokeWidth={1.9} />
                  </Link>
                </div>
              );
            }
            const active = isActive(slot.href);
            const Icon = slot.icon;
            return (
              <Link
                key={slot.key}
                href={slot.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] transition-colors",
                  active ? "text-brand" : "text-muted-foreground active:bg-overlay-press",
                )}
              >
                <Icon
                  className="size-6"
                  aria-hidden="true"
                  strokeWidth={active ? 2 : 1.75}
                />
                <span className="max-w-full truncate px-0.5 text-[10px] leading-3 font-medium max-[359px]:hidden">
                  {slot.label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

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
 * route stays a root alias and keeps the People tab highlighted.
 * TODO(E9/a11y): switch to icon-only labels when text scale ≥150% (needs a
 * container query or measured font size; the <360px case is handled here).
 */
const PEOPLE_HREF = "/shop/people";

/**
 * The tab bar belongs to the four tab roots only (D2 §1). Every other shop
 * route is a pushed screen: it gets a back bar in `OwnerNav` and the viewport
 * space the bar/FAB would have taken, never a bar floating over its last row.
 * `/shop/visitors` is the legacy People URL, not a fifth tab.
 */
const TAB_ROOTS: ReadonlySet<string> = new Set([
  "/shop",
  PEOPLE_HREF,
  "/shop/visitors",
  "/shop/messages",
  "/shop/more",
]);

function isTabRoot(pathname: string): boolean {
  const path = (pathname.split("?")[0] ?? "").replace(/\/+$/, "");
  return TAB_ROOTS.has(path === "" ? "/shop" : path);
}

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

  // Pushed screens own the viewport; the bar and its raised Scan FAB would sit
  // on top of their last row (the production onboarding/team screenshots).
  if (!isTabRoot(pathname)) return null;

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
    <>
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
                  // The visible label is hidden below 360px (D2 §2 icon-only
                  // mode); the accessible name must survive that breakpoint.
                  // At ≥360px it equals the visible text, so 2.5.3 holds.
                  aria-label={slot.label}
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
                  <span className="max-w-full px-0.5 text-[11px] leading-3 font-medium max-[359px]:hidden">
                    {slot.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </nav>
      {/*
        The bar is fixed, so it owns no flow height. This spacer reserves the
        bar lane plus the 28px the raised Scan FAB overhangs above it, so the
        last card of a tab root can always scroll clear of both. `main.screen`
        already carries the safe-area padding; the spacer adds 88px of lane on
        top (bar 72px + 16px breathing room above the FAB).
      */}
      <div aria-hidden="true" className="h-[5.5rem] shrink-0 print:hidden" />
    </>
  );
}

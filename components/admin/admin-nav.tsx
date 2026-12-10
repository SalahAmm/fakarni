"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { Locale } from "@/lib/domain/locales";

type NavLabels = {
  dashboard: string;
  scan: string;
  customers: string;
  followups: string;
  catalog: string;
  broadcast: string;
  posters: string;
  settings: string;
};

const items: Array<{ key: keyof NavLabels; path: string }> = [
  { key: "dashboard", path: "" },
  { key: "scan", path: "/scan" },
  { key: "customers", path: "/customers" },
  { key: "followups", path: "/follow-ups" },
  { key: "catalog", path: "/catalog" },
  { key: "broadcast", path: "/broadcast" },
  { key: "posters", path: "/posters" },
  { key: "settings", path: "/settings" },
];

export function AdminNav({
  locale,
  labels,
}: {
  locale: Locale;
  labels: NavLabels;
}) {
  const pathname = usePathname() || "";
  const base = `/${locale}/admin`;
  return (
    <nav aria-label="Admin" className="no-scrollbar overflow-x-auto">
      <div className="flex min-w-max gap-1">
        {items.map((item) => {
          const href = `${base}${item.path}`;
          const active =
            item.path === ""
              ? pathname === base || pathname === `${base}/`
              : pathname.startsWith(`${base}${item.path}`);
          return (
            <Link
              key={item.key}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium transition-colors ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-foreground/70 hover:bg-accent hover:text-foreground"
              }`}
            >
              {labels[item.key]}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

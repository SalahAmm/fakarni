import type { Metadata } from "next";
import Link from "next/link";

import { requireAdmin } from "@/lib/auth/guard";
import { searchCustomers } from "@/lib/db/queries/customers";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatDateTime } from "@/lib/domain/time";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Clients", robots: { index: false } };

export default async function CustomersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; stage?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  await requireAdmin(locale);
  const { q = "", stage = "all" } = await searchParams;
  const stageFilter = stage === "visitor" || stage === "buyer" ? stage : "all";
  const customers = await searchCustomers(q, stageFilter);

  const tabs = [
    { value: "all", label: dict.admin.customers.all },
    { value: "visitor", label: dict.admin.customers.visitors },
    { value: "buyer", label: dict.admin.customers.buyers },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {dict.admin.customers.title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{customers.length} {dict.admin.customers.all}</p>
      </div>

      <form method="get" className="flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder={dict.admin.customers.searchPlaceholder}
          className="h-11 min-w-56 flex-1 rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
        <input type="hidden" name="stage" value={stageFilter} />
        <button type="submit" className="inline-flex h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
          {dict.admin.scan.search}
        </button>
      </form>

      <div className="no-scrollbar flex gap-1 overflow-x-auto">
        {tabs.map((tab) => (
          <Link
            key={tab.value}
            href={`/${locale}/admin/customers?stage=${tab.value}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            className={`inline-flex h-10 shrink-0 items-center rounded-lg px-3 text-sm font-medium ${
              stageFilter === tab.value ? "bg-primary text-primary-foreground" : "text-foreground/70 hover:bg-accent"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {customers.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          {dict.admin.customers.empty}
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <ul className="divide-y divide-border">
            {customers.map((customer) => (
              <li key={customer.id}>
                <Link
                  href={`/${locale}/admin/customers/${customer.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-accent/30"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{customer.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground" dir="ltr">{customer.phone}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className={`rounded-full px-2 py-0.5 ${customer.stage === "buyer" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                      {customer.stage === "buyer" ? dict.admin.customers.buyers : dict.admin.customers.visitors}
                    </span>
                    <span className="tabular">{customer.points} {dict.common.points}</span>
                    <span>{formatDateTime(customer.createdAt, locale, { dateStyle: "short" })}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

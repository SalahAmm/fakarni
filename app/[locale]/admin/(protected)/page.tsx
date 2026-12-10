import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Camera, MessageCircle, Printer, Users } from "lucide-react";

import { getDashboardStats, getQueuedNotificationCount, getRecentClaims } from "@/lib/db/queries/admin";
import { requireAdmin } from "@/lib/auth/guard";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatDzd } from "@/lib/domain/money";
import { formatDateTime } from "@/lib/domain/time";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Vue d’ensemble", robots: { index: false } };

export default async function AdminDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  await requireAdmin(locale);
  const [stats, recent, queued] = await Promise.all([
    getDashboardStats(),
    getRecentClaims(6),
    getQueuedNotificationCount(),
  ]);

  const kpis = [
    { label: dict.admin.dashboard.activeVisitors, value: stats.activeVisitors },
    { label: dict.admin.dashboard.conversions, value: stats.buyers },
    { label: dict.admin.dashboard.referralOrders, value: stats.referralOrders },
    { label: dict.admin.dashboard.pushSubs, value: stats.pushSubscribers },
    { label: dict.admin.dashboard.noPush, value: stats.noPushCustomers },
  ];
  const max = Math.max(1, ...stats.series.map((item) => Math.max(item.claims, item.purchases)));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {dict.admin.dashboard.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{dict.admin.dashboard.welcome}</p>
        </div>
        <Link
          href={`/${locale}/admin/scan`}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
        >
          <Camera className="size-4" aria-hidden="true" />
          {dict.admin.dashboard.quickScan}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-[11px] font-medium leading-4 text-muted-foreground">{kpi.label}</p>
            <p className="mt-2 text-2xl font-bold tabular text-foreground">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-foreground">{dict.admin.dashboard.loggedValue}</h2>
            <span className="text-xs text-muted-foreground">{dict.admin.dashboard.collected}: {formatDzd(stats.collected, locale)}</span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular text-primary">{formatDzd(stats.orderValue, locale)}</p>
          <div className="mt-5 flex h-40 items-end gap-1.5 border-b border-border pb-1">
            {stats.series.length === 0 ? (
              <p className="pb-10 text-xs text-muted-foreground">{dict.admin.dashboard.empty}</p>
            ) : (
              stats.series.map((item) => (
                <div key={item.day} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
                  <div className="flex w-full items-end justify-center gap-0.5">
                    <span
                      className="w-1/2 rounded-t-sm bg-primary/75"
                      style={{ height: `${Math.max(3, (item.claims / max) * 120)}px` }}
                      title={`${item.day}: ${item.claims}`}
                    />
                    <span
                      className="w-1/2 rounded-t-sm bg-brand/80"
                      style={{ height: `${Math.max(3, (item.purchases / max) * 120)}px` }}
                      title={`${item.day}: ${item.purchases}`}
                    />
                  </div>
                  <span className="w-full truncate text-center text-[9px] text-muted-foreground">
                    {item.day.slice(5)}
                  </span>
                </div>
              ))
            )}
          </div>
          <div className="mt-2 flex gap-4 text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1"><span className="size-2 rounded-sm bg-primary/75" /> {dict.admin.dashboard.activeVisitors}</span>
            <span className="flex items-center gap-1"><span className="size-2 rounded-sm bg-brand/80" /> {dict.admin.customers.purchases}</span>
          </div>
        </section>

        <section className="space-y-3">
          <Link
            href={`/${locale}/admin/follow-ups`}
            className="flex items-center justify-between rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-accent/40"
          >
            <div>
              <p className="text-sm font-bold text-foreground">{dict.admin.followups.title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{queued} {dict.common.active}</p>
            </div>
            <MessageCircle className="size-4 text-brand" aria-hidden="true" />
          </Link>
          <Link
            href={`/${locale}/admin/posters`}
            className="flex items-center justify-between rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-accent/40"
          >
            <div>
              <p className="text-sm font-bold text-foreground">{dict.admin.posters.title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{dict.admin.dashboard.quickPosters}</p>
            </div>
            <Printer className="size-4 text-brand" aria-hidden="true" />
          </Link>
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs font-semibold text-muted-foreground">{dict.admin.dashboard.lastCron}</p>
            <p className="mt-1 text-sm font-bold text-foreground">
              {stats.lastCron ? formatDateTime(stats.lastCron.startedAt, locale) : dict.admin.dashboard.never}
            </p>
            {stats.lastCron ? (
              <p className="mt-1 text-xs text-muted-foreground">{stats.lastCron.status}</p>
            ) : null}
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-border bg-card">
        <div className="flex items-center justify-between gap-3 border-b border-border p-4">
          <h2 className="text-sm font-bold text-foreground">{dict.admin.dashboard.recentClaims}</h2>
          <Link href={`/${locale}/admin/customers`} className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
            {dict.common.viewAll}
            <ArrowRight className="size-3.5 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>
        {recent.length === 0 ? (
          <div className="p-6 text-center">
            <Users className="mx-auto size-5 text-muted-foreground" aria-hidden="true" />
            <p className="mt-2 text-sm text-muted-foreground">{dict.admin.dashboard.empty}</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {recent.map((customer) => (
              <li key={customer.id}>
                <Link
                  href={`/${locale}/admin/customers/${customer.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-accent/30"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{customer.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground" dir="ltr">{customer.phone}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                    <span className={`rounded-full px-2 py-0.5 ${customer.stage === "buyer" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                      {customer.stage === "buyer" ? dict.admin.customers.buyers : dict.admin.customers.visitors}
                    </span>
                    <span>{formatDateTime(customer.createdAt, locale, { dateStyle: "short" })}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
